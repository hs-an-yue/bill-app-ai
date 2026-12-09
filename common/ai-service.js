// 模型调用底层：请求 OpenAI 兼容的 /chat/completions，解析响应，处理主备模型故障切换。
// 切换策略（plan §6.6）：
// - 触发：网络错误 / 超时 / 5xx / 429 / 401 / 403 / 响应非法
// - 不触发：400 / 422 / 内容审核拒绝
// - 只重试当前步骤一次；同一会话连续失败 3 次熔断，停止自动切换
// - 切换后角色由 ai-config 的 failoverToBackup 持久化（主备互换）
//
// 流式（plan §6.x）：传 onDelta 时用 enableChunked + onChunkReceived 逐块接收 SSE，
// onDelta(累积文本) 会被高频调用；运行时不支持分块时自动回退非流式（一次性拿到全文）。
// 已输出部分内容后失败不再切换模型（避免重复输出），错误对象带 partial 标记。
import { primaryModel, backupModel, failoverToBackup } from './ai-config.js'
import { createUtf8Decoder, createSseParser, createDeltaAggregator } from './sse.js'

const makeError = (kind, message, status) => {
	const e = new Error(message)
	e.kind = kind
	e.status = status || 0
	e.partial = false
	return e
}

const isFailoverError = (e) => {
	if (e == null) return false
	if (e.kind === 'network' || e.kind === 'timeout' || e.kind === 'invalid') return true
	const s = e.status || 0
	return s >= 500 || s === 429 || s === 401 || s === 403
}

// 同一会话连续失败计数（成功一次即清零）
let failStreak = 0
const MAX_FAIL_STREAK = 3

const safeParse = (s) => {
	try {
		return JSON.parse(s)
	} catch (e) {
		return null
	}
}

const apiURLOf = (model) => String(model.baseURL == null ? '' : model.baseURL).replace(/\/+$/, '') + '/chat/completions'

const requestBodyOf = (model, messages, tools, runtime, stream) => {
	const body = {
		model: model.model,
		messages: messages,
		temperature: runtime.temperature,
		max_tokens: runtime.maxTokens,
		stream: stream
	}
	if (tools != null && tools.length > 0) {
		body.tools = tools
		body.tool_choice = 'auto'
	}
	return body
}

// ===== 非流式（原有实现，保留作为降级路径与无 onDelta 时的默认路径） =====
const parseMessage = (statusCode, data) => {
	if (statusCode !== 200) {
		let msg = 'HTTP ' + statusCode
		const body = typeof data === 'string' ? safeParse(data) : data
		if (body != null && body.error != null && body.error.message != null) msg = body.error.message
		throw makeError('http', msg, statusCode)
	}
	const body = typeof data === 'string' ? safeParse(data) : data
	if (body == null || !Array.isArray(body.choices) || body.choices.length === 0) {
		throw makeError('invalid', '模型返回格式异常')
	}
	const msg = body.choices[0].message
	if (msg == null) throw makeError('invalid', '模型返回缺少 message')
	return msg
}

const requestNonStream = (model, messages, tools, runtime, onDelta) => {
	return new Promise((resolve, reject) => {
		const url = apiURLOf(model)
		if (url === '/chat/completions') {
			reject(makeError('nomodel', '模型接口地址为空'))
			return
		}
		uni.request({
			url: url,
			method: 'POST',
			timeout: runtime.timeoutMs,
			header: {
				'Content-Type': 'application/json',
				'Authorization': 'Bearer ' + model.apiKey
			},
			data: requestBodyOf(model, messages, tools, runtime, false),
			success: (res) => {
				try {
					const msg = parseMessage(res.statusCode, res.data)
					// 非流式降级：把整段文本一次性交给调用方（无打字机过程）
					if (onDelta != null && typeof msg.content === 'string' && msg.content !== '') onDelta(msg.content)
					resolve(msg)
				} catch (e) {
					reject(e)
				}
			},
			fail: (err) => {
				const m = err != null && err.errMsg != null ? err.errMsg : '网络异常'
				reject(makeError(m.indexOf('timeout') >= 0 ? 'timeout' : 'network', m))
			}
		})
	})
}

// ===== 流式：SSE 逐块接收 =====
const requestStream = (model, messages, tools, runtime, onDelta) => {
	return new Promise((resolve, reject) => {
		const url = apiURLOf(model)
		if (url === '/chat/completions') {
			reject(makeError('nomodel', '模型接口地址为空'))
			return
		}
		const decoder = createUtf8Decoder()
		const parser = createSseParser()
		const agg = createDeltaAggregator()
		let settled = false
		let sawFrame = false
		let gotText = false

		const failWith = (e) => {
			if (settled) return
			settled = true
			// 已输出过文本：标记 partial，上层不再切换模型重试（避免内容重复）
			e.partial = gotText
			reject(e)
		}

		const deliver = () => {
			const text = agg.content()
			if (text !== '') {
				gotText = true
				if (onDelta != null) onDelta(text)
			}
		}

		const handlePayload = (payload) => {
			if (payload === '[DONE]') return
			const obj = safeParse(payload)
			if (obj == null || !Array.isArray(obj.choices) || obj.choices.length === 0) return
			const choice = obj.choices[0]
			const delta = choice.delta != null ? choice.delta : null
			if (delta == null) return
			agg.add(delta)
			deliver()
		}

		let task = null
		try {
			task = uni.request({
				url: url,
				method: 'POST',
				timeout: runtime.timeoutMs,
				enableChunked: true,
				// 微信小程序 / App 端分块回调的数据是 ArrayBuffer
				responseType: 'arraybuffer',
				header: {
					'Content-Type': 'application/json',
					'Accept': 'text/event-stream',
					'Authorization': 'Bearer ' + model.apiKey
				},
				data: requestBodyOf(model, messages, tools, runtime, true),
				success: (res) => {
					if (settled) return
					settled = true
					if (res.statusCode !== 200) {
						let msg = 'HTTP ' + res.statusCode
						try {
							const txt = typeof res.data === 'string' ? res.data : decoder(res.data)
							const b = safeParse(txt)
							if (b != null && b.error != null && b.error.message != null) msg = b.error.message
						} catch (e) {}
						const e = makeError('http', msg, res.statusCode)
						e.partial = gotText
						reject(e)
						return
					}
					// 服务端没走 SSE，直接返回了整包 JSON：按非流式解析兜底
					if (!sawFrame) {
						try {
							const txt = typeof res.data === 'string' ? res.data : decoder(res.data)
							const b = safeParse(txt)
							if (b != null && Array.isArray(b.choices) && b.choices.length > 0 && b.choices[0].message != null) {
								const m = b.choices[0].message
								if (onDelta != null && typeof m.content === 'string' && m.content !== '') onDelta(m.content)
								resolve(m)
								return
							}
						} catch (e) {}
						reject(makeError('invalid', '模型返回格式异常'))
						return
					}
					const msg = agg.result()
					if ((msg.content === '' || msg.content == null) && msg.tool_calls == null) {
						reject(makeError('invalid', '模型返回内容为空'))
						return
					}
					resolve(msg)
				},
				fail: (err) => {
					const m = err != null && err.errMsg != null ? err.errMsg : '网络异常'
					failWith(makeError(m.indexOf('timeout') >= 0 ? 'timeout' : 'network', m))
				}
			})
		} catch (e) {
			failWith(makeError('network', String(e != null && e.message != null ? e.message : e)))
			return
		}

		if (task == null || typeof task.onChunkReceived !== 'function') {
			// 运行时没有分块接收能力：中断请求，交给上层回退非流式
			try {
				if (task != null && typeof task.abort === 'function') task.abort()
			} catch (e) {}
			settled = true
			reject(makeError('nostream', '当前运行环境不支持流式接收'))
			return
		}

		task.onChunkReceived((res) => {
			if (settled) return
			try {
				const text = decoder(res != null ? res.data : null)
				if (text === '') return
				parser(text, (payload) => {
					sawFrame = true
					handlePayload(payload)
				})
			} catch (e) {
				// 单个分块解析异常不中断整个流，等后续分块
			}
		})
	})
}

// onDelta 非空时优先流式；运行时不支持分块则回退非流式
const requestOnce = async (model, messages, tools, runtime, onDelta) => {
	if (onDelta != null) {
		try {
			return await requestStream(model, messages, tools, runtime, onDelta)
		} catch (e) {
			if (e != null && e.kind === 'nostream') {
				return await requestNonStream(model, messages, tools, runtime, onDelta)
			}
			throw e
		}
	}
	return await requestNonStream(model, messages, tools, runtime, null)
}

// 发起一次 Agent 步骤：优先主模型；可切换错误自动切备用并重试一次。
// onDelta(累积文本) 用于流式输出；省略时走一次性请求。
// 返回 { message, modelUsed, failover }
export const chatCompletion = async (messages, tools, runtime, onDelta) => {
	const primary = primaryModel.value
	if (primary == null) {
		throw makeError('nomodel', '未配置主模型，请先在配置页添加')
	}

	let message
	try {
		message = await requestOnce(primary, messages, tools, runtime, onDelta)
		failStreak = 0
		return { message: message, modelUsed: primary.model, failover: false }
	} catch (e) {
		failStreak++
		// 已输出部分内容的失败不切换：避免备用模型从头再答一遍、内容重复
		const switchable = isFailoverError(e) && !(e != null && e.partial === true)
		const canSwitch = switchable && backupModel.value != null && failStreak < MAX_FAIL_STREAK
		if (!canSwitch) {
			if (switchable && failStreak >= MAX_FAIL_STREAK) {
				throw makeError('circuit', '模型服务连续失败，已停止自动切换')
			}
			throw e
		}
		const next = failoverToBackup(e.message)
		if (next == null) throw e
		try {
			message = await requestOnce(next, messages, tools, runtime, onDelta)
			failStreak = 0
			return { message: message, modelUsed: next.model, failover: true }
		} catch (e2) {
			failStreak++
			throw e2
		}
	}
}

// 供测试/诊断：当前连续失败次数
export const getFailStreak = () => failStreak

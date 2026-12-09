// 记账 Agent：系统提示词 + 本地工具（Function Calling）+ 编排循环。
// 主备模型由 ai-config 的角色（primary/backup）提供；故障切换在 ai-service 内完成。
//
// 流程（plan §6.5）：
//   用户输入 → 组装 messages(system + 最近若干轮) → 调模型(带 tools)
//     ├─ 无 tool_calls → 输出回答
//     └─ 有 tool_calls → 本地逐个执行
//           ├─ add_bill → 生成草稿 → 弹确认 → 用户确认才写入
//           └─ 其余 → 直接执行（仓储查询）
//         → 工具结果回传模型 → 最多 maxSteps 步
//
// 设计取舍（v1）：
// - 记账确认用系统弹窗（uni.showModal），确认后才写入；确认入口做成 handlers.confirm，
//   后续若改成对话框内确认卡，只需替换 UI 侧实现，Agent 不用改。
// - 流式输出：文本逐块显示（打字机效果），工具调用步骤的中间文本也会保留；
//   运行时不支持分块接收时自动降级为非流式（一次性显示）。
import { ref } from 'vue'
import { SYSTEM_PROMPT, PROMPT_VERSION } from './ai-prompts.js'
import { TOOL_DEFS, MAX_ROWS, executeTool, buildDraft, commitDraft } from './ai-tools.js'
import { chatCompletion } from './ai-service.js'
import { chatMessages, pushMessage, beginAiMessage, updateAiMessage, endAiMessage } from './ai-chat.js'

export const billingAgent = {
	id: 'billing-agent',
	name: '记账 Agent',
	version: '1.0.0',
	promptVersion: PROMPT_VERSION,
	tools: TOOL_DEFS.map((t) => t.function.name),
	runtime: {
		maxSteps: 4,
		temperature: 0.2,
		// 明细类回答（如"本月收支"）要逐笔输出、最多 MAX_ROWS 行表格，输出长度与等待时间随之放宽；
		// 60s 也是微信小程序 request 的默认超时上限
		timeoutMs: 60000,
		maxTokens: 3000,
		historyTurns: 11,
		rowsPerTool: MAX_ROWS
	}
}

// 是否正在跑一轮 Agent（避免重复发送）
export const agentRunning = ref(false)

const toolMsg = (callId, result) => ({ role: 'tool', tool_call_id: callId, content: JSON.stringify(result) })

// 把界面消息转成模型上下文：最近 N 条（user/assistant 交替）
const buildMessages = () => {
	const msgs = [{ role: 'system', content: SYSTEM_PROMPT }]
	const list = chatMessages.value
	const start = Math.max(0, list.length - billingAgent.runtime.historyTurns)
	for (let i = start; i < list.length; i++) {
		const m = list[i]
		const text = String(m.text == null ? '' : m.text)
		if (text === '') continue
		msgs.push({ role: m.role === 'me' ? 'user' : 'assistant', content: text })
	}
	return msgs
}

// handlers:
//   onStatus(status)             status: 'thinking' | 'querying' | 'confirming'
//   onFailover(modelName)        主模型失败自动切到备用模型
//   confirm(draft) → Promise<bool>  记账确认（UI 侧实现）
//   onDone(text) / onError(err, text)
export const runAgent = async (text, handlers) => {
	if (agentRunning.value) return
	const q = String(text == null ? '' : text).trim()
	if (q === '') return

	agentRunning.value = true
	pushMessage('me', q)
	handlers.onStatus('thinking')

	const messages = buildMessages()
	let steps = 0

	// 流式状态：streaming 表示本轮已有 AI 气泡在打印；lastStreamText 是当前累积文本
	let streaming = false
	let lastStreamText = ''
	const onDelta = (accumulated) => {
		lastStreamText = accumulated
		if (!streaming) {
			beginAiMessage()
			streaming = true
		}
		updateAiMessage(accumulated)
	}
	// 结束当前流式气泡（空文本会被自动移除）
	const settleStream = (textOverride) => {
		if (!streaming) return
		endAiMessage(textOverride != null ? textOverride : lastStreamText)
		streaming = false
		lastStreamText = ''
	}

	try {
		while (steps < billingAgent.runtime.maxSteps) {
			steps++
			const res = await chatCompletion(messages, TOOL_DEFS, billingAgent.runtime, onDelta)
			if (res.failover) handlers.onFailover(res.modelUsed)

			const msg = res.message
			const calls = Array.isArray(msg.tool_calls) ? msg.tool_calls : []

			if (calls.length > 0) {
				// 工具步骤：模型可能先说了半句，保留该气泡；内容为空则自动移除。
				// 工具执行期间回到「查询中」状态气泡
				settleStream()
				messages.push({ role: 'assistant', content: msg.content == null ? '' : msg.content, tool_calls: msg.tool_calls })
				for (let i = 0; i < calls.length; i++) {
					const call = calls[i]
					const name = call.function != null && call.function.name != null ? call.function.name : ''
					let args = {}
					try {
						args = JSON.parse(call.function != null && call.function.arguments != null ? call.function.arguments : '{}')
					} catch (e) {
						args = {}
					}

					if (name === 'add_bill') {
						const built = buildDraft(args, q)
						if (!built.ok) {
							// 参数不全/金额无效：把错误回传模型，由模型追问用户
							messages.push(toolMsg(call.id, { status: 'error', error: built.error }))
							continue
						}
						handlers.onStatus('confirming')
						let confirmed = false
						try {
							confirmed = await handlers.confirm(built.draft)
						} catch (e) {
							confirmed = false
						}
						const result = confirmed ? commitDraft(built.draft) : { status: 'cancelled' }
						messages.push(toolMsg(call.id, result))
					} else {
						handlers.onStatus('querying')
						let result
						try {
							result = executeTool(name, args)
						} catch (e) {
							result = { error: 'tool_failed', message: String(e != null && e.message != null ? e.message : e) }
						}
						messages.push(toolMsg(call.id, result))
					}
				}
				handlers.onStatus('thinking')
				continue
			}

			const content = String(msg.content == null ? '' : msg.content).trim()
			const finalText = content === '' ? '（模型没有返回内容，请换个问法试试）' : content
			if (streaming) {
				// 流式气泡已显示正文，用最终文本定稿
				settleStream(finalText)
			} else {
				pushMessage('ai', finalText)
			}
			handlers.onDone(finalText)
			return
		}

		// 步数超限：输出已有结论提示
		const tip = '这个问题需要的步骤较多，先给出目前能确定的信息；可以换个更具体的问法。'
		settleStream()
		pushMessage('ai', tip)
		handlers.onDone(tip)
	} catch (e) {
		const isCircuit = e != null && e.kind === 'circuit'
		const textOut = isCircuit
			? '模型服务连续失败，已停止自动切换。请检查模型配置或稍后再试。'
			: '暂时无法回答：' + (e != null && e.message != null ? e.message : '未知错误')
		// 已打印了一半的内容保留，错误提示单独一条
		settleStream()
		pushMessage('ai', textOut)
		if (handlers.onError != null) handlers.onError(e, textOut)
	} finally {
		settleStream()
		agentRunning.value = false
	}
}

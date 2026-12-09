// OpenAI 兼容流式响应（SSE）的解析工具：增量 UTF-8 解码 + 分帧 + delta 聚合。
// 纯函数、无 uni 依赖，便于 Node 测试。
//
// 流式响应形态（DeepSeek / 智谱 一致）：
//   data: {"choices":[{"delta":{"content":"你"},"index":0}]}
//   data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"{\"mo"}}]}}]}
//   data: [DONE]

// ===== 增量 UTF-8 解码 =====
// 分块到达时，一个中文字符（3 字节）可能被切在两个 chunk 里，
// 这里保留不完整的尾部字节，等下一块拼上再解码。
const decodeUtf8 = (bytes) => {
	let out = ''
	let i = 0
	while (i < bytes.length) {
		const b = bytes[i]
		let code = 0
		let need = 0
		if (b < 0x80) {
			code = b
			need = 1
		} else if ((b & 0xE0) === 0xC0) {
			code = b & 0x1F
			need = 2
		} else if ((b & 0xF0) === 0xE0) {
			code = b & 0x0F
			need = 3
		} else if ((b & 0xF8) === 0xF0) {
			code = b & 0x07
			need = 4
		} else {
			// 非法起始字节，跳过
			i++
			continue
		}
		if (i + need > bytes.length) break
		let ok = true
		for (let k = 1; k < need; k++) {
			const cb = bytes[i + k]
			if ((cb & 0xC0) !== 0x80) {
				ok = false
				break
			}
			code = (code << 6) | (cb & 0x3F)
		}
		if (!ok) {
			i++
			continue
		}
		out += String.fromCodePoint(code)
		i += need
	}
	return out
}

const toUint8 = (chunk) => {
	if (chunk == null) return null
	if (typeof chunk === 'string') return null
	if (chunk instanceof ArrayBuffer) return new Uint8Array(chunk)
	if (chunk.buffer instanceof ArrayBuffer) return new Uint8Array(chunk.buffer, chunk.byteOffset || 0, chunk.byteLength)
	return null
}

// 返回一个 push(chunk) => string 的解码器；chunk 可为 ArrayBuffer / TypedArray / string
export const createUtf8Decoder = () => {
	let pending = null
	return (chunk) => {
		if (typeof chunk === 'string') return chunk
		const bytes = toUint8(chunk)
		if (bytes == null) return ''
		let merged = bytes
		if (pending != null && pending.length > 0) {
			merged = new Uint8Array(pending.length + bytes.length)
			merged.set(pending, 0)
			merged.set(bytes, pending.length)
		}
		// 从尾部找不完整的多字节序列
		let end = merged.length
		for (let i = merged.length - 1, n = 0; i >= 0 && n < 4; i--, n++) {
			const b = merged[i]
			if ((b & 0xC0) !== 0x80) {
				const need = b < 0x80 ? 1 : (b & 0xE0) === 0xC0 ? 2 : (b & 0xF0) === 0xE0 ? 3 : (b & 0xF8) === 0xF0 ? 4 : 1
				if (merged.length - i < need) {
					end = i
				} else {
					end = merged.length
					break
				}
				break
			}
		}
		pending = end < merged.length ? merged.slice(end) : null
		return decodeUtf8(merged.slice(0, end))
	}
}

// ===== SSE 分帧 =====
// 返回一个 push(text, onData) 的解析器；onData(payloadString) 收到每个 data: 行
export const createSseParser = () => {
	let buf = ''
	return (text, onData) => {
		if (text === '') return
		buf += text
		for (;;) {
			let sep = buf.indexOf('\n\n')
			let len = 2
			const crlf = buf.indexOf('\r\n\r\n')
			if (sep < 0 || (crlf >= 0 && crlf < sep)) {
				sep = crlf
				len = 4
			}
			if (sep < 0) break
			const frame = buf.slice(0, sep)
			buf = buf.slice(sep + len)
			const lines = frame.split('\n')
			for (let i = 0; i < lines.length; i++) {
				const line = lines[i].replace(/\r$/, '')
				if (line.startsWith('data:')) {
					const payload = line.substring(5).trim()
					if (payload !== '') onData(payload)
				}
			}
		}
	}
}

// ===== delta 聚合 =====
// content 累加；tool_calls 按 index 聚合 id/name，arguments 分片拼接
export const createDeltaAggregator = () => {
	let content = ''
	const calls = []
	return {
		add(delta) {
			if (delta == null) return
			if (typeof delta.content === 'string' && delta.content !== '') content += delta.content
			if (Array.isArray(delta.tool_calls)) {
				for (let i = 0; i < delta.tool_calls.length; i++) {
					const tc = delta.tool_calls[i]
					if (tc == null) continue
					const at = typeof tc.index === 'number' && tc.index >= 0 ? tc.index : calls.length
					if (calls[at] == null) calls[at] = { id: '', type: 'function', function: { name: '', arguments: '' } }
					const slot = calls[at]
					if (tc.id != null && tc.id !== '') slot.id = tc.id
					if (tc.type != null && tc.type !== '') slot.type = tc.type
					if (tc.function != null) {
						if (typeof tc.function.name === 'string' && tc.function.name !== '') slot.function.name += tc.function.name
						if (typeof tc.function.arguments === 'string' && tc.function.arguments !== '') slot.function.arguments += tc.function.arguments
					}
				}
			}
		},
		content() {
			return content
		},
		result() {
			const message = { role: 'assistant', content: content }
			const list = calls.filter((c) => c != null)
			if (list.length > 0) message.tool_calls = list
			return message
		}
	}
}

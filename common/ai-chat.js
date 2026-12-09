// AI 对话框的消息（最近 5 轮持久化：重启 App、重开对话框后仍显示上次的对话）。
// 由 Agent 编排（common/ai-agent.js）负责写入；气泡文本里的 \n 会在 text 组件里换行。
// 消息结构：{ id, role: 'me' | 'ai', text }
// 只保留最近 MAX_MESSAGES 条（5 轮问答 = 10 条），更早的自动丢弃；清空对话时同时清掉存储。
//
// 流式输出：beginAiMessage() 先占位一条空 AI 消息，updateAiMessage(累积文本) 逐块刷新，
// endAiMessage(最终文本) 定稿并落库（空消息会被移除）。
import { ref } from 'vue'
import { KEYS } from './config.js'
import { readJSON, writeJSON, removeKey } from './storage/index.js'

let seq = 0
const nextId = () => 'c' + Date.now() + '-' + (seq++)

const WELCOME = '你好，我是**安月**，你的记账助手 ✦\n- 说一句「午餐 42 元」，我帮你记一笔\n- 收支、账单明细、消费分析，随时问我\n试试下方的快捷问题，或直接输入～'

// 记忆上限：5 轮问答（每轮含用户提问 + AI 回答，共 10 条）
const MAX_MESSAGES = 10

// 从本地恢复上次的对话；没有记录时返回空数组（由下方回退到欢迎语）
const loadHistory = () => {
	try {
		const saved = readJSON(KEYS.AI_CHAT_HISTORY, null)
		if (saved == null || !Array.isArray(saved.messages)) return []
		const out = []
		const list = saved.messages
		const start = Math.max(0, list.length - MAX_MESSAGES)
		for (let i = start; i < list.length; i++) {
			const m = list[i]
			if (m == null || (m.role !== 'me' && m.role !== 'ai')) continue
			const text = String(m.text == null ? '' : m.text)
			if (text === '') continue
			out.push({ id: nextId(), role: m.role, text: text })
		}
		return out
	} catch (e) {
		// 本地数据损坏时按空历史处理
		return []
	}
}

const restored = loadHistory()
// 有历史就直接显示历史；没有历史时显示欢迎语（欢迎语不写入历史）
export const chatMessages = ref(restored.length > 0 ? restored : [{ id: nextId(), role: 'ai', text: WELCOME }])

// 把当前消息写入本地（欢迎语跳过，只留最近 5 轮）
const persist = () => {
	try {
		const tail = []
		const rows = chatMessages.value
		for (let i = 0; i < rows.length; i++) {
			const m = rows[i]
			if (m.role === 'ai' && m.text === WELCOME) continue
			// 流式占位的空消息不落库
			if (m.text === '') continue
			tail.push({ role: m.role, text: String(m.text == null ? '' : m.text) })
		}
		if (tail.length === 0) {
			removeKey(KEYS.AI_CHAT_HISTORY)
			return
		}
		const keep = tail.length > MAX_MESSAGES ? tail.slice(tail.length - MAX_MESSAGES) : tail
		writeJSON(KEYS.AI_CHAT_HISTORY, { v: 1, messages: keep })
	} catch (e) {
		// 持久化失败不阻断对话
	}
}

// ===== 流式输出 =====
// 是否正在流式输出（对话框用它隐藏「正在思考…」气泡）
export const chatStreaming = ref(false)

let streamingId = null
let pendingText = null
let flushTimer = 0

const applyStreamText = (text) => {
	if (streamingId == null) return
	const rows = chatMessages.value
	for (let i = rows.length - 1; i >= 0; i--) {
		if (rows[i].id === streamingId) {
			rows[i].text = text
			return
		}
	}
}

export const beginAiMessage = () => {
	if (streamingId != null) return
	const id = nextId()
	chatMessages.value.push({ id: id, role: 'ai', text: '' })
	streamingId = id
	chatStreaming.value = true
}

// 节流刷新：模型每几十毫秒推一段，逐段写会高频触发 Markdown 重解析
export const updateAiMessage = (text) => {
	if (streamingId == null) return
	pendingText = text
	if (flushTimer !== 0) return
	flushTimer = setTimeout(() => {
		flushTimer = 0
		if (pendingText != null) {
			applyStreamText(pendingText)
			pendingText = null
		}
	}, 50)
}

// 结束流式：写入最终文本；空文本的占位消息直接移除，然后落库
export const endAiMessage = (text) => {
	if (flushTimer !== 0) {
		clearTimeout(flushTimer)
		flushTimer = 0
	}
	pendingText = null
	if (streamingId == null) return
	const id = streamingId
	streamingId = null
	chatStreaming.value = false
	const finalText = String(text == null ? '' : text)
	const rows = chatMessages.value
	if (finalText === '') {
		// 移除占位消息（重建数组，避免依赖 splice 的响应式行为）
		const kept = []
		for (let i = 0; i < rows.length; i++) {
			if (rows[i].id !== id) kept.push(rows[i])
		}
		chatMessages.value = kept
	} else {
		for (let i = rows.length - 1; i >= 0; i--) {
			if (rows[i].id === id) {
				rows[i].text = finalText
				break
			}
		}
	}
	persist()
}

export const clearChat = () => {
	// 中断进行中的流式刷新，避免清空后又写回旧文本
	if (flushTimer !== 0) {
		clearTimeout(flushTimer)
		flushTimer = 0
	}
	pendingText = null
	streamingId = null
	chatStreaming.value = false
	chatMessages.value = [{ id: nextId(), role: 'ai', text: WELCOME }]
	removeKey(KEYS.AI_CHAT_HISTORY)
}

export const pushMessage = (role, text) => {
	chatMessages.value.push({ id: nextId(), role: role, text: text })
	persist()
}

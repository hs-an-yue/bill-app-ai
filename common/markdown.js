// 轻量 Markdown 解析器：把 AI 回复解析成可渲染的块/行内片段。
// 只覆盖聊天场景常用语法，不追求完整 CommonMark：
//   # ~ ###### 标题、**粗体**、*斜体*、`行内代码`、~~删除线~~、[链接](url)
//   - / * / + 无序列表、1. 有序列表、> 引用、--- 分隔线、``` 代码块、| 表格 |
// 输出结构（组件 md-view 消费）：
//   [{ type:'h', level, spans }, { type:'p', spans }, { type:'ul', items:[{mark, spans}] },
//    { type:'code', lines:[string] }, { type:'quote', spans }, { type:'hr' },
//    { type:'table', headers:[spans], aligns:[string], rows:[[spans]] }]
// spans: [{ text, style }]，style 为行内样式对象（嵌套 text 使用）。
// 说明：uvue 的 text 子节点不继承父样式，所以每个 span 都带完整基础样式。

const FONT = '13px'
const LINE = '19px'
const COLOR = '#232238'

const baseStyle = (extra) => {
	const st = { fontSize: FONT, lineHeight: LINE, color: COLOR }
	if (extra != null) {
		if (extra.fontSize != null) st.fontSize = extra.fontSize
		if (extra.color != null) st.color = extra.color
		if (extra.fontWeight != null) st.fontWeight = extra.fontWeight
	}
	return st
}

const styledSpan = (text, extra, bold, italic, code, strike, link) => {
	const st = baseStyle(extra)
	if (bold) st.fontWeight = '700'
	if (italic) st.fontStyle = 'italic'
	if (strike) st.textDecoration = 'line-through'
	if (code) {
		st.backgroundColor = '#F1EEFA'
		st.color = '#6D3AF0'
	}
	if (link) st.color = '#6D3AF0'
	return { text: text, style: st }
}

// 行内解析：返回 spans
const parseInline = (text, extra) => {
	const spans = []
	const re = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|~~[^~]+~~|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\))/g
	let last = 0
	let m = re.exec(text)
	while (m != null) {
		if (m.index > last) spans.push(styledSpan(text.substring(last, m.index), extra, false, false, false, false, false))
		const tok = m[0]
		if (tok.startsWith('**')) {
			spans.push(styledSpan(tok.substring(2, tok.length - 2), extra, true, false, false, false, false))
		} else if (tok.startsWith('__')) {
			spans.push(styledSpan(tok.substring(2, tok.length - 2), extra, true, false, false, false, false))
		} else if (tok.startsWith('`')) {
			spans.push(styledSpan(tok.substring(1, tok.length - 1), extra, false, false, true, false, false))
		} else if (tok.startsWith('~~')) {
			spans.push(styledSpan(tok.substring(2, tok.length - 2), extra, false, false, false, true, false))
		} else if (tok.startsWith('[')) {
			const close = tok.indexOf('](')
			const label = tok.substring(1, close)
			spans.push(styledSpan(label, extra, false, false, false, false, true))
		} else if (tok.startsWith('*')) {
			spans.push(styledSpan(tok.substring(1, tok.length - 1), extra, false, true, false, false, false))
		} else {
			spans.push(styledSpan(tok, extra, false, false, false, false, false))
		}
		last = m.index + tok.length
		m = re.exec(text)
	}
	if (last < text.length || spans.length === 0) {
		spans.push(styledSpan(text.substring(last), extra, false, false, false, false, false))
	}
	return spans
}

const HEADING_SIZE = ['17px', '16px', '15px', '14px', '14px', '14px']

// ===== 表格 =====
const splitRow = (line) => {
	let s = line.trim()
	if (s.startsWith('|')) s = s.substring(1)
	if (s.endsWith('|')) s = s.substring(0, s.length - 1)
	return s.split('|')
}

// 分隔行：| --- | :---: | ---: |
const isTableSep = (line) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line)

const parseAligns = (line) => {
	const cells = splitRow(line)
	const out = []
	for (let i = 0; i < cells.length; i++) {
		const c = cells[i].trim()
		const l = c.startsWith(':')
		const r = c.endsWith(':')
		out.push(l && r ? 'center' : (r ? 'right' : 'left'))
	}
	return out
}

// 单元格文本：12px，表格更紧凑
const CELL_EXTRA = { fontSize: '12px', lineHeight: '17px' }
const HEAD_EXTRA = { fontSize: '12px', lineHeight: '17px', fontWeight: '700', color: '#1A1B2E' }

// 文本里是否有会被渲染成表格的 Markdown 表格（判定口径与下面解析表格的分支一致）。
// md-view 之外（如聊天气泡加宽、滚动定位）用它判断一条回复是否含表格
export const hasTable = (src) => {
	const lines = String(src == null ? '' : src).replace(/\r\n/g, '\n').split('\n')
	for (let i = 1; i < lines.length; i++) {
		if (lines[i - 1].trim().indexOf('|') >= 0 && isTableSep(lines[i])) return true
	}
	return false
}

// 文本里是否有图表标记（:::charts YYYY-MM）；与解析分支同一口径
export const hasCharts = (src) => /^:::charts(?:\s+\d{4}-\d{2})?\s*$/m.test(String(src == null ? '' : src))

export const parseMarkdown = (src) => {
	const text = String(src == null ? '' : src).replace(/\r\n/g, '\n')
	const lines = text.split('\n')
	const blocks = []
	let list = null
	let code = null

	const flushList = () => {
		if (list != null && list.items.length > 0) blocks.push(list)
		list = null
	}
	const flushCode = () => {
		if (code != null) {
			blocks.push({ type: 'code', lines: code })
			code = null
		}
	}

	for (let i = 0; i < lines.length; i++) {
		const raw = lines[i]
		const t = raw.trim()

		// 代码块
		if (t.startsWith('```')) {
			if (code == null) {
				flushList()
				code = []
			} else {
				flushCode()
			}
			continue
		}
		if (code != null) {
			code.push(raw)
			continue
		}

		if (t === '') {
			flushList()
			continue
		}

		// 标题
		const h = t.match(/^(#{1,6})\s+(.*)$/)
		if (h != null) {
			flushList()
			const level = h[1].length
			const size = HEADING_SIZE[level - 1]
			blocks.push({ type: 'h', level: level, spans: parseInline(h[2], { fontSize: size, fontWeight: '700', color: '#1A1B2E' }) })
			continue
		}

		// 分隔线
		if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) {
			flushList()
			blocks.push({ type: 'hr' })
			continue
		}

		// 图表标记：AI 汇总类回答末尾单独一行「:::charts 2026-12」。
		// 这里只解析出月份，图表数据由 md-view 里的 bill-charts 直接查仓储（模型不参与算术）
		if (/^:::charts(\s+\d{4}-\d{2})?$/.test(t)) {
			flushList()
			const parts = t.split(/\s+/)
			blocks.push({ type: 'charts', ym: parts.length > 1 ? parts[1] : '' })
			continue
		}

		// 引用
		if (/^>\s?/.test(t)) {
			flushList()
			blocks.push({ type: 'quote', spans: parseInline(t.replace(/^>\s?/, ''), { color: '#6E6B85' }) })
			continue
		}

		// 无序列表
		if (/^[-*+]\s+/.test(t)) {
			if (list == null || list.ordered) {
				flushList()
				list = { type: 'ul', ordered: false, items: [] }
			}
			list.items.push({ mark: '•', spans: parseInline(t.replace(/^[-*+]\s+/, ''), null) })
			continue
		}

		// 有序列表
		const ol = t.match(/^(\d+)\.\s+(.*)$/)
		if (ol != null) {
			if (list == null || !list.ordered) {
				flushList()
				list = { type: 'ul', ordered: true, items: [] }
			}
			list.items.push({ mark: ol[1] + '.', spans: parseInline(ol[2], null) })
			continue
		}

		// Markdown 表格：当前行是表头、下一行是分隔行
		if (t.indexOf('|') >= 0 && i + 1 < lines.length && isTableSep(lines[i + 1])) {
			flushList()
			const headers = splitRow(t)
			const aligns = parseAligns(lines[i + 1])
			const headSpans = []
			for (let c = 0; c < headers.length; c++) {
				headSpans.push(parseInline(headers[c].trim(), HEAD_EXTRA))
			}
			const rows = []
			let j = i + 2
			while (j < lines.length) {
				const rowLine = lines[j].trim()
				if (rowLine === '' || rowLine.indexOf('|') < 0) break
				const cells = splitRow(rowLine)
				const rowSpans = []
				for (let c = 0; c < headers.length; c++) {
					rowSpans.push(parseInline(c < cells.length ? cells[c].trim() : '', CELL_EXTRA))
				}
				rows.push(rowSpans)
				j++
			}
			blocks.push({ type: 'table', headers: headSpans, aligns: aligns, rows: rows })
			i = j - 1
			continue
		}

		// 普通段落
		flushList()
		blocks.push({ type: 'p', spans: parseInline(t, null) })
	}

	flushList()
	flushCode()
	return blocks
}

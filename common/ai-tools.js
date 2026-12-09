// Agent 本地工具集（Function Calling）：工具定义 + 前端执行器。
// 数据来源全部是 common/bills-repo.js 的聚合/查询，不直接碰存储。
// add_bill 分两步：buildDraft 生成待确认草稿（不写库）→ 用户确认后 commitDraft 写入。
// 工具返回一律精简字段与条数，控制 token 与延迟（见 plan §6.4/§6.7）。
import { initRepo, aggregateMonth, aggregateSeries, listRange, upsert } from './bills-repo.js'
import { catsOut, catsIn } from './cats.js'
import { pad2 } from './utils.js'

// 工具是仓储的独立使用方：确保仓储已初始化（幂等），不依赖页面加载顺序
initRepo()

// query_bills 单次返回的明细上限：超出时给时间倒序的最近 N 条，
// 并在结果里带 total / truncated，让模型能如实说明「以上为最近 N 笔，共 M 笔」
export const MAX_ROWS = 50
const nowDate = () => {
	const d = new Date()
	return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate())
}
const nowYm = () => nowDate().substring(0, 7)
const currentYm = () => nowYm()

// OpenAI 兼容的工具声明（随请求 tools 字段下发）
export const TOOL_DEFS = [
	{
		type: 'function',
		function: {
			name: 'get_overview',
			description: '查询某个月的收支汇总：收入、支出、结余、记录笔数。month 省略时为当前月。',
			parameters: {
				type: 'object',
				properties: {
					month: { type: 'string', description: '月份，格式 YYYY-MM，例如 2026-12' }
				}
			}
		}
	},
	{
		type: 'function',
		function: {
			name: 'query_bills',
			description: '按条件查询账单明细，用于"本月收支""这个月都花了什么""最近花了什么""收入有哪些"等需要逐笔查看的问题。返回：income / expense / balance / total 为全部符合条件的记录的收支汇总与总笔数；rows 为逐笔明细，时间倒序，最多 50 条；truncated 为 true 表示明细未全部返回。',
			parameters: {
				type: 'object',
				properties: {
					month: { type: 'string', description: '月份 YYYY-MM，如 2026-12；查某个月的账单直接传它' },
					startDate: { type: 'string', description: '开始日期 YYYY-MM-DD（含），查某段时间时与 endDate 一起传' },
					endDate: { type: 'string', description: '结束日期 YYYY-MM-DD（含）' },
					category: { type: 'string', description: '分类 key，如 canyin' },
					income: { type: 'boolean', description: 'true 只查收入，false 只查支出，省略为全部' },
					keyword: { type: 'string', description: '按分类名或备注模糊匹配' },
					limit: { type: 'number', description: '返回明细条数上限，默认且最大 50' }
				}
			}
		}
	},
	{
		type: 'function',
		function: {
			name: 'get_category_stats',
			description: '查询某月分类占比（支出或收入），用于回答"钱都花哪了"。',
			parameters: {
				type: 'object',
				properties: {
					month: { type: 'string', description: '月份 YYYY-MM，省略为当前月' },
					income: { type: 'boolean', description: 'true 统计收入分类，false/省略统计支出分类' }
				}
			}
		}
	},
	{
		type: 'function',
		function: {
			name: 'get_trend',
			description: '查询以某月为末月的近 N 个月收支趋势，用于回答"最近几个月怎么样"。',
			parameters: {
				type: 'object',
				properties: {
					months: { type: 'number', description: '月数，默认 6，最大 12' },
					endMonth: { type: 'string', description: '末月 YYYY-MM，省略为当前月' }
				}
			}
		}
	},
	{
		type: 'function',
		function: {
			name: 'get_categories',
			description: '获取全部分类字典（key、名称、收支类型），记账前用它确认分类 key。',
			parameters: { type: 'object', properties: {} }
		}
	},
	{
		type: 'function',
		function: {
			name: 'add_bill',
			description: '新增一笔账单。调用后系统会弹出确认框，用户确认后才真正写入。金额缺失时不要调用本工具，先追问。',
			parameters: {
				type: 'object',
				properties: {
					amount: { type: 'number', description: '金额，正数' },
					categoryKey: { type: 'string', description: '分类 key，取自 get_categories' },
					date: { type: 'string', description: '日期 YYYY-MM-DD，省略为今天' },
					note: { type: 'string', description: '备注：从用户原话提炼的简短摘要（≤10 字），完全没提事项时可省略' },
					income: { type: 'boolean', description: 'true 为收入，默认支出' }
				},
				required: ['amount', 'categoryKey']
			}
		}
	}
]

// ===== 工具执行 =====

export const executeTool = (name, args) => {
	const a = args != null && typeof args === 'object' ? args : {}
	if (name === 'get_overview') {
		const month = typeof a.month === 'string' && a.month !== '' ? a.month : currentYm()
		const m = aggregateMonth(month)
		return { month: month, income: round2(m.income), expense: round2(m.expense), balance: round2(m.balance), count: m.count }
	}

	if (name === 'query_bills') {
		// month 优先；没传 month 时用起止日期所在的月份缩小扫描范围（日期本身在下面逐条过滤）
		const month = typeof a.month === 'string' ? a.month.substring(0, 7) : ''
		const startYm = month !== '' ? month : (typeof a.startDate === 'string' ? a.startDate.substring(0, 7) : null)
		const endYm = month !== '' ? month : (typeof a.endDate === 'string' ? a.endDate.substring(0, 7) : null)
		const limit = typeof a.limit === 'number' && a.limit >= 1 ? Math.min(Math.floor(a.limit), MAX_ROWS) : MAX_ROWS
		const rows = listRange(startYm, endYm)
		const out = []
		let total = 0
		let income = 0
		let expense = 0
		for (let i = 0; i < rows.length; i++) {
			const r = rows[i]
			if (typeof a.startDate === 'string' && r.date < a.startDate) continue
			if (typeof a.endDate === 'string' && r.date > a.endDate) continue
			if (typeof a.category === 'string' && a.category !== '' && r.catKey !== a.category) continue
			if (typeof a.income === 'boolean' && r.income !== a.income) continue
			if (typeof a.keyword === 'string' && a.keyword !== '') {
				const kw = a.keyword
				if (r.name.indexOf(kw) < 0 && r.note.indexOf(kw) < 0) continue
			}
			// 总笔数与汇总按全部符合条件的记录算，不受 limit 影响
			total++
			if (r.income) income += r.amt
			else expense += r.amt
			if (out.length < limit) {
				out.push({ date: r.date, time: r.time.substring(11, 16), name: r.name, note: r.note, amt: round2(r.amt), income: r.income })
			}
		}
		return {
			total: total,
			returned: out.length,
			truncated: total > out.length,
			income: round2(income),
			expense: round2(expense),
			balance: round2(income - expense),
			rows: out
		}
	}

	if (name === 'get_category_stats') {
		const month = typeof a.month === 'string' && a.month !== '' ? a.month : currentYm()
		const m = aggregateMonth(month)
		const list = a.income === true ? m.incomeByCat : m.expenseByCat
		return {
			month: month,
			type: a.income === true ? 'income' : 'expense',
			categories: list.map((c) => ({ key: c.key, name: c.name, amt: round2(c.amt), pct: c.pct }))
		}
	}

	if (name === 'get_trend') {
		const months = typeof a.months === 'number' && a.months > 0 ? Math.min(a.months, 12) : 6
		const endMonth = typeof a.endMonth === 'string' && a.endMonth !== '' ? a.endMonth : currentYm()
		const list = aggregateSeries(endMonth, months)
		return {
			months: list.map((m) => ({ month: m.ym, income: round2(m.income), expense: round2(m.expense) }))
		}
	}

	if (name === 'get_categories') {
		const out = []
		for (let i = 0; i < catsOut.length; i++) out.push({ key: catsOut[i].key, name: catsOut[i].name, type: 'expense' })
		for (let i = 0; i < catsIn.length; i++) out.push({ key: catsIn[i].key, name: catsIn[i].name, type: 'income' })
		return { categories: out }
	}

	return { error: 'unknown_tool', name: name }
}

const round2 = (n) => Math.round(Number(n) * 100) / 100

// ===== add_bill：草稿 → 用户确认 → 写入 =====

const findCat = (key) => {
	for (let i = 0; i < catsOut.length; i++) if (catsOut[i].key === key) return { cat: catsOut[i], income: false }
	for (let i = 0; i < catsIn.length; i++) if (catsIn[i].key === key) return { cat: catsIn[i], income: true }
	return null
}

// 校验并生成待确认草稿（不写库）。返回 { ok, draft?, error? }
export const buildDraft = (args, origin) => {
	const a = args != null && typeof args === 'object' ? args : {}
	const amount = Number(a.amount)
	if (!isFinite(amount) || amount <= 0) return { ok: false, error: '金额无效，需要大于 0 的数字' }

	const income = a.income === true
	const fallbackKey = income ? 'qita-in' : 'qita'
	let hit = findCat(typeof a.categoryKey === 'string' ? a.categoryKey : '')
	// 未知分类、或分类与收支方向不匹配：回退到「其他」，并告知模型（由模型转述给用户）
	let adjusted = false
	if (hit == null) adjusted = true
	else if (hit.income !== income) adjusted = true
	if (adjusted) hit = findCat(fallbackKey)
	if (hit == null) return { ok: false, error: '分类字典缺失' }

	const date = typeof a.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.date) ? a.date : nowDate()
	const note = typeof a.note === 'string' ? a.note.substring(0, 30) : ''
	return {
		ok: true,
		draft: {
			amount: Math.round(amount * 100) / 100,
			catKey: hit.cat.key,
			name: hit.cat.name,
			income: income,
			date: date,
			note: note,
			categoryAdjusted: adjusted,
			fallbackKey: fallbackKey,
			origin: typeof origin === 'string' ? origin.substring(0, 120) : ''
		}
	}
}

// 用户确认后写入；返回给模型的工具结果（精简）
export const commitDraft = (draft) => {
	const now = new Date()
	const id = 'b' + Date.now()
	const time = draft.date + ' ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + ':' + pad2(now.getSeconds())
	const parts = draft.date.split('-')
	upsert({
		id: id,
		time: time,
		date: draft.date,
		year: parseInt(parts[0]),
		month: parseInt(parts[1]),
		catKey: draft.catKey,
		name: draft.name,
		note: draft.note,
		amt: draft.amount,
		income: draft.income,
		origin: draft.origin == null ? '' : draft.origin
	})
	return { status: 'done', id: id, amount: draft.amount, category: draft.name, date: draft.date }
}

// 账单仓储（v2）：按月分片存储 + 内存索引 + 聚合查询。
// 这是账单数据唯一的读写入口；页面仍通过 common/bills.js 的兼容层访问，不直接调用本文件。
//
// 存储布局（键均在 common/config.js 的 KEYS 中定义）：
//   bills.index       → ['2025-11', '2025-12']      已存在月份（升序）
//   bills.m.2025-12   → BillRow[]                   当月明细（按 time 倒序）
//   stats.total       → { days, count, income, expense }
//   storage.version   → 2                           存储结构版本
//
// 数据模型 BillRow：{ id, time, date, year, month, catKey, name, note, amt, income, origin }
// origin：AI 记账时用户的原话（手工记账为空），账单详情展示
// 无审计字段（纯本地个人数据，id + time 已满足定位与展示）。
// 旧版单键 bills 只在 v1→v2 迁移时读取，迁移后保留一版做回滚兜底。
import { KEYS } from './config.js'
import { readJSON, writeJSON, removeKey } from './storage/index.js'
import { computeStats } from './stats-cache.js'

const INDEX_KEY = KEYS.BILL_INDEX
const MONTH_PREFIX = KEYS.BILL_MONTH_PREFIX
const VERSION_KEY = KEYS.STORAGE_VERSION
const STATS_KEY = KEYS.STATS_TOTAL
const LEGACY_KEY = KEYS.BILLS
const SCHEMA_VERSION = 2

let ready = false
let monthKeys = []                 // 升序：['2025-11', ...]

// ===== 变更广播：任何写入方（页面兼容层 / AI 工具 / 备份恢复）落库后，
// 订阅方（bills.js）刷新响应式快照，保证首页/账单/报表/导出即时联动 =====
const changeListeners = []
let notifySuspended = 0
export const onRepoChange = (fn) => {
	if (typeof fn === 'function') changeListeners.push(fn)
}
const notifyChange = () => {
	if (notifySuspended > 0) return
	for (let i = 0; i < changeListeners.length; i++) {
		try {
			changeListeners[i]()
		} catch (e) {
			// 单个订阅方异常不影响其他订阅方
		}
	}
}
const monthRows = new Map()        // ym -> BillRow[]（time 倒序）
let allRows = []                   // 全量（time 倒序）
const byId = new Map()

const pad2 = (n) => (n < 10 ? '0' + n : '' + n)
const ymOfDate = (date) => String(date).substring(0, 7)
const sortDesc = (rows) => {
	rows.sort((a, b) => {
		if (a.time === b.time) return 0
		return a.time < b.time ? 1 : -1
	})
}
const monthLabelOf = (ym) => {
	const p = String(ym).split('-')
	return parseInt(p[0]) + '年' + parseInt(p[1]) + '月'
}

// 由内存中的分片重建全量视图与 id 索引（写入后调用；数据量级小，成本可忽略）
const rebuildAll = () => {
	const list = []
	byId.clear()
	for (let i = 0; i < monthKeys.length; i++) {
		const rows = monthRows.get(monthKeys[i]) || []
		for (let j = 0; j < rows.length; j++) {
			list.push(rows[j])
			byId.set(rows[j].id, rows[j])
		}
	}
	sortDesc(list)
	allRows = list
}

// 写入某月分片 + 索引 + 统计缓存
const persistMonth = (ym) => {
	writeJSON(MONTH_PREFIX + ym, monthRows.get(ym) || [])
}
const persistIndex = () => {
	writeJSON(INDEX_KEY, monthKeys)
}
const persistStats = () => {
	writeJSON(STATS_KEY, computeStats(allRows))
}

// ===== v1 → v2 迁移（幂等） =====
// v1 结构：bills 单键 = [{ label, date, sub, rows:[{ id, key, name, sub, amount, amt, income, time }] }]
const migrateFromLegacy = () => {
	const legacy = readJSON(LEGACY_KEY, null)
	const groups = Array.isArray(legacy) ? legacy : []
	const byMonth = new Map()
	let migrated = 0

	for (let i = 0; i < groups.length; i++) {
		const group = groups[i]
		const rows = group != null && Array.isArray(group.rows) ? group.rows : []
		for (let j = 0; j < rows.length; j++) {
			const r = rows[j]
			if (r == null || r.id == null || r.time == null) continue
			const date = String(r.time).substring(0, 10)
			const ym = ymOfDate(date)
			const parts = ym.split('-')
			const row = {
				id: String(r.id),
				time: String(r.time),
				date: date,
				year: parseInt(parts[0]),
				month: parseInt(parts[1]),
				catKey: String(r.key == null ? 'qita' : r.key),
				name: String(r.name == null ? '' : r.name),
				note: String(r.sub == null ? '' : r.sub),
				amt: Number(r.amt) || 0,
				income: r.income === true,
				origin: r.origin == null ? '' : String(r.origin)
			}
			if (!byMonth.has(ym)) byMonth.set(ym, [])
			byMonth.get(ym).push(row)
			migrated++
		}
	}

	const keys = Array.from(byMonth.keys()).sort()
	for (let i = 0; i < keys.length; i++) {
		const list = byMonth.get(keys[i])
		sortDesc(list)
		writeJSON(MONTH_PREFIX + keys[i], list)
	}
	writeJSON(INDEX_KEY, keys)
	writeJSON(VERSION_KEY, SCHEMA_VERSION)
	writeJSON(STATS_KEY, computeStats(
		keys.reduce((acc, k) => acc.concat(byMonth.get(k)), [])
	))
	return { keys: keys, count: migrated }
}

// ===== 初始化：版本检测 → 迁移 → 载入分片与索引 =====
export const initRepo = () => {
	if (ready) return

	const version = readJSON(VERSION_KEY, 0)
	if (Number(version) !== SCHEMA_VERSION) {
		// 首次升级：把旧单键拍平成按月分片；旧键保留一版做回滚
		migrateFromLegacy()
	}

	const savedIndex = readJSON(INDEX_KEY, [])
	monthKeys = Array.isArray(savedIndex)
		? savedIndex.filter((k) => typeof k === 'string' && k !== '').sort()
		: []

	monthRows.clear()
	for (let i = 0; i < monthKeys.length; i++) {
		const ym = monthKeys[i]
		const saved = readJSON(MONTH_PREFIX + ym, [])
		const rows = Array.isArray(saved) ? saved : []
		sortDesc(rows)
		monthRows.set(ym, rows)
	}
	rebuildAll()

	// 统计缓存缺失（或迁移异常）时重建
	if (readJSON(STATS_KEY, null) == null) {
		persistStats()
	}
	ready = true
}

// ===== 查询 =====
export const listAll = () => allRows
export const listMonths = () => monthKeys
export const listByMonth = (ym) => monthRows.get(ym) || []
export const getById = (id) => byId.get(id) || null

// 日期范围查询（导出用）：YYYY-MM，含首尾
export const listRange = (startYm, endYm) => {
	const out = []
	for (let i = 0; i < monthKeys.length; i++) {
		const ym = monthKeys[i]
		if (startYm != null && ym < startYm) continue
		if (endYm != null && ym > endYm) continue
		const rows = monthRows.get(ym) || []
		for (let j = 0; j < rows.length; j++) out.push(rows[j])
	}
	sortDesc(out)
	return out
}

// 分类聚合：按收支类型分别统计，占比以该类型总额为分母
const catAggOf = (rows, income) => {
	const map = new Map()
	let total = 0
	for (let i = 0; i < rows.length; i++) {
		const r = rows[i]
		if ((r.income === true) !== income) continue
		total += r.amt
		if (!map.has(r.catKey)) map.set(r.catKey, { key: r.catKey, name: r.name, amt: 0 })
		map.get(r.catKey).amt += r.amt
	}
	const out = []
	map.forEach((v) => {
		out.push({
			key: v.key,
			name: v.name,
			amt: v.amt,
			pct: total > 0 ? Math.round((v.amt / total) * 1000) / 10 : 0
		})
	})
	out.sort((a, b) => b.amt - a.amt)
	return out
}

// 单月聚合：收支合计 + 支出/收入分类占比（报表页使用）
export const aggregateMonth = (ym) => {
	const rows = monthRows.get(ym) || []
	let income = 0
	let expense = 0
	for (let i = 0; i < rows.length; i++) {
		if (rows[i].income) income += rows[i].amt
		else expense += rows[i].amt
	}
	return {
		income: income,
		expense: expense,
		balance: income - expense,
		count: rows.length,
		expenseByCat: catAggOf(rows, false),
		incomeByCat: catAggOf(rows, true)
	}
}

// 以 endYm 为末月的近 count 个月趋势（缺失月份补 0）。报表页随所选月份联动
export const aggregateSeries = (endYm, count) => {
	const n = count == null || count <= 0 ? 6 : count
	const p = String(endYm).split('-')
	const endYear = parseInt(p[0])
	const endMonth = parseInt(p[1])
	const out = []
	for (let i = n - 1; i >= 0; i--) {
		const d = new Date(endYear, endMonth - 1 - i, 1)
		const ym = d.getFullYear() + '-' + pad2(d.getMonth() + 1)
		const rows = monthRows.get(ym) || []
		let income = 0
		let expense = 0
		for (let j = 0; j < rows.length; j++) {
			if (rows[j].income) income += rows[j].amt
			else expense += rows[j].amt
		}
		out.push({ ym: ym, label: monthLabelOf(ym), income: income, expense: expense })
	}
	return out
}

// 近 n 个自然月趋势（含本月）
export const aggregateRecent = (n) => {
	const now = new Date()
	const ym = now.getFullYear() + '-' + pad2(now.getMonth() + 1)
	return aggregateSeries(ym, n)
}

export const stats = () => computeStats(allRows)

// ===== 写入 =====
// 新增/更新（按 id）。日期变更时先移除旧分片中的同 id 记录，再写入新月份。
export const upsert = (row) => {
	if (row == null || row.id == null || row.date == null) return false

	// 编辑回存（页面不带 origin）时继承原记录的 origin，避免 AI 原话丢失
	const existing = byId.get(row.id)
	if (row.origin == null && existing != null) {
		row.origin = existing.origin == null ? '' : existing.origin
	}
	if (row.origin == null) row.origin = ''

	// 同 id 已存在（编辑换日期）：先从原分片移除
	const old = byId.get(row.id)
	if (old != null && old.date !== row.date) {
		removeFromMonth(old)
	}

	const ym = ymOfDate(row.date)
	let rows = monthRows.get(ym)
	if (rows == null) {
		rows = []
		monthRows.set(ym, rows)
		if (monthKeys.indexOf(ym) < 0) {
			monthKeys.push(ym)
			monthKeys.sort()
			persistIndex()
		}
	}

	// 同 id 同月：先移除旧记录避免重复
	for (let i = 0; i < rows.length; i++) {
		if (rows[i].id === row.id) {
			rows.splice(i, 1)
			break
		}
	}
	rows.push(row)
	sortDesc(rows)
	persistMonth(ym)
	rebuildAll()
	persistStats()
	notifyChange()
	return true
}

const removeFromMonth = (row) => {
	const ym = ymOfDate(row.date)
	const rows = monthRows.get(ym)
	if (rows == null) return
	for (let i = 0; i < rows.length; i++) {
		if (rows[i].id === row.id) {
			rows.splice(i, 1)
			break
		}
	}
	if (rows.length === 0) {
		monthRows.delete(ym)
		const at = monthKeys.indexOf(ym)
		if (at >= 0) monthKeys.splice(at, 1)
		removeKey(MONTH_PREFIX + ym)
		persistIndex()
	} else {
		persistMonth(ym)
	}
}

// 删除（按 id）；删空的月份整月移除
export const remove = (id) => {
	const row = byId.get(id)
	if (row == null) return false
	removeFromMonth(row)
	rebuildAll()
	persistStats()
	notifyChange()
	return true
}

// 清空全部账单（配置页「清空数据」）：移除所有分片与索引，保留 AI 配置等其他键。
// 版本号保持 2，所以重启不会触发旧数据迁移、也不会回退示例数据。
export const clearAll = () => {
	for (let i = 0; i < monthKeys.length; i++) {
		removeKey(MONTH_PREFIX + monthKeys[i])
	}
	monthKeys = []
	monthRows.clear()
	allRows = []
	byId.clear()
	writeJSON(INDEX_KEY, [])
	writeJSON(STATS_KEY, { days: 0, count: 0, income: 0, expense: 0 })
	notifyChange()
	return true
}

// ===== 备份/恢复（P5 使用，先提供数据层能力） =====
export const exportAll = () => {
	return {
		version: SCHEMA_VERSION,
		exportedAt: new Date().toISOString(),
		bills: allRows
	}
}

// mode: 'replace' 覆盖 | 'merge' 按 id 去重合并
export const importAll = (data, mode) => {
	const rows = data != null && Array.isArray(data.bills) ? data.bills : []
	notifySuspended++
	if (mode === 'replace') clearAll()
	let added = 0
	for (let i = 0; i < rows.length; i++) {
		const r = rows[i]
		if (r == null || r.id == null || r.time == null) continue
		if (mode === 'merge' && byId.has(r.id)) continue
		const date = String(r.date != null ? r.date : String(r.time).substring(0, 10))
		const ym = ymOfDate(date)
		const parts = ym.split('-')
		const row = {
			id: String(r.id),
			time: String(r.time),
			date: date,
			year: parseInt(parts[0]),
			month: parseInt(parts[1]),
			catKey: String(r.catKey != null ? r.catKey : (r.key != null ? r.key : 'qita')),
			name: String(r.name == null ? '' : r.name),
			note: String(r.note != null ? r.note : (r.sub == null ? '' : r.sub)),
			amt: Number(r.amt) || 0,
			income: r.income === true,
			origin: r.origin == null ? '' : String(r.origin)
		}
		upsert(row)
		added++
	}
	notifySuspended--
	notifyChange()
	return added
}

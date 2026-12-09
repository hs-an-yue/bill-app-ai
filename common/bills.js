// 账单数据兼容层：页面只依赖本文件，不直接碰仓储/存储。
// 内部已切换到「按月分片 + 内存索引」的 bills-repo（common/bills-repo.js），
// 对页面暴露的接口保持不变：billDays 视图、upsertRow / removeRowById / clearBills、dayLabelOf、billView。
//
// 视图结构（与旧版一致，页面零改动）：
//   billDays = [{ label, date, sub, rows: [{ id, key, name, sub, amount, amt, income, time }] }]
// 旧字段映射：key←catKey，sub←note，amount 为带符号展示文案（由 amt/income 实时计算）。
import { ref, computed } from 'vue'
import { initRepo, listAll, upsert, remove, clearAll, exportAll, importAll, onRepoChange } from './bills-repo.js'
import { readJSON, writeJSON } from './storage/index.js'
import { KEYS } from './config.js'

// 应用启动即初始化：版本检测 / 旧数据迁移 / 载入分片与索引
initRepo()

// 仓储数据的响应式快照：写操作后整体刷新（数据量级小，成本可忽略）
const rows = ref(listAll())
// 数据版本号：给直接调用仓储聚合的页面（报表）提供响应式依赖
export const billRevision = ref(0)
const refresh = () => {
	rows.value = listAll()
	billRevision.value++
}

// 供备份恢复等外部写入后刷新视图（不改变页面接口）
export const refreshBills = () => {
	refresh()
}

// 订阅仓储变更：AI 记账、备份恢复等任何直接写仓储的入口落库后，
// 这里自动刷新快照，首页/账单/报表/导出即时联动（不再依赖页面手动记账触发）
onRepoChange(() => {
	refresh()
})

const WEEK_CN = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
const pad2 = (n) => (n < 10 ? '0' + n : '' + n)

const plainLabelOf = (date) => {
	const p = date.split('-')
	return parseInt(p[1]) + '月' + parseInt(p[2]) + '日'
}
const weekdayOf = (date) => {
	const p = date.split('-')
	return WEEK_CN[new Date(parseInt(p[0]), parseInt(p[1]) - 1, parseInt(p[2])).getDay()]
}
const realDateStr = (offsetDays) => {
	const d = new Date()
	d.setDate(d.getDate() + offsetDays)
	return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate())
}

// 分组 label：相对今天为 今天/昨天，更早用 M月D日
export const dayLabelOf = (date) => {
	if (date === realDateStr(0)) return '今天'
	if (date === realDateStr(-1)) return '昨天'
	return plainLabelOf(date)
}

// 展示金额：出账带「−」、入账带「+」，与旧数据结构一致（U+2212 减号）
const amountOf = (r) => (r.income ? '+ ¥' : '− ¥') + Number(r.amt).toFixed(2)

// 把仓储行（time 倒序）按日期分组为旧版视图结构
const buildDays = (list) => {
	const byDate = new Map()
	for (let i = 0; i < list.length; i++) {
		const r = list[i]
		if (!byDate.has(r.date)) byDate.set(r.date, [])
		byDate.get(r.date).push(r)
	}
	const dates = Array.from(byDate.keys()).sort().reverse()
	const out = []
	for (let i = 0; i < dates.length; i++) {
		const date = dates[i]
		const list = byDate.get(date)
		const label = dayLabelOf(date)
		let expense = 0
		let income = 0
		const rows = []
		for (let j = 0; j < list.length; j++) {
			const r = list[j]
			if (r.income) income += r.amt
			else expense += r.amt
			rows.push({
				id: r.id,
				key: r.catKey,
				name: r.name,
				sub: r.note,
				amount: amountOf(r),
				amt: r.amt,
				income: r.income,
				time: r.time,
				origin: r.origin == null ? '' : r.origin
			})
		}
		let sub = '支出 ¥' + expense.toFixed(2)
		if (income > 0) sub += ' · 收入 ¥' + income.toFixed(2)
		out.push({
			label: label,
			date: label === '今天' || label === '昨天' ? plainLabelOf(date) : weekdayOf(date),
			sub: sub,
			rows: rows
		})
	}
	return out
}

export const billDays = computed(() => buildDays(rows.value))

// 兼容旧调用：仓储写入即持久化，这里保留空实现
export const persistBills = () => {}

// 插入/更新一条记录（页面传入旧字段行 + 日期；编辑换日期时先 removeRowById 再调本方法）
export const upsertRow = (row, date) => {
	const d = String(date || String(row.time).substring(0, 10))
	const parts = d.split('-')
	upsert({
		id: String(row.id),
		time: String(row.time),
		date: d,
		year: parseInt(parts[0]),
		month: parseInt(parts[1]),
		catKey: row.key,
		name: row.name,
		note: row.sub == null ? '' : row.sub,
		amt: Number(row.amt),
		income: row.income === true,
		origin: row.origin == null ? null : String(row.origin)
	})
}

// 按 id 删除记录（仓储会处理空月份移除与持久化）
export const removeRowById = (id) => {
	remove(id)
}

// 清空全部账单（配置页「清空数据」）：AI 配置等其他数据不受影响。
// 清空前自动写一份快照（只保留最近一次），误清后可通过 restoreSnapshot 找回
export const clearBills = () => {
	try {
		writeJSON(KEYS.BACKUP_SNAPSHOT, { at: Date.now(), bills: exportAll().bills })
	} catch (e) {
		// 快照失败不阻断清空
	}
	clearAll()
}

// 是否存在清空前的快照
export const hasSnapshot = () => {
	const s = readJSON(KEYS.BACKUP_SNAPSHOT, null)
	return s != null && Array.isArray(s.bills) && s.bills.length > 0
}

// 恢复清空前快照（覆盖当前数据），返回恢复条数
export const restoreSnapshot = () => {
	const s = readJSON(KEYS.BACKUP_SNAPSHOT, null)
	if (s == null || !Array.isArray(s.bills)) return 0
	return importAll({ bills: s.bills }, 'replace')
}

// 账单 tab 聚焦的年月：记一笔保存后指向新记录所在月，账单页挂载时读取，
// 保证保存完跳过来直接看到新记录；0 表示未设置（账单页用默认值）
export const billView = ref({ year: 0, month: 0 })

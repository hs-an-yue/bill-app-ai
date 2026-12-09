// 全局统计：记账天数（按日期去重）/ 记录笔数 / 累计收入 / 累计支出。
// 纯函数，便于仓储在写入后增量重算，也便于 Node 测试。
// 说明：当前数据量（个人记账 ≤ 数万条）直接全量重算成本可忽略；
// 未来若做懒加载，可改为增量更新 + 持久化缓存（stats.total）。

export const computeStats = (rows) => {
	const seen = {}
	let days = 0
	let count = 0
	let income = 0
	let expense = 0
	const list = Array.isArray(rows) ? rows : []
	for (let i = 0; i < list.length; i++) {
		const r = list[i]
		if (r == null) continue
		count++
		if (r.date != null && !seen[r.date]) {
			seen[r.date] = true
			days++
		}
		if (r.income) income += Number(r.amt) || 0
		else expense += Number(r.amt) || 0
	}
	return { days: days, count: count, income: income, expense: expense }
}

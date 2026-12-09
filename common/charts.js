// 环形扇区工具（纯函数，便于 Node 测试）：
// - segmentsOf：分类占比 → 扇区（前 N 类 + 其他合并）
// - conicGradientOf：扇区 → CSS conic-gradient 背景（小程序端 WebView 渲染用，无需 canvas）
export const PALETTE = ['#6D3AF0', '#F472B6', '#38D9A9', '#FF9F43', '#8B5CF6', '#A0A3B1']

export const segmentsOf = (list, maxSegs) => {
	const max = maxSegs == null || maxSegs <= 0 ? 5 : maxSegs
	const out = []
	let rest = 0
	let restPct = 0
	const rows = Array.isArray(list) ? list : []
	for (let i = 0; i < rows.length; i++) {
		const c = rows[i]
		if (c == null) continue
		if (i < max) {
			out.push({
				key: String(c.key == null ? '' : c.key),
				name: String(c.name == null ? '' : c.name),
				amt: Number(c.amt) || 0,
				pct: Number(c.pct) || 0,
				color: PALETTE[i % PALETTE.length]
			})
		} else {
			rest += Number(c.amt) || 0
			restPct += Number(c.pct) || 0
		}
	}
	if (rest > 0) {
		out.push({ key: 'rest', name: '其他', amt: rest, pct: Math.round(restPct * 10) / 10, color: PALETTE[5] })
	}
	return out
}

// 扇区 → conic-gradient 背景值（从 12 点方向顺时针，与 canvas 的 -90° 起点一致）。
// 空数据返回空串，调用方回落到底环纯色。
export const conicGradientOf = (segments) => {
	const list = Array.isArray(segments) ? segments : []
	let total = 0
	for (let i = 0; i < list.length; i++) total += Number(list[i].amt) || 0
	if (total <= 0) return ''
	const parts = []
	let acc = 0
	for (let i = 0; i < list.length; i++) {
		const amt = Number(list[i].amt) || 0
		if (amt <= 0) continue
		const start = (acc / total) * 360
		acc += amt
		const end = (acc / total) * 360
		parts.push(String(list[i].color) + ' ' + start.toFixed(2) + 'deg ' + end.toFixed(2) + 'deg')
	}
	if (parts.length === 0) return ''
	return 'conic-gradient(' + parts.join(', ') + ')'
}

// 分类字典：全应用唯一一份。
// 记一笔页（分类网格）、账单页（行图标）都从这取，
// 保证分类名 / 图标 / 底色三处一致，改一处全端生效。
// 图标为预生成 PNG（tools/gen-cat-icons.ps1）：线性风格源自 Tabler Icons（MIT，96px/3x 渲染），
// 红包、其他为同风格手绘；emoji 在安卓上渲染风格不统一，已弃用。
// 底色为中等饱和的淡色：记一笔页的分类圆是 56px 大色块，饱和度再低就会和渐变背景糊在一起。
// key 全局唯一：入账的「其他」用 qita-in，避免与出账的「其他」qita 冲突（账单列表要按 key 反查图标）。
// 接口就绪后：分类增删由服务端下发，本地仍按 key 从这份表兜底图标和底色。
export const catsOut = [
	{ key: 'canyin', icon: '/static/cats/canyin.png', name: '餐饮', tint: '#FFF2DE' },
	{ key: 'jiaotong', icon: '/static/cats/jiaotong.png', name: '交通', tint: '#E1F8EC' },
	{ key: 'gouwu', icon: '/static/cats/gouwu.png', name: '购物', tint: '#E7F0FF' },
	{ key: 'shengxian', icon: '/static/cats/shengxian.png', name: '生鲜', tint: '#FFF2DE' },
	{ key: 'yule', icon: '/static/cats/yule.png', name: '娱乐', tint: '#F1E9FF' },
	{ key: 'jiudian', icon: '/static/cats/jiudian.png', name: '酒店', tint: '#E7F0FF' },
	{ key: 'fangzu', icon: '/static/cats/fangzu.png', name: '房租', tint: '#F1E9FF' },
	{ key: 'jiekuan', icon: '/static/cats/jiekuan.png', name: '借款', tint: '#FFE4E2' },
	{ key: 'dianzi', icon: '/static/cats/dianzi.png', name: '垫资', tint: '#E7F0FF' },
	{ key: 'yiliao', icon: '/static/cats/yiliao.png', name: '医疗', tint: '#E1F8EC' },
	{ key: 'xuexi', icon: '/static/cats/xuexi.png', name: '学习', tint: '#E7F0FF' },
	{ key: 'renqing', icon: '/static/cats/renqing.png', name: '人情', tint: '#F1E9FF' },
	{ key: 'qita', icon: '/static/cats/qita.png', name: '其他', tint: '#EFF0F6' }
]

export const catsIn = [
	{ key: 'gongzi', icon: '/static/cats/gongzi.png', name: '工资', tint: '#E7F0FF' },
	{ key: 'jianzhi', icon: '/static/cats/jianzhi.png', name: '兼职', tint: '#FFF2DE' },
	{ key: 'licai', icon: '/static/cats/licai.png', name: '理财', tint: '#E1F8EC' },
	{ key: 'baoxiao', icon: '/static/cats/baoxiao.png', name: '报销', tint: '#F1E9FF' },
	{ key: 'hongbao', icon: '/static/cats/hongbao.png', name: '红包', tint: '#FFE4E2' },
	{ key: 'chuzu', icon: '/static/cats/chuzu.png', name: '出租', tint: '#FFF2DE' },
	{ key: 'huankuan', icon: '/static/cats/huankuan.png', name: '还款', tint: '#E1F8EC' },
	{ key: 'qita-in', icon: '/static/cats/qita.png', name: '其他', tint: '#E1F8EC' }
]

// key 反查表：账单列表的行上只挂分类 key，图标 / 底色 / 名称按 key 从这取
export const catByKey = {}
const allCats = catsOut.concat(catsIn)
for (let i = 0; i < allCats.length; i++) {
	catByKey[allCats[i].key] = allCats[i]
}

// 公共工具：补零 / toast / 金额格式化。全项目的重复工具函数收敛到这里。

// 两位补零
export const pad2 = (n) => (n < 10 ? '0' + n : '' + n)

// 统一 toast（无图标、短提示）
export const toast = (msg) => uni.showToast({ title: msg, icon: 'none' })

// 金额千分位 + 两位小数（正数；负号由调用方决定加不加）
export const formatMoney = (n) => {
	const parts = Math.abs(n).toFixed(2).split('.')
	let int = parts[0]
	let out = ''
	let i = int.length
	while (i > 3) {
		out = ',' + int.substring(i - 3, i) + out
		i = i - 3
	}
	return int.substring(0, i) + out + '.' + parts[1]
}

// 完整日期时间：yyyy-MM-dd HH:mm:ss（账单 time 字段格式，四端一致）
export const formatDateTime = (d) => {
	return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds())
}

// 当天日期：yyyy-MM-dd
export const todayStr = () => {
	const d = new Date()
	return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate())
}

// 微信小程序端底部安全区高度（px，无 Home 指示条的机型为 0）：
// 样式里的 --uni-safe-area-inset-bottom 在小程序端不可靠——编译产物只给 page 注入 top/left/right
// 三个变量，bottom 依赖运行时往节点补注（依赖 safeArea 字段与初始化时序），取不到时
// calc 整条失效、padding/height 归零，底部内容贴死屏幕。小程序端需要底部安全区的地方
// 用它按机型内联计算；其他平台不编译本函数，仍走样式里的 var()
// #ifdef MP-WEIXIN
export const safeAreaBottomPx = () => {
	try {
		const info = uni.getWindowInfo()
		return info != null && info.safeAreaInsets != null && info.safeAreaInsets.bottom > 0 ? info.safeAreaInsets.bottom : 0
	} catch (e) {
		return 0
	}
}
// #endif

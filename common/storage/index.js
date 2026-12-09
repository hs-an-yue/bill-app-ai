// 本地存储适配层：账单域唯一允许直接调用 uni storage 的地方。
// 只做 JSON 序列化/反序列化与异常兜底，不承载业务语义。
// 注意：AI 模型配置（ai-config.js）与悬浮球位置仍是各自的存储键，不经过本层。

export const readJSON = (key, fallback) => {
	try {
		const raw = uni.getStorageSync(key)
		if (typeof raw === 'string' && raw !== '') {
			return JSON.parse(raw)
		}
		// 兼容部分平台直接返回对象/数组的实现
		if (raw != null && typeof raw === 'object') {
			return raw
		}
		return fallback
	} catch (e) {
		// 数据损坏时回退默认值，由调用方决定是否重建
		return fallback
	}
}

export const writeJSON = (key, value) => {
	try {
		uni.setStorageSync(key, JSON.stringify(value))
		return true
	} catch (e) {
		return false
	}
}

export const removeKey = (key) => {
	try {
		uni.removeStorageSync(key)
	} catch (e) {
		// 忽略：键不存在或平台不支持删除
	}
}

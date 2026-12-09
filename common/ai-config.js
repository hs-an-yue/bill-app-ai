// AI 模型管理中心（后端未就绪的本地过渡层）：服务商预设、模型管理（最多 2 个）、AI 模式开关。
// 模型分主模型 / 备用模型两种角色：主模型必选，是 AI 功能的生效模型；
// 备用模型可选，主模型故障时通过 failoverToBackup 自动切换接管。
// 「配置」页模式卡与本页（pages/ai-model）共用这一份状态。
// 接口就绪后：providers 改为后台下发；增删改/故障上报换成接口调用；
// API Key 仍建议只存本机（安全考虑，后端可换成换取 token 的方案）。
import { ref, computed } from 'vue'

// 服务商预设：仅支持 DeepSeek / 智谱两家。
// 接口地址为该厂商 OpenAI 兼容入口的默认值，添加模型时可改；
// 模型名称按服务商提供固定选项，由表单下拉选择（选中服务商后自动带入第一个模型）。
export const providers = [
	{ key: 'deepseek', name: 'DeepSeek', baseURL: 'https://api.deepseek.com', models: ['deepseek-flash', 'deepseek-v4-pro'] },
	{ key: 'zhipu', name: '智谱 GLM', baseURL: 'https://open.bigmodel.cn/api/paas/v4', models: ['glm-5.4', 'glm-5.3-flash'] }
]

export const providerByKey = (key) => {
	for (let i = 0; i < providers.length; i++) {
		if (providers[i].key === key) return providers[i]
	}
	return providers[0]
}

// 服务商字头像配色（列表/详情/表单共用）
export const providerTint = (key) => (key === 'zhipu' ? '#F1E9FF' : '#E7F0FF')
export const providerColor = (key) => (key === 'zhipu' ? '#8B5CF6' : '#5B8DEF')

// ===== 本地持久化（storage 键：aiModels / appMode） =====
const KEY_MODELS = 'aiModels'
const KEY_MODE = 'appMode'
const MAX_MODELS = 2 // 最多两个：一个主模型 + 一个备用模型

export const aiModels = ref([])
// AI 模式开关：0 标准模式 / 1 AI模式
export const appMode = ref(0)

// 旧版默认模型键已废弃（角色并入模型记录），加载时顺手清掉
try {
	uni.removeStorageSync('aiDefaultModel')
} catch (e) {}

try {
	const saved = uni.getStorageSync(KEY_MODELS)
	if (typeof saved === 'string' && saved !== '') {
		const list = JSON.parse(saved)
		if (Array.isArray(list)) {
			// 兼容旧数据：只保留有 id/model 的记录，最多 2 条；
			// 无角色字段的按顺序补 primary / backup，并保证主模型唯一
			const clean = []
			for (let i = 0; i < list.length && clean.length < MAX_MODELS; i++) {
				const m = list[i]
				if (m != null && m.id != null && m.model != null) clean.push(m)
			}
			let primaryAssigned = false
			for (let i = 0; i < clean.length; i++) {
				const m = clean[i]
				if (m.role !== 'backup' && !primaryAssigned) {
					m.role = 'primary'
					primaryAssigned = true
				} else {
					m.role = 'backup'
				}
			}
			aiModels.value = clean
		}
	}
	const savedMode = uni.getStorageSync(KEY_MODE)
	appMode.value = savedMode === '1' ? 1 : 0
} catch (e) {
	// 本地数据损坏时回退默认值
}

const persist = () => {
	try {
		uni.setStorageSync(KEY_MODELS, JSON.stringify(aiModels.value))
		uni.setStorageSync(KEY_MODE, String(appMode.value))
	} catch (e) {
		// 存储失败不阻断 UI
	}
}

// ===== 角色视图 =====
export const primaryModel = computed(() => {
	const rows = aiModels.value
	for (let i = 0; i < rows.length; i++) {
		if (rows[i].role === 'primary') return rows[i]
	}
	return null
})

export const backupModel = computed(() => {
	const rows = aiModels.value
	for (let i = 0; i < rows.length; i++) {
		if (rows[i].role === 'backup') return rows[i]
	}
	return null
})

// 主模型是否已配置——AI 模式开启的前置条件
export const hasPrimaryModel = computed(() => primaryModel.value != null)

// 当前生效模型（AI 功能实际调用的模型）：主模型优先
export const activeModel = computed(() => primaryModel.value)

// ===== 模型管理：添加 / 更新 / 删除 / 角色切换 / 故障切换 =====

// 添加一条模型（进入前应已通过「测试连接」）。
// role 省略时自动判定：还没有主模型 → 补位主模型并自动开启 AI 模式；否则作为备用模型。
// 已有 2 个模型时返回 false（调用方 UI 层本就不应出现入口）。
export const addModel = (item, role) => {
	if (aiModels.value.length >= MAX_MODELS) return false
	const record = Object.assign({ role: 'backup' }, item)
	const hasPrimary = primaryModel.value != null
	record.role = hasPrimary ? (role === 'primary' ? 'primary' : 'backup') : 'primary'
	aiModels.value.push(record)
	if (record.role === 'primary') appMode.value = 1
	persist()
	return true
}

// 更新一条模型（编辑保存；role 不在可改范围，角色走 setAsPrimary / removeModel）
export const updateModel = (id, patch) => {
	const rows = aiModels.value
	for (let i = 0; i < rows.length; i++) {
		if (rows[i].id === id) {
			rows[i] = Object.assign({}, rows[i], patch)
			persist()
			return true
		}
	}
	return false
}

// 删除一条模型；删掉主模型且备用存在时，备用自动升级为主模型（保证主模型始终在位）
export const removeModel = (id) => {
	const rows = aiModels.value
	for (let i = 0; i < rows.length; i++) {
		if (rows[i].id === id) {
			const wasPrimary = rows[i].role === 'primary'
			rows.splice(i, 1)
			if (wasPrimary && primaryModel.value == null && aiModels.value.length > 0) {
				aiModels.value[0].role = 'primary'
			}
			persist()
			return true
		}
	}
	return false
}

// 把某条模型设为主模型：原主模型退位为备用（两模型互换角色）
export const setAsPrimary = (id) => {
	const rows = aiModels.value
	let target = null
	for (let i = 0; i < rows.length; i++) {
		if (rows[i].id === id) {
			target = rows[i]
			break
		}
	}
	if (target == null || target.role === 'primary') return false
	for (let i = 0; i < rows.length; i++) {
		rows[i].role = rows[i].id === id ? 'primary' : 'backup'
	}
	persist()
	return true
}

// 主模型故障自动切换：主备互换角色并持久化，返回新的主模型（无备用时返回 null）。
// 真实调用层在主模型请求失败（网络错误/超时/5xx/限流）时调这里，随后用返回的模型重试
export const failoverToBackup = (reason) => {
	const from = primaryModel.value
	const to = backupModel.value
	if (from == null || to == null) return null
	from.role = 'backup'
	to.role = 'primary'
	persist()
	return to
}

// 直接切模式（开启 AI 前调用方需先过 hasPrimaryModel 校验）
export const switchMode = (v) => {
	appMode.value = v
	persist()
}

// 全局配置：版本号与本地存储键（纯前端，无后端地址）。
// 发版只改 VERSION（about/tab-config 均引用此处）。
// 本地存储键集中在此，禁止在业务代码里写键名字面量。

// 应用版本号（与 manifest.json 的 versionName 保持一致，发版两处一起改）
export const VERSION = '1.0.0'

// 本地存储键
export const KEYS = {
	// 账单：按月分片（v2）。BILLS 为旧版单键，仅用于迁移读取，迁移后保留一版做回滚
	BILLS: 'bills',
	BILL_INDEX: 'bills.index',
	BILL_MONTH_PREFIX: 'bills.m.',
	STORAGE_VERSION: 'storage.version',
	STATS_TOTAL: 'stats.total',
	BACKUP_SNAPSHOT: 'backup.snapshot',
	APP_MODE: 'appMode',
	AI_MODELS: 'aiModels',
	// AI 对话最近 5 轮历史（重启/重开对话框后仍显示，清空对话时删除）
	AI_CHAT_HISTORY: 'aiChatHistory',
	AI_FLOAT_LEFT: 'aiFloatLeft',
	AI_FLOAT_TOP: 'aiFloatTop',
	AI_FLOAT_EAR_SIDE: 'aiFloatEarSide'
}

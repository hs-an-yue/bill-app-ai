// 备份与恢复：账单数据导出为 JSON 文件 / 从 JSON 文件恢复。
// 备份内容只含账单明细（AI 模型配置含 API Key，出于安全不写入备份文件）。
// 交付通道（与 xlsx 导出同一套思路）：
//   App-Android / App-iOS：写沙箱文件 → 系统分享
//   微信小程序：写文件 → wx.shareFileMessage 发送到聊天（用户可保存）
//   App-鸿蒙：暂不支持（提示），后续验证系统分享能力后补
//   恢复：uni.chooseFile 选择 JSON → readFile → 校验 → 仓储 importAll
import { exportAll, importAll } from './bills-repo.js'
import { pad2 } from './utils.js'

const fileStamp = () => {
	const d = new Date()
	return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '_' + pad2(d.getHours()) + pad2(d.getMinutes())
}

// 备份数据结构
export const buildBackup = () => {
	return {
		app: '记账',
		schema: 2,
		exportedAt: new Date().toISOString(),
		bills: exportAll().bills
	}
}

// 校验备份文件内容；返回 { ok, data?, count?, error? }
export const parseBackup = (text) => {
	let data = null
	try {
		data = typeof text === 'string' ? JSON.parse(text) : text
	} catch (e) {
		return { ok: false, error: '文件不是有效的 JSON' }
	}
	if (data == null || !Array.isArray(data.bills)) {
		return { ok: false, error: '不是记账备份文件' }
	}
	let valid = 0
	for (let i = 0; i < data.bills.length; i++) {
		const r = data.bills[i]
		if (r != null && r.id != null && r.time != null) valid++
	}
	if (data.bills.length > 0 && valid === 0) {
		return { ok: false, error: '备份内容无效' }
	}
	return { ok: true, data: data, count: valid }
}

// 导出备份：onDone(ok, msg)
export const exportBackup = (onDone) => {
	const content = JSON.stringify(buildBackup())
	const name = '记账备份_' + fileStamp() + '.json'

	// #ifdef APP-ANDROID || APP-IOS
	const filePath = uni.env.USER_DATA_PATH + '/' + name
	uni.getFileSystemManager().writeFile({
		filePath: filePath,
		data: content,
		// 编码只能用 utf-8（uni-app x 的 WriteFileOptions 只接受 ascii / base64 / utf-8）；
		// 写成 'utf8' 会写入失败——之前备份报「文件写入失败」就是这个原因
		encoding: 'utf-8',
		success: () => {
			uni.shareWithSystem({
				type: 'file',
				filePaths: [filePath],
				success: () => onDone(true),
				fail: () => onDone(false, '已生成 ' + name + '，但分享未完成')
			})
		},
		fail: (e) => onDone(false, '文件写入失败' + (e != null && e.errMsg != null && e.errMsg !== '' ? '：' + e.errMsg : ''))
	})
	// #endif

	// #ifdef MP-WEIXIN
	const mpPath = uni.env.USER_DATA_PATH + '/' + name
	uni.getFileSystemManager().writeFile({
		filePath: mpPath,
		data: content,
		encoding: 'utf-8',
		success: () => {
			if (typeof wx !== 'undefined' && typeof wx.shareFileMessage === 'function') {
				wx.shareFileMessage({
					filePath: mpPath,
					fileName: name,
					success: () => onDone(true),
					fail: () => onDone(false, '分享未完成')
				})
			} else {
				onDone(false, '当前微信版本不支持分享文件')
			}
		},
		fail: (e) => onDone(false, '文件写入失败' + (e != null && e.errMsg != null && e.errMsg !== '' ? '：' + e.errMsg : ''))
	})
	// #endif

	// #ifdef APP-HARMONY
	onDone(false, '鸿蒙端暂不支持备份导出，敬请期待')
	// #endif

	// #ifdef WEB
	const blob = new Blob([content], { type: 'application/json;charset=utf-8' })
	const url = URL.createObjectURL(blob)
	const link = document.createElement('a')
	link.href = url
	link.download = name
	link.click()
	URL.revokeObjectURL(url)
	onDone(true)
	// #endif
}

// 选择备份文件并恢复：mode: 'replace' 覆盖 | 'merge' 合并（按 id 去重）
// onDone(ok, msg)
export const pickAndRestore = (mode, onDone) => {
	uni.chooseFile({
		count: 1,
		type: 'all',
		success: (res) => {
			const files = res != null && Array.isArray(res.tempFiles) ? res.tempFiles : []
			let path = files.length > 0 && files[0] != null && files[0].path != null ? files[0].path : ''
			if (path === '' && res != null && Array.isArray(res.tempFilePaths) && res.tempFilePaths.length > 0) {
				path = res.tempFilePaths[0]
			}
			if (path === '') {
				onDone(false, '未获取到文件')
				return
			}
			uni.getFileSystemManager().readFile({
				filePath: path,
				encoding: 'utf-8',
				success: (r) => {
					const parsed = parseBackup(r.data)
					if (!parsed.ok) {
						onDone(false, parsed.error)
						return
					}
					const added = importAll(parsed.data, mode)
					if (mode === 'replace') {
						onDone(true, '已恢复 ' + added + ' 条记录')
					} else {
						onDone(true, '已合并 ' + added + ' 条记录（重复自动跳过）')
					}
				},
				fail: () => onDone(false, '文件读取失败')
			})
		},
		fail: () => onDone(false, '已取消选择')
	})
}

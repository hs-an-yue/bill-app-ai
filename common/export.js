// 数据导出：账单记录 → Excel（.xlsx）。导出页（pages/export）按月/年筛好行后调这里。
// 四端交付通道（条件编译）：
// - App-Android / App-IOS：写文件到应用沙箱（USER_DATA_PATH，base64）后 uni.shareWithSystem 调系统分享
// - MP-WEIXIN：写文件后 uni.openDocument 预览（微信右上角可转发/保存）
// - APP-HARMONY：暂不支持，提示敬请期待
// - WEB：Blob + 浏览器下载
// .xlsx 是真正的 OpenXML（ZIP 容器 + SpreadsheetML）。项目不引第三方压缩库，
// 这里内置极简 ZIP 写入器（STORE 不压缩 + CRC32，纯 JS）：账单量级（几千行）体积与速度都没问题。
// rows 为拍平后的记录数组（每条至少含 time/name/sub/amt/income），每笔一行明细：
// 时间、收入/支出、分类、备注、收入(元)、支出(元)——收入支出分列，表格里直接对列求和。
// 范围内存在 AI 记账的记录（origin 非空）时，末尾追加「AI原话」列（手工记账为空单元格）。
// 时间列与 AI原话 列宽 23（customWidth），其余列走 Excel 默认宽度。
import { pad2 } from './utils.js'

// XML 转义：防备注里的 <>&'" 破坏 sheet 结构
const escXmlCell = (v) => {
	return String(v == null ? '' : v)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;')
}

// ===== 极简 ZIP（STORE）+ UTF-8 + CRC32 + base64，纯 JS，无第三方依赖 =====

const utf8Encode = (str) => {
	const out = []
	for (let i = 0; i < str.length; i++) {
		let code = str.charCodeAt(i)
		if (code >= 0xD800 && code <= 0xDBFF && i + 1 < str.length) {
			const lo = str.charCodeAt(i + 1)
			if (lo >= 0xDC00 && lo <= 0xDFFF) {
				code = 0x10000 + ((code - 0xD800) << 10) + (lo - 0xDC00)
				i++
			}
		}
		if (code < 0x80) out.push(code)
		else if (code < 0x800) out.push(0xC0 | (code >> 6), 0x80 | (code & 63))
		else if (code < 0x10000) out.push(0xE0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63))
		else out.push(0xF0 | (code >> 18), 0x80 | ((code >> 12) & 63), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63))
	}
	return new Uint8Array(out)
}

const CRC_TABLE = (() => {
	const t = new Uint32Array(256)
	for (let n = 0; n < 256; n++) {
		let c = n
		for (let k = 0; k < 8; k++) {
			c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1)
		}
		t[n] = c >>> 0
	}
	return t
})()

const crc32 = (bytes) => {
	let c = 0xFFFFFFFF
	for (let i = 0; i < bytes.length; i++) {
		c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8)
	}
	return (c ^ 0xFFFFFFFF) >>> 0
}

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const bytesToBase64 = (bytes) => {
	let out = ''
	for (let i = 0; i < bytes.length; i += 3) {
		const b1 = bytes[i]
		const has2 = i + 1 < bytes.length
		const has3 = i + 2 < bytes.length
		out += B64_CHARS[b1 >> 2]
		out += B64_CHARS[((b1 & 3) << 4) | (has2 ? bytes[i + 1] >> 4 : 0)]
		out += has2 ? B64_CHARS[((bytes[i + 1] & 15) << 2) | (has3 ? bytes[i + 2] >> 6 : 0)] : '='
		out += has3 ? B64_CHARS[bytes[i + 2] & 63] : '='
	}
	return out
}

// files: [{ name, data }]，data 为 UTF-8 字符串；返回 ZIP 的字节数组（STORE 不压缩）
const buildZip = (files) => {
	const nameBytes = files.map((f) => utf8Encode(f.name))
	const dataBytes = files.map((f) => utf8Encode(f.data))
	const chunks = []
	const central = []
	let offset = 0
	const d = new Date()
	const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2)
	const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()

	for (let i = 0; i < files.length; i++) {
		const nb = nameBytes[i]
		const db = dataBytes[i]
		const crc = crc32(db)
		const head = new Uint8Array(30 + nb.length)
		const hv = new DataView(head.buffer)
		hv.setUint32(0, 0x04034b50, true)
		hv.setUint16(4, 20, true)
		hv.setUint16(6, 0, true)
		hv.setUint16(8, 0, true)
		hv.setUint16(10, dosTime, true)
		hv.setUint16(12, dosDate, true)
		hv.setUint32(14, crc, true)
		hv.setUint32(18, db.length, true)
		hv.setUint32(22, db.length, true)
		hv.setUint16(26, nb.length, true)
		hv.setUint16(28, 0, true)
		head.set(nb, 30)
		chunks.push(head, db)

		const cd = new Uint8Array(46 + nb.length)
		const cv = new DataView(cd.buffer)
		cv.setUint32(0, 0x02014b50, true)
		cv.setUint16(4, 20, true)
		cv.setUint16(6, 20, true)
		cv.setUint16(12, dosTime, true)
		cv.setUint16(14, dosDate, true)
		cv.setUint32(16, crc, true)
		cv.setUint32(20, db.length, true)
		cv.setUint32(24, db.length, true)
		cv.setUint16(28, nb.length, true)
		cv.setUint32(42, offset, true)
		cd.set(nb, 46)
		central.push(cd)

		offset += head.length + db.length
	}

	let cdSize = 0
	for (let i = 0; i < central.length; i++) cdSize += central[i].length
	const end = new Uint8Array(22)
	const ev = new DataView(end.buffer)
	ev.setUint32(0, 0x06054b50, true)
	ev.setUint16(8, files.length, true)
	ev.setUint16(10, files.length, true)
	ev.setUint32(12, cdSize, true)
	ev.setUint32(16, offset, true)

	const all = chunks.concat(central, [end])
	let total = 0
	for (let i = 0; i < all.length; i++) total += all[i].length
	const out = new Uint8Array(total)
	let at = 0
	for (let i = 0; i < all.length; i++) {
		out.set(all[i], at)
		at += all[i].length
	}
	return out
}

// ===== SpreadsheetML（xlsx 的 worksheet 部分用 inlineStr，免去 sharedStrings） =====

const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'

const buildXlsx = (rows) => {
	// 范围内有 AI 记账的记录（origin 非空）才追加「AI原话」列，纯手工账本保持 6 列不变
	const hasOrigin = rows.some((r) => r != null && typeof r.origin === 'string' && r.origin !== '')
	const head = hasOrigin
		? ['时间', '类型', '分类', '备注', '收入(元)', '支出(元)', 'AI原话']
		: ['时间', '类型', '分类', '备注', '收入(元)', '支出(元)']
	const rowCells = (r) => {
		const cells = [
			r.time,
			r.income ? '收入' : '支出',
			r.name,
			r.sub,
			r.income ? r.amt : '',
			r.income ? '' : r.amt
		]
		if (hasOrigin) cells.push(typeof r.origin === 'string' ? r.origin : '')
		return cells
	}
	const rowXml = (cells) => {
		let x = '<row>'
		for (let i = 0; i < cells.length; i++) {
			x += '<c t="inlineStr"><is><t>' + escXmlCell(cells[i]) + '</t></is></c>'
		}
		return x + '</row>'
	}
	// 数据范围 + 视图声明：部分预览器/Excel 变体缺少这两项会显示异常
	const lastCol = hasOrigin ? 'G' : 'F'
	const lastRow = rows.length + 1
	let sheet = XML_HEAD
		+ '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
		+ '<dimension ref="A1:' + lastCol + lastRow + '"/>'
		+ '<sheetViews><sheetView workbookViewId="0"/></sheetViews>'
		+ '<cols>'
		+ '<col min="1" max="1" width="23" customWidth="1"/>'
		+ (hasOrigin ? '<col min="7" max="7" width="23" customWidth="1"/>' : '')
		+ '</cols><sheetData>'
	sheet += rowXml(head)
	for (let i = 0; i < rows.length; i++) {
		sheet += rowXml(rowCells(rows[i]))
	}
	sheet += '</sheetData></worksheet>'

	const files = [
		{
			name: '[Content_Types].xml',
			data: XML_HEAD
				+ '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
				+ '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
				+ '<Default Extension="xml" ContentType="application/xml"/>'
				+ '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
				+ '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
				+ '</Types>'
		},
		{
			name: '_rels/.rels',
			data: XML_HEAD
				+ '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
				+ '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
				+ '</Relationships>'
		},
		{
			name: 'xl/workbook.xml',
			data: XML_HEAD
				+ '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
				+ '<sheets><sheet name="账单" sheetId="1" r:id="rId1"/></sheets>'
				+ '</workbook>'
		},
		{
			name: 'xl/_rels/workbook.xml.rels',
			data: XML_HEAD
				+ '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
				+ '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
				+ '</Relationships>'
		},
		{
			name: 'xl/worksheets/sheet1.xml',
			data: sheet
		}
	]
	return buildZip(files)
}

const fileStamp = () => {
	const d = new Date()
	return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '_' + pad2(d.getHours()) + pad2(d.getMinutes())
}

// App 端：写沙箱文件（二进制走 base64）+ 系统分享
// #ifdef APP-ANDROID || APP-IOS
const deliverApp = (name, base64, onDone) => {
	const filePath = uni.env.USER_DATA_PATH + '/' + name
	uni.getFileSystemManager().writeFile({
		filePath: filePath,
		data: base64,
		encoding: 'base64',
		success: () => {
			uni.shareWithSystem({
				type: 'file',
				filePaths: [filePath],
				fail: () => onDone(false, '已生成 ' + name + '，但分享未完成')
			})
		},
		fail: () => onDone(false, '文件写入失败')
	})
}
// #endif

// 小程序端：写文件后发送到聊天（用户可保存 / 转发 / 在电脑上用 Excel 打开）。
// 不用 openDocument：微信内置预览器会「直接在线显示」表格，且对极简 OpenXML 兼容性不稳；
// 聊天文件才是「导出」的正确交付方式（与备份一致）。低版本微信不支持发送文件时回退预览。
// #ifdef MP-WEIXIN
const deliverMp = (name, base64, onDone) => {
	const filePath = uni.env.USER_DATA_PATH + '/' + name
	uni.getFileSystemManager().writeFile({
		filePath: filePath,
		data: base64,
		encoding: 'base64',
		success: () => {
			if (typeof wx !== 'undefined' && typeof wx.shareFileMessage === 'function') {
				wx.shareFileMessage({
					filePath: filePath,
					fileName: name,
					success: () => onDone(true),
					fail: () => onDone(false, '已生成 ' + name + '，但分享未完成')
				})
				return
			}
			uni.openDocument({
				filePath: filePath,
				fileType: 'xlsx',
				showMenu: true,
				fail: () => onDone(false, '文件已生成，但预览失败')
			})
		},
		fail: (e) => onDone(false, '文件写入失败' + (e != null && e.errMsg != null && e.errMsg !== '' ? '：' + e.errMsg : ''))
	})
}
// #endif

// 统一交付入口
const deliver = (rows, suffix, onDone) => {
	const name = '账单导出_' + suffix + '_' + fileStamp() + '.xlsx'
	const bytes = buildXlsx(rows)
	const base64 = bytesToBase64(bytes)

	// #ifdef APP-ANDROID || APP-IOS
	deliverApp(name, base64, onDone)
	// #endif

	// #ifdef MP-WEIXIN
	deliverMp(name, base64, onDone)
	// #endif

	// #ifdef APP-HARMONY
	onDone(false, '鸿蒙端暂不支持导出，敬请期待')
	// #endif

	// #ifdef WEB
	const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
	const url = URL.createObjectURL(blob)
	const link = document.createElement('a')
	link.href = url
	link.download = name
	link.click()
	URL.revokeObjectURL(url)
	onDone(true)
	// #endif
}

// suffix：文件名里的范围尾（如 202511 / 2025），调用方按月/年导出传
export const shareExcel = (rows, suffix, onDone) => {
	deliver(rows, suffix, onDone)
}

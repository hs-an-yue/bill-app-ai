<div align="center">
	<img src="assets/logo.png" width="360" alt="记账">
</div>

<div align="center">

## 记账 · YaYa 账

![后端](https://img.shields.io/badge/%E5%90%8E%E7%AB%AF-%E6%97%A0%C2%B7%E7%BA%AF%E5%89%8D%E7%AB%AF%20App-FF8C00)
![uni-app x](https://img.shields.io/badge/uni--app%20x-Vue3-8B5CF6)
![蒸汽模式](https://img.shields.io/badge/%E8%92%B8%E6%B1%BD%E6%A8%A1%E5%BC%8F-bytecode-7B5CF5)
![平台](https://img.shields.io/badge/%E5%B9%B3%E5%8F%B0-Android%20%C2%B7%20iOS%20%C2%B7%20%E5%BE%AE%E4%BF%A1%E5%B0%8F%E7%A8%8B%E5%BA%8F%20%C2%B7%20%E9%B8%BF%E8%92%99-2E6BEC)
![版本](https://img.shields.io/badge/%E7%89%88%E6%9C%AC-1.0.0-2BC48A)

</div>

## 介绍

**个人记账 App**：记一笔、看账单、月度报表、导出与备份，并内置一个能自然语言记账、查账的 AI 助手。

纯前端、无后端：不需要注册账号，账单只保存在你自己的手机上，保证你的个人交易信息安全。

## 功能

| 模块 | 说明 |
|---|---|
| 欢迎页 | 品牌开屏，倒计时自动进首页，可跳过 |
| 记一笔 | 出账 / 入账、金额、分类、备注、日期；点 AI 悬浮球直接进入 |
| 账单 | 按月查看、按天分组、当月收支小结；详情可编辑、删除 |
| 报表 | 月度收支与结余、分类占比、近 6 个月趋势，随月份联动 |
| AI 对话 | 一句话记账（确认后写入）、查账与收支分析；汇总回答附分类环形图 |
| AI 模型 | 主模型 + 备用模型，仅 DeepSeek / 智谱，测试连接通过才能保存，故障自动切换 |
| 数据导出 | 按月 / 按年导出 Excel（.xlsx） |
| 备份恢复 | JSON 备份、从文件恢复（合并 / 覆盖）、清空前自动快照 |

## 技术栈

| 层次 | 选型 |
|---|---|
| 框架 | uni-app x（Vue3 语法 + 蒸汽模式 / bytecode 渲染），一套代码跑 Android / iOS / 微信小程序 / 鸿蒙 |
| 界面 | 原生 view / text 自绘，无 UI 库；图标、渐变背景、趋势线由 `tools/` 下 PowerShell 脚本预生成 PNG |
| 数据 | 纯前端本地存储：账单按月分片（`bills.m.YYYY-MM`）+ 月份索引 + 启动时构建内存索引与聚合，无后端、无数据库 |
| AI | OpenAI 兼容协议直连厂商（DeepSeek / 智谱）；Function Calling 本地工具（汇总 / 明细 / 分类统计 / 趋势 / 记账），提示词版本化管理，主备模型自动切换与熔断 |
| 导出 | 手写 OpenXML + 内置 ZIP（STORE + CRC32）生成 xlsx，无第三方库 |
| 渲染 | 自研轻量 Markdown 解析器 + md-view 组件（不依赖 rich-text）；环形图按平台分实现——小程序用 CSS conic-gradient，App / 鸿蒙用 canvas 2d |
| 依赖 | 零第三方依赖：不用 npm、不用 UI 库，无统计埋点 |

## 运行

项目基于 HBuilderX 开发，无 npm 依赖，用 HBuilderX 打开项目即可运行。

| 工具 | 用途 |
|---|---|
| HBuilderX 5.38+ | 开发与编译（产物最低运行时 5.31） |
| Android 手机（开启 USB 调试）或模拟器 | 主要调试目标 |
| 微信开发者工具（开启服务端口） | 运行小程序 |
| DevEco Studio | 需要跑鸿蒙时再装 |

**Android**：手机 USB 连接并开启 USB 调试 → HBuilderX「运行 → 运行到手机或模拟器」→ 选择设备。首次运行会自动安装标准基座（未用原生插件）；保存即热刷新，改 `pages.json` / `manifest.json` 需重新运行。

**微信小程序**：微信开发者工具「设置 → 安全设置」开启服务端口 → HBuilderX「运行 → 运行到小程序模拟器 → 微信开发者工具」。开发工具内已关闭域名校验；真机 / 体验版需在微信公众平台配置 request 合法域名（DeepSeek、智谱两家）。

**iOS / 鸿蒙**：iOS 需 Mac + Xcode + 开发者账号；鸿蒙需 DevEco Studio 与鸿蒙基座，导出与备份暂不支持（会提示「敬请期待」）。

## 打包

纯前端应用，打包后不需要任何服务器，安装到手机即可离线使用（账单只存在手机本地）。

| 平台 | 方式 | 产物 | 装到手机 |
|---|---|---|---|
| Android | 云打包 | APK | 传到手机直接安装（或 `adb install`） |
| iOS | 云打包（需 Apple 证书） | IPA | 设备 UDID 加入描述文件后安装；或走 TestFlight |
| 鸿蒙 | 本地打包（需 DevEco Studio） | .app / .hap | 官方不支持侧载，自用走调试签名安装 |

**Android**：「发行 → App-Android/iOS-云打包」→ 勾选 Android(apk) → 填包名与证书（测试可用云证书，发布用自有 keystore）→ 打包，云端完成后控制台给出下载地址。首次安装需允许「安装未知来源应用」；覆盖升级要保持包名与证书一致。

**iOS**：「发行 → App-Android/iOS-云打包」→ 勾选 iOS，填 Bundle ID 并勾「支持 iPhone」→ 填 Apple 私钥证书（.p12）、密码与描述文件（Profile）。云打包不需要 Mac；描述文件里要包含目标设备的 UDID 才能装到那台手机上，可用 Apple Configurator 或第三方工具安装 IPA。

**鸿蒙**：安装 DevEco Studio 并在 HBuilderX「工具 → 设置 → 运行配置」里指定其路径 → 在 AGC 创建应用、申请证书并配置到 manifest 的 app-harmony → 「发行 → App-Harmony-本地打包」，产物在 `unpackage/dist/build/app-harmony`。鸿蒙和 iOS 一样不支持侧载：自用或内测把手机 UDID 录入证书后，开启开发者模式连接电脑，用「运行 → 运行到鸿蒙」直接安装；对外分发走 AGC 应用测试或应用市场。

## 预览

<table align="center" width="100%">
	<tr>
		<td width="25%"><img src="assets/bill-01.jpg" width="100%" alt="欢迎页"></td>
		<td width="25%"><img src="assets/bill-02.jpg" width="100%" alt="首页"></td>
		<td width="25%"><img src="assets/bill-03.jpg" width="100%" alt="记一笔"></td>
		<td width="25%"><img src="assets/bill-04.jpg" width="100%" alt="账单"></td>
	</tr>
	<tr>
		<td width="25%"><img src="assets/bill-05.jpg" width="100%" alt="报表"></td>
		<td width="25%"><img src="assets/bill-06.jpg" width="100%" alt="配置"></td>
		<td width="25%"><img src="assets/bill-07.jpg" width="100%" alt="数据导出"></td>
		<td width="25%"><img src="assets/bill-08.jpg" width="100%" alt="AI 对话"></td>
	</tr>
</table>
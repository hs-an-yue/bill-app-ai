// 账单详情弹层的显隐状态（模块级共享）。
// 弹层是账单页组件里的 v-if 浮层、不是独立页面：系统返回键/手势返回默认会退出应用
// （首页在栈底没有上一页），所以壳页面 pages/index/index 的 onBackPress 读这个标记——
// 弹层开着时先关它并 return true 吃掉这次返回，关掉后才走默认行为。
import { ref } from 'vue'

export const billSheetVisible = ref(false)

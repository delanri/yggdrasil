/**
 * 世界树 Yggdrasil · 全局色板（白底蓝晒剪影版）
 * 全站除各世界主人自定颜色外，严格只从此文件取色。色值来自设计书「视觉系统 · 色板」。
 */
export const PALETTE = {
  // 冷灰白观测底纸空间
  paper: '#F2F5F9', // 空间背景 · 冷灰白底纸（暂定）
  paperVignette: '#E4ECF5', // 边缘极淡冷灰暗角（暂定）

  // 蓝晒数据剪影树
  treeDeep: '#1E3A5F', // 实心剪影 · 根部深蓝（暂定）
  treeTop: '#2B4C7E', // 实心剪影 · 树冠深蓝（暂定）
  codeFlow: '#A2D2FF', // 剪影内部流动代码 · Delanri 代表色（已定）

  // 空枝与蓝图
  emptyBranch: '#6AA9E9', // 空枝细虚线与乱码（暂定）
  emptyBranchLight: '#A2D2FF', // 空枝乱码浅色（暂定）
  blueprint: '#6AA9E9', // 外围圆弧刻度、标尺、十字准星、卢恩符文（暂定）

  // 底部冷白薄雾
  fog: '#F2F5F9', // 半透明使用（暂定）

  // 唯一暗色特效（开场黑屏除外）
  glitchBlack: '#0A0A0F',

  // 已确认的各世界主人代表色（仅用于占位核心）
  worlds: {
    delanri: '#A2D2FF',
    corvyn: '#0E1722',
    corvynAccent: '#D2C8B9',
    auren: '#F9F399',
    neutral: '#D2D8E0'
  }
}

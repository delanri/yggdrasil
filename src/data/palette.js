/**
 * 世界树 Yggdrasil · 全局色板
 * 全站除各世界主人自定颜色外，严格只从此文件取色。
 */
export const PALETTE = {
  // 时空背景
  spaceFogHorizon: '#A2D2FF', // Delanri 代表色：远处雾光主调
  spaceMid: '#3A5A8C', // 中空静谧蓝（暂定）
  spaceZenith: '#1B2B48', // 高空与边缘深静谧蓝（暂定）

  // 灰白三渲二雕塑世界树
  treeHighlight: '#F1F3F6', // 雕塑受光面：冷调石膏白（暂定）
  treeMid: '#D2D8E0', // 雕塑中间调：Delanri 另一只眼的灰白（暂定）
  treeShadow: '#8899B2', // 雕塑冷灰暗部：染环境蓝的阴影（暂定）
  treeOutline: '#3A5070', // 偏冷蓝灰的极细结构描边（暂定）

  // 蓝图线框与代码脉络
  blueprintLine: '#A2D2FF', // 外层贴合雕塑的建模蓝线（暂定）
  blueprintBright: '#E3F2FF', // 空枝线框与远处刻度提亮色，避免与雾撞色（暂定）
  codeVein: '#5B9BD5', // 代码脉络深调（暂定）
  codeVeinBright: '#CFE7FF', // 代码脉络亮调（暂定）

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

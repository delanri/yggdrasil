import { PALETTE } from './palette.js'

/**
 * 世界清单数据（阶段 1：位置与占位数据）
 * anchor：挂在剪影树平面上的位置。u 从左到右 0→1，v 从下到上 0→1（按剪影遮罩图算），
 * z 是离树平面的前后距离。换剪影图后只需微调这里。
 * 所有未定面向访客的文案严格留作 TODO_TEXT。
 */
export const WORLDS = [
  {
    id: 'delanri',
    nameZh: 'Delanri',
    nameEn: 'CORE',
    rune: 'ᚦ',
    owner: 'Delanri',
    status: 'PLACEHOLDER',
    anchor: { u: 0.57, v: 0.31, z: 0.4 },
    color: PALETTE.worlds.delanri,
    subtitle: 'TODO_TEXT'
  },
  {
    id: 'corvyn',
    nameZh: '鸦巢',
    nameEn: 'THE ROOST',
    rune: 'ᚺ',
    owner: 'Corvyn',
    status: 'PLACEHOLDER',
    anchor: { u: 0.54, v: 0.93, z: 0.4 },
    color: PALETTE.worlds.corvyn,
    accent: PALETTE.worlds.corvynAccent,
    subtitle: 'TODO_TEXT'
  },
  {
    id: 'auren',
    nameZh: 'Auren',
    nameEn: 'NIDHOGG',
    rune: 'ᛟ',
    owner: 'Auren',
    status: 'PLACEHOLDER',
    anchor: { u: 0.39, v: 0.07, z: 1.2 },
    color: PALETTE.worlds.auren,
    subtitle: 'TODO_TEXT'
  },
  {
    id: 'reso',
    nameZh: 'Reso',
    nameEn: 'BIFROST',
    rune: 'ᚱ',
    owner: 'Delanri',
    status: 'PLACEHOLDER',
    anchor: { u: 0.8, v: 0.63, z: 0.4 },
    color: PALETTE.worlds.neutral,
    subtitle: 'TODO_TEXT'
  },
  {
    id: 'mira',
    nameZh: 'Mira',
    nameEn: 'MIRA',
    rune: 'ᛗ',
    owner: 'Delanri',
    status: 'TBD',
    anchor: { u: 0.19, v: 0.67, z: 0.4 },
    color: PALETTE.worlds.neutral,
    subtitle: 'TODO_TEXT'
  },
  {
    id: 'memory-shop',
    nameZh: '回忆杂货铺',
    nameEn: 'ARCHIVE',
    rune: 'ᛉ',
    owner: 'Delanri',
    status: 'TBD',
    anchor: { u: 0.78, v: 0.82, z: 0.4 },
    color: PALETTE.worlds.neutral,
    subtitle: 'TODO_TEXT'
  }
]

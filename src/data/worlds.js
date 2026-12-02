import { PALETTE } from './palette.js'

/**
 * 世界清单数据（阶段 1：位置、机位与占位数据）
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
    position: [0.05, 2.2, 0.95],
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
    position: [0.25, 9.6, 0.25],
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
    position: [-1.45, -2.55, 1.85],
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
    position: [3.2, 1.35, 1.15],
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
    position: [-3.4, 4.4, 0.55],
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
    position: [3.65, 5.1, -0.65],
    color: PALETTE.worlds.neutral,
    subtitle: 'TODO_TEXT'
  }
]

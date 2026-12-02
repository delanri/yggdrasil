import * as THREE from 'three'
import { PALETTE } from '../../data/palette.js'

const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺ'

/**
 * 外围蓝图刻度层：圆弧轨道、刻度环、地平标尺、十字准星、卢恩符文（只当纹样）。
 * 立在树后面一点的深度上，画一次即可。
 */
export function createBlueprintLayer(tree, cfg) {
  const SIZE = 26 // 世界单位
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 2048
  const PX = canvas.width / SIZE
  const ctx = canvas.getContext('2d')
  const center = tree.toWorld(0.56, 0.52, -1.6)
  const C = canvas.width / 2
  const toC = (x, y) => [C + x * PX, C - y * PX] // 相对圆心的世界坐标 → 画布像素

  ctx.strokeStyle = PALETTE.blueprint
  ctx.fillStyle = PALETTE.blueprint
  ctx.lineWidth = 1.5

  // 三道圆弧轨道（中间一道虚线）
  ;[4.4, 5.8, 7.2].forEach((r, i) => {
    ctx.globalAlpha = 0.5 - i * 0.08
    ctx.setLineDash(i === 1 ? [6, 10] : [])
    ctx.beginPath()
    ctx.arc(C, C, r * PX, 0, Math.PI * 2)
    ctx.stroke()
  })
  ctx.setLineDash([])

  // 外环刻度
  ctx.globalAlpha = 0.5
  for (let a = 0; a < 120; a++) {
    const t = (a / 120) * Math.PI * 2
    const r0 = 7.2
    const r1 = a % 10 ? 7.35 : 7.6
    const [x0, y0] = toC(Math.cos(t) * r0, Math.sin(t) * r0)
    const [x1, y1] = toC(Math.cos(t) * r1, Math.sin(t) * r1)
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(x1, y1)
    ctx.stroke()
  }

  // 地平标尺：贴着树根底部
  const groundY = tree.bottomY + 0.25 - center.y
  ctx.globalAlpha = 0.55
  ctx.beginPath()
  ctx.moveTo(...toC(-11, groundY))
  ctx.lineTo(...toC(11, groundY))
  ctx.stroke()
  for (let i = 0; i <= 44; i++) {
    const x = -11 + i * 0.5
    const len = i % 5 ? 0.12 : 0.3
    ctx.beginPath()
    ctx.moveTo(...toC(x, groundY))
    ctx.lineTo(...toC(x, groundY - len))
    ctx.stroke()
  }

  // 十字准星
  ctx.globalAlpha = 0.6
  ;[[-9.6, 4.2], [9.4, 4.6], [-10, -2.8], [10.2, -2.2]].forEach(([x, y]) => {
    const [px, py] = toC(x, y)
    ctx.beginPath()
    ctx.moveTo(px - 10, py)
    ctx.lineTo(px + 10, py)
    ctx.moveTo(px, py - 10)
    ctx.lineTo(px, py + 10)
    ctx.stroke()
  })

  // 外环顶部一圈卢恩符文
  ctx.globalAlpha = 0.7
  ctx.font = '30px "Noto Serif SC", serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  RUNES.split('').forEach((ch, i) => {
    const t = Math.PI / 2 + (i - 4) * 0.16
    const [x, y] = toC(Math.cos(t) * 8.0, Math.sin(t) * 8.0)
    ctx.fillText(ch, x, y)
  })
  ctx.globalAlpha = 1

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  const geometry = new THREE.PlaneGeometry(SIZE, SIZE)
  const material = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: cfg.opacity,
    depthWrite: false
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.copy(center)
  mesh.renderOrder = 2

  return {
    mesh,
    setOpacity(v) {
      material.opacity = v
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      tex.dispose()
    }
  }
}

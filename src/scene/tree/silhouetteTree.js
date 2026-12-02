import * as THREE from 'three'
import { PALETTE } from '../../data/palette.js'
import { CODE_LINES } from './codeSource.js'
import { createSilhouetteMaterial } from '../materials/silhouetteMaterial.js'

export const TREE_MASK_URL = '/textures/tree_silhouette.png'

// 代码行在世界坐标里的行高（对齐图 A 清晰终端源码尺度）
const CODE_LINE_HEIGHT = 0.145
const CODE_CANVAS_W = 1024
const CODE_CANVAS_H = 2048
const CODE_PX_LINE = 34

function createCodeTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = CODE_CANVAS_W
  canvas.height = CODE_CANVAS_H
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping

  const draw = () => {
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.textBaseline = 'top'
    const rows = Math.floor(canvas.height / CODE_PX_LINE)
    for (let r = 0; r < rows; r++) {
      const y = r * CODE_PX_LINE + 4
      const lineNo = String((r % 99) + 1).padStart(2, '0')
      ctx.font = '18px "JetBrains Mono", monospace'
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)'
      ctx.fillText(lineNo, 14, y + 3)

      ctx.font = '23px "JetBrains Mono", monospace'
      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)'
      ctx.fillText(CODE_LINES[r % CODE_LINES.length], 58, y)
    }
    tex.needsUpdate = true
  }

  draw()
  // 字体加载完再画一次，避免先用了后备字体
  document.fonts?.ready.then(draw)
  return tex
}

/**
 * 2.5D 剪影树平面：形状完全由遮罩图决定
 */
export function createSilhouetteTree(maskTex, cfg) {
  const aspect = maskTex.image.width / maskTex.image.height
  const height = cfg.height
  const width = height * aspect
  const centerY = cfg.centerY ?? 0

  maskTex.colorSpace = THREE.NoColorSpace
  const codeTex = createCodeTexture()
  const material = createSilhouetteMaterial({ maskTex, codeTex, palette: PALETTE, cfg })

  const pxPerUnit = CODE_PX_LINE / CODE_LINE_HEIGHT
  material.uniforms.uCodeRepeat.value.set(
    (width * pxPerUnit) / CODE_CANVAS_W,
    (height * pxPerUnit) / CODE_CANVAS_H
  )

  const geometry = new THREE.PlaneGeometry(width, height)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(0, centerY, 0)
  mesh.renderOrder = 10

  // 把遮罩图上的 (u, v) 换算成世界坐标
  function toWorld(u, v, z = 0) {
    return new THREE.Vector3((u - 0.5) * width, centerY + (v - 0.5) * height, z)
  }

  return {
    mesh,
    width,
    height,
    centerY,
    bottomY: centerY - height / 2,
    toWorld,
    uniforms: material.uniforms,
    dispose() {
      geometry.dispose()
      material.dispose()
      codeTex.dispose()
      maskTex.dispose()
    }
  }
}

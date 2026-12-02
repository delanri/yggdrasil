import * as THREE from 'three'
import { PALETTE } from '../../data/palette.js'
import { CODE_LINES } from './codeSource.js'
import { createSilhouetteMaterial } from '../materials/silhouetteMaterial.js'

export const TREE_MASK_URL = '/textures/tree_silhouette_hd.png'

const CODE_LINE_HEIGHT = 0.075
const CODE_CANVAS_W = 1024
const CODE_CANVAS_H = 2048
const CODE_PX_LINE = 34

function pseudoRand(seed) {
  const h = Math.sin(seed * 127.1 + 311.7) * 43758.5453123
  return h - Math.floor(h)
}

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
      ctx.font = '23px "JetBrains Mono", monospace'
      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)'
      ctx.fillText(CODE_LINES[r % CODE_LINES.length], 24, y)
    }
    tex.needsUpdate = true
  }

  draw()
  document.fonts?.ready.then(draw)
  return tex
}

/**
 * 2.5D 剪影树平面（支持手画极细光栅扫描切口 scanCuts）
 */
export function createSilhouetteTree(maskTex, cfg) {
  const aspect = maskTex.image.width / maskTex.image.height
  const height = cfg.height
  const width = height * aspect
  const centerY = cfg.centerY ?? 0

  maskTex.colorSpace = THREE.NoColorSpace
  const codeTex = createCodeTexture()

  // 手画光栅扫描切口贴图（R = 外伸深蓝细条，G = 向内白缝）
  const cutCanvas = document.createElement('canvas')
  cutCanvas.width = 1024
  cutCanvas.height = 1024
  const cutCtx = cutCanvas.getContext('2d')
  const cutTex = new THREE.CanvasTexture(cutCanvas)
  cutTex.colorSpace = THREE.NoColorSpace
  cutTex.minFilter = THREE.LinearFilter
  cutTex.magFilter = THREE.LinearFilter

  const scanCuts = Array.isArray(cfg.scanCuts)
    ? cfg.scanCuts.map((c) => ({ ...c }))
    : []
  let activeCut = null

  function redrawScanCuts() {
    cutCtx.clearRect(0, 0, cutCanvas.width, cutCanvas.height)
    const W = cutCanvas.width
    const H = cutCanvas.height

    scanCuts.forEach((cut, ci) => {
      const xStart = Math.min(cut.u0, cut.u1) * W
      const xEnd = Math.max(cut.u0, cut.u1) * W
      const spanX = Math.max(xEnd - xStart, 4)
      const cy = (1 - cut.v0) * H

      // 纯白水平实心长方形条（直接切出干净的水平白条）
      if (cut.type === 'whiteBar') {
        const barPx = Math.max(1, cut.barPx ?? 6)
        cutCtx.fillStyle = 'rgb(0, 255, 0)'
        cutCtx.fillRect(xStart, Math.round(cy - barPx * 0.5), spanX, barPx)
        return
      }

      const midCy = (1 - (cut.v0 + cut.v1) * 0.5) * H
      const halfH = Math.max(8, (cut.height ?? 0.045) * H * 0.5)
      const anchorLeft = cut.u0 <= cut.u1

      // R 通道 = 往外拉细条；G 通道 = 往里切白缝
      cutCtx.fillStyle = cut.type === 'in' ? 'rgb(0, 255, 0)' : 'rgb(255, 0, 0)'

      // 极细 2px 条纹，隔 3px 留缝，上下两端自然收尖
      const pitch = 5
      const barH = 2
      const yMin = Math.max(0, Math.floor((midCy - halfH) / pitch) * pitch)
      const yMax = Math.min(H - barH, Math.ceil((midCy + halfH) / pitch) * pitch)

      let rowIdx = 0
      for (let y = yMin; y <= yMax; y += pitch) {
        rowIdx++
        const normD = Math.min(1, Math.abs(y - midCy) / halfH)
        const r1 = pseudoRand(ci * 97 + rowIdx * 13.7)
        if (r1 < 0.14) continue // 偶尔空一行，更有真实光栅信号感
        const taper = 1.0 - Math.pow(normD, 1.7) * 0.62
        const r2 = pseudoRand(ci * 53 + rowIdx * 29.3)
        const len = spanX * taper * (0.55 + 0.45 * r2)
        const x = anchorLeft ? xStart : xEnd - len
        cutCtx.fillRect(x, y, len, barH)
      }
    })

    cutTex.needsUpdate = true
  }

  redrawScanCuts()

  function beginScanCut(type, u, v, sizeVal = 0.045) {
    activeCut = {
      type,
      u0: Number(u.toFixed(4)),
      v0: Number(v.toFixed(4)),
      u1: Number(u.toFixed(4)),
      v1: Number(v.toFixed(4)),
      ...(type === 'whiteBar'
        ? { barPx: Math.max(1, Math.round(sizeVal)) }
        : { height: Number(sizeVal.toFixed(4)) })
    }
    scanCuts.push(activeCut)
    redrawScanCuts()
  }

  function moveScanCut(u, v) {
    if (!activeCut) return
    activeCut.u1 = Number(u.toFixed(4))
    activeCut.v1 = Number(v.toFixed(4))
    redrawScanCuts()
  }

  function endScanCut() {
    if (!activeCut) return
    if (Math.abs(activeCut.u1 - activeCut.u0) < 0.008) {
      // 点击没拖动时给一个短默认宽度
      activeCut.u1 = Number(Math.min(1, activeCut.u0 + 0.05).toFixed(4))
    }
    activeCut = null
    redrawScanCuts()
  }

  function undoScanCut() {
    if (scanCuts.length === 0) return false
    scanCuts.pop()
    redrawScanCuts()
    return true
  }

  function clearScanCuts() {
    scanCuts.length = 0
    redrawScanCuts()
  }

  function getScanCuts() {
    return scanCuts.map((c) => ({ ...c }))
  }

  const material = createSilhouetteMaterial({ maskTex, codeTex, cutTex, palette: PALETTE, cfg })

  const pxPerUnit = CODE_PX_LINE / CODE_LINE_HEIGHT
  material.uniforms.uCodeRepeat.value.set(
    (width * pxPerUnit) / CODE_CANVAS_W,
    (height * pxPerUnit) / CODE_CANVAS_H
  )

  const geometry = new THREE.PlaneGeometry(width, height)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(0, centerY, 0)
  mesh.renderOrder = 10

  function toWorld(u, v, z = 0) {
    return new THREE.Vector3((u - 0.5) * width, centerY + (v - 0.5) * height, z)
  }

  return {
    mesh,
    hitMesh: mesh,
    width,
    height,
    centerY,
    bottomY: centerY - height / 2,
    toWorld,
    uniforms: material.uniforms,
    beginScanCut,
    moveScanCut,
    endScanCut,
    undoScanCut,
    clearScanCuts,
    getScanCuts,
    dispose() {
      geometry.dispose()
      material.dispose()
      codeTex.dispose()
      cutTex.dispose()
      maskTex.dispose()
    }
  }
}

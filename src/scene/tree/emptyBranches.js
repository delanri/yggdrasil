import * as THREE from 'three'
import { PALETTE } from '../../data/palette.js'

export const EMPTY_BRANCH_TEX_URL = '/textures/empty_branches.png'

// 对齐图 A 枝梢散落字符感：纤细数字与终端符号混合
const TRAIL_CHARS = '0123456789068aex:/[]_+-'
const REDRAW_INTERVAL = 0.22
const MAX_UNDO = 25

// 局部测绘圆弧虚线已清空，改由用户手画 dashedLines 控制
const ARC_SPECS = []

function flicker(n) {
  const h = Math.sin(n * 12.9898) * 43758.5453
  return h - Math.floor(h)
}

/**
 * 空枝层（支持开发态交互画布编辑）：
 * - 底层把 empty_branches.png 载入离屏可编辑 Canvas，支持橡皮擦实时擦除、撤销与导出 PNG
 * - 顶层沿用户手画的 codeTrails 路径实时排布图 A 风格的淡蓝散落终端字符流与局部测绘弧线
 */
export function createEmptyBranchLayer(tree, cfg = {}) {
  const group = new THREE.Group()
  const baseY = tree.centerY
  group.position.set(cfg.offsetX ?? 0, baseY + (cfg.offsetY ?? 0), 0.06)
  group.scale.setScalar(cfg.scale ?? 1)

  const W = tree.width
  const H = tree.height

  // 1. 可编辑空枝离屏 Canvas（橡皮擦直接擦这里，导出即得到新的 empty_branches.png）
  const branchCanvas = document.createElement('canvas')
  branchCanvas.width = 1820
  branchCanvas.height = Math.round((1820 * H) / W)
  const bCtx = branchCanvas.getContext('2d', { willReadFrequently: true })
  const branchTex = new THREE.CanvasTexture(branchCanvas)
  branchTex.colorSpace = THREE.SRGBColorSpace

  const branchGeo = new THREE.PlaneGeometry(W, H)
  const branchMat = new THREE.MeshBasicMaterial({
    map: branchTex,
    transparent: true,
    opacity: cfg.opacity ?? 0.92,
    depthWrite: false
  })
  const branchMesh = new THREE.Mesh(branchGeo, branchMat)
  branchMesh.renderOrder = 9
  group.add(branchMesh)

  let branchReady = false
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = () => {
    // 绝不在 CanvasTexture 上传后改动 canvas 尺寸，防止 WebGL 贴图尺寸竞态导致空枝错位
    bCtx.clearRect(0, 0, branchCanvas.width, branchCanvas.height)
    bCtx.drawImage(img, 0, 0, branchCanvas.width, branchCanvas.height)
    branchTex.needsUpdate = true
    branchReady = true
  }
  img.src = EMPTY_BRANCH_TEX_URL

  // 2. 顶层代码梢字符流 + 局部测绘弧线 Canvas
  const overlayCanvas = document.createElement('canvas')
  overlayCanvas.width = 2048
  overlayCanvas.height = Math.round((2048 * H) / W)
  const oCtx = overlayCanvas.getContext('2d')
  const overlayTex = new THREE.CanvasTexture(overlayCanvas)
  overlayTex.colorSpace = THREE.SRGBColorSpace

  const overlayGeo = new THREE.PlaneGeometry(W, H)
  const overlayMat = new THREE.MeshBasicMaterial({
    map: overlayTex,
    transparent: true,
    depthWrite: false
  })
  const overlayMesh = new THREE.Mesh(overlayGeo, overlayMat)
  overlayMesh.position.z = 0.04
  overlayMesh.renderOrder = 12
  group.add(overlayMesh)

  // 数据状态：手画代码梢轨迹 + 手画虚线 + 统一撤销栈
  const codeTrails = Array.isArray(cfg.codeTrails)
    ? cfg.codeTrails.map((t) => t.map(([u, v]) => [Number(u), Number(v)]))
    : []
  const dashedLines = Array.isArray(cfg.dashedLines)
    ? cfg.dashedLines.map((l) => l.map(([u, v]) => [Number(u), Number(v)]))
    : []
  const undoStack = [] // { type: 'erase', imageData } | { type: 'trail' } | { type: 'dashed' }
  let activeTrail = null
  let activeDashed = null
  let lastErasePx = null
  let currentTime = 0

  const toOverlayPx = (u, v) => [u * overlayCanvas.width, (1 - v) * overlayCanvas.height]
  const toBranchPx = (u, v) => [u * branchCanvas.width, (1 - v) * branchCanvas.height]

  function pushUndo(entry) {
    undoStack.push(entry)
    if (undoStack.length > MAX_UNDO) undoStack.shift()
  }

  // ---- 橡皮擦操作 ----
  function beginErase(u, v, radiusPx = 28) {
    if (!branchReady) return
    pushUndo({
      type: 'erase',
      imageData: bCtx.getImageData(0, 0, branchCanvas.width, branchCanvas.height)
    })
    const [x, y] = toBranchPx(u, v)
    lastErasePx = [x, y]
    bCtx.save()
    bCtx.globalCompositeOperation = 'destination-out'
    bCtx.fillStyle = '#000'
    bCtx.beginPath()
    bCtx.arc(x, y, radiusPx, 0, Math.PI * 2)
    bCtx.fill()
    bCtx.restore()
    branchTex.needsUpdate = true
  }

  function moveErase(u, v, radiusPx = 28) {
    if (!branchReady || !lastErasePx) return
    const [x, y] = toBranchPx(u, v)
    bCtx.save()
    bCtx.globalCompositeOperation = 'destination-out'
    bCtx.strokeStyle = '#000'
    bCtx.lineWidth = radiusPx * 2
    bCtx.lineCap = 'round'
    bCtx.lineJoin = 'round'
    bCtx.beginPath()
    bCtx.moveTo(lastErasePx[0], lastErasePx[1])
    bCtx.lineTo(x, y)
    bCtx.stroke()
    bCtx.restore()
    lastErasePx = [x, y]
    branchTex.needsUpdate = true
  }

  function endErase() {
    lastErasePx = null
  }

  // ---- 代码梢画笔操作 ----
  function beginTrail(u, v) {
    const pt = [Number(u.toFixed(4)), Number(v.toFixed(4))]
    activeTrail = [pt]
    codeTrails.push(activeTrail)
    pushUndo({ type: 'trail' })
    drawOverlay(currentTime)
  }

  function moveTrail(u, v) {
    if (!activeTrail) return
    const prev = activeTrail[activeTrail.length - 1]
    if (Math.hypot(u - prev[0], v - prev[1]) < 0.008) return
    activeTrail.push([Number(u.toFixed(4)), Number(v.toFixed(4))])
    drawOverlay(currentTime)
  }

  function endTrail() {
    activeTrail = null
    drawOverlay(currentTime)
  }

  // ---- 虚线画笔操作 ----
  function beginDashed(u, v) {
    const pt = [Number(u.toFixed(4)), Number(v.toFixed(4))]
    activeDashed = [pt]
    dashedLines.push(activeDashed)
    pushUndo({ type: 'dashed' })
    drawOverlay(currentTime)
  }

  function moveDashed(u, v) {
    if (!activeDashed) return
    const prev = activeDashed[activeDashed.length - 1]
    if (Math.hypot(u - prev[0], v - prev[1]) < 0.006) return
    activeDashed.push([Number(u.toFixed(4)), Number(v.toFixed(4))])
    drawOverlay(currentTime)
  }

  function endDashed() {
    activeDashed = null
    drawOverlay(currentTime)
  }

  function clearDashed() {
    dashedLines.length = 0
    drawOverlay(currentTime)
  }

  function getDashedLines() {
    return dashedLines.map((l) => l.map(([u, v]) => [u, v]))
  }

  function undo() {
    const last = undoStack.pop()
    if (!last) return false
    if (last.type === 'erase' && branchReady) {
      bCtx.putImageData(last.imageData, 0, 0)
      branchTex.needsUpdate = true
      return true
    }
    if (last.type === 'trail') {
      codeTrails.pop()
      drawOverlay(currentTime)
      return true
    }
    if (last.type === 'dashed') {
      dashedLines.pop()
      drawOverlay(currentTime)
      return true
    }
    return false
  }

  function clearTrails() {
    codeTrails.length = 0
    drawOverlay(currentTime)
  }

  function getTrails() {
    return codeTrails.map((t) => t.map(([u, v]) => [u, v]))
  }

  function exportBranchPng() {
    if (!branchReady) return
    branchCanvas.toBlob((blob) => {
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'empty_branches.png'
      a.click()
      URL.revokeObjectURL(url)
    }, 'image/png')
  }

  // ---- 渲染测绘圆弧与手画代码梢字符流 ----
  function drawOverlay(time) {
    currentTime = time
    oCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height)
    const tick = Math.floor(time / REDRAW_INTERVAL)

    // 1. 局部测绘圆弧虚线与细刻度
    ARC_SPECS.forEach((arc) => {
      const [ox, oy] = toOverlayPx(arc.u, arc.v)
      const r = arc.radiusU * overlayCanvas.width
      const a0 = (-arc.endDeg * Math.PI) / 180
      const a1 = (-arc.startDeg * Math.PI) / 180

      oCtx.save()
      oCtx.strokeStyle = PALETTE.blueprint
      oCtx.lineWidth = 1.2
      oCtx.globalAlpha = 0.52
      oCtx.setLineDash([5, 7])
      oCtx.beginPath()
      oCtx.arc(ox, oy, r, a0, a1)
      oCtx.stroke()

      oCtx.setLineDash([])
      const ticks = 16
      for (let i = 0; i <= ticks; i++) {
        const a = a0 + ((a1 - a0) * i) / ticks
        const len = i % 4 === 0 ? 10 : 5
        oCtx.beginPath()
        oCtx.moveTo(ox + Math.cos(a) * r, oy + Math.sin(a) * r)
        oCtx.lineTo(ox + Math.cos(a) * (r + len), oy + Math.sin(a) * (r + len))
        oCtx.stroke()
      }
      oCtx.restore()
    })

    // 1.5 手画精密测绘虚线
    dashedLines.forEach((line) => {
      if (line.length < 2) return
      const pts = line.map(([u, v]) => toOverlayPx(u, v))
      oCtx.save()
      oCtx.strokeStyle = PALETTE.blueprint
      oCtx.lineWidth = 1.35
      oCtx.globalAlpha = 0.72
      oCtx.setLineDash([6, 6])
      oCtx.beginPath()
      pts.forEach((p, i) => (i ? oCtx.lineTo(p[0], p[1]) : oCtx.moveTo(p[0], p[1])))
      oCtx.stroke()
      oCtx.restore()
    })

    // 2. 沿每条手画代码梢路径排布图 A 风格的纤细淡蓝散落字符流
    codeTrails.forEach((trail, ti) => {
      if (trail.length === 0) return
      const pts = trail.map(([u, v]) => toOverlayPx(u, v))

      // 正在绘制当前笔画时，显示一条极细辅助引导线
      if (trail === activeTrail && pts.length > 1) {
        oCtx.save()
        oCtx.strokeStyle = PALETTE.emptyBranch
        oCtx.globalAlpha = 0.35
        oCtx.lineWidth = 1
        oCtx.setLineDash([3, 4])
        oCtx.beginPath()
        pts.forEach((p, i) => (i ? oCtx.lineTo(p[0], p[1]) : oCtx.moveTo(p[0], p[1])))
        oCtx.stroke()
        oCtx.restore()
      }

      // 按等弧长采样字符位（每 ~18px 放一个极细字符，顺着枝梢逐渐散淡）
      const spacing = 18
      let acc = 0
      let charIdx = 0

      const placeChar = (x, y, progress) => {
        const seed = ti * 131 + charIdx * 17
        const fStatic = flicker(seed)
        const fAnim = flicker(tick + seed)
        // 偶尔轻微闪烁跳字，保持克制不乱闪
        const chIdx = Math.floor((fAnim > 0.78 ? fAnim : fStatic) * TRAIL_CHARS.length)
        const ch = TRAIL_CHARS[chIdx]

        const jitterX = (flicker(seed + 3) - 0.5) * (4 + progress * 10)
        const jitterY = (flicker(seed + 7) - 0.5) * (4 + progress * 10)
        const fontSize = Math.round(14 - progress * 3.5)

        oCtx.font = `${fontSize}px "JetBrains Mono", monospace`
        oCtx.fillStyle = fStatic > 0.45 ? PALETTE.treeTop : PALETTE.emptyBranch
        oCtx.globalAlpha = (0.78 - progress * 0.35) * (0.7 + 0.3 * fAnim)
        oCtx.fillText(ch, x + jitterX - 4, y + jitterY + 4)
        charIdx++
      }

      // 计算总长度以便做渐淡比例
      let totalLen = 0
      for (let i = 1; i < pts.length; i++) {
        totalLen += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
      }
      totalLen = Math.max(totalLen, 1)

      placeChar(pts[0][0], pts[0][1], 0)
      let walked = 0
      for (let i = 1; i < pts.length; i++) {
        const dx = pts[i][0] - pts[i - 1][0]
        const dy = pts[i][1] - pts[i - 1][1]
        const segLen = Math.hypot(dx, dy)
        if (segLen < 0.001) continue
        let dist = spacing - acc
        while (dist <= segLen) {
          const t = dist / segLen
          const px = pts[i - 1][0] + dx * t
          const py = pts[i - 1][1] + dy * t
          placeChar(px, py, Math.min(1, (walked + dist) / totalLen))
          dist += spacing
        }
        acc = segLen - (dist - spacing)
        walked += segLen
      }

      // 轨迹末端加一个极细 '+' 准星
      const tip = pts[pts.length - 1]
      oCtx.save()
      oCtx.strokeStyle = PALETTE.emptyBranch
      oCtx.globalAlpha = 0.6
      oCtx.lineWidth = 1.1
      oCtx.beginPath()
      oCtx.moveTo(tip[0] - 5, tip[1])
      oCtx.lineTo(tip[0] + 5, tip[1])
      oCtx.moveTo(tip[0], tip[1] - 5)
      oCtx.lineTo(tip[0], tip[1] + 5)
      oCtx.stroke()
      oCtx.restore()
    })

    oCtx.globalAlpha = 1
    overlayTex.needsUpdate = true
  }

  let last = -1
  drawOverlay(0)

  return {
    mesh: group,
    hitMesh: branchMesh,
    setTransform({ offsetX = 0, offsetY = 0, scale = 1, opacity = 0.92 }) {
      group.position.set(offsetX, baseY + offsetY, 0.06)
      group.scale.setScalar(scale)
      branchMat.opacity = opacity
    },
    beginErase,
    moveErase,
    endErase,
    beginTrail,
    moveTrail,
    endTrail,
    beginDashed,
    moveDashed,
    endDashed,
    clearDashed,
    getDashedLines,
    undo,
    clearTrails,
    getTrails,
    exportBranchPng,
    update(time) {
      if (time - last < REDRAW_INTERVAL) return
      last = time
      drawOverlay(time)
    },
    dispose() {
      branchGeo.dispose()
      branchMat.dispose()
      branchTex.dispose()
      overlayGeo.dispose()
      overlayMat.dispose()
      overlayTex.dispose()
    }
  }
}

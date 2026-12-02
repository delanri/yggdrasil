import * as THREE from 'three'
import { PALETTE } from '../../data/palette.js'

/**
 * 空枝（对齐方向 A 空心蓝图线稿枝干 + 局部测绘圆弧 + 稀疏闪烁终端字符）
 * - 起点贴合树冠左右实心主枝断口，自然延伸出去
 * - 保持未完成状态（不实体化）
 */
export const EMPTY_BRANCH_CLUSTERS = [
  // 右上中空枝主簇（呼应图 A 右侧优雅舒展的空心枝）
  { u: 0.72, v: 0.49, angle: 16, length: 3.1, baseWidth: 0.34, arcRadius: 3.5, arcSpan: [-0.45, 0.78], seed: 11 },
  // 右下辅空枝
  { u: 0.69, v: 0.41, angle: -18, length: 2.35, baseWidth: 0.24, arcRadius: 2.6, arcSpan: [-0.75, 0.25], seed: 23 },
  // 左侧下延空枝（呼应图 A 左下优雅伸出的空心枝）
  { u: 0.28, v: 0.45, angle: 196, length: 2.65, baseWidth: 0.26, arcRadius: 2.9, arcSpan: [2.25, 3.65], seed: 37 }
]

const GARBLE = '01x/:<>[]_+#=;'
const MAX_DEPTH = 2
const REDRAW_INTERVAL = 0.16

function makeRng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function flicker(n) {
  const h = Math.sin(n * 12.9898) * 43758.5453
  return h - Math.floor(h)
}

function growHollowCluster(start, angleDeg, length, baseWidth, seed) {
  const rng = makeRng(seed)
  const segments = []

  const grow = (p, ang, len, w0, depth) => {
    const dx = Math.cos(ang)
    const dy = Math.sin(ang)
    const bend = (rng() - 0.5) * 0.32
    const mid = [p[0] + dx * len * 0.52 - dy * len * bend, p[1] + dy * len * 0.52 + dx * len * bend]
    const end = [p[0] + dx * len, p[1] + dy * len]

    const steps = 16
    const pts = []
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const a = (1 - t) * (1 - t)
      const b = 2 * (1 - t) * t
      const c = t * t
      pts.push([a * p[0] + b * mid[0] + c * end[0], a * p[1] + b * mid[1] + c * end[1]])
    }

    const w1 = Math.max(0.025, w0 * (depth === MAX_DEPTH ? 0.16 : 0.32))
    segments.push({ pts, w0, w1, depth })
    if (depth >= MAX_DEPTH) return

    const childCount = depth === 0 ? 3 : 2
    for (let k = 0; k < childCount; k++) {
      const t = 0.36 + (0.52 * (k + 0.35 + rng() * 0.3)) / childCount
      const idx = Math.min(steps - 1, Math.round(t * steps))
      const side = k % 2 === 0 ? 1 : -1
      const spread = (depth === 0 ? 0.36 : 0.42) + rng() * 0.24
      const childW = (w0 + (w1 - w0) * t) * 0.68
      grow(pts[idx], ang + side * spread, len * (0.52 + rng() * 0.18), childW, depth + 1)
    }
  }

  grow(start, (angleDeg * Math.PI) / 180, length, baseWidth, 0)
  return segments
}

export function createEmptyBranchLayer(tree) {
  const W = tree.width * 2.15
  const H = tree.height * 1.1
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = Math.round((2048 * H) / W)
  const PX = canvas.width / W
  const ctx = canvas.getContext('2d')

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace

  const toCanvas = ([x, y]) => [(x + W / 2) * PX, (H / 2 - y) * PX]

  const clusters = EMPTY_BRANCH_CLUSTERS.map((c) => {
    const w = tree.toWorld(c.u, c.v, 0)
    const origin = [w.x, w.y - tree.centerY]
    return {
      cfg: c,
      origin,
      segments: growHollowCluster(origin, c.angle, c.length, c.baseWidth, c.seed)
    }
  })

  // 预计算空心双边轮廓多边形（只算一次）
  clusters.forEach((cl) => {
    cl.segments.forEach((seg) => {
      const cPts = seg.pts.map(toCanvas)
      const left = []
      const right = []
      for (let i = 0; i < cPts.length; i++) {
        const prev = cPts[Math.max(0, i - 1)]
        const next = cPts[Math.min(cPts.length - 1, i + 1)]
        let dx = next[0] - prev[0]
        let dy = next[1] - prev[1]
        const len = Math.hypot(dx, dy) || 1
        dx /= len
        dy /= len
        const t = i / (cPts.length - 1)
        const halfW = ((seg.w0 + (seg.w1 - seg.w0) * Math.pow(t, 0.8)) * PX) / 2
        left.push([cPts[i][0] - dy * halfW, cPts[i][1] + dx * halfW])
        right.push([cPts[i][0] + dy * halfW, cPts[i][1] - dx * halfW])
      }
      seg.cPts = cPts
      seg.left = left
      seg.right = right
    })
  })

  function drawHollowSegment(seg) {
    const { left, right, cPts, depth } = seg
    ctx.save()

    // 1. 构造空心枝干闭合路径
    ctx.beginPath()
    ctx.moveTo(left[0][0], left[0][1])
    for (let i = 1; i < left.length; i++) ctx.lineTo(left[i][0], left[i][1])
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1])
    ctx.closePath()

    // 浅冷白半透明底，遮住交叉线，呈现干净的蓝图线稿层次
    ctx.fillStyle = 'rgba(242, 245, 249, 0.78)'
    ctx.fill()

    // 内部极细斜向网纹（只画在主干与一级分枝里）
    if (depth <= 1) {
      ctx.save()
      ctx.clip()
      ctx.strokeStyle = PALETTE.emptyBranch
      ctx.globalAlpha = 0.22
      ctx.lineWidth = 0.75
      const step = 7
      for (let i = 1; i < cPts.length; i += 2) {
        const [x, y] = cPts[i]
        ctx.beginPath()
        ctx.moveTo(x - step * 3, y - step * 3)
        ctx.lineTo(x + step * 3, y + step * 3)
        ctx.moveTo(x + step * 3, y - step * 3)
        ctx.lineTo(x - step * 3, y + step * 3)
        ctx.stroke()
      }
      ctx.restore()
    }

    // 2. 清晰双边线稿轮廓（外实内细，末梢渐变为虚线）
    ctx.strokeStyle = PALETTE.emptyBranch
    ctx.lineWidth = depth === 0 ? 1.55 : depth === 1 ? 1.15 : 0.9
    ctx.globalAlpha = depth === 0 ? 0.9 : depth === 1 ? 0.78 : 0.62
    ctx.setLineDash(depth === MAX_DEPTH ? [4, 4] : [])
    ctx.stroke()
    ctx.restore()
  }

  function drawMeasurementArc(cl) {
    const [ox, oy] = toCanvas(cl.origin)
    const r = cl.cfg.arcRadius * PX
    const [a0, a1] = cl.cfg.arcSpan
    // Canvas Y 轴向下，取反角度以匹配世界坐标方向
    const startA = -a1
    const endA = -a0

    ctx.save()
    ctx.strokeStyle = PALETTE.blueprint
    ctx.lineWidth = 1.0
    ctx.globalAlpha = 0.55
    ctx.setLineDash([4, 6])
    ctx.beginPath()
    ctx.arc(ox, oy, r, startA, endA)
    ctx.stroke()

    // 短刻度标尺
    ctx.setLineDash([])
    const ticks = 14
    for (let i = 0; i <= ticks; i++) {
      const a = startA + ((endA - startA) * i) / ticks
      const len = i % 5 === 0 ? 9 : 4
      ctx.beginPath()
      ctx.moveTo(ox + Math.cos(a) * r, oy + Math.sin(a) * r)
      ctx.lineTo(ox + Math.cos(a) * (r + len), oy + Math.sin(a) * (r + len))
      ctx.stroke()
    }
    ctx.restore()
  }

  function draw(time) {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const tick = Math.floor(time / REDRAW_INTERVAL)

    clusters.forEach((cl, ci) => {
      // 1. 局部测绘弧线与刻度
      drawMeasurementArc(cl)

      // 2. 空心双边蓝图线稿枝干（先画细枝再画主枝，保证衔接干净）
      for (let d = MAX_DEPTH; d >= 0; d--) {
        cl.segments.forEach((seg) => {
          if (seg.depth === d) drawHollowSegment(seg)
        })
      }

      // 3. 稀疏干净的闪烁终端字符与 '+' 准星（绝不重叠糊成团）
      ctx.font = '12px "JetBrains Mono", monospace'
      cl.segments.forEach((seg, si) => {
        if (seg.depth === 0) return
        const tip = seg.cPts[seg.cPts.length - 1]
        const mid = seg.cPts[Math.floor(seg.cPts.length * 0.65)]

        // 末梢极细 '+' 准星
        if (seg.depth === MAX_DEPTH) {
          ctx.save()
          ctx.strokeStyle = PALETTE.emptyBranch
          ctx.globalAlpha = 0.72
          ctx.lineWidth = 1.0
          ctx.beginPath()
          ctx.moveTo(tip[0] - 5, tip[1])
          ctx.lineTo(tip[0] + 5, tip[1])
          ctx.moveTo(tip[0], tip[1] - 5)
          ctx.lineTo(tip[0], tip[1] + 5)
          ctx.stroke()
          ctx.restore()
        }

        // 仅在稀疏节点显示清晰单字/双字终端码
        const f1 = flicker(tick + si * 19 + ci * 97)
        if (f1 > 0.32) {
          const ch1 = GARBLE[Math.floor(f1 * GARBLE.length)]
          const ch2 = GARBLE[Math.floor(flicker(tick * 3 + si * 7) * GARBLE.length)]
          ctx.fillStyle = PALETTE.treeTop
          ctx.globalAlpha = 0.42 + f1 * 0.42
          ctx.fillText(ch1 + ch2, tip[0] + 9, tip[1] + 4)
        }

        const f2 = flicker(tick + si * 31 + ci * 53)
        if (f2 > 0.58) {
          ctx.fillStyle = PALETTE.emptyBranch
          ctx.globalAlpha = 0.55
          ctx.fillText(GARBLE[Math.floor(f2 * GARBLE.length)], mid[0] + 6, mid[1] - 8)
        }
      })

      // 4. 主空枝末端：克制的闪烁光标
      if (Math.floor(time * 2.2 + ci) % 2 === 0) {
        const mainPts = cl.segments[0].cPts
        const tip = mainPts[mainPts.length - 1]
        ctx.fillStyle = PALETTE.emptyBranch
        ctx.globalAlpha = 0.85
        ctx.fillRect(tip[0] + 8, tip[1] - 9, 6, 11)
      }
    })

    ctx.globalAlpha = 1
    tex.needsUpdate = true
  }

  const geometry = new THREE.PlaneGeometry(W, H)
  const material = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(0, tree.centerY, 0.12)
  mesh.renderOrder = 11

  let last = -1
  draw(0)

  return {
    mesh,
    update(time) {
      if (time - last < REDRAW_INTERVAL) return
      last = time
      draw(time)
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      tex.dispose()
    }
  }
}

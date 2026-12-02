import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { PALETTE } from '../../data/palette.js'
import {
  createSculptureBarkMaterial,
  createSculptureOutlineMaterial,
  createSculptureLeavesMaterial,
  createSilhouetteMaskMaterial
} from '../materials/sculptureToon.js'

const TARGET_TREE_HEIGHT = 11.2
const TRUNK_BASE_Y = -4.0

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/**
 * 通过索引连通分量精确找出主干（Level 0）的顶点集合
 */
function findMainTrunkVertices(geometry) {
  const index = geometry.index
  const pos = geometry.attributes.position
  if (!index || !pos) return []

  const adj = Array.from({ length: pos.count }, () => [])
  const arr = index.array
  for (let i = 0; i < arr.length; i += 3) {
    const a = arr[i]
    const b = arr[i + 1]
    const c = arr[i + 2]
    adj[a].push(b, c)
    adj[b].push(a, c)
    adj[c].push(a, b)
  }

  let seed = 0
  let bestScore = Infinity
  for (let i = 0; i < Math.min(pos.count, 400); i++) {
    const y = pos.getY(i)
    const r = Math.hypot(pos.getX(i), pos.getZ(i))
    if (r < 9.0 && y < bestScore) {
      bestScore = y
      seed = i
    }
  }

  const visited = new Set([seed])
  const queue = [seed]
  while (queue.length > 0) {
    const cur = queue.pop()
    const neighbors = adj[cur]
    for (let i = 0; i < neighbors.length; i++) {
      const nxt = neighbors[i]
      if (!visited.has(nxt)) {
        visited.add(nxt)
        queue.push(nxt)
      }
    }
  }

  return Array.from(visited)
}

/**
 * 预处理主干拓扑：写入 aIsTrunk 标记并缓存原始坐标，支持实时调节主干粗细
 */
function prepareTrunkDeformer(geometry) {
  const pos = geometry.attributes.position
  const trunkVerts = findMainTrunkVertices(geometry)

  const isTrunkAttr = new Float32Array(pos.count)
  trunkVerts.forEach((idx) => {
    isTrunkAttr[idx] = 1.0
  })
  geometry.setAttribute('aIsTrunk', new THREE.BufferAttribute(isTrunkAttr, 1))

  if (trunkVerts.length === 0) {
    return {
      baseLocal: new THREE.Vector3(0, 0, 0),
      applyThickness() {}
    }
  }

  let minY = Infinity
  let maxY = -Infinity
  const origCoords = new Float32Array(trunkVerts.length * 3)
  for (let k = 0; k < trunkVerts.length; k++) {
    const idx = trunkVerts[k]
    const x = pos.getX(idx)
    const y = pos.getY(idx)
    const z = pos.getZ(idx)
    origCoords[k * 3] = x
    origCoords[k * 3 + 1] = y
    origCoords[k * 3 + 2] = z
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  const trunkHeight = Math.max(maxY - minY, 1.0)

  const BINS = 24
  const sumX = new Float64Array(BINS)
  const sumZ = new Float64Array(BINS)
  const counts = new Int32Array(BINS)

  for (let k = 0; k < trunkVerts.length; k++) {
    const t = (origCoords[k * 3 + 1] - minY) / trunkHeight
    const bin = Math.min(BINS - 1, Math.max(0, Math.floor(t * BINS)))
    sumX[bin] += origCoords[k * 3]
    sumZ[bin] += origCoords[k * 3 + 2]
    counts[bin]++
  }

  const centerX = new Float64Array(BINS)
  const centerZ = new Float64Array(BINS)
  for (let b = 0; b < BINS; b++) {
    if (counts[b] > 0) {
      centerX[b] = sumX[b] / counts[b]
      centerZ[b] = sumZ[b] / counts[b]
    } else if (b > 0) {
      centerX[b] = centerX[b - 1]
      centerZ[b] = centerZ[b - 1]
    }
  }

  const baseLocal = new THREE.Vector3(centerX[0], minY, centerZ[0])

  function applyThickness(baseThickness = 1.65) {
    const extra = Math.max(0, baseThickness - 1.0)
    const topScale = 1.0 + extra * 0.22
    const delta = baseThickness - topScale

    for (let k = 0; k < trunkVerts.length; k++) {
      const idx = trunkVerts[k]
      const ox = origCoords[k * 3]
      const oy = origCoords[k * 3 + 1]
      const oz = origCoords[k * 3 + 2]

      const t = Math.max(0, Math.min(1, (oy - minY) / trunkHeight))
      const bin = Math.min(BINS - 1, Math.floor(t * BINS))
      const cx = centerX[bin]
      const cz = centerZ[bin]

      const dx = ox - cx
      const dz = oz - cz
      const angle = Math.atan2(dz, dx)

      const smoothTaper = topScale + delta * Math.pow(1.0 - t, 1.15)
      const collar = 1.0 - smoothstep(0.0, 0.22, t)
      const rootRib = 0.86 + 0.22 * Math.cos(angle * 6.0 + 0.3) + 0.1 * Math.sin(angle * 4.0 - 0.5)
      const scaleXZ = smoothTaper + collar * collar * (0.22 * Math.min(baseThickness, 2.0)) * rootRib

      pos.setX(idx, cx + dx * scaleXZ)
      pos.setZ(idx, cz + dz * scaleXZ)
    }

    pos.needsUpdate = true
    geometry.computeVertexNormals()
  }

  return { baseLocal, applyThickness }
}

/**
 * 通用变径弯曲管几何体（用于贴地盘根与榕树垂枝）
 */
function buildOrganicTubeGeometry(points, radiusStart, radiusEnd, seed, options = {}) {
  const tubularSegments = options.tubularSegments ?? 22
  const radialSegments = options.radialSegments ?? 8
  const flattenY = options.flattenY ?? 1.0
  const ridgeAmp = options.ridgeAmp ?? 0.14
  const isTrunkVal = options.isTrunkVal ?? 1.0

  const curve = new THREE.CatmullRomCurve3(points)
  const frames = curve.computeFrenetFrames(tubularSegments, false)

  const positions = []
  const normals = []
  const uvs = []
  const indices = []

  const vertex = new THREE.Vector3()
  const normal = new THREE.Vector3()

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments
    const center = curve.getPointAt(t)
    const N = frames.normals[i]
    const B = frames.binormals[i]

    const knot = 1.0 + ridgeAmp * 0.8 * Math.sin(t * 15.0 + seed * 3.1) * (1.0 - t * 0.5)
    const baseR = (radiusStart * Math.pow(1.0 - t, 0.85) + radiusEnd * t) * knot

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2
      const sin = Math.sin(v)
      const cos = -Math.cos(v)

      const ridge = 1.0
        + ridgeAmp * Math.sin(v * 3.0 + t * 9.0 + seed)
        + ridgeAmp * 0.65 * Math.cos(v * 5.0 - t * 13.0 + seed * 1.7)
      const rad = baseR * ridge

      normal.set(
        cos * N.x + sin * B.x,
        cos * N.y + sin * B.y,
        cos * N.z + sin * B.z
      ).normalize()

      vertex.copy(center).addScaledVector(normal, rad)
      if (flattenY !== 1.0) {
        vertex.y = center.y + (vertex.y - center.y) * flattenY
      }

      positions.push(vertex.x, vertex.y, vertex.z)
      normals.push(normal.x, normal.y, normal.z)
      uvs.push(j / radialSegments, t * 2.8)
    }
  }

  const stride = radialSegments + 1
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j
      const b = (i + 1) * stride + j
      const c = (i + 1) * stride + (j + 1)
      const d = i * stride + (j + 1)
      indices.push(a, b, d)
      indices.push(b, c, d)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  const isTrunk = new Float32Array(positions.length / 3).fill(isTrunkVal)
  geo.setAttribute('aIsTrunk', new THREE.BufferAttribute(isTrunk, 1))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

/**
 * 榕树垂枝（气生根）控制器：从 tree.glb 真实中下层枝干底下采样挂点自然垂落
 */
function createBanyanVinesController(barkMaterial) {
  const vinesHolder = new THREE.Group()
  let vineGeometries = []

  function clearVines() {
    while (vinesHolder.children.length > 0) {
      vinesHolder.remove(vinesHolder.children[0])
    }
    vineGeometries.forEach((g) => g.dispose())
    vineGeometries = []
  }

  function rebuild(branchesMesh, { enabled = true, count = 14, lengthScale = 1.0, thicknessScale = 1.0, curveScale = 1.0 } = {}) {
    clearVines()
    if (!enabled || !branchesMesh || count <= 0) return

    branchesMesh.updateMatrixWorld(true)
    const pos = branchesMesh.geometry.attributes.position
    const matWorld = branchesMesh.matrixWorld
    const wp = new THREE.Vector3()

    // 只在树冠中内圈枝干底下采样挂点，避免垂枝孤零零吊到画面最左/最右蓝空里
    const candidates = []
    const step = Math.max(1, Math.floor(pos.count / 900))
    for (let i = 0; i < pos.count; i += step) {
      wp.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(matWorld)
      const r = Math.hypot(wp.x, wp.z)
      if (r >= 1.35 && r <= 4.35 && wp.y >= TRUNK_BASE_Y + 2.3 && wp.y <= TRUNK_BASE_Y + 6.2) {
        candidates.push(wp.clone())
      }
    }
    if (candidates.length === 0) return

    let rng = 7331
    const nextRand = () => {
      rng = (rng * 16807) % 2147483647
      return (rng - 1) / 2147483646
    }

    const chosen = []
    const targetCount = Math.min(Math.round(count), 80)
    const minSpacing = targetCount > 36 ? 0.42 : 0.65

    let attempts = 0
    while (chosen.length < targetCount && attempts < targetCount * 20) {
      attempts++
      const pick = candidates[Math.floor(nextRand() * candidates.length)]
      const tooClose = chosen.some((c) => c.distanceTo(pick) < minSpacing)
      if (!tooClose) chosen.push(pick)
    }

    chosen.forEach((anchor, idx) => {
      const availDrop = Math.max(1.2, anchor.y - (TRUNK_BASE_Y + 0.15))
      const rawDrop = availDrop * (0.45 + nextRand() * 0.52) * lengthScale
      const drop = Math.min(availDrop + 0.25, Math.max(0.85, rawDrop))

      const dirAngle = nextRand() * Math.PI * 2
      const crossAngle = dirAngle + Math.PI * 0.5
      const phase = nextRand() * Math.PI * 2
      const randAmp = 0.08 + nextRand() * 0.18
      const swayAmp = randAmp * curveScale
      const r0 = (0.020 + nextRand() * 0.015) * thicknessScale
      const rEnd = Math.max(0.004, r0 * 0.22)

      const pts = []
      const numPts = 6
      for (let k = 0; k <= numPts; k++) {
        const t = k / numPts
        const envelope = Math.sin(t * Math.PI * 0.85) * Math.pow(t, 0.75)
        const wave1 = Math.sin(t * Math.PI * 2.0 + phase) * swayAmp * envelope
        const wave2 = Math.cos(t * Math.PI * 1.4 - phase * 0.7) * swayAmp * 0.45 * envelope
        pts.push(new THREE.Vector3(
          anchor.x + Math.cos(dirAngle) * wave1 + Math.cos(crossAngle) * wave2,
          anchor.y - drop * t,
          anchor.z + Math.sin(dirAngle) * wave1 + Math.sin(crossAngle) * wave2
        ))
      }

      const geo = buildOrganicTubeGeometry(pts, r0, rEnd, idx * 2.3 + 0.7, {
        tubularSegments: 22,
        radialSegments: 6,
        flattenY: 1.0,
        ridgeAmp: 0.05,
        isTrunkVal: 0.0
      })
      vineGeometries.push(geo)
      vinesHolder.add(new THREE.Mesh(geo, barkMaterial))
    })
  }

  return {
    group: vinesHolder,
    rebuild,
    dispose: clearVines
  }
}

/**
 * 多层高低错落的柔和雾团
 */
function createLayeredMistBank(anchorWorld, fogConfig = {}) {
  const mistGroup = new THREE.Group()
  const gy = anchorWorld.y

  const mistMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uInnerColor: { value: new THREE.Color(fogConfig.color || '#86B8E8') },
      uHorizonColor: { value: new THREE.Color(fogConfig.horizonColor || PALETTE.spaceFogHorizon) },
      uOpacity: { value: fogConfig.opacity ?? 0.84 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uInnerColor;
      uniform vec3 uHorizonColor;
      uniform float uOpacity;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.02;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float d = length(vec2(p.x * 0.85, p.y * 1.35));
        float cloud = fbm(vUv * vec2(3.6, 2.4) + vec2(uTime * 0.018, 0.0));
        float mask = smoothstep(1.0, 0.12, d) * smoothstep(0.24, 0.78, cloud);
        float verticalSoft = smoothstep(-1.0, -0.15, p.y) * smoothstep(1.0, 0.05, p.y);
        float alpha = mask * verticalSoft * 0.34 * uOpacity;
        vec3 col = mix(uInnerColor, uHorizonColor, smoothstep(-0.3, 0.65, p.y) * 0.65 + cloud * 0.25);
        gl_FragColor = vec4(col, alpha);
      }
    `
  })

  const puffSpecs = [
    { x: -7.5, y: 0.45, z: -5.2, w: 15.0, h: 4.8 },
    { x: 0.0, y: 0.65, z: -6.0, w: 17.0, h: 5.2 },
    { x: 7.8, y: 0.40, z: -5.0, w: 15.5, h: 4.6 },
    { x: -11.0, y: 0.20, z: -3.2, w: 13.0, h: 4.2 },
    { x: 11.2, y: 0.25, z: -3.0, w: 13.5, h: 4.2 },
    { x: -4.8, y: 0.15, z: -2.0, w: 10.5, h: 3.2 },
    { x: 4.6, y: 0.18, z: -1.8, w: 10.5, h: 3.2 },
    { x: -2.2, y: -0.05, z: -0.8, w: 8.5, h: 2.6 },
    { x: 2.4, y: -0.02, z: -0.9, w: 8.5, h: 2.6 },
    { x: -3.4, y: -0.18, z: 2.2, w: 8.2, h: 2.0 },
    { x: 0.2, y: -0.22, z: 2.8, w: 9.0, h: 1.9 },
    { x: 3.6, y: -0.16, z: 2.1, w: 8.2, h: 2.0 },
    { x: -6.2, y: -0.10, z: 1.0, w: 9.5, h: 2.4 },
    { x: 6.4, y: -0.12, z: 1.2, w: 9.5, h: 2.4 }
  ]

  const puffGeos = []
  const puffMeshes = []

  puffSpecs.forEach((spec) => {
    const geo = new THREE.PlaneGeometry(spec.w, spec.h)
    const mesh = new THREE.Mesh(geo, mistMat)
    mesh.position.set(anchorWorld.x + spec.x, gy + spec.y, anchorWorld.z + spec.z)
    mesh.userData.baseY = spec.y
    puffGeos.push(geo)
    puffMeshes.push(mesh)
    mistGroup.add(mesh)
  })

  function updateLayout(heightOffset = 0.0, spread = 1.0) {
    puffMeshes.forEach((mesh) => {
      mesh.position.y = gy + mesh.userData.baseY * spread + heightOffset
      mesh.scale.y = Math.max(0.25, spread)
    })
  }

  updateLayout(fogConfig.height ?? 0.0, fogConfig.spread ?? 1.0)

  return {
    group: mistGroup,
    uniforms: mistMat.uniforms,
    updateLayout,
    dispose() {
      puffGeos.forEach((g) => g.dispose())
      mistMat.dispose()
    }
  }
}

/**
 * 贴地盘根系统控制器
 */
function createRootSystemController(anchorWorld, barkMaterial, outlineMaterial) {
  const rootsHolder = new THREE.Group()
  let rootGeometries = []
  const gy = anchorWorld.y

  function clearRoots() {
    while (rootsHolder.children.length > 0) {
      rootsHolder.remove(rootsHolder.children[0])
    }
    rootGeometries.forEach((g) => g.dispose())
    rootGeometries = []
  }

  function addRootMeshWithOutline(geo) {
    rootGeometries.push(geo)
    rootsHolder.add(new THREE.Mesh(geo, barkMaterial))
    if (outlineMaterial) {
      const outMesh = new THREE.Mesh(geo, outlineMaterial)
      outMesh.userData.isOutlineHelper = true
      rootsHolder.add(outMesh)
    }
  }

  function rebuild(rootLengthScale = 1.0, rootCount = 11) {
    clearRoots()
    const count = Math.max(0, Math.round(rootCount))
    if (count === 0) return

    for (let idx = 0; idx < count; idx++) {
      const baseAngle = (idx / count) * Math.PI * 2 + 0.14
      const jitter = Math.sin(idx * 4.7 + 1.1) * (0.28 / Math.max(count * 0.1, 1))
      const a0 = baseAngle + jitter

      const isMajor = idx % 2 === 0
      const len = (isMajor ? 4.1 : 3.2) * rootLengthScale * (0.9 + 0.18 * Math.cos(idx * 2.3))
      const r0 = isMajor ? (0.25 + 0.04 * Math.sin(idx * 1.9)) : (0.16 + 0.04 * Math.cos(idx * 2.7))
      const sway = (idx % 2 === 0 ? 1 : -1) * (0.22 + 0.08 * Math.sin(idx * 3.1))
      const startY = isMajor ? 0.42 : 0.27

      const a1 = a0 + sway * 0.45
      const a2 = a0 - sway * 0.25
      const a3 = a0 + sway * 0.55

      const p0 = new THREE.Vector3(anchorWorld.x + Math.cos(a0) * 0.36, gy + startY, anchorWorld.z + Math.sin(a0) * 0.36)
      const p1 = new THREE.Vector3(anchorWorld.x + Math.cos(a0) * (len * 0.26), gy + 0.08 + (idx % 3) * 0.03, anchorWorld.z + Math.sin(a0) * (len * 0.26))
      const p2 = new THREE.Vector3(anchorWorld.x + Math.cos(a1) * (len * 0.54), gy + 0.02 + (idx % 2 === 0 ? 0.05 : -0.02), anchorWorld.z + Math.sin(a1) * (len * 0.54))
      const p3 = new THREE.Vector3(anchorWorld.x + Math.cos(a2) * (len * 0.80), gy - 0.05, anchorWorld.z + Math.sin(a2) * (len * 0.80))
      const p4 = new THREE.Vector3(anchorWorld.x + Math.cos(a3) * len, gy - 0.22, anchorWorld.z + Math.sin(a3) * len)

      const primaryGeo = buildOrganicTubeGeometry([p0, p1, p2, p3, p4], r0, 0.026, idx + 1.3, {
        tubularSegments: 22,
        radialSegments: 8,
        flattenY: 0.78,
        ridgeAmp: 0.14,
        isTrunkVal: 1.0
      })
      addRootMeshWithOutline(primaryGeo)

      const forkCount = isMajor ? 2 : 1
      for (let f = 0; f < forkCount; f++) {
        const side = (idx + f) % 2 === 0 ? 1 : -1
        const forkBase = f === 0 ? p1.clone().lerp(p2, 0.55) : p2.clone().lerp(p3, 0.45)
        const forkAngle = a1 + side * (0.48 + f * 0.22)
        const forkLen = (1.15 + (idx % 3) * 0.32) * rootLengthScale

        const fm = new THREE.Vector3(forkBase.x + Math.cos(forkAngle) * (forkLen * 0.52), gy + 0.01, forkBase.z + Math.sin(forkAngle) * (forkLen * 0.52))
        const fe = new THREE.Vector3(forkBase.x + Math.cos(forkAngle + side * 0.22) * forkLen, gy - 0.20, forkBase.z + Math.sin(forkAngle + side * 0.22) * forkLen)

        const subGeo = buildOrganicTubeGeometry([forkBase, fm, fe], r0 * (f === 0 ? 0.48 : 0.34), 0.015, idx * 3.7 + f * 1.9, {
          tubularSegments: 14,
          radialSegments: 7,
          flattenY: 0.78,
          ridgeAmp: 0.14,
          isTrunkVal: 1.0
        })
        addRootMeshWithOutline(subGeo)
      }
    }
  }

  return {
    group: rootsHolder,
    rebuild,
    dispose: clearRoots
  }
}

/**
 * 加载 public/models/tree.glb，接入画风描边、最外层剪影遮罩、贴地盘根、榕树垂枝与多层柔雾
 */
export function loadWorldTree(url = '/models/tree.glb', config = {}) {
  const loader = new GLTFLoader()
  const treeCfg = config.tree || {}

  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        const root = new THREE.Group()
        const treeOnlyGroup = new THREE.Group()
        root.add(treeOnlyGroup)

        const model = gltf.scene

        let branchesMesh = null
        let leavesMesh = null

        model.traverse((obj) => {
          if (!obj.isMesh) return
          const origMat = obj.material
          const matName = (origMat?.name || obj.name || '').toLowerCase()
          const isLeaves = matName.includes('leaf') || matName.includes('leaves') || origMat?.alphaTest > 0 || origMat?.transparent
          if (isLeaves) {
            leavesMesh = obj
          } else {
            branchesMesh = obj
          }
        })

        const trunkDeformer = branchesMesh?.geometry
          ? prepareTrunkDeformer(branchesMesh.geometry)
          : { baseLocal: new THREE.Vector3(0, 0, 0), applyThickness() {} }

        trunkDeformer.applyThickness(treeCfg.trunkThickness ?? 1.65)

        const rawBox = new THREE.Box3().setFromObject(model)
        const rawSize = rawBox.getSize(new THREE.Vector3())
        const scale = TARGET_TREE_HEIGHT / Math.max(rawSize.y, 0.001)

        model.scale.setScalar(scale)
        model.position.set(
          -trunkDeformer.baseLocal.x * scale,
          -trunkDeformer.baseLocal.y * scale + TRUNK_BASE_Y,
          -trunkDeformer.baseLocal.z * scale
        )
        treeOnlyGroup.add(model)

        root.updateMatrixWorld(true)
        const finalBox = new THREE.Box3().setFromObject(treeOnlyGroup)
        const finalSize = finalBox.getSize(new THREE.Vector3())
        const canopyCenter = new THREE.Vector3(
          0,
          TRUNK_BASE_Y + finalSize.y * 0.56,
          0
        )

        const createdMaterials = []
        let barkMat = null
        let outlineMat = null
        let leavesMat = null

        const leafOrigMap = leavesMesh?.material?.map || null
        const leafAlphaTest = typeof leavesMesh?.material?.alphaTest === 'number' && leavesMesh.material.alphaTest > 0
          ? leavesMesh.material.alphaTest
          : 0.68

        if (branchesMesh) {
          barkMat = createSculptureBarkMaterial(branchesMesh.material, {
            groundY: TRUNK_BASE_Y,
            light: config.light,
            toon: config.toon,
            style: config.style,
            fog: config.fog
          })
          branchesMesh.material = barkMat
          createdMaterials.push(barkMat)

          outlineMat = createSculptureOutlineMaterial({
            groundY: TRUNK_BASE_Y,
            style: config.style,
            fog: config.fog
          })
          createdMaterials.push(outlineMat)

          const outlineMesh = new THREE.Mesh(branchesMesh.geometry, outlineMat)
          outlineMesh.userData.isOutlineHelper = true
          branchesMesh.add(outlineMesh)
        }

        if (leavesMesh) {
          leavesMat = createSculptureLeavesMaterial(leavesMesh.material, canopyCenter, {
            light: config.light,
            toon: config.toon,
            style: config.style
          })
          leavesMesh.material = leavesMat
          createdMaterials.push(leavesMat)
        }

        // 剪影遮罩专用材质（树叶严格按 alphaTest 抠出真实叶形）
        const solidMaskMat = createSilhouetteMaskMaterial({ map: null, doubleSide: false })
        const leafMaskMat = createSilhouetteMaskMaterial({ map: leafOrigMap, alphaTest: leafAlphaTest, doubleSide: true })
        createdMaterials.push(solidMaskMat, leafMaskMat)

        const trunkAnchorWorld = new THREE.Vector3(0, TRUNK_BASE_Y, 0)
        const rootCtrl = barkMat
          ? createRootSystemController(trunkAnchorWorld, barkMat, outlineMat)
          : null
        const vinesCtrl = barkMat ? createBanyanVinesController(barkMat) : null
        const mistBank = createLayeredMistBank(trunkAnchorWorld, config.fog)

        if (rootCtrl) {
          rootCtrl.rebuild(treeCfg.rootLength ?? 1.0, treeCfg.rootCount ?? 11)
          treeOnlyGroup.add(rootCtrl.group)
        }
        if (vinesCtrl && branchesMesh) {
          vinesCtrl.rebuild(branchesMesh, {
            enabled: treeCfg.vineEnabled ?? true,
            count: treeCfg.vineCount ?? 14,
            lengthScale: treeCfg.vineLength ?? 1.0,
            thicknessScale: treeCfg.vineThickness ?? 1.0,
            curveScale: treeCfg.vineCurve ?? 1.0
          })
          treeOnlyGroup.add(vinesCtrl.group)
        }
        root.add(mistBank.group)

        const maskSceneProxy = new THREE.Scene()

        function renderSilhouetteMask(renderer, camera, targetRT) {
          const saved = []
          treeOnlyGroup.traverse((obj) => {
            if (!obj.isMesh) return
            if (obj.userData.isOutlineHelper) {
              saved.push({ obj, visible: obj.visible, mat: null })
              obj.visible = false
              return
            }
            saved.push({ obj, visible: obj.visible, mat: obj.material })
            obj.material = obj === leavesMesh ? leafMaskMat : solidMaskMat
          })

          root.remove(treeOnlyGroup)
          maskSceneProxy.add(treeOnlyGroup)

          const prevTarget = renderer.getRenderTarget()
          const prevClearColor = new THREE.Color()
          renderer.getClearColor(prevClearColor)
          const prevClearAlpha = renderer.getClearAlpha()

          renderer.setRenderTarget(targetRT)
          renderer.setClearColor(0x000000, 0)
          renderer.clear()
          renderer.render(maskSceneProxy, camera)

          renderer.setRenderTarget(prevTarget)
          renderer.setClearColor(prevClearColor, prevClearAlpha)

          maskSceneProxy.remove(treeOnlyGroup)
          root.add(treeOnlyGroup)

          for (let i = 0; i < saved.length; i++) {
            const item = saved[i]
            item.obj.visible = item.visible
            if (item.mat) item.obj.material = item.mat
          }
        }

        resolve({
          root,
          bounds: finalBox,
          materials: {
            bark: barkMat,
            outline: outlineMat,
            leaves: leavesMat
          },
          mistUniforms: mistBank.uniforms,
          updateMistLayout: mistBank.updateLayout,
          updateTrunkThickness(v) {
            trunkDeformer.applyThickness(v)
          },
          rebuildRoots(len, cnt) {
            rootCtrl?.rebuild(len, cnt)
          },
          rebuildVines(vineOpts) {
            if (branchesMesh) vinesCtrl?.rebuild(branchesMesh, vineOpts)
          },
          renderSilhouetteMask,
          dispose() {
            createdMaterials.forEach((m) => m.dispose())
            rootCtrl?.dispose()
            vinesCtrl?.dispose()
            mistBank.dispose()
            model.traverse((obj) => {
              if (obj.isMesh && !obj.userData.isOutlineHelper) {
                obj.geometry?.dispose()
              }
            })
          }
        })
      },
      undefined,
      (err) => reject(err)
    )
  })
}

import * as THREE from 'three'
import { createToonObject, createOutlineMesh, createCelMaterial, createBifrostMaterial } from './toonMaterial.js'
import { WORLDS } from './worldsData.js'

/**
 * 变径管状几何体：用于自然优雅的树干、枝桠与盘绕龙身
 */
function createTaperedTube(curve, tubularSegments, radialSegments, rStart, rEnd) {
  const frames = curve.computeFrenetFrames(tubularSegments, false)
  const positions = []
  const normals = []
  const uvs = []
  const indices = []

  const P = new THREE.Vector3()
  const N = new THREE.Vector3()
  const vertex = new THREE.Vector3()

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments
    curve.getPointAt(t, P)

    // 平滑收细 + 轻微有机起伏
    const radius = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.85))
    const normal = frames.normals[i]
    const binormal = frames.binormals[i]

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2
      const sin = Math.sin(v)
      const cos = -Math.cos(v)

      N.x = cos * normal.x + sin * binormal.x
      N.y = cos * normal.y + sin * binormal.y
      N.z = cos * normal.z + sin * binormal.z
      N.normalize()

      vertex.x = P.x + radius * N.x
      vertex.y = P.y + radius * N.y
      vertex.z = P.z + radius * N.z

      positions.push(vertex.x, vertex.y, vertex.z)
      normals.push(N.x, N.y, N.z)
      uvs.push(t, j / radialSegments)
    }
  }

  for (let j = 1; j <= tubularSegments; j++) {
    for (let i = 1; i <= radialSegments; i++) {
      const a = (radialSegments + 1) * (j - 1) + (i - 1)
      const b = (radialSegments + 1) * j + (i - 1)
      const c = (radialSegments + 1) * j + i
      const d = (radialSegments + 1) * (j - 1) + i
      indices.push(a, b, d)
      indices.push(b, c, d)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  return geo
}

/**
 * 构建整棵日系三渲二世界树场景
 */
export function buildWorldTree() {
  const root = new THREE.Group()
  const interactiveNodes = []
  const animatedParts = {
    canopyClusters: [],
    floatingRocks: [],
    particles: [],
    bifrostMat: null,
    dragonGroup: null,
    crowGroup: null,
    snowLeopard: null,
    leopardCurve: null
  }

  // ============ 1. 浮空岩岛底座 ============
  const islandGroup = new THREE.Group()
  const islandTopGeo = new THREE.CylinderGeometry(2.65, 1.95, 0.72, 7)
  const islandTop = createToonObject(
    islandTopGeo,
    { baseColor: '#F5F3EC', midColor: '#CBD5E8', shadowColor: '#3B4876', rimColor: '#00D4FF', rimStrength: 0.75 },
    0.06
  )
  islandTop.position.y = -2.35
  islandGroup.add(islandTop)

  const islandBottomGeo = new THREE.ConeGeometry(1.95, 2.35, 7)
  islandBottomGeo.rotateX(Math.PI)
  const islandBottom = createToonObject(
    islandBottomGeo,
    { baseColor: '#2B355E', midColor: '#1E2547', shadowColor: '#121526', rimColor: '#00D4FF', rimStrength: 0.55 },
    0.06
  )
  islandBottom.position.y = -3.88
  islandGroup.add(islandBottom)

  // 悬垂碎浮石
  const rockSpecs = [
    { pos: [-2.4, -3.5, 0.9], scale: 0.42, speed: 1.1, phase: 0.2 },
    { pos: [2.2, -3.8, -0.7], scale: 0.36, speed: 0.9, phase: 1.8 },
    { pos: [0.6, -5.2, 1.1], scale: 0.28, speed: 1.4, phase: 3.1 },
    { pos: [-1.1, -4.7, -1.3], scale: 0.31, speed: 1.2, phase: 4.5 }
  ]
  rockSpecs.forEach((spec) => {
    const geo = new THREE.DodecahedronGeometry(spec.scale, 0)
    const rock = createToonObject(
      geo,
      { baseColor: '#354170', midColor: '#222B50', shadowColor: '#121526', rimColor: '#1EF2B8', rimStrength: 0.7 },
      0.045
    )
    rock.position.set(...spec.pos)
    rock.rotation.set(spec.phase, spec.phase * 0.7, 0)
    islandGroup.add(rock)
    animatedParts.floatingRocks.push({ mesh: rock, baseY: spec.pos[1], speed: spec.speed, phase: spec.phase })
  })
  root.add(islandGroup)

  // ============ 2. 扭曲主干与分叉枝桠 ============
  const trunkMatOpts = {
    baseColor: '#2E3A6B',
    midColor: '#20284D',
    shadowColor: '#11152B',
    rimColor: '#00D4FF',
    rimStrength: 0.8,
    halftoneStrength: 0.3
  }

  const branchCurves = [
    // 主干
    {
      pts: [
        [0.0, -2.2, 0.0],
        [-0.22, -0.6, 0.18],
        [0.18, 1.1, -0.12],
        [-0.08, 2.8, 0.08],
        [0.12, 4.55, 0.0]
      ],
      rStart: 0.68,
      rEnd: 0.14
    },
    // 东主枝
    {
      pts: [
        [0.1, 1.2, -0.05],
        [1.15, 2.0, -0.25],
        [2.35, 2.65, -0.4],
        [3.15, 3.05, -0.45]
      ],
      rStart: 0.34,
      rEnd: 0.07
    },
    // 西主枝
    {
      pts: [
        [-0.05, 1.45, 0.05],
        [-1.25, 2.05, 0.25],
        [-2.35, 2.55, 0.35],
        [-3.15, 2.85, 0.25]
      ],
      rStart: 0.32,
      rEnd: 0.07
    },
    // 东北高枝
    {
      pts: [
        [0.02, 2.6, 0.02],
        [0.95, 3.35, -0.65],
        [1.85, 4.1, -1.2]
      ],
      rStart: 0.24,
      rEnd: 0.06
    },
    // 西北高枝
    {
      pts: [
        [-0.06, 2.8, 0.06],
        [-0.85, 3.55, 0.62],
        [-1.48, 4.2, 1.05]
      ],
      rStart: 0.24,
      rEnd: 0.06
    },
    // 西南低枝
    {
      pts: [
        [-0.14, 0.15, 0.05],
        [-1.35, 0.35, -0.65],
        [-2.45, 0.45, -1.3]
      ],
      rStart: 0.22,
      rEnd: 0.055
    },
    // 树根抓地 3 条粗根
    {
      pts: [
        [-0.35, -1.75, 0.25],
        [-1.15, -2.05, 0.78],
        [-1.85, -2.35, 1.25]
      ],
      rStart: 0.32,
      rEnd: 0.08
    },
    {
      pts: [
        [0.35, -1.75, 0.15],
        [1.25, -2.05, 0.65],
        [1.95, -2.38, 0.95]
      ],
      rStart: 0.3,
      rEnd: 0.08
    },
    {
      pts: [
        [0.05, -1.75, -0.35],
        [0.25, -2.1, -1.25],
        [-0.15, -2.4, -1.95]
      ],
      rStart: 0.3,
      rEnd: 0.08
    }
  ]

  branchCurves.forEach((b) => {
    const curve = new THREE.CatmullRomCurve3(b.pts.map((p) => new THREE.Vector3(...p)))
    const geo = createTaperedTube(curve, 24, 9, b.rStart, b.rEnd)
    const obj = createToonObject(geo, trunkMatOpts, 0.05)
    root.add(obj)
  })

  // ============ 3. 术力口日系色块树冠 ============
  const canopySpecs = [
    { pos: [0.0, 4.55, -0.15], r: 1.42, scale: [1.25, 0.75, 1.1], base: '#00D4FF', shadow: '#1D3FA6' },
    { pos: [-1.55, 3.85, 0.55], r: 1.18, scale: [1.2, 0.72, 1.05], base: '#1EF2B8', shadow: '#16527A' },
    { pos: [1.65, 3.75, -0.65], r: 1.15, scale: [1.18, 0.72, 1.05], base: '#38BDF8', shadow: '#1E3A8A' },
    { pos: [2.85, 3.05, -0.35], r: 1.05, scale: [1.25, 0.68, 1.0], base: '#00D4FF', shadow: '#1D4ED8' },
    { pos: [-2.75, 2.95, 0.25], r: 1.08, scale: [1.2, 0.68, 1.0], base: '#22D3EE', shadow: '#1E3A8A' },
    { pos: [0.65, 3.35, 1.05], r: 0.92, scale: [1.15, 0.68, 1.0], base: '#F8FAFC', shadow: '#94A3D8' },
    { pos: [-0.85, 3.45, -1.05], r: 0.98, scale: [1.2, 0.7, 1.0], base: '#3B82F6', shadow: '#172554' },
    { pos: [1.95, 2.45, 0.75], r: 0.78, scale: [1.15, 0.65, 0.95], base: '#1EF2B8', shadow: '#0F4C5C' },
    { pos: [-1.95, 2.25, -0.85], r: 0.82, scale: [1.15, 0.68, 0.95], base: '#38BDF8', shadow: '#1E3A8A' },
    { pos: [0.15, 5.15, -0.25], r: 0.76, scale: [1.2, 0.65, 1.0], base: '#FFFDF7', shadow: '#93C5FD' }
  ]

  canopySpecs.forEach((c, idx) => {
    const geo = new THREE.IcosahedronGeometry(c.r, 1)
    geo.scale(...c.scale)
    const cluster = createToonObject(
      geo,
      {
        baseColor: c.base,
        shadowColor: c.shadow,
        rimColor: '#FFFFFF',
        rimStrength: 0.9,
        halftoneStrength: 0.26
      },
      0.055
    )
    cluster.position.set(...c.pos)
    cluster.rotation.set(idx * 0.4, idx * 0.8, idx * 0.2)
    root.add(cluster)
    animatedParts.canopyClusters.push({ mesh: cluster, baseY: c.pos[1], phase: idx * 0.7 })
  })

  // ============ 4. 树根的黑龙（Auren） ============
  const dragonGroup = new THREE.Group()
  const dragonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.95, -2.05, 1.35),
    new THREE.Vector3(-2.35, -2.15, 0.15),
    new THREE.Vector3(-1.65, -2.25, -1.65),
    new THREE.Vector3(0.45, -2.35, -2.05),
    new THREE.Vector3(1.95, -2.25, -0.85),
    new THREE.Vector3(1.65, -2.15, 1.25),
    new THREE.Vector3(-0.35, -2.02, 1.85),
    new THREE.Vector3(-1.35, -1.78, 1.55)
  ])
  const dragonBodyGeo = createTaperedTube(dragonCurve, 44, 8, 0.08, 0.22)
  const dragonBody = createToonObject(
    dragonBodyGeo,
    { baseColor: '#1A1D2E', midColor: '#131624', shadowColor: '#090B14', rimColor: '#FFB800', rimStrength: 0.95 },
    0.04,
    '#090B14'
  )
  dragonGroup.add(dragonBody)

  // 龙背金色棘刺
  for (let i = 4; i <= 38; i += 3) {
    const t = i / 44
    const pt = dragonCurve.getPointAt(t)
    const finGeo = new THREE.ConeGeometry(0.06, 0.22, 4)
    const fin = createToonObject(
      finGeo,
      { baseColor: '#FFB800', shadowColor: '#B45309', rimColor: '#FFF7D6', rimStrength: 0.9, emissive: 0.15 },
      0.025
    )
    fin.position.copy(pt).add(new THREE.Vector3(0, 0.2, 0))
    fin.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.18
    dragonGroup.add(fin)
  }

  // 风格化龙头 + 两点金色龙瞳
  const headPos = dragonCurve.getPointAt(1.0)
  const headGeo = new THREE.OctahedronGeometry(0.28, 0)
  headGeo.scale(1.35, 0.72, 0.85)
  const dragonHead = createToonObject(
    headGeo,
    { baseColor: '#1D2033', shadowColor: '#090B14', rimColor: '#FFB800', rimStrength: 0.95 },
    0.035
  )
  dragonHead.position.copy(headPos)
  dragonHead.rotation.set(0.15, 0.55, 0.1)
  dragonGroup.add(dragonHead)

  const eyeMat = new THREE.MeshBasicMaterial({ color: '#FFD000' })
  const eyeGeo = new THREE.SphereGeometry(0.055, 8, 8)
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat)
  eyeL.position.copy(headPos).add(new THREE.Vector3(-0.14, 0.06, 0.2))
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat)
  eyeR.position.copy(headPos).add(new THREE.Vector3(0.06, 0.07, 0.24))
  dragonGroup.add(eyeL, eyeR)

  root.add(dragonGroup)
  animatedParts.dragonGroup = dragonGroup

  // ============ 5. 彩虹桥 Bifröst（Reso） ============
  const bifrostCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.32, 0.55, 0.32),
    new THREE.Vector3(1.65, 0.25, 0.98),
    new THREE.Vector3(2.85, -0.58, 1.55),
    new THREE.Vector3(4.35, -1.75, 2.35)
  ])
  const bifrostSegs = 40
  const halfWidth = 0.28
  const bPos = []
  const bUv = []
  const bIdx = []
  const upVec = new THREE.Vector3(0, 1, 0)

  for (let i = 0; i <= bifrostSegs; i++) {
    const t = i / bifrostSegs
    const pt = bifrostCurve.getPointAt(t)
    const tangent = bifrostCurve.getTangentAt(t).normalize()
    const side = new THREE.Vector3().crossVectors(tangent, upVec).normalize()
    const w = halfWidth * (1 + t * 0.45)

    const left = pt.clone().addScaledVector(side, -w)
    const right = pt.clone().addScaledVector(side, w)

    bPos.push(left.x, left.y, left.z, right.x, right.y, right.z)
    bUv.push(t, 0, t, 1)

    if (i < bifrostSegs) {
      const base = i * 2
      bIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
    }
  }
  const bifrostGeo = new THREE.BufferGeometry()
  bifrostGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3))
  bifrostGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bUv, 2))
  bifrostGeo.setIndex(bIdx)
  bifrostGeo.computeVertexNormals()

  const bifrostMat = createBifrostMaterial()
  const bifrostMesh = new THREE.Mesh(bifrostGeo, bifrostMat)
  root.add(bifrostMesh)
  animatedParts.bifrostMat = bifrostMat

  // ============ 6. 树顶乌鸦剪影（Corvyn） ============
  const crowGroup = new THREE.Group()
  crowGroup.position.set(0.35, 5.55, 0.15)
  const wingGeo = new THREE.ConeGeometry(0.18, 0.68, 3)
  wingGeo.rotateZ(Math.PI / 2.2)
  const wingL = createToonObject(
    wingGeo,
    { baseColor: '#1B223C', shadowColor: '#0E1224', rimColor: '#7DA2FF', rimStrength: 0.95 },
    0.025
  )
  wingL.position.set(-0.28, 0.08, 0)
  const wingR = wingL.clone()
  wingR.scale.x = -1
  wingR.position.set(0.28, 0.08, 0)
  const crowBody = createToonObject(
    new THREE.OctahedronGeometry(0.16, 0),
    { baseColor: '#1B223C', shadowColor: '#0E1224', rimColor: '#7DA2FF', rimStrength: 0.95 },
    0.025
  )
  crowGroup.add(wingL, wingR, crowBody)
  root.add(crowGroup)
  animatedParts.crowGroup = crowGroup

  // ============ 7. 树上奔跑的雪豹光影（Delanri，不解释、不介绍） ============
  const leopardCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-0.4, -1.5, 0.5),
      new THREE.Vector3(0.45, -0.3, 0.45),
      new THREE.Vector3(0.3, 1.1, 0.35),
      new THREE.Vector3(1.5, 2.2, 0.05),
      new THREE.Vector3(0.4, 3.2, 0.65),
      new THREE.Vector3(-1.3, 2.3, 0.6),
      new THREE.Vector3(-0.35, 0.6, -0.35)
    ],
    true
  )
  const leopardGroup = new THREE.Group()
  // 灵动几何剪影 + 异色双点（左蓝右灰白）
  const leopardBody = createToonObject(
    new THREE.OctahedronGeometry(0.16, 0),
    { baseColor: '#F8FAFC', shadowColor: '#94A3B8', rimColor: '#00D4FF', rimStrength: 1.0, emissive: 0.18 },
    0.025
  )
  leopardBody.scale.set(1.45, 0.72, 0.72)
  const eyeBlue = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), new THREE.MeshBasicMaterial({ color: '#00D4FF' }))
  eyeBlue.position.set(0.16, 0.04, 0.06)
  const eyeSilver = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), new THREE.MeshBasicMaterial({ color: '#E2E8F0' }))
  eyeSilver.position.set(0.16, 0.04, -0.06)
  leopardGroup.add(leopardBody, eyeBlue, eyeSilver)
  root.add(leopardGroup)
  animatedParts.snowLeopard = leopardGroup
  animatedParts.leopardCurve = leopardCurve

  // ============ 8. 九个可交互世界节点 ============
  WORLDS.forEach((world, idx) => {
    const nodeGroup = new THREE.Group()
    nodeGroup.position.set(...world.position)

    let geo
    if (world.shape === 'prism') geo = new THREE.OctahedronGeometry(0.36, 0)
    else if (world.shape === 'dragonCore') geo = new THREE.DodecahedronGeometry(0.32, 0)
    else if (world.shape === 'torus') geo = new THREE.TorusGeometry(0.28, 0.1, 10, 20)
    else if (world.shape === 'octa') geo = new THREE.OctahedronGeometry(0.3, 0)
    else if (world.shape === 'diamond') geo = new THREE.TetrahedronGeometry(0.34, 0)
    else if (world.shape === 'cube') geo = new THREE.BoxGeometry(0.42, 0.42, 0.42)
    else geo = new THREE.IcosahedronGeometry(0.22, 0)

    const isVacant = world.status === 'VACANT'
    const coreObj = createToonObject(
      geo,
      {
        baseColor: world.color,
        shadowColor: '#121526',
        rimColor: '#FFFFFF',
        rimStrength: 0.95,
        emissive: isVacant ? 0.05 : 0.22
      },
      isVacant ? 0.03 : 0.045
    )
    nodeGroup.add(coreObj)

    // 外圈赛璐璐轨道环
    const ringGeo = new THREE.TorusGeometry(isVacant ? 0.36 : 0.52, 0.025, 6, 28)
    const ringMat = new THREE.MeshBasicMaterial({
      color: isVacant ? '#121526' : world.accent
    })
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.rotation.x = Math.PI / 2.6
    ring.rotation.y = idx * 0.6
    nodeGroup.add(ring)

    // 隐形大碰撞球，方便鼠标精准悬停与点击
    const hitGeo = new THREE.SphereGeometry(0.62, 10, 10)
    const hitMat = new THREE.MeshBasicMaterial({ visible: false })
    const hitMesh = new THREE.Mesh(hitGeo, hitMat)
    hitMesh.userData.world = world
    hitMesh.userData.nodeGroup = nodeGroup
    nodeGroup.add(hitMesh)

    nodeGroup.userData = {
      world,
      baseY: world.position[1],
      phase: idx * 0.85,
      coreObj,
      ring,
      hoverScale: 1
    }

    root.add(nodeGroup)
    interactiveNodes.push(hitMesh)
  })

  // ============ 9. 术力口日系飘浮几何装饰粒子 ============
  const pColors = ['#FF2A6D', '#00D4FF', '#FFE600', '#121526', '#1EF2B8']
  for (let i = 0; i < 36; i++) {
    const angle = (i / 36) * Math.PI * 2 + Math.random() * 0.4
    const radius = 3.2 + Math.random() * 3.8
    const y = -2.8 + Math.random() * 8.6

    const kind = i % 3
    let pGeo
    if (kind === 0) pGeo = new THREE.OctahedronGeometry(0.08 + Math.random() * 0.07, 0)
    else if (kind === 1) pGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11)
    else pGeo = new THREE.TorusGeometry(0.11, 0.022, 6, 12)

    const col = pColors[i % pColors.length]
    const mesh = new THREE.Mesh(pGeo, new THREE.MeshBasicMaterial({ color: col }))
    mesh.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
    mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3)
    root.add(mesh)
    animatedParts.particles.push({
      mesh,
      baseY: y,
      speed: 0.4 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2
    })
  }

  // 整体稍微下移居中
  root.position.y = -0.85

  return { root, interactiveNodes, animatedParts }
}

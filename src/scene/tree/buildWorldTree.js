import * as THREE from 'three'
import {
  createBacklitBarkMaterial,
  createBacklitFoliageMaterial
} from '../materials/sculptureToon.js'

/**
 * 确定性伪随机数，确保每次打开都生成最平衡美观的巨伞古树形态
 */
function createRng(seed = 20261201) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/**
 * 将多个 BufferGeometry 合并成一个，几百根枝干只需 1 次 DrawCall
 */
function mergeGeometries(geos) {
  let totalVerts = 0
  let totalIndices = 0
  for (const g of geos) {
    totalVerts += g.attributes.position.count
    totalIndices += g.index ? g.index.count : g.attributes.position.count
  }

  const positions = new Float32Array(totalVerts * 3)
  const normals = new Float32Array(totalVerts * 3)
  const indices = new Uint32Array(totalIndices)

  let vOffset = 0
  let iOffset = 0

  for (const g of geos) {
    const pos = g.attributes.position.array
    const norm = g.attributes.normal.array
    positions.set(pos, vOffset * 3)
    normals.set(norm, vOffset * 3)

    if (g.index) {
      const idx = g.index.array
      for (let i = 0; i < idx.length; i++) {
        indices[iOffset + i] = idx[i] + vOffset
      }
      iOffset += idx.length
    } else {
      const count = g.attributes.position.count
      for (let i = 0; i < count; i++) {
        indices[iOffset + i] = vOffset + i
      }
      iOffset += count
    }

    vOffset += g.attributes.position.count
    g.dispose()
  }

  const merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  merged.setIndex(new THREE.BufferAttribute(indices, 1))
  return merged
}

/**
 * 带有机沟壑起伏的变径枝干几何体
 */
function buildBranchTube(
  curve,
  tubularSegs,
  radialSegs,
  rStart,
  rEnd,
  { gnarl = 0.08, twist = 1.6, fluteFreq = 5 } = {}
) {
  const frames = curve.computeFrenetFrames(tubularSegs, false)
  const positions = []
  const indices = []

  const P = new THREE.Vector3()
  const N = new THREE.Vector3()

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs
    curve.getPointAt(t, P)
    // 根部/基部略微外扩的古树收腰曲线
    const flare = i === 0 ? 1.12 : 1.0
    const baseR = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.78)) * flare
    const normal = frames.normals[i]
    const binormal = frames.binormals[i]

    for (let j = 0; j <= radialSegs; j++) {
      const v = (j / radialSegs) * Math.PI * 2
      const cos = -Math.cos(v)
      const sin = Math.sin(v)

      N.set(
        cos * normal.x + sin * binormal.x,
        cos * normal.y + sin * binormal.y,
        cos * normal.z + sin * binormal.z
      ).normalize()

      const groove = 1.0 + Math.sin(v * fluteFreq + t * Math.PI * twist) * gnarl
      const r = baseR * groove
      positions.push(P.x + r * N.x, P.y + r * N.y, P.z + r * N.z)
    }
  }

  for (let j = 1; j <= tubularSegs; j++) {
    for (let i = 1; i <= radialSegs; i++) {
      const a = (radialSegs + 1) * (j - 1) + (i - 1)
      const b = (radialSegs + 1) * j + (i - 1)
      const c = (radialSegs + 1) * j + i
      const d = (radialSegs + 1) * (j - 1) + i
      indices.push(a, b, d, b, c, d)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

/**
 * 构建巨伞古树（纯代码多级分形 + 盘根错节 + InstancedMesh 层次叶簇 + 满树星光点）
 */
export function buildWorldTree() {
  const rng = createRng(771931)
  const root = new THREE.Group()
  const branchGeos = []
  const foliageAnchors = [] // 记录枝梢坐标用来铺设叶簇和星光

  // ============ 1. 短粗拧结主干（由主躯干 + 5 股扭转木筋拧成） ============
  const coreCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, -1.65, 0.0),
    new THREE.Vector3(-0.14, -0.35, 0.08),
    new THREE.Vector3(0.1, 1.15, -0.06),
    new THREE.Vector3(0.0, 2.55, 0.0)
  ])
  branchGeos.push(
    buildBranchTube(coreCurve, 18, 14, 1.38, 0.82, {
      gnarl: 0.14,
      twist: 2.2,
      fluteFreq: 6
    })
  )

  for (let k = 0; k < 5; k++) {
    const a0 = (k / 5) * Math.PI * 2 + 0.3
    const a1 = a0 + 0.85
    const strand = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a0) * 1.15, -1.6, Math.sin(a0) * 1.05),
      new THREE.Vector3(Math.cos(a0 + 0.35) * 0.78, -0.2, Math.sin(a0 + 0.35) * 0.72),
      new THREE.Vector3(Math.cos(a1 - 0.2) * 0.58, 1.15, Math.sin(a1 - 0.2) * 0.54),
      new THREE.Vector3(Math.cos(a1) * 0.42, 2.45, Math.sin(a1) * 0.4)
    ])
    branchGeos.push(
      buildBranchTube(strand, 16, 8, 0.48, 0.22, {
        gnarl: 0.1,
        twist: 1.8,
        fluteFreq: 4
      })
    )
  }

  // ============ 2. 爪状铺开的盘根错节粗根系（14 条主根 + 辅根） ============
  const rootCount = 14
  for (let i = 0; i < rootCount; i++) {
    const baseAngle = (i / rootCount) * Math.PI * 2 + (rng() - 0.5) * 0.24
    const reach = 3.1 + rng() * 2.4
    const bend = (rng() - 0.5) * 0.55
    const r0 = 0.46 + rng() * 0.22

    const p0 = new THREE.Vector3(Math.cos(baseAngle) * 0.68, -0.45 + rng() * 0.45, Math.sin(baseAngle) * 0.62)
    const p1 = new THREE.Vector3(
      Math.cos(baseAngle + bend * 0.35) * (reach * 0.38),
      -1.08 + rng() * 0.16,
      Math.sin(baseAngle + bend * 0.35) * (reach * 0.36)
    )
    const p2 = new THREE.Vector3(
      Math.cos(baseAngle + bend * 0.75) * (reach * 0.72),
      -1.42 + rng() * 0.14,
      Math.sin(baseAngle + bend * 0.75) * (reach * 0.68)
    )
    const p3 = new THREE.Vector3(
      Math.cos(baseAngle + bend) * reach,
      -1.72,
      Math.sin(baseAngle + bend) * (reach * 0.92)
    )

    const rCurve = new THREE.CatmullRomCurve3([p0, p1, p2, p3])
    branchGeos.push(
      buildBranchTube(rCurve, 14, 7, r0, 0.07, {
        gnarl: 0.12,
        twist: 1.5,
        fluteFreq: 4
      })
    )

    // 部分粗根再分出一条抓地副根
    if (i % 2 === 0) {
      const subAngle = baseAngle + (rng() > 0.5 ? 0.35 : -0.35)
      const subCurve = new THREE.CatmullRomCurve3([
        p1.clone(),
        p1.clone().add(new THREE.Vector3(Math.cos(subAngle) * 1.15, -0.32, Math.sin(subAngle) * 1.05)),
        p1.clone().add(new THREE.Vector3(Math.cos(subAngle) * 2.15, -0.62, Math.sin(subAngle) * 1.95))
      ])
      branchGeos.push(buildBranchTube(subCurve, 8, 6, r0 * 0.48, 0.05, { gnarl: 0.08 }))
    }
  }

  // ============ 3. 四级递归分形枝干：宽伞型雄浑铺开 ============
  function growBranch(origin, dir, length, radius, depth) {
    const mid1 = origin
      .clone()
      .addScaledVector(dir, length * 0.38)
      .add(new THREE.Vector3((rng() - 0.5) * length * 0.18, length * 0.08, (rng() - 0.5) * length * 0.18))

    const mid2 = origin
      .clone()
      .addScaledVector(dir, length * 0.74)
      .add(new THREE.Vector3((rng() - 0.5) * length * 0.22, length * 0.12, (rng() - 0.5) * length * 0.22))

    const tip = origin
      .clone()
      .addScaledVector(dir, length)
      .add(new THREE.Vector3((rng() - 0.5) * length * 0.16, length * 0.06, (rng() - 0.5) * length * 0.16))

    // 限制树冠底缘不过低、整体呈壮阔巨伞
    if (tip.y < 1.35) tip.y = 1.35 + rng() * 0.45

    const endRadius = radius * (depth === 1 ? 0.56 : 0.52)
    const segs = depth === 1 ? 12 : depth === 2 ? 9 : 6
    const radSegs = depth === 1 ? 8 : depth === 2 ? 6 : 5

    const curve = new THREE.CatmullRomCurve3([origin.clone(), mid1, mid2, tip])
    branchGeos.push(
      buildBranchTube(curve, segs, radSegs, radius, endRadius, {
        gnarl: depth === 1 ? 0.1 : 0.05,
        twist: 1.2,
        fluteFreq: 4
      })
    )

    if (depth >= 3) {
      foliageAnchors.push({ pos: tip.clone(), weight: depth === 3 ? 1.15 : 0.85 })
      if (depth === 3) {
        foliageAnchors.push({ pos: mid2.clone(), weight: 0.9 })
      }
    }

    if (depth >= 4) return

    const childCount = depth === 1 ? 3 : depth === 2 ? 3 : 2
    for (let c = 0; c < childCount; c++) {
      const startT = depth === 1 ? 0.52 + c * 0.22 : 0.62 + c * 0.18
      const childOrigin = curve.getPointAt(Math.min(0.98, startT))

      // 保持横向伞状张力，同时在顶部隆起圆润华盖
      const spreadYaw = ((c - (childCount - 1) * 0.5) * 0.78) + (rng() - 0.5) * 0.42
      const childDir = dir.clone()
      childDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), spreadYaw)
      childDir.y += (depth === 1 ? 0.18 : 0.24) + (rng() - 0.5) * 0.28
      // 压扁一点 Z 轴深度，让正面视角轮廓极度饱满壮观
      childDir.z *= 0.82
      childDir.normalize()

      const childLen = length * (0.64 + rng() * 0.16)
      const childRad = THREE.MathUtils.lerp(radius, endRadius, startT) * 0.78
      growBranch(childOrigin, childDir, childLen, childRad, depth + 1)
    }
  }

  // 8 条主枝呈宽阔巨伞四散撑开（左右大跨度 + 顶部华盖）
  const primarySpecs = [
    { angle: 0.04, elev: 0.28, len: 4.55, r: 0.48, y: 2.15 }, // 右大横枝
    { angle: Math.PI - 0.06, elev: 0.26, len: 4.65, r: 0.5, y: 2.1 }, // 左大横枝
    { angle: 0.48, elev: 0.48, len: 4.25, r: 0.44, y: 2.35 }, // 右前上枝
    { angle: Math.PI - 0.46, elev: 0.46, len: 4.3, r: 0.45, y: 2.3 }, // 左前上枝
    { angle: -0.52, elev: 0.46, len: 4.15, r: 0.42, y: 2.35 }, // 右后上枝
    { angle: Math.PI + 0.54, elev: 0.48, len: 4.2, r: 0.43, y: 2.35 }, // 左后上枝
    { angle: 1.35, elev: 0.76, len: 3.65, r: 0.4, y: 2.5 }, // 顶冠前中枝
    { angle: -1.45, elev: 0.8, len: 3.75, r: 0.4, y: 2.5 } // 顶冠后中枝
  ]

  primarySpecs.forEach((ps) => {
    const start = new THREE.Vector3(Math.cos(ps.angle) * 0.35, ps.y, Math.sin(ps.angle) * 0.3)
    const dir = new THREE.Vector3(
      Math.cos(ps.angle) * Math.cos(ps.elev),
      Math.sin(ps.elev),
      Math.sin(ps.angle) * Math.cos(ps.elev) * 0.78
    ).normalize()
    growBranch(start, dir, ps.len, ps.r, 1)
  })

  const mergedBarkGeo = mergeGeometries(branchGeos)
  const barkMesh = new THREE.Mesh(mergedBarkGeo, createBacklitBarkMaterial())
  root.add(barkMesh)

  // ============ 4. 层次感三渲二叶簇树冠（InstancedMesh 900+ 簇） ============
  // 做一个轻微有机变形的叶簇原型几何体，拒绝生硬圆球和扁石板
  const clusterBaseGeo = new THREE.IcosahedronGeometry(1.0, 1)
  const cPos = clusterBaseGeo.attributes.position
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i)
    const y = cPos.getY(i)
    const z = cPos.getZ(i)
    const bump = 1.0 + 0.22 * Math.sin(x * 3.7 + y * 2.9) * Math.cos(z * 3.3)
    cPos.setXYZ(i, x * bump * 1.18, y * bump * 0.78, z * bump * 1.08)
  }
  clusterBaseGeo.computeVertexNormals()

  const clusters = []
  for (const anchor of foliageAnchors) {
    const subCount = anchor.weight > 1.0 ? 4 : 3
    for (let s = 0; s < subCount; s++) {
      const offset = new THREE.Vector3(
        (rng() - 0.5) * 1.65,
        (rng() - 0.35) * 0.95,
        (rng() - 0.5) * 1.35
      )
      const pos = anchor.pos.clone().add(offset)
      // 保持底部枝干剪影的通透空间，不糊住树干
      const horizDist = Math.hypot(pos.x, pos.z)
      if (pos.y < 2.25 && horizDist < 2.6) continue

      const scale = (0.42 + rng() * 0.48) * anchor.weight
      clusters.push({
        pos,
        scaleX: scale * (1.05 + rng() * 0.35),
        scaleY: scale * (0.72 + rng() * 0.28),
        scaleZ: scale * (0.95 + rng() * 0.3),
        rotX: rng() * Math.PI,
        rotY: rng() * Math.PI,
        rotZ: rng() * Math.PI,
        shade: (rng() - 0.5) * 2.0
      })
    }
  }

  const foliageMat = createBacklitFoliageMaterial()
  const instancedFoliage = new THREE.InstancedMesh(clusterBaseGeo, foliageMat, clusters.length)
  const dummy = new THREE.Object3D()
  const shadeArray = new Float32Array(clusters.length)

  clusters.forEach((c, idx) => {
    dummy.position.copy(c.pos)
    dummy.rotation.set(c.rotX, c.rotY, c.rotZ)
    dummy.scale.set(c.scaleX, c.scaleY, c.scaleZ)
    dummy.updateMatrix()
    instancedFoliage.setMatrixAt(idx, dummy.matrix)
    shadeArray[idx] = c.shade
  })
  instancedFoliage.instanceMatrix.needsUpdate = true
  clusterBaseGeo.setAttribute('aShade', new THREE.InstancedBufferAttribute(shadeArray, 1))
  root.add(instancedFoliage)

  // ============ 5. 树冠里散落的星光点（暖白 + 冰蓝微光，含未来世界亮星） ============
  const starCount = 140
  const starPositions = new Float32Array(starCount * 3)
  const starSizes = new Float32Array(starCount)
  const starPhases = new Float32Array(starCount)
  const starColors = new Float32Array(starCount * 3)

  const warmGlow = new THREE.Color('#FFF1CC')
  const iceGlow = new THREE.Color('#CBEBFF')

  for (let i = 0; i < starCount; i++) {
    const pick = clusters[Math.floor(rng() * clusters.length)]
    const p = pick.pos
      .clone()
      .add(new THREE.Vector3((rng() - 0.5) * 1.1, (rng() - 0.5) * 0.75, 0.35 + rng() * 0.9))

    starPositions[i * 3] = p.x
    starPositions[i * 3 + 1] = p.y
    starPositions[i * 3 + 2] = p.z

    const isMajor = i < 14
    starSizes[i] = isMajor ? 28.0 + rng() * 18.0 : 10.0 + rng() * 14.0
    starPhases[i] = rng() * Math.PI * 2

    const col = rng() > 0.38 ? warmGlow : iceGlow
    starColors[i * 3] = col.r
    starColors[i * 3 + 1] = col.g
    starColors[i * 3 + 2] = col.b
  }

  const starGeo = new THREE.BufferGeometry()
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3))
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1))
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1))
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColors, 3))

  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      attribute vec3 aColor;
      uniform float uTime;
      uniform float uPixelRatio;

      varying vec3 vColor;
      varying float vTwinkle;

      void main() {
        vColor = aColor;
        vTwinkle = 0.65 + 0.35 * sin(uTime * 1.8 + aPhase);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (18.0 / max(1.0, -mvPosition.z)) * (0.85 + 0.25 * vTwinkle);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vTwinkle;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;

        // 明亮星核 + 柔和光晕
        float core = exp(-d * 13.0);
        float halo = exp(-d * 4.5) * 0.65;
        float alpha = clamp((core + halo) * vTwinkle, 0.0, 1.0);
        vec3 col = mix(vColor, vec3(1.0), core * 0.75);

        gl_FragColor = vec4(col, alpha);
      }
    `
  })
  const starPoints = new THREE.Points(starGeo, starMat)
  root.add(starPoints)

  // ============ 6. 脚下柔和起伏的暗蓝青丘陵底座（取代浮空岩岛和杂乱网格） ============
  const hillGeo = new THREE.PlaneGeometry(54, 34, 48, 32)
  hillGeo.rotateX(-Math.PI / 2)
  const hPos = hillGeo.attributes.position
  for (let i = 0; i < hPos.count; i++) {
    const x = hPos.getX(i)
    const z = hPos.getZ(i)
    const r = Math.hypot(x, z)
    // 树根中心微隆，两侧轻伏，远处平滑沉入雾气
    const mound = Math.exp(-r * r * 0.045) * 0.52
    const wave = Math.sin(x * 0.35) * Math.cos(z * 0.3) * 0.14
    hPos.setY(i, -1.75 + mound + wave)
  }
  hillGeo.computeVertexNormals()

  const hillMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uCenterColor: { value: new THREE.Color('#1B3345') },
      uEdgeColor: { value: new THREE.Color('#07131E') },
      uGlowColor: { value: new THREE.Color('#6FA3C7') }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCenterColor;
      uniform vec3 uEdgeColor;
      uniform vec3 uGlowColor;
      varying vec3 vWorldPos;
      varying vec3 vNormal;

      void main() {
        float dist = length(vWorldPos.xz);
        vec3 col = mix(uCenterColor, uEdgeColor, smoothstep(2.0, 14.0, dist));
        // 树后逆光洒在草坡边缘的微弱冷蓝光
        float rim = smoothstep(8.0, 1.5, length(vWorldPos.xz - vec2(0.0, -3.0)));
        col = mix(col, uGlowColor, rim * 0.25);
        float alpha = 1.0 - smoothstep(10.0, 24.0, dist);
        gl_FragColor = vec4(col, alpha);
      }
    `
  })
  const hillMesh = new THREE.Mesh(hillGeo, hillMat)
  root.add(hillMesh)

  return {
    root,
    uniforms: {
      starTime: starMat.uniforms.uTime
    }
  }
}

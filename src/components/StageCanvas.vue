<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import defaultSceneConfig from '../data/sceneConfig.json'
import { createUnrealSpace } from '../scene/sky/createUnrealSpace.js'
import { loadWorldTree } from '../scene/tree/loadWorldTree.js'
import { createOuterOutlineOverlayMaterial } from '../scene/materials/sculptureToon.js'

const containerRef = ref(null)

let renderer
let scene
let camera
let controls
let animId
let gui = null
let disposed = false

function buildInitialConfig(raw) {
  const cfg = JSON.parse(JSON.stringify(raw))
  cfg.style = {
    outerOutlineEnabled: true,
    outerOutlineWidth: 1.5,
    outerOutlineColor: '#3A5070',
    outerOutlineOpacity: 0.78,
    outlineTrunk: false,
    outlineBranches: false,
    outlineLeaves: false,
    outlineWidth: 1.0,
    outlineColor: '#3A5070',
    steps: 3,
    trunkSoftness: 0.02,
    leavesSoftness: 0.06,
    ...(cfg.style || {})
  }
  cfg.fog = {
    height: 0.0,
    spread: 1.0,
    softness: 0.45,
    ...(cfg.fog || {})
  }
  cfg.tree = {
    trunkThickness: 1.65,
    rootLength: 1.0,
    rootCount: 11,
    vineEnabled: true,
    vineCount: 14,
    vineLength: 1.0,
    vineThickness: 1.0,
    vineCurve: 1.0,
    ...(cfg.tree || {})
  }
  return cfg
}

onMounted(() => {
  const el = containerRef.value
  if (!el) return

  const config = buildInitialConfig(defaultSceneConfig)
  const w = el.clientWidth
  const h = el.clientHeight
  const dpr = Math.min(window.devicePixelRatio, 2)

  scene = new THREE.Scene()
  scene.background = new THREE.Color(config.fog.midSkyColor)

  camera = new THREE.PerspectiveCamera(config.camera.fov, w / h, 0.1, 240)
  camera.position.set(config.camera.x, config.camera.y, config.camera.z)
  camera.lookAt(config.camera.targetX, config.camera.targetY, config.camera.targetZ)

  renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance'
  })
  renderer.setSize(w, h)
  renderer.setPixelRatio(dpr)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  el.appendChild(renderer.domElement)

  controls = new OrbitControls(camera, renderer.domElement)
  controls.target.set(config.camera.targetX, config.camera.targetY, config.camera.targetZ)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.enableRotate = false
  controls.enablePan = false
  controls.enableZoom = import.meta.env.DEV
  controls.minDistance = 5.0
  controls.maxDistance = 36.0
  controls.update()

  const space = createUnrealSpace(config.fog)
  scene.add(space.group)

  // 整棵树最外层外轮廓描边通道（含透明叶形裁剪的剪影遮罩 + 全屏外扩叠层）
  const maskRT = new THREE.WebGLRenderTarget(
    Math.max(1, Math.floor(w * dpr)),
    Math.max(1, Math.floor(h * dpr)),
    {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat
    }
  )
  const overlayScene = new THREE.Scene()
  const overlayCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const overlayGeo = new THREE.PlaneGeometry(2, 2)
  const overlayMat = createOuterOutlineOverlayMaterial(maskRT.texture, config.style)
  overlayMat.uniforms.uTexelSize.value.set(1 / (w * dpr), 1 / (h * dpr))
  overlayMat.uniforms.uWidth.value = config.style.outerOutlineWidth * dpr
  overlayScene.add(new THREE.Mesh(overlayGeo, overlayMat))

  let loadedTree = null

  function syncLightUniforms() {
    if (!loadedTree) return
    const dir = new THREE.Vector3(config.light.x, config.light.y, config.light.z)
    if (dir.lengthSq() > 0.0001) dir.normalize()
    const { bark, leaves } = loadedTree.materials
    if (bark) {
      bark.uniforms.uLightDir.value.copy(dir)
      bark.uniforms.uLightIntensity.value = config.light.intensity
    }
    if (leaves) {
      leaves.uniforms.uLightDir.value.copy(dir)
      leaves.uniforms.uLightIntensity.value = config.light.intensity
    }
  }

  function syncToonUniforms() {
    if (!loadedTree) return
    const { bark, leaves } = loadedTree.materials
    ;[bark, leaves].forEach((mat) => {
      if (!mat) return
      mat.uniforms.uMidThreshold.value = config.toon.midThreshold
      mat.uniforms.uHighThreshold.value = config.toon.highThreshold
      mat.uniforms.uHighlight.value.set(config.toon.highlightColor)
      mat.uniforms.uMid.value.set(config.toon.midColor)
      mat.uniforms.uShadow.value.set(config.toon.shadowColor)
    })
  }

  function syncStyleUniforms() {
    const curDpr = renderer.getPixelRatio()
    overlayMat.uniforms.uWidth.value = config.style.outerOutlineWidth * curDpr
    overlayMat.uniforms.uColor.value.set(config.style.outerOutlineColor)
    overlayMat.uniforms.uOpacity.value = config.style.outerOutlineOpacity

    if (!loadedTree) return
    const { bark, outline, leaves } = loadedTree.materials
    const stepsNum = Number(config.style.steps)

    if (bark) {
      bark.uniforms.uSteps.value = stepsNum
      bark.uniforms.uSoftness.value = config.style.trunkSoftness
      bark.uniforms.uOutline.value.set(config.style.outlineColor)
    }
    if (outline) {
      outline.uniforms.uOutlineTrunk.value = config.style.outlineTrunk ? 1.0 : 0.0
      outline.uniforms.uOutlineBranches.value = config.style.outlineBranches ? 1.0 : 0.0
      outline.uniforms.uOutlineWidth.value = config.style.outlineWidth
      outline.uniforms.uOutlineColor.value.set(config.style.outlineColor)
    }
    if (leaves) {
      leaves.uniforms.uSteps.value = stepsNum
      leaves.uniforms.uSoftness.value = config.style.leavesSoftness
      leaves.uniforms.uOutlineLeaves.value = config.style.outlineLeaves ? 1.0 : 0.0
      leaves.uniforms.uOutlineWidth.value = config.style.outlineWidth
      leaves.uniforms.uOutlineColor.value.set(config.style.outlineColor)
    }
  }

  function syncFogUniforms() {
    scene.background.set(config.fog.midSkyColor)
    space.uniforms.uHorizon.value.set(config.fog.horizonColor)
    space.uniforms.uMid.value.set(config.fog.midSkyColor)
    space.uniforms.uZenith.value.set(config.fog.zenithColor)
    space.uniforms.uMistOpacity.value = config.fog.opacity
    space.uniforms.uSoftness.value = config.fog.softness

    if (loadedTree?.materials.bark) {
      loadedTree.materials.bark.uniforms.uMistColor.value.set(config.fog.color)
      loadedTree.materials.bark.uniforms.uMistOpacity.value = config.fog.opacity
    }
    if (loadedTree?.materials.outline) {
      loadedTree.materials.outline.uniforms.uMistColor.value.set(config.fog.color)
      loadedTree.materials.outline.uniforms.uMistOpacity.value = config.fog.opacity
    }
    if (loadedTree?.mistUniforms) {
      loadedTree.mistUniforms.uInnerColor.value.set(config.fog.color)
      loadedTree.mistUniforms.uHorizonColor.value.set(config.fog.horizonColor)
      loadedTree.mistUniforms.uOpacity.value = config.fog.opacity
    }
    loadedTree?.updateMistLayout(config.fog.height, config.fog.spread)
  }

  function syncCameraFromConfig() {
    camera.position.set(config.camera.x, config.camera.y, config.camera.z)
    controls.target.set(config.camera.targetX, config.camera.targetY, config.camera.targetZ)
    camera.fov = config.camera.fov
    camera.updateProjectionMatrix()
    controls.update()
  }

  function rebuildVinesFromConfig() {
    loadedTree?.rebuildVines({
      enabled: config.tree.vineEnabled,
      count: config.tree.vineCount,
      lengthScale: config.tree.vineLength,
      thicknessScale: config.tree.vineThickness,
      curveScale: config.tree.vineCurve
    })
  }

  function exportConfigJson() {
    const jsonText = JSON.stringify(config, null, 2)
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'sceneConfig.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  async function initDevGui() {
    if (!import.meta.env.DEV) return
    const { default: GUI } = await import('lil-gui')
    if (disposed) return

    gui = new GUI({ title: 'Yggdrasil 调参面板（仅开发可见）', width: 295 })

    // 1. 外轮廓描边（整棵树最外层剪影）
    const outerFolder = gui.addFolder('外轮廓描边（整棵树最外层）')
    outerFolder.add(config.style, 'outerOutlineEnabled').name('外轮廓开关')
    outerFolder.add(config.style, 'outerOutlineWidth', 0.5, 8.0, 0.25).name('外轮廓粗细 (px)').onChange(syncStyleUniforms)
    outerFolder.addColor(config.style, 'outerOutlineColor').name('外轮廓颜色').onChange(syncStyleUniforms)
    outerFolder.add(config.style, 'outerOutlineOpacity', 0.0, 1.0, 0.02).name('外轮廓透明度').onChange(syncStyleUniforms)

    // 2. 榕树垂枝（气生根）
    const vineFolder = gui.addFolder('榕树垂枝（气生根）')
    vineFolder.add(config.tree, 'vineEnabled').name('垂枝开关').onChange(rebuildVinesFromConfig)
    vineFolder.add(config.tree, 'vineCount', 0, 80, 1).name('垂枝数量').onFinishChange(rebuildVinesFromConfig)
    vineFolder.add(config.tree, 'vineLength', 0.3, 1.8, 0.05).name('垂枝长度').onFinishChange(rebuildVinesFromConfig)
    vineFolder.add(config.tree, 'vineThickness', 0.4, 2.2, 0.05).name('垂枝粗细').onFinishChange(rebuildVinesFromConfig)
    vineFolder.add(config.tree, 'vineCurve', 0.0, 2.5, 0.05).name('垂枝弯曲柔和度').onFinishChange(rebuildVinesFromConfig)

    // 3. 画风（内部描边与三渲二）
    const styleFolder = gui.addFolder('画风（内部描边与三渲二）')
    styleFolder.add(config.style, 'outlineTrunk').name('主干与盘根描边').onChange(syncStyleUniforms)
    styleFolder.add(config.style, 'outlineBranches').name('大枝描边').onChange(syncStyleUniforms)
    styleFolder.add(config.style, 'outlineLeaves').name('树冠叶缘描边').onChange(syncStyleUniforms)
    styleFolder.add(config.style, 'outlineWidth', 0, 3.0, 0.05).name('内部描边粗细').onChange(syncStyleUniforms)
    styleFolder.addColor(config.style, 'outlineColor').name('内部描边颜色').onChange(syncStyleUniforms)
    styleFolder.add(config.style, 'steps', { '2 阶': 2, '3 阶': 3 }).name('色阶数').onChange(syncStyleUniforms)
    styleFolder.add(config.style, 'trunkSoftness', 0.002, 0.35, 0.005).name('树干明暗软硬').onChange(syncStyleUniforms)
    styleFolder.add(config.style, 'leavesSoftness', 0.002, 0.35, 0.005).name('树冠明暗软硬').onChange(syncStyleUniforms)

    // 4. 雾与蓝色背景
    const fogFolder = gui.addFolder('雾与蓝色背景')
    fogFolder.add(config.fog, 'opacity', 0, 1.4, 0.02).name('雾浓度').onChange(syncFogUniforms)
    fogFolder.add(config.fog, 'height', -1.2, 2.0, 0.05).name('雾层高度').onChange(syncFogUniforms)
    fogFolder.add(config.fog, 'spread', 0.3, 2.2, 0.05).name('雾层错落起伏').onChange(syncFogUniforms)
    fogFolder.add(config.fog, 'softness', 0.0, 1.0, 0.02).name('地平线柔和度').onChange(syncFogUniforms)
    fogFolder.addColor(config.fog, 'color').name('根底雾颜色').onChange(syncFogUniforms)
    fogFolder.addColor(config.fog, 'horizonColor').name('地平雾光色').onChange(syncFogUniforms)
    fogFolder.addColor(config.fog, 'midSkyColor').name('中空蓝').onChange(syncFogUniforms)
    fogFolder.addColor(config.fog, 'zenithColor').name('高空深蓝').onChange(syncFogUniforms)

    // 5. 光照
    const lightFolder = gui.addFolder('光照')
    lightFolder.add(config.light, 'x', -1.5, 1.5, 0.02).name('光源方向 X').onChange(syncLightUniforms)
    lightFolder.add(config.light, 'y', -0.5, 1.5, 0.02).name('光源方向 Y').onChange(syncLightUniforms)
    lightFolder.add(config.light, 'z', -1.5, 1.5, 0.02).name('光源方向 Z').onChange(syncLightUniforms)
    lightFolder.add(config.light, 'intensity', 0.4, 2.2, 0.02).name('光照强度').onChange(syncLightUniforms)

    // 6. 三渲二色阶
    const toonFolder = gui.addFolder('三渲二明暗与色阶')
    toonFolder.add(config.toon, 'midThreshold', -0.8, 0.5, 0.01).name('暗部→中间调分界').onChange(syncToonUniforms)
    toonFolder.add(config.toon, 'highThreshold', -0.2, 1.0, 0.01).name('中间调→受光分界').onChange(syncToonUniforms)
    toonFolder.addColor(config.toon, 'highlightColor').name('受光面颜色').onChange(syncToonUniforms)
    toonFolder.addColor(config.toon, 'midColor').name('中间调颜色').onChange(syncToonUniforms)
    toonFolder.addColor(config.toon, 'shadowColor').name('暗部颜色').onChange(syncToonUniforms)

    // 7. 镜头
    const camFolder = gui.addFolder('镜头')
    const devState = {
      freeCamera: false,
      captureCamera() {
        config.camera.x = Number(camera.position.x.toFixed(2))
        config.camera.y = Number(camera.position.y.toFixed(2))
        config.camera.z = Number(camera.position.z.toFixed(2))
        config.camera.targetX = Number(controls.target.x.toFixed(2))
        config.camera.targetY = Number(controls.target.y.toFixed(2))
        config.camera.targetZ = Number(controls.target.z.toFixed(2))
        camControllers.forEach((c) => c.updateDisplay())
      }
    }
    camFolder.add(devState, 'freeCamera').name('自由视角（拖拽找机位）').onChange((enabled) => {
      controls.enableRotate = enabled
      controls.enablePan = enabled
      controls.enableZoom = true
    })
    camFolder.add(devState, 'captureCamera').name('记录当前机位')

    const camControllers = [
      camFolder.add(config.camera, 'x', -15, 15, 0.1).name('镜头 X').onChange(syncCameraFromConfig),
      camFolder.add(config.camera, 'y', -6, 12, 0.1).name('镜头高度 Y').onChange(syncCameraFromConfig),
      camFolder.add(config.camera, 'z', 5, 32, 0.1).name('镜头距离 Z').onChange(syncCameraFromConfig),
      camFolder.add(config.camera, 'targetX', -8, 8, 0.1).name('朝向 X').onChange(syncCameraFromConfig),
      camFolder.add(config.camera, 'targetY', -4, 8, 0.1).name('朝向高度 Y').onChange(syncCameraFromConfig),
      camFolder.add(config.camera, 'targetZ', -8, 8, 0.1).name('朝向 Z').onChange(syncCameraFromConfig),
      camFolder.add(config.camera, 'fov', 24, 75, 1).name('视角 FOV').onChange(syncCameraFromConfig)
    ]

    // 8. 树干与盘根
    const treeFolder = gui.addFolder('树干与盘根')
    treeFolder.add(config.tree, 'trunkThickness', 1.0, 2.5, 0.05).name('主干粗细').onChange((v) => {
      loadedTree?.updateTrunkThickness(v)
    })
    treeFolder.add(config.tree, 'rootLength', 0.4, 1.8, 0.05).name('盘根长度').onFinishChange(() => {
      loadedTree?.rebuildRoots(config.tree.rootLength, config.tree.rootCount)
    })
    treeFolder.add(config.tree, 'rootCount', 0, 18, 1).name('盘根数量').onFinishChange(() => {
      loadedTree?.rebuildRoots(config.tree.rootLength, config.tree.rootCount)
    })

    gui.add({ exportJson: exportConfigJson }, 'exportJson').name('导出参数 (JSON)')

    outerFolder.open()
    vineFolder.open()
    styleFolder.close()
    fogFolder.close()
    lightFolder.close()
    toonFolder.close()
    camFolder.close()
    treeFolder.close()
  }

  loadWorldTree('/models/tree.glb', config)
    .then((tree) => {
      if (disposed) {
        tree.dispose()
        return
      }
      loadedTree = tree
      scene.add(tree.root)
      initDevGui()
    })
    .catch((err) => {
      console.error('[Yggdrasil] tree.glb 加载失败:', err)
    })

  const clock = new THREE.Clock()

  function animate() {
    animId = requestAnimationFrame(animate)
    const t = clock.getElapsedTime()

    space.uniforms.uTime.value = t
    if (loadedTree?.mistUniforms) {
      loadedTree.mistUniforms.uTime.value = t
    }

    controls.update()

    renderer.autoClear = true
    renderer.render(scene, camera)

    if (
      loadedTree &&
      config.style.outerOutlineEnabled &&
      config.style.outerOutlineWidth > 0.05 &&
      config.style.outerOutlineOpacity > 0.001
    ) {
      loadedTree.renderSilhouetteMask(renderer, camera, maskRT)
      renderer.autoClear = false
      renderer.render(overlayScene, overlayCam)
      renderer.autoClear = true
    }
  }

  animate()

  function onResize() {
    if (!el) return
    const nw = el.clientWidth
    const nh = el.clientHeight
    const curDpr = Math.min(window.devicePixelRatio, 2)
    camera.aspect = nw / nh
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(curDpr)
    renderer.setSize(nw, nh)
    maskRT.setSize(Math.max(1, Math.floor(nw * curDpr)), Math.max(1, Math.floor(nh * curDpr)))
    overlayMat.uniforms.uTexelSize.value.set(1 / (nw * curDpr), 1 / (nh * curDpr))
    overlayMat.uniforms.uWidth.value = config.style.outerOutlineWidth * curDpr
  }

  window.addEventListener('resize', onResize)

  onBeforeUnmount(() => {
    disposed = true
    cancelAnimationFrame(animId)
    window.removeEventListener('resize', onResize)
    gui?.destroy()
    controls.dispose()
    maskRT.dispose()
    overlayGeo.dispose()
    overlayMat.dispose()
    space.dispose()
    loadedTree?.dispose()
    renderer.dispose()
  })
})
</script>

<template>
  <div ref="containerRef" class="stage-canvas"></div>
</template>

<style scoped>
.stage-canvas {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
}
</style>

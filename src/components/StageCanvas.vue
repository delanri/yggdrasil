<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import defaultSceneConfig from '../data/sceneConfig.json'
import { PALETTE } from '../data/palette.js'
import { createBackdrop, createGroundFog } from '../scene/materials/archiveSpace.js'
import { TREE_MASK_URL, createSilhouetteTree } from '../scene/tree/silhouetteTree.js'
import { createBlueprintLayer } from '../scene/tree/blueprintLayer.js'
import { createEmptyBranchLayer } from '../scene/tree/emptyBranches.js'
import { buildWorldPlaceholders } from '../scene/worlds/placeholders.js'

const containerRef = ref(null)

let renderer
let scene
let camera
let controls
let animId
let gui = null
let disposed = false

onMounted(() => {
  const el = containerRef.value
  if (!el) return

  const config = JSON.parse(JSON.stringify(defaultSceneConfig))
  const w = el.clientWidth
  const h = el.clientHeight
  const dpr = Math.min(window.devicePixelRatio, 2)

  scene = new THREE.Scene()
  scene.background = new THREE.Color(PALETTE.paper)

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

  // 固定机位：生产环境不能旋转、平移、缩放；开发时可在调参面板里打开自由视角找机位
  controls = new OrbitControls(camera, renderer.domElement)
  controls.target.set(config.camera.targetX, config.camera.targetY, config.camera.targetZ)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.enableRotate = false
  controls.enablePan = false
  controls.enableZoom = import.meta.env.DEV
  controls.minDistance = 5.0
  controls.maxDistance = 60.0
  controls.update()

  const backdrop = createBackdrop(PALETTE)
  scene.add(backdrop.mesh)

  // 剪影遮罩加载完后再搭树、刻度、空枝、雾和节点（它们都按树的尺寸对齐）
  let stage = null

  function syncCameraFromConfig() {
    camera.position.set(config.camera.x, config.camera.y, config.camera.z)
    controls.target.set(config.camera.targetX, config.camera.targetY, config.camera.targetZ)
    camera.fov = config.camera.fov
    camera.updateProjectionMatrix()
    controls.update()
  }

  function syncTreeUniforms() {
    if (!stage) return
    const u = stage.tree.uniforms
    u.uCodeOpacity.value = config.tree.codeOpacity
    u.uCodeSpeed.value = config.tree.codeSpeed
    u.uCutStrength.value = config.tree.cutStrength
    u.uGlitchAmount.value = config.tree.glitchAmount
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

    // 1. 剪影树
    const treeFolder = gui.addFolder('剪影树')
    treeFolder.add(config.tree, 'codeOpacity', 0, 1, 0.01).name('内部代码浓度').onChange(syncTreeUniforms)
    treeFolder.add(config.tree, 'codeSpeed', 0, 0.06, 0.001).name('代码流速').onChange(syncTreeUniforms)
    treeFolder.add(config.tree, 'cutStrength', 0, 2, 0.05).name('边缘扫描切口强度').onChange(syncTreeUniforms)
    treeFolder.add(config.tree, 'glitchAmount', 0, 2, 0.05).name('信号跳帧频率').onChange(syncTreeUniforms)

    // 2. 蓝图刻度
    const bpFolder = gui.addFolder('蓝图刻度')
    bpFolder.add(config.blueprint, 'opacity', 0, 1, 0.01).name('刻度透明度').onChange((v) => stage?.blueprint.setOpacity(v))

    // 3. 底雾
    const fogFolder = gui.addFolder('底部冷白薄雾')
    fogFolder.add(config.fog, 'opacity', 0, 1.5, 0.02).name('雾浓度').onChange((v) => stage?.fog.setOpacity(v))
    fogFolder.add(config.fog, 'height', -2, 3, 0.05).name('雾层高度').onChange((v) => stage?.fog.setHeight(v))

    // 4. 镜头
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
      camFolder.add(config.camera, 'z', 5, 40, 0.1).name('镜头距离 Z').onChange(syncCameraFromConfig),
      camFolder.add(config.camera, 'targetX', -8, 8, 0.1).name('朝向 X').onChange(syncCameraFromConfig),
      camFolder.add(config.camera, 'targetY', -4, 8, 0.1).name('朝向高度 Y').onChange(syncCameraFromConfig),
      camFolder.add(config.camera, 'targetZ', -8, 8, 0.1).name('朝向 Z').onChange(syncCameraFromConfig),
      camFolder.add(config.camera, 'fov', 24, 75, 1).name('视角 FOV').onChange(syncCameraFromConfig)
    ]

    gui.add({ exportJson: exportConfigJson }, 'exportJson').name('导出参数 (JSON)')

    treeFolder.open()
    bpFolder.close()
    fogFolder.close()
    camFolder.close()
  }

  new THREE.TextureLoader().load(
    TREE_MASK_URL,
    (maskTex) => {
      if (disposed) {
        maskTex.dispose()
        return
      }
      maskTex.anisotropy = renderer.capabilities.getMaxAnisotropy()

      const tree = createSilhouetteTree(maskTex, config.tree)
      const blueprint = createBlueprintLayer(tree, config.blueprint)
      const emptyBranches = createEmptyBranchLayer(tree)
      const fog = createGroundFog(PALETTE, config.fog, { bottomY: tree.bottomY, width: tree.width })
      const worlds = buildWorldPlaceholders(tree.toWorld)

      scene.add(blueprint.mesh, fog.back, tree.mesh, emptyBranches.mesh, worlds.group, fog.front)
      stage = { tree, blueprint, emptyBranches, fog, worlds }
      initDevGui()
    },
    undefined,
    (err) => {
      console.error('[Yggdrasil] 剪影遮罩加载失败:', err)
    }
  )

  const clock = new THREE.Clock()

  function animate() {
    animId = requestAnimationFrame(animate)
    const t = clock.getElapsedTime()

    if (stage) {
      stage.tree.uniforms.uTime.value = t
      stage.emptyBranches.update(t)
      stage.fog.update(t)
    }

    controls.update()
    renderer.render(scene, camera)
  }

  animate()

  function onResize() {
    if (!el) return
    const nw = el.clientWidth
    const nh = el.clientHeight
    camera.aspect = nw / nh
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(nw, nh)
  }

  window.addEventListener('resize', onResize)

  onBeforeUnmount(() => {
    disposed = true
    cancelAnimationFrame(animId)
    window.removeEventListener('resize', onResize)
    gui?.destroy()
    controls.dispose()
    backdrop.dispose()
    if (stage) {
      stage.tree.dispose()
      stage.blueprint.dispose()
      stage.emptyBranches.dispose()
      stage.fog.dispose()
      stage.worlds.dispose()
    }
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

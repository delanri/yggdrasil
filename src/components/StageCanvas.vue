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

const emit = defineEmits(['update:overlay'])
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
  config.tree = {
    scanCuts: [],
    ...(config.tree || {})
  }
  config.emptyBranches = {
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    opacity: 0.92,
    codeTrails: [],
    dashedLines: [],
    ...(config.emptyBranches || {})
  }
  config.overlay = {
    logText: 'LOG_09',
    logX: 44,
    logY: 40,
    logSize: 13,
    barcodeText: 'CYDONIA',
    barcodeX: 44,
    barcodeY: 72,
    barcodeWidth: 16,
    barcodeHeight: 96,
    titleText: 'YGGDRASIL',
    titleX: 46,
    titleY: 38,
    titleSize: 24,
    ...(config.overlay || {})
  }
  emit('update:overlay', config.overlay)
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

  // 开发态画布工具状态（仅 DEV 生效）
  const brushState = {
    mode: 'view', // 'view' | 'erase' | 'trail' | 'dashed' | 'scanOut' | 'scanIn' | 'whiteBar'
    eraserRadius: 28,
    scanHeight: 0.045,
    whiteBarThickness: 6
  }
  const raycaster = new THREE.Raycaster()
  const pointerNdc = new THREE.Vector2()
  const globalUndoStack = [] // 'empty' | 'scan'
  let isPainting = false

  function getHitUv(e, mesh) {
    if (!mesh) return null
    const rect = renderer.domElement.getBoundingClientRect()
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(pointerNdc, camera)
    const hits = raycaster.intersectObject(mesh, false)
    return hits.length > 0 ? hits[0].uv : null
  }

  function isScanMode(m) {
    return m === 'scanOut' || m === 'scanIn' || m === 'whiteBar'
  }

  function onPointerDown(e) {
    if (!import.meta.env.DEV || brushState.mode === 'view' || e.button !== 0 || !stage) return
    const targetMesh = isScanMode(brushState.mode) ? stage.tree.hitMesh : stage.emptyBranches.hitMesh
    const uv = getHitUv(e, targetMesh)
    if (!uv) return
    isPainting = true
    if (brushState.mode === 'erase') {
      stage.emptyBranches.beginErase(uv.x, uv.y, brushState.eraserRadius)
      globalUndoStack.push('empty')
    } else if (brushState.mode === 'trail') {
      stage.emptyBranches.beginTrail(uv.x, uv.y)
      globalUndoStack.push('empty')
    } else if (brushState.mode === 'dashed') {
      stage.emptyBranches.beginDashed(uv.x, uv.y)
      globalUndoStack.push('empty')
    } else if (brushState.mode === 'scanOut') {
      stage.tree.beginScanCut('out', uv.x, uv.y, brushState.scanHeight)
      globalUndoStack.push('scan')
    } else if (brushState.mode === 'scanIn') {
      stage.tree.beginScanCut('in', uv.x, uv.y, brushState.scanHeight)
      globalUndoStack.push('scan')
    } else if (brushState.mode === 'whiteBar') {
      stage.tree.beginScanCut('whiteBar', uv.x, uv.y, brushState.whiteBarThickness)
      globalUndoStack.push('scan')
    }
  }

  function onPointerMove(e) {
    if (!isPainting || brushState.mode === 'view' || !stage) return
    const targetMesh = isScanMode(brushState.mode) ? stage.tree.hitMesh : stage.emptyBranches.hitMesh
    const uv = getHitUv(e, targetMesh)
    if (!uv) return
    if (brushState.mode === 'erase') {
      stage.emptyBranches.moveErase(uv.x, uv.y, brushState.eraserRadius)
    } else if (brushState.mode === 'trail') {
      stage.emptyBranches.moveTrail(uv.x, uv.y)
    } else if (brushState.mode === 'dashed') {
      stage.emptyBranches.moveDashed(uv.x, uv.y)
    } else if (isScanMode(brushState.mode)) {
      stage.tree.moveScanCut(uv.x, uv.y)
    }
  }

  function onPointerUp() {
    if (!isPainting) return
    isPainting = false
    if (brushState.mode === 'erase') {
      stage?.emptyBranches.endErase()
    } else if (brushState.mode === 'trail') {
      stage?.emptyBranches.endTrail()
      config.emptyBranches.codeTrails = stage?.emptyBranches.getTrails() || []
    } else if (brushState.mode === 'dashed') {
      stage?.emptyBranches.endDashed()
      config.emptyBranches.dashedLines = stage?.emptyBranches.getDashedLines() || []
    } else if (isScanMode(brushState.mode)) {
      stage?.tree.endScanCut()
      config.tree.scanCuts = stage?.tree.getScanCuts() || []
    }
  }

  if (import.meta.env.DEV) {
    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
  }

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
    if (stage?.emptyBranches) {
      config.emptyBranches.codeTrails = stage.emptyBranches.getTrails()
      config.emptyBranches.dashedLines = stage.emptyBranches.getDashedLines()
    }
    if (stage?.tree) {
      config.tree.scanCuts = stage.tree.getScanCuts()
    }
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

    // 1.5 画布画笔工具（空枝 + 虚线 + 扫描切口）
    const syncEmptyBranches = () => stage?.emptyBranches.setTransform(config.emptyBranches)
    const emptyFolder = gui.addFolder('画布画笔与空枝')
    emptyFolder
      .add(brushState, 'mode', {
        '浏览（不画）': 'view',
        '橡皮擦（擦空枝）': 'erase',
        '代码梢画笔（画字符流）': 'trail',
        '虚线画笔（画测绘虚线）': 'dashed',
        '扫描拉丝（往外拉细条）': 'scanOut',
        '扫描啃边（往里切白缝）': 'scanIn',
        '纯白长条（切实心白条）': 'whiteBar'
      })
      .name('画布模式')
      .onChange((m) => {
        renderer.domElement.style.cursor = m === 'view' ? 'default' : 'crosshair'
        if (m !== 'view') {
          controls.enableRotate = false
          controls.enablePan = false
        }
      })
    emptyFolder.add(brushState, 'eraserRadius', 6, 120, 1).name('橡皮擦粗细')
    emptyFolder.add(brushState, 'scanHeight', 0.015, 0.14, 0.005).name('扫描切口高度')
    emptyFolder.add(brushState, 'whiteBarThickness', 1, 36, 1).name('纯白长条粗细')
    emptyFolder
      .add(
        {
          undo() {
            const lastTarget = globalUndoStack.pop()
            if (lastTarget === 'scan') {
              stage?.tree.undoScanCut()
              config.tree.scanCuts = stage?.tree.getScanCuts() || []
            } else {
              stage?.emptyBranches.undo()
              config.emptyBranches.codeTrails = stage?.emptyBranches.getTrails() || []
              config.emptyBranches.dashedLines = stage?.emptyBranches.getDashedLines() || []
            }
          }
        },
        'undo'
      )
      .name('撤销上一笔')
    emptyFolder
      .add(
        {
          clearTrails() {
            stage?.emptyBranches.clearTrails()
            config.emptyBranches.codeTrails = []
          }
        },
        'clearTrails'
      )
      .name('清空手画代码梢')
    emptyFolder
      .add(
        {
          clearDashed() {
            stage?.emptyBranches.clearDashed()
            config.emptyBranches.dashedLines = []
          }
        },
        'clearDashed'
      )
      .name('清空手画虚线')
    emptyFolder
      .add(
        {
          clearScans() {
            stage?.tree.clearScanCuts()
            config.tree.scanCuts = []
          }
        },
        'clearScans'
      )
      .name('清空扫描切口')
    emptyFolder
      .add({ exportPng: () => stage?.emptyBranches.exportBranchPng() }, 'exportPng')
      .name('导出擦好空枝 (PNG)')
    emptyFolder.add(config.emptyBranches, 'offsetX', -6, 6, 0.02).name('空枝左右 X').onChange(syncEmptyBranches)
    emptyFolder.add(config.emptyBranches, 'offsetY', -6, 6, 0.02).name('空枝上下 Y').onChange(syncEmptyBranches)
    emptyFolder.add(config.emptyBranches, 'scale', 0.4, 2.0, 0.01).name('空枝缩放').onChange(syncEmptyBranches)
    emptyFolder.add(config.emptyBranches, 'opacity', 0, 1, 0.02).name('空枝透明度').onChange(syncEmptyBranches)

    // 1.8 顶部文字与专属条形码
    const syncOverlay = () => emit('update:overlay', config.overlay)
    const hudFolder = gui.addFolder('文字与专属条形码')
    hudFolder.add(config.overlay, 'logText').name('左上角编号').onChange(syncOverlay)
    hudFolder.add(config.overlay, 'logX', 10, 400, 1).name('编号左距 X').onChange(syncOverlay)
    hudFolder.add(config.overlay, 'logY', 10, 300, 1).name('编号顶距 Y').onChange(syncOverlay)
    hudFolder.add(config.overlay, 'logSize', 9, 28, 1).name('编号字号').onChange(syncOverlay)
    hudFolder.add(config.overlay, 'barcodeText').name('条形码内容 (Code39)').onChange(syncOverlay)
    hudFolder.add(config.overlay, 'barcodeX', 10, 400, 1).name('条码左距 X').onChange(syncOverlay)
    hudFolder.add(config.overlay, 'barcodeY', 10, 400, 1).name('条码顶距 Y').onChange(syncOverlay)
    hudFolder.add(config.overlay, 'barcodeWidth', 8, 60, 1).name('条码宽度').onChange(syncOverlay)
    hudFolder.add(config.overlay, 'barcodeHeight', 36, 260, 2).name('条码高度').onChange(syncOverlay)
    hudFolder.add(config.overlay, 'titleText').name('右上角站名').onChange(syncOverlay)
    hudFolder.add(config.overlay, 'titleX', 10, 400, 1).name('站名右距 X').onChange(syncOverlay)
    hudFolder.add(config.overlay, 'titleY', 10, 300, 1).name('站名顶距 Y').onChange(syncOverlay)
    hudFolder.add(config.overlay, 'titleSize', 14, 52, 1).name('站名字号').onChange(syncOverlay)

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
    emptyFolder.open()
    hudFolder.close()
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
      const emptyBranches = createEmptyBranchLayer(tree, config.emptyBranches)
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
    if (import.meta.env.DEV) {
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }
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

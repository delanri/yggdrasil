<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import gsap from 'gsap'
import { buildWorldTree } from '../scene/buildWorldTree.js'

const emit = defineEmits(['hover-world', 'select-world'])

const containerRef = ref(null)

let renderer, scene, camera, controls, animId
let treeRoot, interactiveNodes, animatedParts
let hoveredWorld = null
const raycaster = new THREE.Raycaster()
const pointer = new THREE.Vector2(-9, -9)
const mouseParallax = { x: 0, y: 0 }
const defaultCamPos = new THREE.Vector3(0.4, 1.35, 11.4)
const defaultTarget = new THREE.Vector3(0, 0.75, 0)

let isFocused = false

function projectToScreen(vec3) {
  const v = vec3.clone().project(camera)
  const rect = containerRef.value.getBoundingClientRect()
  return {
    x: (v.x * 0.5 + 0.5) * rect.width,
    y: (-v.y * 0.5 + 0.5) * rect.height
  }
}

function onPointerMove(e) {
  if (!containerRef.value) return
  const rect = containerRef.value.getBoundingClientRect()
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
  mouseParallax.x = pointer.x
  mouseParallax.y = pointer.y
}

function onPointerDown(e) {
  if (isFocused || e.button !== 0) return
  onPointerMove(e)
  raycaster.setFromCamera(pointer, camera)
  const hits = raycaster.intersectObjects(interactiveNodes, false)
  if (hits.length > 0) {
    const world = hits[0].object.userData.world
    if (world) {
      focusWorld(world)
      emit('select-world', world)
    }
  }
}

function focusWorld(world) {
  if (!camera || !controls) return
  isFocused = true
  controls.enabled = false

  const targetPos = new THREE.Vector3(
    world.position[0],
    world.position[1] - 0.85,
    world.position[2]
  )
  const dir = camera.position.clone().sub(targetPos).normalize()
  const camDest = targetPos.clone().addScaledVector(dir, 2.35)

  gsap.killTweensOf(camera.position)
  gsap.killTweensOf(controls.target)

  // P5 风格：极速猛切推进
  gsap.to(camera.position, {
    x: camDest.x,
    y: camDest.y,
    z: camDest.z,
    duration: 0.24,
    ease: 'power4.in'
  })
  gsap.to(controls.target, {
    x: targetPos.x,
    y: targetPos.y,
    z: targetPos.z,
    duration: 0.24,
    ease: 'power4.in'
  })
}

function resetCamera() {
  if (!camera || !controls) return
  gsap.killTweensOf(camera.position)
  gsap.killTweensOf(controls.target)

  // 回来是丝滑的转场
  gsap.to(camera.position, {
    x: defaultCamPos.x,
    y: defaultCamPos.y,
    z: defaultCamPos.z,
    duration: 1.05,
    ease: 'expo.out',
    onComplete: () => {
      isFocused = false
      controls.enabled = true
    }
  })
  gsap.to(controls.target, {
    x: defaultTarget.x,
    y: defaultTarget.y,
    z: defaultTarget.z,
    duration: 1.05,
    ease: 'expo.out'
  })
}

defineExpose({ focusWorld, resetCamera })

onMounted(() => {
  const el = containerRef.value
  const w = el.clientWidth
  const h = el.clientHeight

  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100)
  camera.position.copy(defaultCamPos)

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setSize(w, h)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  el.appendChild(renderer.domElement)

  controls = new OrbitControls(camera, renderer.domElement)
  controls.target.copy(defaultTarget)
  controls.enableDamping = true
  controls.dampingFactor = 0.06
  controls.enablePan = false
  controls.minDistance = 6.2
  controls.maxDistance = 16.5
  controls.maxPolarAngle = Math.PI * 0.62
  controls.minPolarAngle = Math.PI * 0.2
  controls.autoRotate = true
  controls.autoRotateSpeed = 0.45

  const built = buildWorldTree()
  treeRoot = built.root
  interactiveNodes = built.interactiveNodes
  animatedParts = built.animatedParts
  scene.add(treeRoot)

  const clock = new THREE.Clock()
  const tmpWorldPos = new THREE.Vector3()

  function animate() {
    animId = requestAnimationFrame(animate)
    const t = clock.getElapsedTime()

    // 彩虹桥流动
    if (animatedParts.bifrostMat) {
      animatedParts.bifrostMat.uniforms.uTime.value = t
    }

    // 树冠轻呼吸
    for (const c of animatedParts.canopyClusters) {
      c.mesh.position.y = c.baseY + Math.sin(t * 1.1 + c.phase) * 0.06
    }

    // 浮空碎石起伏
    for (const r of animatedParts.floatingRocks) {
      r.mesh.position.y = r.baseY + Math.sin(t * r.speed + r.phase) * 0.14
      r.mesh.rotation.y += 0.005
    }

    // 树根黑龙微伏
    if (animatedParts.dragonGroup) {
      animatedParts.dragonGroup.position.y = Math.sin(t * 1.35) * 0.045
    }

    // 树顶乌鸦轻振
    if (animatedParts.crowGroup) {
      animatedParts.crowGroup.position.y = 5.55 + Math.sin(t * 2.1) * 0.07
      animatedParts.crowGroup.rotation.y = Math.sin(t * 0.7) * 0.28
    }

    // 雪豹沿着树干与枝桠安静奔跑
    if (animatedParts.snowLeopard && animatedParts.leopardCurve) {
      const u = (t * 0.085) % 1
      const nextU = (u + 0.015) % 1
      const pos = animatedParts.leopardCurve.getPointAt(u)
      const nextPos = animatedParts.leopardCurve.getPointAt(nextU)
      animatedParts.snowLeopard.position.copy(pos)
      animatedParts.snowLeopard.position.y += Math.abs(Math.sin(t * 7.5)) * 0.11
      animatedParts.snowLeopard.lookAt(nextPos)
    }

    // 飘浮几何粒子
    for (const p of animatedParts.particles) {
      p.mesh.position.y = p.baseY + Math.sin(t * p.speed + p.phase) * 0.28
      p.mesh.rotation.x += 0.012
      p.mesh.rotation.y += 0.016
    }

    // 射线检测悬停
    let currentHit = null
    if (!isFocused) {
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(interactiveNodes, false)
      if (hits.length > 0) {
        currentHit = hits[0].object.userData
      }
    }

    // 更新 9 个世界节点自转与悬停缩放
    for (const hitMesh of interactiveNodes) {
      const ng = hitMesh.userData.nodeGroup
      const ud = ng.userData
      const isHovered = currentHit && currentHit.world.id === ud.world.id
      const targetScale = isHovered ? 1.36 : 1.0
      ud.hoverScale += (targetScale - ud.hoverScale) * 0.14
      ng.scale.setScalar(ud.hoverScale)
      ng.position.y = ud.baseY + Math.sin(t * 1.7 + ud.phase) * 0.1
      ud.coreObj.rotation.y += isHovered ? 0.045 : 0.015
      ud.coreObj.rotation.x += 0.008
      ud.ring.rotation.z += isHovered ? 0.05 : 0.014
    }

    // 悬停状态上报（含屏幕投影坐标）
    if (currentHit) {
      el.style.cursor = 'pointer'
      currentHit.nodeGroup.getWorldPosition(tmpWorldPos)
      const screen = projectToScreen(tmpWorldPos)
      hoveredWorld = currentHit.world
      emit('hover-world', { world: hoveredWorld, x: screen.x, y: screen.y })
    } else if (hoveredWorld) {
      el.style.cursor = 'grab'
      hoveredWorld = null
      emit('hover-world', null)
    }

    // 轻微视角呼吸 + 阻尼更新
    if (!isFocused) {
      treeRoot.rotation.z = THREE.MathUtils.lerp(treeRoot.rotation.z, -mouseParallax.x * 0.035, 0.05)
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
    renderer.setSize(nw, nh)
  }

  window.addEventListener('resize', onResize)
  el.addEventListener('pointermove', onPointerMove)
  el.addEventListener('pointerdown', onPointerDown)

  onBeforeUnmount(() => {
    cancelAnimationFrame(animId)
    window.removeEventListener('resize', onResize)
    el.removeEventListener('pointermove', onPointerMove)
    el.removeEventListener('pointerdown', onPointerDown)
    controls.dispose()
    renderer.dispose()
  })
})
</script>

<template>
  <div ref="containerRef" class="tree-canvas"></div>
</template>

<style scoped>
.tree-canvas {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 2;
  cursor: grab;
}
.tree-canvas:active {
  cursor: grabbing;
}
</style>

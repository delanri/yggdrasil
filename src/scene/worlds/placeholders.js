import * as THREE from 'three'
import { WORLDS } from '../../data/worlds.js'
import { PALETTE } from '../../data/palette.js'

/**
 * 阶段 1 世界占位节点（极简测绘准星锚点）：
 * 取消出戏的大号菱形块，改用极细测绘圆环 + 十字刻线 + 克制的代表色中心点。
 */
export function buildWorldPlaceholders(toWorld) {
  const group = new THREE.Group()
  const nodes = []
  const disposables = []

  WORLDS.forEach((world) => {
    const nodeGroup = new THREE.Group()
    const { u, v, z } = world.anchor
    nodeGroup.position.copy(toWorld(u, v, z))

    const isCore = world.id === 'delanri'
    const radius = isCore ? 0.22 : 0.16

    // 1. 克制的中心微点（取世界主人代表色）
    const coreGeo = new THREE.CircleGeometry(isCore ? 0.055 : 0.042, 20)
    const coreMat = new THREE.MeshBasicMaterial({
      color: world.color,
      transparent: true,
      opacity: 0.92,
      depthWrite: false
    })
    const core = new THREE.Mesh(coreGeo, coreMat)
    core.renderOrder = 22
    nodeGroup.add(core)

    // 2. 外圈极细测绘圆环
    const ringPoints = []
    const segs = 36
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2
      ringPoints.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0))
    }
    const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPoints)
    const ringMat = new THREE.LineBasicMaterial({
      color: PALETTE.codeFlow,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    })
    const ringWire = new THREE.Line(ringGeo, ringMat)
    ringWire.renderOrder = 21
    nodeGroup.add(ringWire)

    // 3. 四向极细准星刻线
    const tickIn = radius + 0.04
    const tickOut = radius + 0.13
    const tickPts = [
      new THREE.Vector3(-tickOut, 0, 0), new THREE.Vector3(-tickIn, 0, 0),
      new THREE.Vector3(tickIn, 0, 0), new THREE.Vector3(tickOut, 0, 0),
      new THREE.Vector3(0, -tickOut, 0), new THREE.Vector3(0, -tickIn, 0),
      new THREE.Vector3(0, tickIn, 0), new THREE.Vector3(0, tickOut, 0)
    ]
    const tickGeo = new THREE.BufferGeometry().setFromPoints(tickPts)
    const tickMat = new THREE.LineBasicMaterial({
      color: PALETTE.blueprint,
      transparent: true,
      opacity: 0.75,
      depthWrite: false
    })
    const ticks = new THREE.LineSegments(tickGeo, tickMat)
    ticks.renderOrder = 21
    nodeGroup.add(ticks)

    group.add(nodeGroup)
    nodes.push({ world, group: nodeGroup, core, ringWire })
    disposables.push(coreGeo, coreMat, ringGeo, ringMat, tickGeo, tickMat)
  })

  return {
    group,
    nodes,
    dispose() {
      disposables.forEach((d) => d.dispose())
    }
  }
}

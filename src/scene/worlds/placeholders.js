import * as THREE from 'three'
import { WORLDS } from '../../data/worlds.js'
import { PALETTE } from '../../data/palette.js'
import {
  createSculptureObject,
  createBlueprintLineMaterial
} from '../materials/sculptureToon.js'

/**
 * 阶段 1 世界占位几何体：
 * 严格遵循设计书总规则：主人未定具体内容前只放克制的占位几何体，颜色取自 palette.js。
 */
export function buildWorldPlaceholders() {
  const group = new THREE.Group()
  const nodes = []

  WORLDS.forEach((world, idx) => {
    const nodeGroup = new THREE.Group()
    nodeGroup.position.set(...world.position)

    const isCore = world.id === 'delanri'
    const coreGeo = isCore
      ? new THREE.OctahedronGeometry(0.36, 0)
      : new THREE.OctahedronGeometry(0.28, 0)

    const core = createSculptureObject(
      coreGeo,
      {
        highlightColor: world.color,
        midColor: world.color,
        shadowColor: world.id === 'corvyn' ? PALETTE.worlds.corvyn : PALETTE.treeShadow,
        rimColor: world.accent || PALETTE.blueprintBright,
        rimStrength: 0.75,
        fogInfluence: 0.05
      },
      0.018
    )
    nodeGroup.add(core)

    // 外圈极细蓝图定位框环
    const ringGeo = new THREE.EdgesGeometry(new THREE.OctahedronGeometry(isCore ? 0.56 : 0.44, 0))
    const ringWire = new THREE.LineSegments(
      ringGeo,
      createBlueprintLineMaterial({ color: PALETTE.blueprintBright, opacity: 0.72 })
    )
    nodeGroup.add(ringWire)

    group.add(nodeGroup)
    nodes.push({
      world,
      group: nodeGroup,
      core,
      ringWire,
      baseY: world.position[1],
      phase: idx * 0.9
    })
  })

  return { group, nodes }
}

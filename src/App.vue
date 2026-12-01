<script setup>
import { ref } from 'vue'
import WorldTreeCanvas from './components/WorldTreeCanvas.vue'
import GlitchCut from './components/GlitchCut.vue'
import { WORLDS } from './scene/worldsData.js'

const canvasRef = ref(null)
const hoveredInfo = ref(null)
const activeWorld = ref(null)

function handleHover(payload) {
  hoveredInfo.value = payload
}

function handleSelect(world) {
  hoveredInfo.value = null
  activeWorld.value = world
}

function handleQuickJump(world) {
  if (activeWorld.value) return
  canvasRef.value?.focusWorld(world)
  activeWorld.value = world
}

function handleCloseWorld() {
  activeWorld.value = null
  canvasRef.value?.resetCamera()
}
</script>

<template>
  <!-- 手机端故障提示（按构想不做手机版，直接故障风提示用电脑打开） -->
  <div class="mobile-gate">
    <div class="mobile-tag">SIGNAL // DESKTOP ONLY</div>
    <h2>请用电脑打开</h2>
    <p>YGGDRASIL 是完整的 3D 世界树，不砍体验，也不做手机缩水版。</p>
  </div>

  <!-- 桌面端主舞台 -->
  <main class="desktop-stage">
    <!-- 术力口日系纸感 + 漫画网点 + 斜切色带背景 -->
    <div class="bg-layer">
      <div class="bg-slash-cyan"></div>
      <div class="bg-slash-magenta"></div>
      <div class="bg-halftone"></div>
      <div class="bg-watermark">YGGDRASIL // ユグドラシル</div>
    </div>

    <!-- 3D 三渲二世界树画布 -->
    <WorldTreeCanvas
      ref="canvasRef"
      @hover-world="handleHover"
      @select-world="handleSelect"
    />

    <!-- 左上角术力口日系斜切标题 -->
    <header class="hud-header" :class="{ dimmed: !!activeWorld }">
      <div class="hud-badge">DELANRI // PERSONAL WORLD TREE</div>
      <h1 class="hud-title">YGGDRASIL</h1>
      <p class="hud-sub">九界世界樹・三渲二プロトタイプ</p>
    </header>

    <!-- 右侧九界快捷导航（也可直接在 3D 树上点击） -->
    <nav class="hud-nav" :class="{ dimmed: !!activeWorld }">
      <div class="nav-head">NINE WORLDS // CLICK NODE</div>
      <button
        v-for="w in WORLDS"
        :key="w.id"
        class="nav-item"
        :class="{ vacant: w.status === 'VACANT' }"
        :style="{ '--item-color': w.color }"
        @click="handleQuickJump(w)"
      >
        <span class="nav-dot"></span>
        <span class="nav-name">{{ w.name }}</span>
        <span class="nav-role">{{ w.code.split(' ')[0] }}</span>
      </button>
    </nav>

    <!-- 左下角操作提示 -->
    <footer class="hud-footer" :class="{ dimmed: !!activeWorld }">
      <span>DRAG TO ORBIT</span>
      <span class="sep">/</span>
      <span>SCROLL TO ZOOM</span>
      <span class="sep">/</span>
      <span>CLICK ANY NODE TO HARD-CUT</span>
    </footer>

    <!-- 鼠标悬停 3D 节点时弹出的 P5 斜切浮标 -->
    <div
      v-if="hoveredInfo && !activeWorld"
      class="node-tooltip"
      :style="{
        left: `${hoveredInfo.x + 22}px`,
        top: `${hoveredInfo.y - 26}px`,
        '--tip-color': hoveredInfo.world.color
      }"
    >
      <div class="tip-code">{{ hoveredInfo.world.code }}</div>
      <div class="tip-name">{{ hoveredInfo.world.name }}</div>
      <div class="tip-jp">{{ hoveredInfo.world.jp }}</div>
    </div>

    <!-- P5 硬切 + 一帧 Glitch 故障转场 -->
    <GlitchCut :world="activeWorld" @close="handleCloseWorld" />
  </main>
</template>

<style scoped>
.mobile-gate {
  display: none;
}

@media (max-width: 820px) {
  .desktop-stage {
    display: none;
  }
  .mobile-gate {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
    width: 100%;
    height: 100%;
    padding: 32px;
    text-align: center;
    background: #10121f;
    color: #f3f1ea;
  }
  .mobile-tag {
    font-family: 'JetBrains Mono', monospace;
    font-size: 12px;
    background: #ff2a6d;
    color: #fff;
    padding: 4px 12px;
    transform: skewX(-12deg);
  }
  .mobile-gate h2 {
    font-size: 28px;
    text-shadow: 3px 0 #00d4ff, -3px 0 #ff2a6d;
  }
  .mobile-gate p {
    font-size: 14px;
    opacity: 0.78;
    line-height: 1.7;
  }
}

.desktop-stage {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: linear-gradient(155deg, #f6f4ed 0%, #e5eefb 58%, #d7ecff 100%);
}

/* 术力口日系背景层 */
.bg-layer {
  position: fixed;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  overflow: hidden;
}

.bg-slash-cyan {
  position: absolute;
  top: -15%;
  right: 8%;
  width: 340px;
  height: 145%;
  background: rgba(0, 212, 255, 0.16);
  transform: skewX(-18deg);
  border-left: 4px solid #121526;
}

.bg-slash-magenta {
  position: absolute;
  bottom: -20%;
  left: -6%;
  width: 240px;
  height: 70%;
  background: rgba(255, 42, 109, 0.12);
  transform: skewX(-18deg);
  border-right: 4px solid #ff2a6d;
}

.bg-halftone {
  position: absolute;
  inset: 0;
  background-image: radial-gradient(rgba(18, 21, 38, 0.12) 1.2px, transparent 1.2px);
  background-size: 16px 16px;
  opacity: 0.55;
}

.bg-watermark {
  position: absolute;
  left: 50%;
  bottom: 4%;
  transform: translateX(-50%) skewX(-10deg);
  font-size: clamp(64px, 10vw, 148px);
  font-weight: 900;
  letter-spacing: 0.08em;
  color: transparent;
  -webkit-text-stroke: 2px rgba(18, 21, 38, 0.09);
  white-space: nowrap;
}

/* HUD 层 */
.hud-header {
  position: fixed;
  top: 28px;
  left: 34px;
  z-index: 10;
  pointer-events: none;
  transition: opacity 0.25s ease;
}

.hud-badge {
  display: inline-block;
  background: #121526;
  color: #ffe600;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.16em;
  padding: 5px 12px;
  transform: skewX(-12deg);
  margin-bottom: 10px;
}

.hud-title {
  font-size: clamp(36px, 4.4vw, 58px);
  font-weight: 900;
  line-height: 0.94;
  letter-spacing: -0.02em;
  color: #121526;
  text-shadow: 4px 4px 0 #00d4ff;
}

.hud-sub {
  margin-top: 8px;
  font-family: 'Noto Sans JP', sans-serif;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.2em;
  color: #ff2a6d;
}

.hud-nav {
  position: fixed;
  top: 28px;
  right: 30px;
  z-index: 10;
  display: flex;
  flex-direction: column;
  gap: 7px;
  width: 215px;
  transition: opacity 0.25s ease;
}

.nav-head {
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #121526;
  margin-bottom: 4px;
  text-align: right;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 12px;
  background: rgba(255, 255, 255, 0.88);
  border: 2.5px solid #121526;
  color: #121526;
  font-family: 'Space Grotesk', 'Noto Sans JP', sans-serif;
  font-size: 13px;
  font-weight: 700;
  transform: skewX(-10deg);
  cursor: pointer;
  box-shadow: 4px 4px 0 #121526;
  transition: transform 0.14s ease, background 0.14s ease, box-shadow 0.14s ease;
}

.nav-item.vacant {
  opacity: 0.65;
  border-style: dashed;
}

.nav-item:hover {
  background: var(--item-color);
  transform: skewX(-10deg) translate(-4px, -2px);
  box-shadow: 7px 6px 0 #121526;
}

.nav-dot {
  width: 10px;
  height: 10px;
  background: var(--item-color);
  border: 2px solid #121526;
  flex-shrink: 0;
}

.nav-name {
  flex: 1;
  text-align: left;
  transform: skewX(10deg);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nav-role {
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  opacity: 0.65;
  transform: skewX(10deg);
}

.hud-footer {
  position: fixed;
  left: 34px;
  bottom: 24px;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 14px;
  background: #121526;
  color: #f3f1ea;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  letter-spacing: 0.1em;
  transform: skewX(-10deg);
  pointer-events: none;
  transition: opacity 0.25s ease;
}

.hud-footer .sep {
  color: #00d4ff;
}

.dimmed {
  opacity: 0;
  pointer-events: none;
}

/* 3D 节点 P5 悬浮标签 */
.node-tooltip {
  position: fixed;
  z-index: 20;
  pointer-events: none;
  background: #121526;
  color: #ffffff;
  border: 2.5px solid var(--tip-color);
  padding: 8px 14px;
  transform: skewX(-12deg);
  box-shadow: 6px 6px 0 var(--tip-color);
}

.tip-code {
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: var(--tip-color);
  letter-spacing: 0.14em;
}

.tip-name {
  font-size: 16px;
  font-weight: 900;
  line-height: 1.15;
}

.tip-jp {
  font-family: 'Noto Sans JP', sans-serif;
  font-size: 11px;
  opacity: 0.8;
}
</style>

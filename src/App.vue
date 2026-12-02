<script setup>
import { ref, onMounted, onBeforeUnmount, defineAsyncComponent } from 'vue'

// 手机端完全不加载 Three.js，仅在桌面端异步挂载画布
const StageCanvas = defineAsyncComponent(() => import('./components/StageCanvas.vue'))
import TapeOverlay from './components/TapeOverlay.vue'
import defaultSceneConfig from './data/sceneConfig.json'

const isMobile = ref(false)
const overlayConfig = ref({ ...(defaultSceneConfig.overlay || {}) })

function onOverlayUpdate(nextOverlay) {
  overlayConfig.value = { ...nextOverlay }
}

function checkViewport() {
  isMobile.value = window.innerWidth <= 820
}

onMounted(() => {
  checkViewport()
  window.addEventListener('resize', checkViewport)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', checkViewport)
})
</script>

<template>
  <div v-if="isMobile" class="mobile-gate">
    <div class="mobile-rune">ᚦ // SIGNAL INTERRUPTED</div>
    <h1 class="mobile-title">请用电脑打开</h1>
    <p class="mobile-text">TODO_TEXT</p>
    <a
      class="mobile-link"
      href="https://github.com"
      target="_blank"
      rel="noreferrer"
    >
      GITHUB // TODO_TEXT
    </a>
  </div>

  <main v-else class="desktop-stage">
    <StageCanvas @update:overlay="onOverlayUpdate" />
    <TapeOverlay :config="overlayConfig" />
  </main>
</template>

<style scoped>
.desktop-stage {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background-color: #f2f5f9;
}

.mobile-gate {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  width: 100%;
  height: 100%;
  padding: 32px;
  text-align: center;
  background-color: #0a0a0f;
  color: #f1f3f6;
}

.mobile-rune {
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  letter-spacing: 0.2em;
  color: #a2d2ff;
}

.mobile-title {
  font-family: 'Noto Serif SC', serif;
  font-size: 26px;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-shadow: 2px 0 rgba(162, 210, 255, 0.7), -2px 0 rgba(136, 153, 178, 0.7);
}

.mobile-text {
  font-family: 'Noto Serif SC', serif;
  font-size: 13px;
  color: #d2d8e0;
  opacity: 0.8;
}

.mobile-link {
  margin-top: 8px;
  padding: 8px 18px;
  border: 1px solid #a2d2ff;
  color: #e3f2ff;
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  letter-spacing: 0.14em;
  text-decoration: none;
}
</style>

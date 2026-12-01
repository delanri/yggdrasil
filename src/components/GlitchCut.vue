<script setup>
import { ref, watch, nextTick } from 'vue'
import gsap from 'gsap'

const props = defineProps({
  world: {
    type: Object,
    default: null
  }
})

const emit = defineEmits(['close'])

const glitchActive = ref(false)
const panelVisible = ref(false)
const panelRef = ref(null)
const slashRef = ref(null)
const activeWorld = ref(null)

watch(
  () => props.world,
  async (w) => {
    if (w) {
      activeWorld.value = w
      // 1. 闪过一帧 Delanri 信号故障（穿过她）
      glitchActive.value = true
      setTimeout(async () => {
        glitchActive.value = false
        // 2. P5 式「啪」一下硬切直接定格出世界页面
        panelVisible.value = true
        await nextTick()
        if (panelRef.value && slashRef.value) {
          gsap.fromTo(
            slashRef.value,
            { xPercent: -115, skewX: -14 },
            { xPercent: 120, skewX: -14, duration: 0.28, ease: 'power4.out' }
          )
          gsap.fromTo(
            panelRef.value,
            { opacity: 1, scale: 1.04 },
            { opacity: 1, scale: 1, duration: 0.14, ease: 'steps(2)' }
          )
        }
      }, 155)
    }
  }
)

function handleReturn() {
  if (!panelRef.value) {
    panelVisible.value = false
    emit('close')
    return
  }
  // 回来是丝滑的转场（不硬切、不闪故障）
  gsap.to(panelRef.value, {
    opacity: 0,
    y: 42,
    scale: 0.96,
    duration: 0.58,
    ease: 'expo.inOut',
    onComplete: () => {
      panelVisible.value = false
      activeWorld.value = null
      emit('close')
    }
  })
}
</script>

<template>
  <!-- 穿过 Delanri 的一帧信号故障 -->
  <div v-if="glitchActive" class="glitch-flash">
    <div class="glitch-slice s1"></div>
    <div class="glitch-slice s2"></div>
    <div class="glitch-slice s3"></div>
    <div class="glitch-text">
      <span class="r">SIGNAL // DELANRI</span>
      <span class="c">SIGNAL // DELANRI</span>
      <span class="m">SIGNAL // DELANRI</span>
    </div>
  </div>

  <!-- P5 斜切硬切进来的世界舞台 -->
  <div
    v-if="panelVisible && activeWorld"
    ref="panelRef"
    class="world-stage"
    :style="{
      '--w-bg': activeWorld.bg,
      '--w-fg': activeWorld.fg,
      '--w-color': activeWorld.color,
      '--w-accent': activeWorld.accent
    }"
  >
    <div ref="slashRef" class="p5-slash"></div>

    <!-- 斜切背景大色块 -->
    <div class="stage-diagonal"></div>
    <div class="stage-grid"></div>

    <div class="stage-inner">
      <div class="stage-top">
        <span class="world-code">{{ activeWorld.code }}</span>
        <span class="world-status">{{ activeWorld.status }}</span>
      </div>

      <div class="stage-hero">
        <p class="world-jp">{{ activeWorld.jp }}</p>
        <h1 class="world-title">{{ activeWorld.name }}</h1>
        <div class="title-bar"></div>
        <p class="world-role">{{ activeWorld.role }}</p>
      </div>

      <div class="stage-card">
        <p class="world-tagline">「 {{ activeWorld.tagline }} 」</p>
        <p class="world-desc">{{ activeWorld.desc }}</p>
        <p class="demo-note">
          DEMO PLACEHOLDER // 硬切已触发：穿过一帧 Delanri 信号故障进入当前世界，点击下方按钮体验丝滑退回世界树。
        </p>
      </div>

      <button class="return-btn" @click="handleReturn">
        <span class="btn-arrow">←</span>
        <span>RETURN TO YGGDRASIL</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
/* 一帧 Glitch 故障层 */
.glitch-flash {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: #0b0d17;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.glitch-flash::before {
  content: '';
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(
    0deg,
    rgba(0, 212, 255, 0.16) 0px,
    rgba(0, 212, 255, 0.16) 2px,
    transparent 2px,
    transparent 6px
  );
}

.glitch-slice {
  position: absolute;
  left: -10%;
  width: 120%;
  mix-blend-mode: screen;
}
.s1 {
  top: 22%;
  height: 11%;
  background: #ff2a6d;
  transform: translateX(28px) skewX(-18deg);
}
.s2 {
  top: 48%;
  height: 7%;
  background: #00d4ff;
  transform: translateX(-36px) skewX(12deg);
}
.s3 {
  top: 71%;
  height: 9%;
  background: #ffe600;
  transform: translateX(18px);
}

.glitch-text {
  position: relative;
  font-family: 'JetBrains Mono', monospace;
  font-size: clamp(28px, 5vw, 64px);
  font-weight: 700;
  letter-spacing: 0.18em;
}
.glitch-text span {
  position: absolute;
  top: 50%;
  left: 50%;
  white-space: nowrap;
}
.glitch-text .r {
  color: #ff2a6d;
  transform: translate(calc(-50% - 8px), calc(-50% + 2px));
}
.glitch-text .c {
  color: #00d4ff;
  transform: translate(calc(-50% + 8px), calc(-50% - 2px));
}
.glitch-text .m {
  color: #ffffff;
  transform: translate(-50%, -50%);
}

/* 世界预览舞台 */
.world-stage {
  position: fixed;
  inset: 0;
  z-index: 40;
  background: var(--w-bg);
  color: var(--w-fg);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.p5-slash {
  position: absolute;
  inset: -10% -20%;
  background: var(--w-color);
  z-index: 5;
  pointer-events: none;
}

.stage-diagonal {
  position: absolute;
  right: -12%;
  top: -18%;
  width: 58%;
  height: 140%;
  background: var(--w-color);
  opacity: 0.16;
  transform: skewX(-16deg);
  border-left: 6px solid var(--w-color);
}

.stage-grid {
  position: absolute;
  inset: 0;
  background-image: radial-gradient(rgba(255, 255, 255, 0.12) 1px, transparent 1px);
  background-size: 22px 22px;
  pointer-events: none;
}

.stage-inner {
  position: relative;
  z-index: 2;
  width: min(820px, 88vw);
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.stage-top {
  display: flex;
  align-items: center;
  gap: 14px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 13px;
  letter-spacing: 0.14em;
}

.world-code {
  background: var(--w-color);
  color: #121526;
  font-weight: 700;
  padding: 5px 14px;
  transform: skewX(-12deg);
}

.world-status {
  border: 2px solid var(--w-accent);
  color: var(--w-accent);
  padding: 3px 12px;
  transform: skewX(-12deg);
}

.world-jp {
  font-family: 'Noto Sans JP', sans-serif;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.24em;
  color: var(--w-accent);
  margin-bottom: 6px;
}

.world-title {
  font-size: clamp(44px, 7vw, 84px);
  font-weight: 900;
  line-height: 0.96;
  letter-spacing: -0.02em;
  text-shadow: 6px 6px 0 var(--w-color);
}

.title-bar {
  margin-top: 14px;
  width: 140px;
  height: 8px;
  background: var(--w-accent);
  transform: skewX(-18deg);
}

.world-role {
  margin-top: 10px;
  font-size: 14px;
  opacity: 0.78;
  letter-spacing: 0.08em;
}

.stage-card {
  border: 3px solid var(--w-fg);
  background: rgba(0, 0, 0, 0.24);
  padding: 24px 28px;
  box-shadow: 10px 10px 0 var(--w-color);
}

.world-tagline {
  font-size: 20px;
  font-weight: 700;
  margin-bottom: 10px;
}

.world-desc {
  font-size: 15px;
  line-height: 1.75;
  opacity: 0.88;
}

.demo-note {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px dashed rgba(255, 255, 255, 0.28);
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  color: var(--w-accent);
}

.return-btn {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 12px;
  padding: 14px 28px;
  background: var(--w-fg);
  color: var(--w-bg);
  border: 3px solid var(--w-color);
  font-family: 'Space Grotesk', monospace;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.12em;
  transform: skewX(-12deg);
  cursor: pointer;
  box-shadow: 6px 6px 0 var(--w-color);
  transition: transform 0.16s ease, background 0.16s ease, color 0.16s ease;
}

.return-btn:hover {
  background: var(--w-color);
  color: #121526;
  transform: skewX(-12deg) translate(-3px, -3px);
}

.return-btn span {
  transform: skewX(12deg);
}
</style>

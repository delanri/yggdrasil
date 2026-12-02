<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'

const props = defineProps({
  config: {
    type: Object,
    default: () => ({})
  }
})

// 标准 Code39 条码编码表（扫码枪/手机可真实扫出专属文字）
const CODE39 = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', 'A': 'wnnnnwnnw', 'B': 'nnwnnwnnw',
  'C': 'wnwnnwnnn', 'D': 'nnnnwwnnw', 'E': 'wnnnwwnnn', 'F': 'nnwnwwnnn',
  'G': 'nnnnnwwnw', 'H': 'wnnnnwwnn', 'I': 'nnwnnwwnn', 'J': 'nnnnwwwnn',
  'K': 'wnnnnnnww', 'L': 'nnwnnnnww', 'M': 'wnwnnnnwn', 'N': 'nnnnwnnww',
  'O': 'wnnnwnnwn', 'P': 'nnwnwnnwn', 'Q': 'nnnnnnwww', 'R': 'wnnnnnwwn',
  'S': 'nnwnnnwwn', 'T': 'nnnnwnwwn', 'U': 'wwnnnnnnw', 'V': 'nwwnnnnnw',
  'W': 'wwwnnnnnn', 'X': 'nwnnwnnnw', 'Y': 'wwnnwnnnn', 'Z': 'nwwnwnnnn',
  '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '$': 'nwnwnwnnn',
  '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn', '*': 'nwnnwnwnn'
}

const cfg = computed(() => ({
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
  ...(props.config || {})
}))

const barcodeData = computed(() => {
  const raw = String(cfg.value.barcodeText || 'CYDONIA')
    .toUpperCase()
    .replace(/[^0-9A-Z\-. $/+%]/g, '')
  const encoded = `*${raw || 'CYDONIA'}*`
  const rects = []
  let y = 0
  for (let ci = 0; ci < encoded.length; ci++) {
    const pattern = CODE39[encoded[ci]] || CODE39['-']
    for (let i = 0; i < pattern.length; i++) {
      const h = pattern[i] === 'w' ? 2.6 : 1.0
      if (i % 2 === 0) {
        rects.push({ y, h })
      }
      y += h
    }
    y += 1.0 // 字符间窄空隙
  }
  return { rects, total: Math.max(y, 1) }
})

const timecode = ref('00:00:00')
let startMs = 0
let timerId = null

function updateClock() {
  const sec = Math.floor((Date.now() - startMs) / 1000)
  const hh = String(Math.floor(sec / 3600)).padStart(2, '0')
  const mm = String(Math.floor((sec % 3600) / 60)).padStart(2, '0')
  const ss = String(sec % 60).padStart(2, '0')
  timecode.value = `${hh}:${mm}:${ss}`
}

onMounted(() => {
  startMs = Date.now()
  updateClock()
  timerId = window.setInterval(updateClock, 1000)
})

onBeforeUnmount(() => {
  if (timerId) window.clearInterval(timerId)
})
</script>

<template>
  <div class="tape-overlay" aria-hidden="true">
    <div class="film-grain"></div>

    <!-- 四角极细观测框线 -->
    <span class="corner tl"></span>
    <span class="corner tr"></span>
    <span class="corner bl"></span>
    <span class="corner br"></span>

    <!-- 左上：档案编号 / 实时时间码 -->
    <div
      class="log-line"
      :style="{
        left: cfg.logX + 'px',
        top: cfg.logY + 'px',
        fontSize: cfg.logSize + 'px'
      }"
    >
      {{ cfg.logText }} / {{ timecode }}
    </div>

    <!-- 专属可扫码 Code39 竖条形码 -->
    <svg
      class="barcode"
      :style="{
        left: cfg.barcodeX + 'px',
        top: cfg.barcodeY + 'px',
        width: cfg.barcodeWidth + 'px',
        height: cfg.barcodeHeight + 'px'
      }"
      :viewBox="`0 0 20 ${barcodeData.total}`"
      preserveAspectRatio="none"
      fill="currentColor"
    >
      <rect
        v-for="(r, idx) in barcodeData.rects"
        :key="idx"
        x="0"
        :y="r.y"
        width="20"
        :height="r.h"
      />
    </svg>

    <!-- 右上：站名衬线大字距 -->
    <div
      class="site-title"
      :style="{
        right: cfg.titleX + 'px',
        top: cfg.titleY + 'px',
        fontSize: cfg.titleSize + 'px'
      }"
    >
      {{ cfg.titleText }}
    </div>
  </div>
</template>

<style scoped>
.tape-overlay {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 10;
  color: #2b4c7e;
}

.film-grain {
  position: absolute;
  inset: 0;
  opacity: 0.045;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  mix-blend-mode: multiply;
}

.corner {
  position: absolute;
  width: 22px;
  height: 22px;
  border-color: rgba(43, 76, 126, 0.36);
  border-style: solid;
}

.tl { top: 22px; left: 22px; border-width: 1px 0 0 1px; }
.tr { top: 22px; right: 22px; border-width: 1px 1px 0 0; }
.bl { bottom: 22px; left: 22px; border-width: 0 0 1px 1px; }
.br { bottom: 22px; right: 22px; border-width: 0 1px 1px 0; }

.log-line {
  position: absolute;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  letter-spacing: 0.16em;
  color: rgba(43, 76, 126, 0.52);
  white-space: nowrap;
}

.barcode {
  position: absolute;
  color: rgba(30, 58, 95, 0.62);
}

.site-title {
  position: absolute;
  font-family: 'Cormorant Garamond', Georgia, 'Noto Serif SC', serif;
  font-weight: 500;
  letter-spacing: 0.42em;
  color: #1e3a5f;
  margin-right: -0.42em;
  white-space: nowrap;
}
</style>

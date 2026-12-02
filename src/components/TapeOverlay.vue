<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'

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
    <!-- 极细观测档案纸颗粒噪点 -->
    <div class="film-grain"></div>

    <!-- 四角极细观测框线 -->
    <span class="corner tl"></span>
    <span class="corner tr"></span>
    <span class="corner bl"></span>
    <span class="corner br"></span>

    <!-- 左上：极简档案编号 / 时间码 + 竖条形码 -->
    <div class="meta-tl">
      <div class="log-line">LOG_09 / {{ timecode }}</div>
      <svg class="barcode" viewBox="0 0 18 76" fill="currentColor">
        <rect x="0" y="0" width="18" height="2.2" />
        <rect x="0" y="4.5" width="18" height="1.1" />
        <rect x="0" y="8" width="18" height="3.2" />
        <rect x="0" y="13.5" width="18" height="1.2" />
        <rect x="0" y="17" width="18" height="1.8" />
        <rect x="0" y="21.5" width="18" height="4" />
        <rect x="0" y="28" width="18" height="1.2" />
        <rect x="0" y="31.5" width="18" height="2.4" />
        <rect x="0" y="36" width="18" height="1" />
        <rect x="0" y="39.5" width="18" height="3.4" />
        <rect x="0" y="45.5" width="18" height="1.5" />
        <rect x="0" y="49.5" width="18" height="2.6" />
        <rect x="0" y="54.5" width="18" height="1" />
        <rect x="0" y="58" width="18" height="3.8" />
        <rect x="0" y="64.5" width="18" height="1.4" />
        <rect x="0" y="68.5" width="18" height="2.2" />
        <rect x="0" y="73" width="18" height="1.2" />
      </svg>
    </div>

    <!-- 右上：站名衬线大字距 -->
    <div class="meta-tr">
      <div class="site-title">YGGDRASIL</div>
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

.meta-tl {
  position: absolute;
  top: 40px;
  left: 44px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.log-line {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 13px;
  letter-spacing: 0.16em;
  color: rgba(43, 76, 126, 0.48);
}

.barcode {
  width: 15px;
  height: 70px;
  color: rgba(30, 58, 95, 0.56);
}

.meta-tr {
  position: absolute;
  top: 38px;
  right: 46px;
}

.site-title {
  font-family: 'Cormorant Garamond', Georgia, 'Noto Serif SC', serif;
  font-size: 24px;
  font-weight: 500;
  letter-spacing: 0.42em;
  color: #1e3a5f;
  margin-right: -0.42em;
}
</style>

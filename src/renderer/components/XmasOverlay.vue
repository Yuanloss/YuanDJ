<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'

const visible = ref(false)
const src = ref('')
const box = ref({ top: 0, left: 0, width: 0, height: 0 })
let timer: ReturnType<typeof setTimeout> | null = null
let off: (() => void) | null = null
let ro: ResizeObserver | null = null

/** 只覆盖「播放区域」：这样直播软件裁剪画面后也能看到树 */
function measure() {
  const target =
    (document.querySelector('.player-lower') as HTMLElement | null) ||
    (document.querySelector('.right-content') as HTMLElement | null)
  if (target) {
    const r = target.getBoundingClientRect()
    box.value = { top: r.top, left: r.left, width: r.width, height: r.height }
  } else {
    box.value = { top: 0, left: 0, width: window.innerWidth, height: window.innerHeight }
  }
}

function observe() {
  ro?.disconnect()
  const target =
    (document.querySelector('.player-lower') as HTMLElement | null) ||
    (document.querySelector('.right-content') as HTMLElement | null)
  if (target && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => measure())
    ro.observe(target)
  }
}

function hide() {
  visible.value = false
  src.value = ''
  ro?.disconnect()
  ro = null
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
}

watch(visible, (v) => {
  if (v) {
    measure()
    observe()
  }
})

onMounted(() => {
  window.addEventListener('resize', measure)
  off = window.electronAPI.onXmasShow(({ port, duration, scene, greeting }) => {
    if (!port) return
    hide()
    const dur = duration || 30
    const qs = new URLSearchParams({ once: '1', dur: String(dur), t: String(Date.now()) })
    if (scene) qs.set('scene', scene)
    if (greeting) qs.set('greeting', greeting)
    src.value = `http://127.0.0.1:${port}/xmas?${qs.toString()}`
    visible.value = true
    timer = setTimeout(hide, (dur + 1) * 1000)
  })
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', measure)
  off?.()
  hide()
})
</script>

<template>
  <div
    v-if="visible"
    class="xmas-overlay"
    aria-hidden="true"
    :style="{ top: box.top + 'px', left: box.left + 'px', width: box.width + 'px', height: box.height + 'px' }"
  >
    <iframe :src="src" frameborder="0" allow="autoplay"></iframe>
  </div>
</template>

<style scoped>
.xmas-overlay {
  position: fixed;
  z-index: 99999;
  pointer-events: none;
  background: transparent;
  border-radius: 10px;
  overflow: hidden;
  animation: xmas-fade 0.4s ease both;
}
.xmas-overlay iframe {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
  background: transparent;
}
@keyframes xmas-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}
</style>

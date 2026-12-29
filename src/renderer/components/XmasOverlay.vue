<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import FestivalCanvas from './FestivalCanvas.vue'

const visible = ref(false)
const scene = ref('tree')
const greeting = ref('Merry Christmas')
const duration = ref(30)
const nonce = ref(0)
const box = ref({ top: 0, left: 0, width: 0, height: 0 })
let off: (() => void) | null = null
let ro: ResizeObserver | null = null

/** 只覆盖「播放区域」：这样直播软件裁剪画面后也能看到彩蛋 */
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
  ro?.disconnect()
  ro = null
}

watch(visible, (v) => {
  if (v) {
    measure()
    observe()
  }
})

onMounted(() => {
  window.addEventListener('resize', measure)
  off = window.electronAPI.onXmasShow(({ duration: dur, scene: sc, greeting: gr }) => {
    scene.value = sc || 'tree'
    greeting.value = gr || 'Merry Christmas'
    duration.value = dur || 30
    nonce.value++
    visible.value = true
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
    <FestivalCanvas :key="nonce" :scene="scene" :greeting="greeting" :duration="duration" @done="hide" />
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
}
</style>

<script setup lang="ts">
import { ref, watch, onMounted } from 'vue'
import { useSettingsStore } from '../../stores/settings.store'
import { usePlayerStore } from '../../stores/player.store'
import HeartRateChip from './HeartRateChip.vue'

const settingsStore = useSettingsStore()
const playerStore = usePlayerStore()
const alwaysOnTop = ref(false)
const appVersion = __APP_VERSION__

onMounted(async () => {
  try { alwaysOnTop.value = await window.electronAPI.isAlwaysOnTop() } catch {}
})

// 监听设置中 alwaysOnTop 变化，同步按钮状态
watch(() => settingsStore.settings.alwaysOnTop, (val) => {
  alwaysOnTop.value = val
})

async function toggleAlwaysOnTop() {
  alwaysOnTop.value = !alwaysOnTop.value
  try {
    await window.electronAPI.setAlwaysOnTop(alwaysOnTop.value)
    settingsStore.settings.alwaysOnTop = alwaysOnTop.value
  } catch {}
}

/** 只显示视频/歌词（由标题栏按钮切换）；退出精简时如果正因置顶而精简，一并取消置顶 */
async function toggleFocus() {
  const next = !playerStore.focusMode
  playerStore.focusMode = next
  if (!next && playerStore.pinTop) {
    playerStore.pinTop = false
    alwaysOnTop.value = false
    settingsStore.settings.alwaysOnTop = false
    try { await window.electronAPI.setAlwaysOnTop(false) } catch {}
  }
}

async function minimize() { window.electronAPI.minimizeWindow() }
async function closeWindow() { window.electronAPI.closeWindow() }
</script>

<template>
  <header class="titlebar">
    <span class="tb-title">
      <span class="tb-logo">YuanDJ</span>
      <span class="tb-version">v{{ appVersion }}</span>
    </span>
    <div class="tb-drag-spacer"></div>
    <div class="tb-actions">
      <HeartRateChip />
      <button
        class="tb-btn"
        :class="{ active: alwaysOnTop }"
        title="窗口置顶"
        @click="toggleAlwaysOnTop"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M16 3h5v5M8 3H3v5M3 16v5h5M21 16v5h-5" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>
      <button
        class="tb-btn"
        :class="{ active: playerStore.focusMode }"
        :title="playerStore.focusMode ? '恢复完整界面' : '只显示视频/歌词（保留底部控制栏）'"
        @click="toggleFocus"
      >
        <svg v-if="!playerStore.focusMode" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M8 3H5a2 2 0 0 0-2 2v3" />
          <path d="M16 3h3a2 2 0 0 1 2 2v3" />
          <path d="M8 21H5a2 2 0 0 1-2-2v-3" />
          <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
        </svg>
        <svg v-else width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M9 3v18M3 9h6" />
        </svg>
      </button>
      <button class="tb-btn" title="最小化" @click="minimize">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M5 12h14" />
        </svg>
      </button>
      <button class="tb-btn tb-close" title="关闭" @click="closeWindow">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M18 6L6 18M6 6l12 12" />
        </svg>
      </button>
    </div>
  </header>
</template>

<style scoped>
.titlebar {
  display: flex; align-items: center; justify-content: space-between;
  height: 34px; padding: 0 14px; background: var(--titlebar-bg);
  border-bottom: 1px solid var(--border); user-select: none;
  -webkit-user-select: none; -webkit-app-region: drag; cursor: default;
  contain: layout style paint; flex-shrink: 0;
}
.tb-title { display: flex; align-items: baseline; gap: 7px; white-space: nowrap; flex-shrink: 0; }
.tb-logo { font-size: 12px; color: var(--accent); font-weight: 700; letter-spacing: 0.2px; }
.tb-version { font-size: 9px; color: var(--text-muted); font-weight: 400; }

.tb-drag-spacer { flex: 1; -webkit-app-region: drag; }
.tb-actions { display: flex; align-items: center; gap: 1px; }
.tb-btn {
  display: flex; align-items: center; justify-content: center;
  width: 30px; height: 26px; color: var(--text-muted);
  border: none; background: none;
  border-radius: 0; transition: background 0.12s, color 0.12s;
  -webkit-app-region: no-drag;
}
.tb-btn:hover { background: var(--bg-tertiary); color: var(--text-primary); }
.tb-btn.active { color: var(--accent); background: var(--accent-light); }
.tb-close:hover { background: #e74c3c; color: #fff; }
</style>
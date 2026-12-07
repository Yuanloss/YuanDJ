<script setup lang="ts">
import { ref, inject, watch, onMounted } from 'vue'

interface HistoryRow {
  songId: string
  title: string
  artist: string
  type: string
  duration?: number
  timestamp: number
}

const props = defineProps<{ active?: boolean }>()
const showToast = inject<(msg: string, type?: 'info' | 'success' | 'error' | 'warning') => void>('showToast', () => {})

const rows = ref<HistoryRow[]>([])
const loading = ref(false)

async function load() {
  loading.value = true
  try {
    const list = (await window.electronAPI.getHistory(100)) as HistoryRow[]
    rows.value = Array.isArray(list) ? list : []
  } catch (e) {
    console.warn('读取播放历史失败:', (e as Error).message)
  } finally {
    loading.value = false
  }
}

async function replay(row: HistoryRow) {
  try {
    const res = await window.electronAPI.replayHistory(row.songId)
    if (res && res.success === false) showToast('队列里已有这首歌', 'info')
    else showToast(`已加入队列：${row.title}`, 'success')
  } catch (e) {
    showToast('播放失败：' + (e as Error).message, 'error')
  }
}

async function clearAll() {
  if (!rows.value.length) return
  if (!window.confirm('确定清空全部播放历史吗？')) return
  try {
    await window.electronAPI.clearHistory()
    rows.value = []
    showToast('历史已清空', 'info')
  } catch (e) {
    showToast('清空失败：' + (e as Error).message, 'error')
  }
}

function fmtTime(ts: number): string {
  const d = new Date(ts)
  const now = new Date()
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  if (d.toDateString() === now.toDateString()) return hm
  return `${d.getMonth() + 1}/${d.getDate()}`
}

function fmtDur(sec?: number): string {
  if (!sec || sec <= 0) return ''
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

let refreshTimer: ReturnType<typeof setTimeout> | null = null
window.electronAPI.onPlaylistUpdated(() => {
  if (!props.active) return
  if (refreshTimer) clearTimeout(refreshTimer)
  refreshTimer = setTimeout(() => load(), 600)
})

onMounted(() => { if (props.active !== false) load() })
watch(() => props.active, (v) => { if (v) load() })
</script>

<template>
  <div class="history-panel">
    <div class="panel-header">
      <span class="panel-title">播放历史 <span class="count">{{ rows.length }}</span></span>
      <div class="header-actions">
        <button class="btn-mini" title="刷新" @click="load">刷新</button>
        <button class="btn-mini danger" :disabled="!rows.length" title="清空历史" @click="clearAll">清空</button>
      </div>
    </div>

    <div class="history-list">
      <div v-if="!rows.length && !loading" class="empty-hint">还没有播放记录</div>
      <div
        v-for="row in rows"
        :key="row.songId"
        class="history-item"
        :title="`${row.title} - ${row.artist}`"
        @click="replay(row)"
      >
        <span class="h-main">
          <span class="h-title">{{ row.title }}</span>
          <span class="h-sub">
            {{ row.artist }}<template v-if="row.duration"> · {{ fmtDur(row.duration) }}</template>
            · {{ fmtTime(row.timestamp) }}
          </span>
        </span>
        <span class="h-badge" :class="row.type === 'idle' ? 'badge-idle' : 'badge-req'">
          {{ row.type === 'idle' ? '空闲' : '点歌' }}
        </span>
        <button class="h-play" title="再播一次" @click.stop="replay(row)">▶</button>
      </div>
    </div>

    <div class="panel-foot" v-if="rows.length">
      点击任意一条即可重新加入队列（继续播放）
    </div>
  </div>
</template>

<style scoped>
.history-panel { flex: 1; display: flex; flex-direction: column; overflow: hidden; }

.panel-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 8px 10px; border-bottom: 1px solid var(--border); flex-shrink: 0;
}
.panel-title { font-size: 12px; color: var(--text-secondary); }
.count { color: var(--text-muted); margin-left: 2px; }
.header-actions { display: flex; gap: 6px; }
.btn-mini {
  font-size: 11px; padding: 3px 9px; border-radius: 4px; cursor: pointer;
  background: var(--bg-tertiary); color: var(--text-secondary); border: 1px solid transparent;
}
.btn-mini:hover { color: var(--text-primary); border-color: var(--border); }
.btn-mini.danger:hover { color: #ff6b6b; border-color: rgba(255, 107, 107, 0.5); }
.btn-mini:disabled { opacity: 0.45; cursor: not-allowed; }

.history-list { flex: 1; overflow-y: auto; padding: 4px 6px; }
.empty-hint { padding: 24px 12px; text-align: center; color: var(--text-muted); font-size: 12px; }

.history-item {
  display: flex; align-items: center; gap: 8px;
  padding: 5px 8px; border-radius: 8px; cursor: pointer;
  transition: background-color 0.15s ease;
}
.history-item:hover { background: var(--bg-tertiary); }

.h-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; padding: 2px 0; }
.h-title { font-size: 12px; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.h-sub { font-size: 10px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.h-badge { font-size: 9px; padding: 1px 5px; border-radius: 3px; flex-shrink: 0; }
.badge-req { background: rgba(0, 181, 229, 0.16); color: var(--accent); }
.badge-idle { background: rgba(160, 160, 160, 0.16); color: var(--text-muted); }
.h-play {
  flex-shrink: 0; font-size: 10px; width: 22px; height: 22px; border-radius: 50%;
  background: var(--accent-light); color: var(--accent); border: none; cursor: pointer;
  opacity: 0; transition: opacity 0.15s ease;
}
.history-item:hover .h-play { opacity: 1; }
.h-play:hover { background: var(--accent); color: #fff; }

.panel-foot {
  flex-shrink: 0; padding: 6px 10px; font-size: 10px; color: var(--text-muted);
  border-top: 1px solid var(--border);
}
</style>

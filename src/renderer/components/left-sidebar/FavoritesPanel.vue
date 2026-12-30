<script setup lang="ts">
import { ref, inject, watch, onMounted } from 'vue'
import { useFavoritesStore } from '../../stores/favorites.store'

const props = defineProps<{ active?: boolean }>()
const showToast = inject<(msg: string, type?: 'info' | 'success' | 'error' | 'warning') => void>('showToast', () => {})
const favStore = useFavoritesStore()

const loading = ref(false)
const loopActive = ref(false)

async function refreshLoopStatus() {
  try { loopActive.value = !!(await window.electronAPI.favoritesLoopStatus()).active } catch {}
}

async function toggleLoop() {
  try {
    if (loopActive.value) {
      await window.electronAPI.favoritesLoopStop()
      loopActive.value = false
      showToast('已停止收藏循环', 'info')
    } else {
      const r = await window.electronAPI.favoritesLoopStart()
      loopActive.value = !!r?.success
      if (loopActive.value) showToast('开始循环播放收藏', 'success')
      else showToast(r?.reason === 'empty' ? '还没有收藏内容' : '启动失败', 'warning')
    }
  } catch {}
}

async function load(force = false) {
  loading.value = true
  try { await favStore.load(force); await refreshLoopStatus() } finally { loading.value = false }
}

async function play(row: any) {
  try {
    const res = await favStore.play(row.songId)
    if (res && (res as any).success === false) {
      if ((res as any).reason === 'blacklist') showToast('这首歌在禁歌名单中', 'error')
      else showToast('队列里已有这首歌', 'info')
    } else {
      showToast(`已加入队列：${row.title}`, 'success')
    }
  } catch (e) {
    showToast('播放失败：' + (e as Error).message, 'error')
  }
}

async function remove(row: any) {
  await favStore.remove(row.songId)
  showToast(`已取消收藏：${row.title}`, 'info')
}

async function clearAll() {
  if (!favStore.items.length) return
  if (!window.confirm('确定清空全部收藏吗？')) return
  await favStore.clear()
  showToast('收藏已清空', 'info')
}

function srcLabel(s: string) {
  return s === 'bilibili' ? 'B站' : s === 'qq' ? 'QQ音乐' : '网易云'
}

function fmtDur(sec?: number): string {
  if (!sec || sec <= 0) return ''
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

onMounted(() => { if (props.active !== false) load(true) })
watch(() => props.active, (v) => { if (v) load(true) })
</script>

<template>
  <div class="fav-panel">
    <div class="panel-header">
      <span class="panel-title">我的收藏 <span class="count">{{ favStore.items.length }}</span></span>
      <div class="header-actions">
        <button class="btn-mini" title="刷新" @click="load(true)">刷新</button>
        <button class="btn-mini danger" :disabled="!favStore.items.length" title="清空收藏" @click="clearAll">清空</button>
      </div>
    </div>

    <div class="loop-bar">
      <button class="loop-btn" :class="{ active: loopActive }" :disabled="!favStore.items.length && !loopActive" @click="toggleLoop">
        {{ loopActive ? '■ 停止收藏循环' : '▶ 循环播放收藏' }}
      </button>
      <span class="loop-hint">{{ loopActive ? '正在循环播放收藏 · 点歌会插到下一首' : '播完自动从头循环 · 不影响点歌' }}</span>
    </div>

    <div class="fav-list">
      <div v-if="!favStore.items.length && !loading" class="empty-hint">还没有收藏<br /><span>播放时点歌曲旁的 ☆ 即可收藏</span></div>
      <div
        v-for="row in favStore.items"
        :key="row.songId"
        class="fav-item"
        :title="`${row.title} - ${row.artist}`"
        @click="play(row)"
      >
        <span class="f-main">
          <span class="f-title">{{ row.title }}</span>
          <span class="f-sub">{{ row.artist }}<template v-if="row.duration"> · {{ fmtDur(row.duration) }}</template></span>
        </span>
        <span class="f-src" :class="row.source">{{ srcLabel(row.source) }}</span>
        <button class="f-del" title="取消收藏" @click.stop="remove(row)">★</button>
      </div>
    </div>

    <div class="panel-foot" v-if="favStore.items.length">点击收藏项可加入队列播放</div>
  </div>
</template>

<style scoped>
.fav-panel { flex: 1; display: flex; flex-direction: column; overflow: hidden; }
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

.fav-list { flex: 1; overflow-y: auto; padding: 4px 6px; }
.empty-hint { padding: 24px 12px; text-align: center; color: var(--text-muted); font-size: 12px; line-height: 1.8; }
.empty-hint span { font-size: 11px; opacity: 0.8; }
.fav-item {
  display: flex; align-items: center; gap: 8px;
  padding: 5px 8px; border-radius: 8px; cursor: pointer;
  transition: background-color 0.15s ease;
}
.fav-item:hover { background: var(--bg-tertiary); }
.f-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; padding: 2px 0; }
.f-title { font-size: 12px; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.f-sub { font-size: 10px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.f-src { font-size: 9px; padding: 1px 5px; border-radius: 3px; flex-shrink: 0; }
.f-src.netease { background: rgba(86, 156, 214, 0.16); color: #569cd6; }
.f-src.bilibili { background: rgba(206, 145, 120, 0.16); color: #ce9178; }
.f-src.qq { background: rgba(95, 200, 140, 0.16); color: #5fc88c; }
.f-del {
  flex-shrink: 0; border: none; background: transparent; cursor: pointer;
  color: #f0c040; font-size: 14px; line-height: 1; padding: 2px 4px; border-radius: 4px;
}
.f-del:hover { color: #ff6b6b; background: rgba(255, 107, 107, .12); }
.panel-foot { flex-shrink: 0; padding: 6px 10px; font-size: 10px; color: var(--text-muted); border-top: 1px solid var(--border); text-align: center; }

.loop-bar { flex-shrink: 0; display: flex; flex-direction: column; align-items: stretch; gap: 4px; padding: 6px 8px; border-bottom: 1px solid var(--border); }
.loop-btn {
  font-size: 12px; padding: 5px 10px; border-radius: 5px; cursor: pointer;
  background: var(--bg-tertiary); color: var(--text-primary); border: 1px solid var(--border);
  transition: all .15s;
}
.loop-btn:hover { border-color: var(--accent); color: var(--accent); }
.loop-btn.active { background: var(--accent); color: #fff; border-color: var(--accent); }
.loop-btn:disabled { opacity: .45; cursor: not-allowed; }
.loop-hint { font-size: 10px; color: var(--text-muted); text-align: center; }
</style>

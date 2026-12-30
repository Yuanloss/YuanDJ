<template>
  <div class="song-info">
    <template v-if="playerStore.currentSong">
      <div class="song-title-row">
        <div class="song-title">{{ playerStore.currentSong.title }}</div>
        <button class="fav-btn" :class="{ faved }" :title="faved ? '取消收藏' : '收藏'" @click="onToggleFav">
          <svg width="15" height="15" viewBox="0 0 24 24" :fill="faved ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
          </svg>
        </button>
      </div>
      <div class="song-artist">{{ playerStore.currentSong.artist }}</div>
      <div class="song-meta">
        <span class="song-id">
          {{ playerStore.currentSong.source === 'bilibili' ? 'BV' : 'ID' }}: {{ playerStore.currentSong.sourceId }}
        </span>
        <span class="source-tag" :class="playerStore.currentSong.source">
          {{ playerStore.currentSong.source === 'bilibili' ? 'B站视频' : playerStore.currentSong.source === 'qq' ? 'QQ音乐' : '网易云' }}
        </span>
      </div>
      <div class="song-requester">点歌人: {{ playerStore.currentSong.requesterName || '空闲播放' }}</div>
    </template>
    <template v-else>
      <div class="no-song">等待播放...</div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { usePlayerStore } from '../../stores/player.store'
import { useFavoritesStore } from '../../stores/favorites.store'

const playerStore = usePlayerStore()
const favStore = useFavoritesStore()
const faved = computed(() => favStore.isFav(playerStore.currentSong?.id))

async function onToggleFav() {
  const s = playerStore.currentSong
  if (!s) return
  await favStore.toggle(s)
}
onMounted(() => { favStore.load() })
</script>

<style scoped>
.song-info { flex: 1; display: flex; flex-direction: column; justify-content: center; min-width: 0; }
.song-title {
  font-size: 16px; font-weight: 600; color: var(--text-primary); line-height: 1.3;
  display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical;
  overflow: hidden; user-select: text; margin-bottom: 2px;
}
.song-artist { font-size: 13px; color: var(--text-secondary); margin-bottom: 4px; user-select: text; }
.song-meta { font-size: 12px; color: var(--text-secondary); margin-bottom: 4px; display: flex; align-items: center; gap: 8px; }
.song-id { font-size: 11px; color: var(--text-muted); user-select: text; }
.source-tag { padding: 1px 6px; font-size: 11px; border: 1px solid var(--border); flex-shrink: 0; }
.source-tag.netease { color: #569cd6; }
.source-tag.bilibili { color: #ce9178; }
.song-requester { font-size: 12px; color: var(--text-secondary); margin-bottom: 8px; }
.no-song { font-size: 15px; color: var(--text-muted); }

.song-title-row { display: flex; align-items: flex-start; gap: 6px; }
.song-title-row .song-title { flex: 1; min-width: 0; }
.fav-btn {
  flex-shrink: 0; display: flex; align-items: center; justify-content: center;
  width: 24px; height: 24px; margin-top: 1px; border: 1px solid var(--border); border-radius: 4px;
  background: transparent; color: var(--text-muted); cursor: pointer; padding: 0;
  transition: color .15s, border-color .15s, background .15s;
}
.fav-btn:hover { color: #f0c040; border-color: #f0c040; }
.fav-btn.faved { color: #f0c040; border-color: rgba(240, 192, 64, .55); background: rgba(240, 192, 64, .10); }
</style>
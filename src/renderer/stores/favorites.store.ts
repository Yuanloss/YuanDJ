import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface FavoriteItem {
  songId: string
  title: string
  artist: string
  source: 'netease' | 'bilibili' | 'qq'
  sourceId: string
  cid?: number
  album?: string
  coverUrl?: string
  duration?: number
  qqMediaMid?: string
  addedAt: number
}

export const useFavoritesStore = defineStore('favorites', () => {
  const items = ref<FavoriteItem[]>([])
  let loaded = false

  async function load(force = false) {
    if (loaded && !force) return
    try {
      const list = await window.electronAPI.favoritesList()
      items.value = Array.isArray(list) ? list : []
      loaded = true
    } catch (e) {
      console.warn('读取收藏失败:', (e as Error).message)
    }
  }

  function isFav(songId: string | undefined): boolean {
    if (!songId) return false
    return items.value.some((f) => f.songId === songId)
  }

  async function toggle(song: any): Promise<boolean> {
    try {
      // 传纯对象（Vue 响应式 Proxy 不能直接通过 contextBridge 克隆）
      const plain = {
        id: song.id, source: song.source, sourceId: song.sourceId, cid: song.cid,
        title: song.title, artist: song.artist, album: song.album || '',
        coverUrl: song.coverUrl || '', duration: song.duration || 0,
        qqMediaMid: song.qqMediaMid || ''
      }
      const r = await window.electronAPI.favoritesToggle(plain)
      await load(true)
      return !!r?.favorited
    } catch (e) {
      console.warn('收藏切换失败:', (e as Error).message)
      return isFav(song?.id)
    }
  }

  async function remove(songId: string): Promise<void> {
    try {
      await window.electronAPI.favoritesRemove(songId)
      await load(true)
    } catch {}
  }

  async function clear(): Promise<void> {
    try {
      await window.electronAPI.favoritesClear()
      items.value = []
    } catch {}
  }

  async function play(songId: string) {
    return await window.electronAPI.favoritesPlay(songId)
  }

  return { items, load, isFav, toggle, remove, clear, play }
})

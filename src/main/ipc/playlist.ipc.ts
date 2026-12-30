import { BrowserWindow, ipcMain } from 'electron'
import { playlistManager } from '../services/player/playlist-manager'
import { neteaseApi } from '../services/music/netease-api'
import { bilibiliAuth } from '../services/music/bilibili-video'
import { store } from '../services/store'
import { searchPreferred } from '../services/music/music-router'
import { sendPlayEvent, prefetchNextSongs, isMvModeEnabled, prepareMvForSong } from './player.ipc'
import { checkRequestAllowed, checkBlacklisted } from '../services/request-policy'

function checkBlacklistedBySongId(songId: string): string | null {
  const cached = store.getCacheItem(songId)
  const entry = store.getHistory(200).find(h => h.songId === songId)
  const song = cached || (entry ? { title: entry.title, artist: entry.artist, id: entry.songId, sourceId: entry.sourceId } : null)
  return song ? checkBlacklisted(song as any) : null
}
import type { SongItem } from '../../shared/types/song'
import { parseBiliInput } from '../../shared/utils/bili-input'

function notifyQueueUpdate(win: BrowserWindow) {
  win.webContents.send('song:playlist-updated', playlistManager.getQueue())
}

/** 发送队列更新 + 当前播放曲信息到渲染进程，同时返回数据供 IPC 响应同步使用。
 *  注意：不发送 player:play-url，避免非启动场景意外加载 URL 中断播放。
 *  使用 getCurrentSong() 而非 queue[0]，确保发送的是实际正在播放的歌曲。 */
function sendQueueAndFirstSong(win: BrowserWindow): { queue: SongItem[], firstSong: SongItem | null } {
  const queue = playlistManager.getQueue()
  win.webContents.send('song:playlist-updated', queue)
  const current = playlistManager.getCurrentSong() || queue[0] || null
  if (current) {
    win.webContents.send('player:state-changed', {
      currentSong: current,
      playerType: current.source === 'bilibili' ? 'video' : 'audio'
    })
  }
  return { queue, firstSong: current }
}

/** 启动专用：预取首曲的播放 URL、歌词、MV（若开启），并发送 player:play-url(playing:false) 让播放器预加载 src。
 *  这样用户点击播放时 main 只发送 player:resume，播放器即可立即 play()，避免因 src 未加载导致播放失败。
 *  参考 B站视频加载逻辑：首曲也走 player:play-url 流程，但不自动播放。 */
async function preloadFirstSong(win: BrowserWindow): Promise<void> {
  const first = playlistManager.getQueue()[0]
  if (!first) return
  if (first.source === 'netease') {
    try {
      // URL 不存在或已过期则重新获取
      if (!first.playUrl || (first.playUrlExpire && Date.now() > first.playUrlExpire)) {
        const url = await neteaseApi.getPlayUrl(first.sourceId)
        if (url) {
          first.playUrl = url
          first.playUrlExpire = Date.now() + 3600 * 1000
        }
      }
      // 获取歌词
      const lyric = await neteaseApi.getLyric(first.sourceId)
      if (lyric.length > 0) {
        win.webContents.send('player:lyric-update', lyric)
      }
    } catch (e) {
      console.error('[preloadFirstSong] netease 预取失败:', (e as Error).message)
    }
  } else if (first.source === 'bilibili') {
    try {
      // URL 不存在或已过期则重新获取
      if (!first.playUrl || (first.playUrlExpire && Date.now() > first.playUrlExpire)) {
        let cid = first.cid || 0
        if (cid === 0) {
          const info = await bilibiliAuth.getVideoInfo(first.sourceId)
          cid = info?.cid || 0
          if (cid > 0) first.cid = cid
        }
        if (cid > 0) {
          const result = await bilibiliAuth.getVideoPlayUrl(first.sourceId, cid)
          if (result) {
            first.playUrl = result.url
            if (result.duration > 0) first.duration = result.duration
            first.playUrlExpire = Date.now() + 3600 * 1000
          }
        }
      }
    } catch (e) {
      console.error('[preloadFirstSong] B站预取失败:', (e as Error).message)
    }
  }

  // MV 模式：预加载首曲 MV（设置 first.mvUrl）
  if (first.source === 'netease' && isMvModeEnabled()) {
    await prepareMvForSong(first)
  }

  // 只在启动时（currentIndex < 0，即尚未开始播放）发送 player:play-url(playing:false)
  // 让播放器预加载 src（不自动播放）。这样用户点击播放时 onPlayerResume 直接 play()，无需等待 src 加载。
  // 用户手动刷新空闲歌单时（currentIndex >= 0，正在播放）不发送，避免中断当前播放。
  if (first.playUrl && playlistManager.getCurrentIndex() < 0) {
    win.webContents.send('player:play-url', {
      song: first,
      playing: false,
      playerType: first.source === 'bilibili' ? 'video' : 'audio'
    })
  }
}

export function registerPlaylistIpc(mainWindow: BrowserWindow) {
  // 水合完成后自动通知渲染进程刷新队列，并更新当前歌曲信息（标题等）
  // 注意：不发送 playing 字段，避免覆盖媒体元素的实际播放状态
  playlistManager.onQueueChanged = () => {
    notifyQueueUpdate(mainWindow)
    const current = playlistManager.getCurrentSong() || playlistManager.getQueue()[0]
    if (current) {
      mainWindow.webContents.send('player:state-changed', {
        currentSong: current,
        playerType: current.source === 'bilibili' ? 'video' : 'audio'
      })
    }
  }

  ipcMain.handle('playlist:get', () => playlistManager.getQueue())

  ipcMain.handle('playlist:remove', async (_, songId: string) => {
    const current = playlistManager.getCurrentSong()
    if (current && current.id === songId) {
      // 删除当前歌曲 → 跳到下一首
      const nextSong = playlistManager.next()
      if (nextSong) {
        await sendPlayEvent(mainWindow, nextSong)
        mainWindow.webContents.send('song:playlist-updated', playlistManager.getQueue())
      } else {
        mainWindow.webContents.send('player:state-changed', {
          playing: false, currentSong: null
        })
        mainWindow.webContents.send('song:playlist-updated', playlistManager.getQueue())
      }
    } else {
      playlistManager.removeFromQueue(songId)
      sendQueueAndFirstSong(mainWindow)
    }
  })

  ipcMain.handle('playlist:clear', () => {
    playlistManager.clearQueue()
    mainWindow.webContents.send('player:state-changed', {
      playing: false, currentSong: null
    })
    notifyQueueUpdate(mainWindow)
  })

  ipcMain.handle('playlist:add-song', (_, song: any) => {
    const ok = playlistManager.addToQueue(song)
    if (ok) {
      notifyQueueUpdate(mainWindow)
      prefetchNextSongs(mainWindow, 3)
    }
    return { success: ok }
  })

  ipcMain.handle('playlist:insert-top', (_, song: any) => {
    const policy = checkRequestAllowed(song, song.requesterName || '控制台')
    if (!policy.ok) {
      const why = policy.reason === 'blacklist'
        ? `歌曲在禁歌名单中（${policy.detail}）`
        : `队列里的点歌已达上限（${policy.detail}）`
      mainWindow.webContents.send('log:add', `点歌被拒：${why}`)
      return { success: false, reason: policy.reason, detail: policy.detail }
    }
    const inserted = playlistManager.insertTop(song)
    notifyQueueUpdate(mainWindow)
    if (inserted) {
      mainWindow.webContents.send('log:add', `${song.requesterName || '控制台'} 点歌: ${song.title}`)
      prefetchNextSongs(mainWindow, 3)
    } else {
      mainWindow.webContents.send('log:add', `点歌失败：队列里已有 ${song.title}`)
    }
    return { success: inserted }
  })

  // 播放历史
  ipcMain.handle('history:list', (_e, limit?: number) => store.getHistory(limit ?? 100))
  ipcMain.handle('history:clear', () => {
    store.clearHistory()
    return true
  })
  ipcMain.handle('history:replay', (_e, songId: string) => {
    const banned = checkBlacklistedBySongId(songId)
    if (banned) {
      mainWindow.webContents.send('log:add', `历史播放被拒：该歌曲在禁歌名单中`)
      return { success: false, reason: 'blacklist' }
    }
    const cached = store.getCacheItem(songId)
    const entry = store.getHistory(200).find(h => h.songId === songId)
    const song: any = cached || (entry ? {
      id: entry.songId, title: entry.title, artist: entry.artist,
      sourceId: entry.sourceId, cid: entry.cid, coverUrl: entry.coverUrl,
      duration: entry.duration
    } : null)
    if (!song) return { success: false }
    song.requesterName = '历史'
    const inserted = playlistManager.insertTop(song)
    notifyQueueUpdate(mainWindow)
    mainWindow.webContents.send(
      'log:add',
      inserted ? `历史播放: ${song.title}` : `队列里已有 ${song.title}`
    )
    if (inserted) prefetchNextSongs(mainWindow, 3)
    return { success: inserted }
  })

  // 收藏
  ipcMain.handle('favorites:list', () => store.getFavorites())
  ipcMain.handle('favorites:toggle', (_e, song: any) => {
    if (!song || !song.id) return { success: false, favorited: false }
    if (store.isFavorite(song.id)) {
      store.removeFavorite(song.id)
      return { success: true, favorited: false }
    }
    store.addFavorite(song)
    return { success: true, favorited: true }
  })
  ipcMain.handle('favorites:remove', (_e, songId: string) => {
    store.removeFavorite(songId)
    return true
  })
  ipcMain.handle('favorites:clear', () => {
    store.clearFavorites()
    return true
  })
  ipcMain.handle('favorites:play', (_e, songId: string) => {
    const fav = store.getFavorites().find(f => f.songId === songId)
    if (!fav) return { success: false }
    const banned = checkBlacklistedBySongId(songId)
    if (banned) {
      mainWindow.webContents.send('log:add', `收藏播放被拒：该歌曲在禁歌名单中`)
      return { success: false, reason: 'blacklist' }
    }
    let song: any = store.getCacheItem(songId)
    if (!song) {
      song = {
        id: fav.songId, source: fav.source, sourceId: fav.sourceId, cid: fav.cid, title: fav.title, artist: fav.artist,
        album: fav.album || '', coverUrl: fav.coverUrl || '', duration: fav.duration || 0,
        playUrl: '', playUrlExpire: 0, requesterName: '收藏', requesterUid: 0, qqMediaMid: fav.qqMediaMid || ''
      }
    }
    song.requesterName = '收藏'
    const inserted = playlistManager.insertTop(song)
    notifyQueueUpdate(mainWindow)
    mainWindow.webContents.send('log:add', inserted ? `收藏播放: ${song.title}` : `队列里已有 ${song.title}`)
    if (inserted) prefetchNextSongs(mainWindow, 3)
    return { success: inserted }
  })

  // 收藏循环播放（当作空闲队列循环，点歌仍插到下一首）
  ipcMain.handle('favorites:loop-start', async () => {
    const favs = store.getFavorites()
    if (!favs.length) return { success: false, reason: 'empty' }
    const songs: SongItem[] = favs.map((f: any) => ({
      id: f.songId, source: f.source, sourceId: f.sourceId, cid: f.cid, title: f.title, artist: f.artist,
      album: f.album || '', coverUrl: f.coverUrl || '', duration: f.duration || 0,
      playUrl: '', playUrlExpire: 0, requesterName: '收藏循环', requesterUid: 0, qqMediaMid: f.qqMediaMid || ''
    } as SongItem))
    const ok = playlistManager.startFavoriteLoop(songs)
    if (!ok) return { success: false }
    const first = playlistManager.getCurrentSong()
    if (first) await sendPlayEvent(mainWindow, first)
    notifyQueueUpdate(mainWindow)
    mainWindow.webContents.send('log:add', `开始循环播放收藏（${songs.length} 首）`)
    return { success: true }
  })
  ipcMain.handle('favorites:loop-stop', () => {
    playlistManager.stopFavoriteLoop()
    return { success: true }
  })
  ipcMain.handle('favorites:loop-status', () => ({ active: playlistManager.isFavoriteLoop() }))

  // 空闲歌单
  ipcMain.handle('idle-playlist:info', () => playlistManager.getIdlePlaylistInfo())
  ipcMain.handle('idle-playlist:queue-start', () => playlistManager.getIdleQueueStartIndex())

  /** 按单一源刷新空闲歌单（启动/切换歌单ID时触发，源切换不触发） */
  ipcMain.handle('idle-playlist:refresh-single', async (_, source: 'netease' | 'bilibili' | 'qq', id: string, force: boolean) => {
    const isCooling = !force && store.isRefreshCooling(source, id)
    if (isCooling) {
      // 如果当前队列为空（缓存加载失败），则执行本地随机填充
      const currentQueue = playlistManager.getQueue()
      if (currentQueue.length === 0) {
        playlistManager.shuffleAndRefreshQueue()
      }
      // 启动阶段：预取首曲播放 URL 和歌词
      await preloadFirstSong(mainWindow)
      const idleInfo = playlistManager.getIdlePlaylistInfo()
      const queue = playlistManager.getQueue()
      const current = playlistManager.getCurrentSong() || queue[0] || null
      return {
        success: true,
        unchanged: true,
        cached: true,
        count: playlistManager.getIdlePoolSize(),
        info: idleInfo,
        queue,
        firstSong: current
      }
    }

    const result = await playlistManager.refreshSingleSource(source, id, force)
    // 启动阶段：预取首曲播放 URL 和歌词
    await preloadFirstSong(mainWindow)
    const { queue, firstSong } = sendQueueAndFirstSong(mainWindow)

    const idleInfo = playlistManager.getIdlePlaylistInfo()
    return {
      success: true,
      unchanged: result.unchanged,
      count: playlistManager.getIdlePoolSize(),
      info: idleInfo,
      queue,
      firstSong
    }
  })

  /** 根据缓存加载空闲歌单到队列（切源专用，零API调用）。
   *  返回 success: false 表示缓存无效或 idleList 为空，调用方应回退到 API 刷新。 */
  ipcMain.handle('idle-playlist:load-from-cache', async (_, source: 'netease' | 'bilibili' | 'qq', id: string) => {
    const cached = store.getPlaylistCache(source, id)
    if (!cached || cached.songIds.length === 0) return { success: false, reason: 'no_cache' }
    const ok = playlistManager.setIdleListFromCache(cached.songIds, {
      name: cached.name,
      owner: '',
      source
    }, id)
    if (!ok) return { success: false, reason: 'empty_idle_list' }
    // 等待 stub 水合完成，避免前端短暂显示 "-" 标题
    await playlistManager.waitHydration()
    const { queue, firstSong } = sendQueueAndFirstSong(mainWindow)
    return { success: true, queue, firstSong, count: playlistManager.getIdlePoolSize() }
  })

  /** 获取歌单缓存信息（用于前置UI展示） */
  ipcMain.handle('idle-playlist:cache-info', (_, source: 'netease' | 'bilibili' | 'qq', id: string) => {
    const entry = store.getPlaylistCache(source, id)
    return entry ? { name: entry.name, songCount: entry.songIds.length, cached: true } : { cached: false }
  })

  /** 仅缓存歌单数据，不更新队列（启动时预加载另一个源） */
  ipcMain.handle('idle-playlist:cache-only', async (_, source: 'netease' | 'bilibili' | 'qq', id: string) => {
    if (!id || store.isRefreshCooling(source, id)) return { success: false }
    try {
      await playlistManager.refreshSingleSource(source, id, false, true)
      return { success: true }
    } catch (e) {
      console.error('[idle-playlist:cache-only] 失败:', (e as Error).message)
      return { success: false }
    }
  })

  // 搜索
  ipcMain.handle('search:song', async (_, keyword: string) => {
    // B站点歌：支持 "BV1xxxx"、"点歌 BV1xxxx"、完整视频链接、带分P
    const bili = parseBiliInput(keyword)
    if (bili) {
      const part = bili.part || 0
      if (part > 1) {
        const song = await bilibiliAuth.getVideoPart(bili.bvid, part)
        if (song) return song
        return bilibiliAuth.getVideoInfo(bili.bvid)
      }
      return bilibiliAuth.getVideoInfo(bili.bvid)
    }
    // 判断是否是纯数字（歌曲ID）
    const idMatch = keyword.match(/^(\d{4,})$/)
    if (idMatch) {
      const song = await neteaseApi.getSongById(idMatch[1])
      if (song) return song
    }
    // 否则按歌名搜索（按会员状态在网易云 / QQ音乐之间路由）
    return searchPreferred(keyword)
  })

  // idleQueueSize 设置
  ipcMain.handle('settings:get-idle-queue-size', () => store.getIdleQueueSize())
  ipcMain.handle('settings:set-idle-queue-size', (_, size: number) => {
    store.setIdleQueueSize(size)
    return { success: true }
  })

  // lastIdleSource 设置
  ipcMain.handle('settings:get-last-idle-source', () => store.getLastIdleSource())
  ipcMain.handle('settings:set-last-idle-source', (_, source: string) => {
    store.setLastIdleSource(source as 'netease' | 'bilibili' | 'qq')
    return { success: true }
  })
}
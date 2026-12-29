<template>
  <div class="main-layout" :class="{ 'focus-mode': playerStore.focusMode, 'player-transparent': transparentNow, 'pip-mode': playerStore.pipMode }">
    <TitleBar />
    <div v-if="playerStore.pipMode" class="pip-chrome">
      <button class="pip-ic" :class="{ active: pipTop }" :title="pipTop ? '取消置顶' : '窗口置顶'" @click="togglePipTop">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M16 3h5v5M8 3H3v5M3 16v5h5M21 16v5h-5" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>
      <button class="pip-ic" title="最小化" @click="minimizePip">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M5 12h14" />
        </svg>
      </button>
      <button class="pip-return" @click="togglePipFromMain" title="返回原页面" aria-label="返回原页面">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <rect x="12" y="11" width="7" height="5" rx="1" fill="currentColor" stroke="none" />
        </svg>
      </button>
    </div>
    <div class="main-body">
      <div class="left-sidebar" :style="{ width: leftWidth + 'px' }">
        <SidebarTabs />
        <AccountPanel />
      </div>
      <div
        class="splitter splitter-h"
        @mousedown="startDragSplitter($event, 'h')"
      ></div>
      <div class="right-content">
        <div class="player-upper" :style="{ height: upperHeight + 'px', '--cover-size': Math.round(Math.min(upperHeight * 0.91, 800)) + 'px' }">
          <CoverDisplay />
          <SongInfo />
        </div>
        <div
          class="splitter splitter-v"
          @mousedown="startDragSplitter($event, 'v')"
        ></div>
        <div class="player-stage">
          <PlayerToolbar />
          <div class="player-lower">
            <template v-if="playerStore.currentSong && playerStore.playerType === 'audio'">
              <LyricsDisplay v-show="!hasMv" />
              <VideoPlayer v-show="hasMv" :mv-mode="true" />
            </template>
            <VideoPlayer
              v-if="playerStore.currentSong && playerStore.playerType === 'video'"
            />
          </div>
        </div>
        <div class="controls-bar" :style="playerStore.pipMode ? { zoom: pipScale } : undefined">
          <ProgressBar />
        </div>
      </div>
    </div>
    <SettingsModal v-if="authStore.showSettings" @close="authStore.closeSettings" />
    <AudioPlayer />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, inject, watch, provide, computed, nextTick } from 'vue'
import { useAuthStore } from '../stores/auth.store'
import { usePlaylistStore } from '../stores/playlist.store'
import { usePlayerStore } from '../stores/player.store'
import { useSettingsStore } from '../stores/settings.store'
import { useDanmakuStore } from '../stores/danmaku.store'
import TitleBar from '../components/titlebar/TitleBar.vue'
import SidebarTabs from '../components/left-sidebar/SidebarTabs.vue'
import AccountPanel from '../components/left-sidebar/AccountPanel.vue'
import CoverDisplay from '../components/player/CoverDisplay.vue'
import SongInfo from '../components/player/SongInfo.vue'
import LyricsDisplay from '../components/player/LyricsDisplay.vue'
import VideoPlayer from '../components/player/VideoPlayer.vue'
import AudioPlayer from '../components/player/AudioPlayer.vue'
import ProgressBar from '../components/player/ProgressBar.vue'
import PlayerToolbar from '../components/player/PlayerToolbar.vue'
import SettingsModal from '../components/settings/SettingsModal.vue'
import defaultDanmakuCss from '../assets/styles/danmaku.css?raw'

const authStore = useAuthStore()
const playlistStore = usePlaylistStore()
const playerStore = usePlayerStore()
const settingsStore = useSettingsStore()
const danmakuStore = useDanmakuStore()

// MV 模式可见性：仅当开启 MV 模式 + 音频源 + 当前歌曲已具备 mvUrl 时显示视频
// 由于 sendPlayEvent 在切换 currentSong 之前已预取 mvUrl，连续 MV 切换不会回退到歌词画面
const hasMv = computed(() => {
  if (!settingsStore.settings.mvMode) return false
  if (playerStore.playerType !== 'audio') return false
  return !!playerStore.currentSong?.mvUrl
})

// 播放时默认让右侧播放区背景透明（可在 设置 → 播放器 中关闭）
const transparentNow = computed(() =>
  !!settingsStore.settings.playerTransparent && !!playerStore.currentSong
)

/** 解析 B站 URL → 复合 ID */
function idleSourceId(source: string): string {
  if (source === 'netease') return settingsStore.settings.neteasePlaylistId
  if (source === 'qq') return settingsStore.settings.qqPlaylistId || '201'
  return parseBiliFavMediaId(settingsStore.settings.bilibiliFavUrl)
}
function idleSourceLabel(source: string): string {
  if (source === 'netease') return '网易云歌单'
  if (source === 'qq') return 'QQ音乐歌单'
  return 'B站视频列表'
}
function parseBiliFavMediaId(url: string): string {
  // 单个视频: /video/BVxxxx
  const bvMatch = url.match(/\/video\/(BV[\w]{10})/i)
  if (bvMatch) return `fav:single_${bvMatch[1]}`
  // 合集: /lists/{sid}
  const listMatch = url.match(/space\.bilibili\.com\/(\d+)\/lists\/(\d+)/)
  if (listMatch) return `season:${listMatch[1]}:${listMatch[2]}`
  // 收藏夹: favlist?fid={fid}
  const fidMatch = url.match(/[?&]fid=(\d+)/)
  if (fidMatch) return `fav:${fidMatch[1]}`
  return ''
}

// App.vue 提供的就绪回调：等主界面数据全部加载完成后通知移除加载屏
const signalMainReady = inject<() => void>('signalMainReady', () => {})
// App.vue 提供的进度回调：更新加载屏上的文字和进度条
const updateLoadingProgress = inject<(pct: number, task: string) => void>('updateLoadingProgress', () => {})

// ======= 可拖拽分割条 =======
const leftWidth = ref(settingsStore.settings.splitterLeft)
const upperHeight = ref(settingsStore.settings.splitterUpper)

// 分割条拖拽状态：拖拽期间禁用 iframe 的 pointer-events，防止 mouseup 被吞
const splitterDragging = ref(false)
provide('splitterDragging', splitterDragging)

// 同步 store 中的分屏位置到 UI ref（覆盖持久化恢复/重置场景）
watch(() => settingsStore.settings.splitterLeft, (v) => { leftWidth.value = v })
watch(() => settingsStore.settings.splitterUpper, (v) => { upperHeight.value = v })

type DragAxis = 'h' | 'v'

function startDragSplitter(e: MouseEvent, axis: DragAxis) {
  e.preventDefault()
  splitterDragging.value = true
  const startX = e.clientX
  const startY = e.clientY
  const startW = leftWidth.value
  const startH = upperHeight.value

  const onMove = (ev: MouseEvent) => {
    if (axis === 'h') {
      const newW = Math.max(160, Math.min(400, startW + (ev.clientX - startX)))
      leftWidth.value = newW
    } else {
      const rightEl = document.querySelector('.right-content') as HTMLElement
      const maxH = rightEl ? rightEl.clientHeight * 0.6 : 500
      const newH = Math.max(100, Math.min(maxH, startH + (ev.clientY - startY)))
      upperHeight.value = newH
    }
  }

  const onUp = () => {
    document.removeEventListener('mousemove', onMove)
    document.removeEventListener('mouseup', onUp)
    splitterDragging.value = false
    // 持久化位置
    settingsStore.settings.splitterLeft = leftWidth.value
    settingsStore.settings.splitterUpper = upperHeight.value
  }

  document.addEventListener('mousemove', onMove)
  document.addEventListener('mouseup', onUp)
}

// ======= 全局键盘快捷键 =======
let keyRepeatTimers: Record<string, ReturnType<typeof setInterval> | null> = {}

function handleKeyDown(e: KeyboardEvent) {
  // 忽略输入框中的按键（包括 contenteditable 元素）
  const target = e.target as HTMLElement
  const tag = target?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  if (target?.isContentEditable || target?.closest('[contenteditable="true"]')) return

  switch (e.code) {
    case 'Space': {
      e.preventDefault()
      if (playerStore.playing) playerStore.pause()
      else playerStore.resume()
      break
    }
    case 'ArrowLeft': {
      e.preventDefault()
      if (keyRepeatTimers['left']) return // 已有长按定时器，不重复触发
      const SEEK_STEP = 0.5
      const SEEK_INTERVAL = 100
      const target = Math.max(0, playerStore.currentTime - SEEK_STEP)
      playerStore.seek(target)
      keyRepeatTimers['left'] = setInterval(() => {
        const t = Math.max(0, playerStore.currentTime - SEEK_STEP)
        playerStore.seek(t)
      }, SEEK_INTERVAL)
      break
    }
    case 'ArrowRight': {
      e.preventDefault()
      if (keyRepeatTimers['right']) return
      const SEEK_STEP = 0.5
      const SEEK_INTERVAL = 100
      const target = Math.min(playerStore.duration, playerStore.currentTime + SEEK_STEP)
      playerStore.seek(target)
      keyRepeatTimers['right'] = setInterval(() => {
        const t = Math.min(playerStore.duration, playerStore.currentTime + SEEK_STEP)
        playerStore.seek(t)
      }, SEEK_INTERVAL)
      break
    }
    case 'ArrowUp': {
      e.preventDefault()
      playerStore.setVolume(Math.min(100, playerStore.volume + 5))
      break
    }
    case 'ArrowDown': {
      e.preventDefault()
      playerStore.setVolume(Math.max(0, playerStore.volume - 5))
      break
    }
  }
}

function handleKeyUp(e: KeyboardEvent) {
  const target = e.target as HTMLElement
  const tag = target?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  if (target?.isContentEditable || target?.closest('[contenteditable="true"]')) return
  if (e.code === 'ArrowLeft' && keyRepeatTimers['left']) {
    clearInterval(keyRepeatTimers['left']!)
    keyRepeatTimers['left'] = null
  }
  if (e.code === 'ArrowRight' && keyRepeatTimers['right']) {
    clearInterval(keyRepeatTimers['right']!)
    keyRepeatTimers['right'] = null
  }
}


// 画中画模式下右上角的置顶按钮状态
const pipTop = ref(true)
async function togglePipTop() {
  const next = !pipTop.value
  try {
    await window.electronAPI.setAlwaysOnTop(next)
    pipTop.value = next
  } catch {}
}
function minimizePip() {
  try { window.electronAPI.minimizeWindow() } catch {}
}

// 画中画底部控制条的同步缩放（窗口越窄越小）
const pipScale = ref(1)
function updatePipScale() {
  const s = window.innerWidth / 420
  pipScale.value = Math.max(0.45, Math.min(1.6, s))
}

async function togglePipFromMain() {
  try {
    const r = await window.electronAPI.pipToggle()
    playerStore.pipMode = !!r?.open
  } catch {}
}
onMounted(async () => {

  // ---- 画中画（原地小窗）状态同步 ----
  try { playerStore.pipMode = !!(await window.electronAPI.pipStatus()).open } catch {}
  window.electronAPI.onPipState((st) => { playerStore.pipMode = !!st.open; if (st.open) pipTop.value = true })
  // ====== 全局键盘快捷键（需在组件挂载后注册，卸载时清理） ======
  document.addEventListener('keydown', handleKeyDown)
  document.addEventListener('keyup', handleKeyUp)

  // 音量变化自动保存到设置
  watch(() => playerStore.volume, (vol) => {
    settingsStore.settings.volume = vol
  })

  // ====== 1. 加载基础数据 ======
  updateLoadingProgress(55, '正在加载基础数据...')
  await playlistStore.loadQueue()
  // boot + app + style 数据已在 App.vue initApp 中通过三阶段加载完成

  // ====== 2. 注册 IPC 监听器 ======
  updateLoadingProgress(58, '正在注册事件监听...')
  window.electronAPI.onDanmakuStatusChanged((s: any) => danmakuStore.updateStatus(s))
  window.electronAPI.onPlaylistUpdated((list: any[]) => playlistStore.updateQueue(list))
  window.electronAPI.onPlayerStateChanged((state: any) => playerStore.updateState(state))
  window.electronAPI.onLyricUpdate((lyric: any[]) => playerStore.updateLyrics(lyric))
  window.electronAPI.onAuthStateChanged((state: any) => authStore.authState = state)
  window.electronAPI.onLogAdd((msg: string) => danmakuStore.addLog(msg))

  // ====== 3. 从缓存恢复空闲歌单到队列（快速恢复上次退出时的状态） ======
  updateLoadingProgress(60, '正在读取空闲歌单...')
  const source = settingsStore.settings.lastIdleSource
  const id = idleSourceId(source)
  const sourceLabel = idleSourceLabel(source)
  let firstFromIpc: any = null

  if (id) {
    try {
      const r3 = await window.electronAPI.loadIdlePlaylistFromCache(source, id)
      if (r3?.queue?.length) {
        playlistStore.updateQueue(r3.queue)
        firstFromIpc = r3.firstSong || null
      }
      // QQ 歌单曲目多（缓存只保留 50 首），出现空标题占位时强制重拉完整歌单
      if (source === 'qq' && Array.isArray(r3?.queue) && r3.queue.some((s: any) => s && !s.title)) {
        try {
          const rf = await window.electronAPI.refreshIdlePlaylistSingle('qq', id, true)
          if (rf?.queue?.length) {
            playlistStore.updateQueue(rf.queue)
            firstFromIpc = rf.firstSong || firstFromIpc
          }
        } catch {}
      }
    } catch {}
  }

  // ====== 4. 异步刷新空闲歌单（CD期内跳过API调用，非CD期自动更新） ======
  updateLoadingProgress(65, `正在刷新${sourceLabel}...`)
  if (id) {
    try {
      const r4 = await window.electronAPI.refreshIdlePlaylistSingle(source, id, false)
      if (r4?.queue?.length) {
        playlistStore.updateQueue(r4.queue)
        firstFromIpc = r4.firstSong || firstFromIpc
      } else if (r4?.firstSong) {
        firstFromIpc = r4.firstSong
      }
    } catch {}
  }

  // ====== 4.5 预加载另一端的歌单到缓存（不干扰当前队列） ======
  const otherSource = source === 'netease' ? 'bilibili' : 'netease'
  const otherId = idleSourceId(otherSource)
  if (otherId) {
    const otherLabel = idleSourceLabel(otherSource)
    updateLoadingProgress(70, `正在预加载${otherLabel}...`)
    await window.electronAPI.cacheOnlyIdlePlaylist(otherSource, otherId).catch((e: any) => { console.error('[MainView] cacheOnlyIdlePlaylist failed:', e) })
  }

  // ====== 4.6 启动时预缓存队列中非空闲歌曲（后台下载，不阻塞） ======
  window.electronAPI.prefetchQueueOnStartup().catch((e: any) => { console.error('[MainView] prefetchQueueOnStartup failed:', e) })

  // ====== 5. 设置首曲信息（暂停状态，高亮队列第一项，根据源设 playerType） ======
  updateLoadingProgress(75, '正在准备播放器...')
  // 优先使用 IPC 响应中的同步数据，确保 overlay 淡出前 playerStore 已就绪
  // 注意：preloadFirstSong（在 refreshIdlePlaylistSingle 中调用）已发送 player:play-url(playing:false)
  // 让 AudioPlayer/VideoPlayer 预加载 src，并已设置 song.mvUrl（MV 模式下）
  const first = firstFromIpc || (playlistStore.queue.length > 0 ? playlistStore.queue[0] : null)
  if (first) {
    playerStore.updateState({
      playing: false,
      currentSong: first,
      playerType: first.source === 'bilibili' ? 'video' : 'audio'
    })
  }

  // ====== 6. 从设置恢复音量 ======
  playerStore.setVolume(settingsStore.settings.volume)

  // ====== 7. 启动 OBS 捕获 HTTP 服务（如果设置中已启用） ======
  updateLoadingProgress(80, '正在启动 OBS 捕获服务...')
  try {
    const result = await window.electronAPI.startObsIfEnabled()
  } catch {}

  // ====== 8. 加载直播间弹幕blivechat（3次重试） ======
  updateLoadingProgress(85, '正在加载直播间弹幕...')
  if (authStore.authState.bilibili) {
    try {
      const roomInfo = await window.electronAPI.getBilibiliLiveRoom()
      if (roomInfo && roomInfo.roomId > 0) {
        settingsStore.settings.roomId = roomInfo.roomId
        danmakuStore.addLog(`自动读取直播间: ${roomInfo.roomId}`)

        // 3次重试连接弹幕
        let connected = false
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const result = await window.electronAPI.connectDanmaku(roomInfo.roomId)
            if (result.success) {
              connected = true
              break
            }
            if (attempt < 2) {
              updateLoadingProgress(86 + attempt * 2, `正在重试弹幕连接(${attempt + 2}/3)...`)
              danmakuStore.addLog(`弹幕连接失败，${attempt + 2}/3 次重试...`)
              await new Promise(r => setTimeout(r, 1000 * (attempt + 1)))
            }
          } catch (e) {
            if (attempt < 2) {
              updateLoadingProgress(86 + attempt * 2, `正在重试弹幕连接(${attempt + 2}/3)...`)
              await new Promise(r => setTimeout(r, 1000 * (attempt + 1)))
            }
          }
        }
        if (!connected) {
          danmakuStore.addLog('弹幕连接失败（已重试3次）')
        }
      }
    } catch (e) { console.error('[MainView] getBilibiliLiveRoom failed:', e) }

    // 自动获取 blivechat 身份码（如果尚未设置）
    if (!settingsStore.settings.identityCode) {
      try {
        const result = await window.electronAPI.fetchIdentityCode()
        if (result.success && result.code) {
          settingsStore.settings.identityCode = result.code
          danmakuStore.addLog(`自动获取身份码: ${result.code}`)
        }
      } catch (e) {
        console.warn('[MainView] 自动获取身份码失败:', e)
      }
    }
  }

  // ====== 9. 加载弹幕弹窗（如果勾选了的话） ======
  if (settingsStore.settings.danmakuWindow && settingsStore.settings.identityCode) {
    updateLoadingProgress(92, '正在加载弹幕弹窗...')
    try {
      const code = settingsStore.settings.identityCode
      const s = settingsStore.settings
      const params = new URLSearchParams()
      params.set('roomKeyType', '2')
      params.set('lang', s.blivechatLang || 'zh')
      params.set('showDanmaku', s.showDanmaku ? 'true' : 'false')
      params.set('showGift', s.showPaidMessages ? 'true' : 'false')
      params.set('showGiftName', s.showGiftName ? 'true' : 'false')
      params.set('mergeSimilarDanmaku', s.mergeSimilarDanmaku ? 'true' : 'false')
      params.set('mergeGift', s.mergeSimilarGift ? 'true' : 'false')
      params.set('maxNumber', String(s.maxDanmakuCount))
      params.set('minGiftPrice', String(s.minPaidMessagePrice))
      params.set('blockGiftDanmaku', s.blockGiftDanmaku ? 'true' : 'false')
      params.set('blockMirrorMessages', s.blockMirrorMessages ? 'true' : 'false')
      params.set('blockLevel', String(s.blockLevel))
      params.set('blockMedalLevel', String(s.blockMedalLevel))
      params.set('blockNewbie', s.blockNewbie ? 'true' : 'false')
      params.set('blockNotMobileVerified', s.blockNotMobileVerified ? 'true' : 'false')
      if (s.blockKeywords) params.set('blockKeywords', s.blockKeywords)
      if (s.blockUsers) params.set('blockUsers', s.blockUsers)
      params.set('showDebugMessages', s.showDebugMessages ? 'true' : 'false')
      params.set('relayMessagesByServer', 'true')
      const url = `https://blive.chat/room/${code}?${params.toString()}`
      const css = s.customDanmakuCss || defaultDanmakuCss
      const bgColor = s.danmakuWindowBgColor || 'rgba(0,0,0,0.3)'
      const opacity = s.danmakuWindowOpacity || 100
      await window.electronAPI.openDanmakuWindow(url, css, bgColor, opacity)
      if (s.danmakuWindowFixed) {
        await window.electronAPI.setDanmakuWindowFixed(true)
      }
      updateLoadingProgress(95, '弹幕弹窗已就绪')
      await window.electronAPI.setDanmakuWindowShowBorder(s.danmakuWindowShowBorder)
    } catch (e) {
      console.error('[MainView] 加载弹幕弹窗失败:', e)
    }
  }

  // ====== 10. 通知 App 加载完成，淡出加载屏 ======
  await nextTick()
  updateLoadingProgress(100, '加载完成')
  signalMainReady()

  // ====== 11. OBS 捕获实时广播（歌词 / 队列 / 歌曲信息） ======
  // 防抖合并短时间内的多次变化
  let obsTimer: ReturnType<typeof setTimeout> | null = null
  let obsPending = false

  function scheduleObsBroadcast() {
    if (obsTimer) clearTimeout(obsTimer)
    obsTimer = setTimeout(() => {
      obsTimer = null
      doObsBroadcast()
    }, 50)
  }

  function doObsBroadcast() {
    if (obsPending) return
    obsPending = true
    try {
      // 歌词：text 和 translation 分别发送，确保 OBS 页面可分两行渲染
      const lyrics = playerStore.lyrics
      const line = (lyrics.length > 0 && playerStore.currentLyricIndex >= 0 && playerStore.currentLyricIndex < lyrics.length)
        ? lyrics[playerStore.currentLyricIndex]
        : null
      const isVideo = playerStore.currentSong?.source === 'bilibili'
      if (isVideo) {
        // 视频源无歌词，发送空文本让 OBS 捕获使用自身配置的空闲文本
        window.electronAPI.obsBroadcastLyric('', '')
      } else if (line) {
        const translation = (settingsStore.settings.showLyricTranslation && line.translation) ? line.translation : ''
        window.electronAPI.obsBroadcastLyric(line.text || '', translation)
      } else {
        window.electronAPI.obsBroadcastLyric('', '')
      }

      // 队列
      const songs = playlistStore.queue.map((s, i) => ({
        index: i + 1,
        title: s.title,
        artist: s.artist,
        requesterName: s.requesterName || ''
      }))
      window.electronAPI.obsBroadcastQueue(songs, Math.max(0, playlistStore.queue.findIndex(s => s.id === playerStore.currentSong?.id)))

      // 歌曲信息
      window.electronAPI.obsBroadcastSongInfo(
        playerStore.currentSong?.title || '',
        playerStore.currentSong?.artist || '',
        playerStore.currentSong?.requesterName || ''
      )

      // 当前播放（歌词 or 视频）—— /nowplaying 页面用
      window.electronAPI.obsBroadcastNowPlaying({
        title: playerStore.currentSong?.title || '',
        artist: playerStore.currentSong?.artist || '',
        requester: playerStore.currentSong?.requesterName || '',
        source: playerStore.currentSong?.source || '',
        playerType: playerStore.playerType,
        songId: playerStore.currentSong?.id || '',
        playUrl: playerStore.currentSong?.playUrl || '',
        currentTime: playerStore.currentTime,
        duration: playerStore.duration,
        playing: playerStore.playing,
        lyrics: playerStore.lyrics.map((l) => ({ time: l.time, text: l.text, translation: l.translation || '' })),
        lyricIndex: playerStore.currentLyricIndex,
        sound: !!settingsStore.settings.obsNowPlayingSound
      })
    } catch {} finally {
      obsPending = false
    }
  }

  // 监听变化源，统一触发防抖广播（事件驱动，无需轮询）
  watch(() => [playerStore.currentLyricIndex, playerStore.currentSong?.title], scheduleObsBroadcast)
  watch(() => playerStore.currentTime, scheduleObsBroadcast)
  watch(() => playlistStore.queue, scheduleObsBroadcast, { deep: true })
  watch(() => playerStore.currentSong, scheduleObsBroadcast)
})

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeyDown)
  document.removeEventListener('keyup', handleKeyUp)
  // 清理所有长按定时器
  for (const key of Object.keys(keyRepeatTimers)) {
    if (keyRepeatTimers[key]) {
      clearInterval(keyRepeatTimers[key]!)
      keyRepeatTimers[key] = null
    }
  }
})

onMounted(() => {
  updatePipScale()
  window.addEventListener('resize', updatePipScale)
})
onUnmounted(() => {
  window.removeEventListener('resize', updatePipScale)
})
</script>

<style scoped>
.main-layout { display: flex; flex-direction: column; height: 100vh; background: var(--bg-primary); color: var(--text-primary); }
.main-body { display: flex; flex: 1; overflow: hidden; }
.left-sidebar { display: flex; flex-direction: column; border-right: 1px solid var(--border); background: var(--sidebar-bg); flex-shrink: 0; overflow: hidden; }
.splitter { flex-shrink: 0; background: var(--border); transition: background 0.15s; }
.splitter:hover { background: var(--accent); }
.splitter-h { width: 2px; cursor: col-resize; }
.splitter-v { height: 2px; cursor: row-resize; }
.right-content { flex: 1; display: flex; flex-direction: column; padding: 12px; overflow: hidden; background: var(--bg-primary); }
.player-upper { display: flex; gap: 12px; flex-shrink: 0; background: var(--bg-primary); }
.player-stage { position: relative; flex: 1; display: flex; min-height: 0; }
.player-lower { flex: 1; overflow: hidden; border: 1px solid var(--border); background: var(--bg-primary); }
.controls-bar { flex-shrink: 0; background: var(--bg-primary); }

/* ===== 原地画中画：只剩视频/歌词 + 底部控制条 ===== */
.main-layout.pip-mode .titlebar,
.main-layout.pip-mode .left-sidebar,
.main-layout.pip-mode .splitter-h,
.main-layout.pip-mode .player-upper,
.main-layout.pip-mode .splitter-v { display: none !important; }
.main-layout.pip-mode .right-content { padding: 4px; border: none; background: var(--bg-primary); }
.main-layout.pip-mode .player-lower { border: none; }
.main-layout.pip-mode :deep(.player-toolbar) { display: none; }
.main-layout.pip-mode .pip-chrome {
  position: fixed; top: 0; left: 0; right: 0; height: 26px; z-index: 2000;
  display: flex; justify-content: flex-end; align-items: center; padding: 0 4px;
  -webkit-app-region: drag;
}
.main-layout.pip-mode .pip-return {
  -webkit-app-region: no-drag; border: none; border-radius: 4px;
  background: rgba(0,0,0,.28); color: #fff; opacity: 0.6; cursor: pointer;
  width: 24px; height: 24px; display: flex; align-items: center; justify-content: center; padding: 0;
  transition: opacity 0.15s, background 0.15s;
}
.main-layout.pip-mode .pip-return:hover { opacity: 1; background: rgba(0,0,0,.45); }
.main-layout.pip-mode .pip-ic {
  -webkit-app-region: no-drag; border: none; border-radius: 4px;
  background: rgba(0,0,0,.28); color: #fff; opacity: 0.6; cursor: pointer;
  width: 24px; height: 24px; display: flex; align-items: center; justify-content: center; padding: 0;
  transition: opacity 0.15s, background 0.15s;
}
.main-layout.pip-mode .pip-ic:hover { opacity: 1; background: rgba(0,0,0,.45); }
.main-layout.pip-mode .pip-ic.active { color: var(--accent); opacity: 0.9; }
.main-layout.pip-mode .pip-chrome { gap: 2px; }

/* 画中画：底部控制条 + 右上角按钮默认隐藏，鼠标移到窗口上才显示（控制条随窗口缩放） */
.main-layout.pip-mode .controls-bar,
.main-layout.pip-mode .pip-chrome { opacity: 0; transition: opacity 0.18s ease; }
.main-layout.pip-mode:hover .controls-bar,
.main-layout.pip-mode:hover .pip-chrome { opacity: 1; }

/* ===== 精简模式：只保留视频/歌词 + 底部控制栏 ===== */
.main-layout.focus-mode .left-sidebar,
.main-layout.focus-mode .splitter-h,
.main-layout.focus-mode .player-upper,
.main-layout.focus-mode .splitter-v { display: none; }
.main-layout.focus-mode .right-content { padding: 8px; }

/* ===== 播放区背景透明：只有歌词/视频那一块透出桌面，四周留边保持不透明 ===== */
.main-layout.player-transparent { background: transparent; }
.main-layout.player-transparent .right-content {
  background: transparent;
  padding: 0;
  /* 用不透明边框代替原来的 padding，这样左/上/右/下留边都不会透 */
  border: 12px solid var(--bg-primary);
}
.main-layout.focus-mode.player-transparent .right-content { border-width: 8px; }
.main-layout.player-transparent .player-lower {
  background: transparent;
  border-color: rgba(255, 255, 255, 0.1);
}

/* ===== 画中画：去掉四周的黑色边框/留白，内容铺满小窗 ===== */
.main-layout.pip-mode .right-content,
.main-layout.pip-mode.player-transparent .right-content {
  padding: 0 !important;
  border: 0 !important;
}
.main-layout.pip-mode .player-lower,
.main-layout.pip-mode.player-transparent .player-lower {
  border: 0 !important;
}
</style>
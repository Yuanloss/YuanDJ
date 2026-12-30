import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  // 自动登录
  checkAutoLogin: () => ipcRenderer.invoke('auto-login:check'),

  // 弹幕
  connectDanmaku: (roomId: number) =>
    ipcRenderer.invoke('danmaku:connect', roomId),
  disconnectDanmaku: () => ipcRenderer.invoke('danmaku:disconnect'),
  sendDanmaku: (roomId: number, msg: string, emoticonUnique?: string, emoticonId?: number, dmType?: number) =>
    ipcRenderer.invoke('danmaku:send', roomId, msg, emoticonUnique, emoticonId, dmType),
  getEmoticons: (roomId: number) => ipcRenderer.invoke('danmaku:get-emoticons', roomId),
  getUserEmoticons: () => ipcRenderer.invoke('danmaku:get-user-emoticons'),
  getAllEmoticons: () => ipcRenderer.invoke('danmaku:get-all-emoticons'),
  onDanmakuStatusChanged: (cb: (status: unknown) => void) => {
    ipcRenderer.on('danmaku:status-changed', (_, s) => cb(s))
  },
  onDanmakuViewerJoin: (cb: (viewer: unknown) => void) => {
    ipcRenderer.on('danmaku:viewer-join', (_, v) => cb(v))
  },
  onDanmakuViewerListSync: (cb: (viewers: unknown) => void) => {
    ipcRenderer.on('danmaku:viewer-list-sync', (_, v) => cb(v))
  },

  // 播放器
  playerPlay: (songId: string) => ipcRenderer.invoke('player:play', songId),
  playerPause: () => ipcRenderer.invoke('player:pause'),
  playerResume: () => ipcRenderer.invoke('player:resume'),
  playerSeek: (time: number) => ipcRenderer.invoke('player:seek', time),
  playerNext: () => ipcRenderer.invoke('player:next'),
  playerPrev: () => ipcRenderer.invoke('player:prev'),
  pipToggle: () => ipcRenderer.invoke('pip:toggle'),
  pipStatus: () => ipcRenderer.invoke('pip:status'),
  onPipState: (cb: (s: { open: boolean }) => void) => {
    const handler = (_e: unknown, s: { open: boolean }) => cb(s)
    ipcRenderer.on('pip:state', handler)
    return () => ipcRenderer.removeListener('pip:state', handler)
  },
  onXmasShow: (cb: (data: { port: number; duration: number; scene?: string; greeting?: string }) => void) => {
    const handler = (_: unknown, d: { port: number; duration: number; scene?: string; greeting?: string }) => cb(d)
    ipcRenderer.on('xmas:show', handler)
    return () => ipcRenderer.removeListener('xmas:show', handler)
  },
  onPlayerStateChanged: (cb: (state: unknown) => void) => {
    const handler = (_: unknown, s: unknown) => cb(s)
    ipcRenderer.on('player:state-changed', handler)
    return () => ipcRenderer.removeListener('player:state-changed', handler)
  },
  onPlayUrl: (cb: (data: unknown) => void) => {
    const handler = (_: unknown, d: unknown) => cb(d)
    ipcRenderer.on('player:play-url', handler)
    return () => ipcRenderer.removeListener('player:play-url', handler)
  },
  onPlayerPause: (cb: () => void) => {
    const handler = () => cb()
    ipcRenderer.on('player:pause', handler)
    return () => ipcRenderer.removeListener('player:pause', handler)
  },
  onPlayerResume: (cb: () => void) => {
    const handler = () => cb()
    ipcRenderer.on('player:resume', handler)
    return () => ipcRenderer.removeListener('player:resume', handler)
  },
  onPlayerSeek: (cb: (time: number) => void) => {
    const handler = (_: unknown, t: number) => cb(t)
    ipcRenderer.on('player:seek', handler)
    return () => ipcRenderer.removeListener('player:seek', handler)
  },
  onPlayerReplay: (cb: () => void) => {
    const handler = () => cb()
    ipcRenderer.on('player:replay', handler)
    return () => ipcRenderer.removeListener('player:replay', handler)
  },
  playerEnded: () => {
    ipcRenderer.send('player:ended')
  },
  onLyricUpdate: (cb: (lyric: unknown[]) => void) => {
    const handler = (_: unknown, l: unknown[]) => cb(l)
    ipcRenderer.on('player:lyric-update', handler)
    return () => ipcRenderer.removeListener('player:lyric-update', handler)
  },
  
  // 播放列表
  getPlaylist: () => ipcRenderer.invoke('playlist:get'),
  getHistory: (limit?: number) => ipcRenderer.invoke('history:list', limit),
  clearHistory: () => ipcRenderer.invoke('history:clear'),
  replayHistory: (songId: string) => ipcRenderer.invoke('history:replay', songId),
  favoritesList: () => ipcRenderer.invoke('favorites:list'),
  favoritesToggle: (song: any) => ipcRenderer.invoke('favorites:toggle', song),
  favoritesRemove: (songId: string) => ipcRenderer.invoke('favorites:remove', songId),
  favoritesClear: () => ipcRenderer.invoke('favorites:clear'),
  favoritesPlay: (songId: string) => ipcRenderer.invoke('favorites:play', songId),
  favoritesLoopStart: () => ipcRenderer.invoke('favorites:loop-start'),
  favoritesLoopStop: () => ipcRenderer.invoke('favorites:loop-stop'),
  favoritesLoopStatus: () => ipcRenderer.invoke('favorites:loop-status'),
  playlistRemove: (songId: string) => ipcRenderer.invoke('playlist:remove', songId),
  playlistClear: () => ipcRenderer.invoke('playlist:clear'),
  playlistAddSong: (song: unknown) => ipcRenderer.invoke('playlist:add-song', song),
  playlistInsertTop: (song: unknown) => ipcRenderer.invoke('playlist:insert-top', song),
  onPlaylistUpdated: (cb: (list: unknown[]) => void) => {
    ipcRenderer.on('song:playlist-updated', (_, l) => cb(l))
  },

  // 空闲歌单
  getIdlePlaylistInfo: () => ipcRenderer.invoke('idle-playlist:info'),
  getIdleQueueStartIndex: () => ipcRenderer.invoke('idle-playlist:queue-start'),
  refreshIdlePlaylist: (neteaseId: string, bilibiliId: string) =>
    ipcRenderer.invoke('idle-playlist:refresh', neteaseId, bilibiliId),
  refreshIdlePlaylistSingle: (source: 'netease' | 'bilibili' | 'qq', id: string, force: boolean) =>
    ipcRenderer.invoke('idle-playlist:refresh-single', source, id, force),
  getIdlePlaylistCacheInfo: (source: 'netease' | 'bilibili' | 'qq', id: string) =>
    ipcRenderer.invoke('idle-playlist:cache-info', source, id),
  loadIdlePlaylistFromCache: (source: 'netease' | 'bilibili' | 'qq', id: string) =>
    ipcRenderer.invoke('idle-playlist:load-from-cache', source, id),
  cacheOnlyIdlePlaylist: (source: 'netease' | 'bilibili' | 'qq', id: string) =>
    ipcRenderer.invoke('idle-playlist:cache-only', source, id),

  // 设置
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings: unknown) => ipcRenderer.invoke('settings:save', settings),
  // 启动加载
  loadBootData: () => ipcRenderer.invoke('boot:load'),
  loadAppData: () => ipcRenderer.invoke('app:load'),
  getIdleQueueSize: () => ipcRenderer.invoke('settings:get-idle-queue-size'),
  setIdleQueueSize: (size: number) => ipcRenderer.invoke('settings:set-idle-queue-size', size),
  getLastIdleSource: () => ipcRenderer.invoke('settings:get-last-idle-source'),
  setLastIdleSource: (source: 'netease' | 'bilibili' | 'qq') => ipcRenderer.invoke('settings:set-last-idle-source', source),
  resetAllData: () => ipcRenderer.invoke('store:reset-data'),
  exportConfig: () => ipcRenderer.invoke('store:export-config'),
  importConfig: () => ipcRenderer.invoke('store:import-config'),

  // 认证
  getBilibiliQRCode: () => ipcRenderer.invoke('auth:bilibili-qrcode'),
  checkBilibiliQRCode: (oauthKey: string) => ipcRenderer.invoke('auth:bilibili-check', oauthKey),
  getBilibiliLiveRoom: () => ipcRenderer.invoke('auth:bilibili-room'),
  getNeteaseQRCode: () => ipcRenderer.invoke('auth:netease-qrcode'),
  checkNeteaseQRCode: (unikey: string) => ipcRenderer.invoke('auth:netease-check', unikey),
  logoutBilibili: () => ipcRenderer.invoke('auth:logout-bilibili'),
  qqStatus: () => ipcRenderer.invoke('qq:status'),
  qqLogin: () => ipcRenderer.invoke('qq:login'),
  qqLogout: () => ipcRenderer.invoke('qq:logout'),
  logoutNetease: () => ipcRenderer.invoke('auth:logout-netease'),
  onAuthStateChanged: (cb: (state: unknown) => void) => {
    ipcRenderer.on('auth:state-changed', (_, s) => cb(s))
  },

  // 搜索
  searchSong: (keyword: string) => ipcRenderer.invoke('search:song', keyword),

  // 音视频缓存
  getAudioCacheList: () => ipcRenderer.invoke('audio-cache:list'),
  clearAudioCache: () => ipcRenderer.invoke('audio-cache:clear'),
  prefetchQueueOnStartup: () => ipcRenderer.invoke('audio-cache:prefetch-queue'),

  // 窗口控制
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  maximizeWindow: () => ipcRenderer.invoke('window:maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),

  // 应用
  appRelaunch: () => ipcRenderer.invoke('app:relaunch'),
  setAlwaysOnTop: (flag: boolean) => ipcRenderer.invoke('window:set-always-on-top', flag),
  isAlwaysOnTop: () => ipcRenderer.invoke('window:is-always-on-top'),
  setResizable: (flag: boolean) => ipcRenderer.invoke('window:set-resizable', flag),
  setHideFromCapture: (hide: boolean) => ipcRenderer.invoke('window:set-hide-from-capture', hide),
  triggerXmas: () => ipcRenderer.invoke('xmas:trigger'),
  triggerFestival: (id: string) => ipcRenderer.invoke('festival:trigger', id),
  getScRequestEnabled: () => ipcRenderer.invoke('sc-request:get'),
  setScRequestEnabled: (enabled: boolean) => ipcRenderer.invoke('sc-request:set', enabled),
  openLogsDir: () => ipcRenderer.invoke('logs:open'),
  onScRequestChanged: (cb: (enabled: boolean) => void) => {
    const h1 = (_: unknown, v: boolean) => cb(v)
    ipcRenderer.on('settings:sc-request', h1)
    ipcRenderer.on('danmaku-window:sc-request', h1)
    return () => {
      ipcRenderer.removeListener('settings:sc-request', h1)
      ipcRenderer.removeListener('danmaku-window:sc-request', h1)
    }
  },
  isHideFromCapture: () => ipcRenderer.invoke('window:is-hide-from-capture'),
  isResizable: () => ipcRenderer.invoke('window:is-resizable'),

  // 日志
  onLogAdd: (cb: (msg: string) => void) => {
    ipcRenderer.on('log:add', (_, msg: string) => cb(msg))
  },

  // 关闭前保存
  onBeforeClose: (cb: () => void) => {
    ipcRenderer.on('app:before-close', () => cb())
  },
  appSaveDone: () => {
    ipcRenderer.send('app:save-done')
  },
  // 关闭到托盘对话框
  onShowCloseToTrayDialog: (cb: () => void) => {
    ipcRenderer.on('dialog:show-close-to-tray', () => cb())
  },
  sendCloseToTrayResult: (result: { action: string; remember: boolean }) => {
    ipcRenderer.send('dialog:close-to-tray-result', result)
  },
  setLoginPhase: (inLogin: boolean) => {
    ipcRenderer.send('app:set-login-phase', inLogin)
  },

  // 打开开发者工具
  openDevTools: () => ipcRenderer.invoke('window:open-devtools'),
  openExternal: (url: string) => ipcRenderer.invoke('window:open-external', url),
  // 文件选择对话框
  selectImageFile: () => ipcRenderer.invoke('dialog:select-image-file'),
  // 打开 OBS 样式设置窗口
  openStyleWindow: (port: number) => ipcRenderer.invoke('window:open-style', port),
  openHeartRateStyleWindow: (port: number) => ipcRenderer.invoke('window:open-heart-rate-style', port),

  // 自动更新
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  installUpdate: () => ipcRenderer.invoke('updater:install'),
  onUpdateStatus: (cb: (status: unknown) => void) => {
    ipcRenderer.on('updater:status', (_, s) => cb(s))
  },

  // 直播管理
  liveGetRoomInfo: (uid: number) => ipcRenderer.invoke('live:get-room-info', uid),
  liveGetRoomInfoByRoom: (roomId: number) => ipcRenderer.invoke('live:get-room-info-by-room', roomId),
  liveGetFollowerCount: (vmid: number) => ipcRenderer.invoke('live:get-follower-count', vmid),
  liveUpdateTitle: (roomId: number, title: string) => ipcRenderer.invoke('live:update-title', roomId, title),
  liveUpdateArea: (roomId: number, areaId: number) => ipcRenderer.invoke('live:update-area', roomId, areaId),
  liveGetAreaList: () => ipcRenderer.invoke('live:get-area-list'),
  liveStart: (roomId: number, areaId: number) => ipcRenderer.invoke('live:start', roomId, areaId),
  liveStop: (roomId: number) => ipcRenderer.invoke('live:stop', roomId),
  // 检查人脸认证是否完成
  liveCheckFaceAuth: (roomId: number) => ipcRenderer.invoke('live:check-face-auth', roomId),

  // blivechat 身份码
  fetchIdentityCode: () => ipcRenderer.invoke('auth:fetch-identity-code'),
  // blivechat CSS 注入（通过主进程在子 frame 中执行 JavaScript）
  injectCssToBlivechatFrame: (css: string) => ipcRenderer.invoke('danmaku:inject-css', css),
  // 表情包图片缓存
  cacheEmoticonImages: (packages: any[]) => ipcRenderer.invoke('emoticon:cache-images', packages),

  // OBS 叠加层 - 广播数据到 WebSocket 客户端
  obsBroadcastLyric: (text: string, translation: string) => ipcRenderer.send('obs:broadcast-lyric', { text, translation }),
  obsBroadcastQueue: (songs: Array<{ index: number; title: string; artist: string; requesterName: string }>, currentIndex: number) =>
    ipcRenderer.send('obs:broadcast-queue', { songs, currentIndex }),
  obsBroadcastNowPlaying: (data: any) => ipcRenderer.send('obs:broadcast-nowplaying', data),
  obsBroadcastSongInfo: (title: string, artist: string, requester: string) =>
    ipcRenderer.send('obs:broadcast-songinfo', { title, artist, requester }),

  // OBS 叠加层
  getObsPort: () => ipcRenderer.invoke('obs-overlay:get-port'),
  toggleObsOverlay: (enabled: boolean) => ipcRenderer.invoke('obs-overlay:toggle', enabled),
  startObsIfEnabled: () => ipcRenderer.invoke('obs-overlay:start-if-enabled'),

  // 心率监测
  autoConnectHeartRate: () => ipcRenderer.invoke('heart-rate:auto-connect'),
  updateHeartRateStyle: (style: {
    color?: string
    shadowColor?: string
    shadowSize?: number
    shadowOffsetY?: number
    shadowOffsetX?: number
    fontSize?: number
    fontWeight?: string
    fontFamily?: string
    symbol?: string
    symbolSize?: number
    symbolColor?: string
    symbolFontWeight?: string
    symbolFontFamily?: string
    gap?: number
  }) => ipcRenderer.invoke('heart-rate:update-style', style),

  // 弹幕窗口
  openDanmakuWindow: (url: string, css: string, bgColor?: string, opacity?: number) => ipcRenderer.invoke('danmaku-window:open', url, css, bgColor, opacity),
  closeDanmakuWindow: () => ipcRenderer.invoke('danmaku-window:close'),
  setDanmakuWindowFixed: (fixed: boolean) => ipcRenderer.invoke('danmaku-window:set-fixed', fixed),
  toggleDanmakuWindowFixed: () => ipcRenderer.invoke('danmaku-window:toggle-fixed'),
  setDanmakuWindowShowBorder: (show: boolean) => ipcRenderer.invoke('danmaku-window:set-show-border', show),
  setDanmakuWindowCollapseInput: (collapse: boolean) => ipcRenderer.invoke('danmaku-window:set-collapse-input', collapse),
  registerDanmakuFixShortcut: (shortcut: string) => ipcRenderer.invoke('danmaku-window:register-fix-shortcut', shortcut),
  setDanmakuWindowBgColor: (color: string) => ipcRenderer.invoke('danmaku-window:set-bg-color', color),
  setDanmakuWindowOpacity: (opacity: number) => ipcRenderer.invoke('danmaku-window:set-opacity', opacity),
  updateDanmakuWindowCss: (css: string) => ipcRenderer.invoke('danmaku-window:update-css', css),
  updateDanmakuWindowUrl: (url: string) => ipcRenderer.invoke('danmaku-window:update-url', url),
  isDanmakuWindowOpen: () => ipcRenderer.invoke('danmaku-window:is-open'),
  getDanmakuWindowConfig: () => ipcRenderer.invoke('danmaku-window:get-config'),
  onDanmakuWindowConfig: (cb: (config: unknown) => void) => {
    ipcRenderer.on('danmaku-window:config', (_, cfg) => cb(cfg))
  },
  onDanmakuWindowFixedChanged: (cb: (fixed: boolean) => void) => {
    ipcRenderer.on('danmaku-window:fixed-changed', (_, fixed) => cb(fixed))
  },
  onDanmakuWindowClosed: (cb: () => void) => {
    ipcRenderer.on('danmaku-window:closed', () => cb())
  },
  onDanmakuWindowOpened: (cb: () => void) => {
    ipcRenderer.on('danmaku-window:opened', () => cb())
  },
  setMousePassthrough: (passthrough: boolean) => ipcRenderer.invoke('danmaku-window:set-mouse-passthrough', passthrough),
})
/// <reference types="vite/client" />

declare const __APP_VERSION__: string

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<{}, {}, any>
  export default component
}


interface ElectronAPI {
  checkAutoLogin: () => Promise<{ hasCredentials: boolean; authState: import('@shared/types/settings').AuthState }>
  // 弹幕
  connectDanmaku: (roomId: number) => Promise<any>
  disconnectDanmaku: () => Promise<any>
  sendDanmaku: (roomId: number, msg: string, emoticonUnique?: string, emoticonId?: number, dmType?: number) => Promise<any>
  getEmoticons: (roomId: number) => Promise<{ code: number; message: string; data: any }>
  getUserEmoticons: () => Promise<{ code: number; message: string; packages: any[] }>
  getAllEmoticons: () => Promise<{ code: number; message: string; packages: any[] }>
  onDanmakuStatusChanged: (cb: (status: import('@shared/types/danmaku').DanmakuStatus) => void) => void
  onDanmakuViewerJoin: (cb: (viewer: import('@shared/types/danmaku').ViewerInfo) => void) => void
  onDanmakuViewerListSync: (cb: (viewers: Array<import('@shared/types/danmaku').ViewerInfo>) => void) => void
  playerPlay: (songId: string) => Promise<void>
  playerPause: () => Promise<void>
  playerResume: () => Promise<void>
  playerSeek: (time: number) => Promise<void>
  playerNext: () => Promise<void>
  playerPrev: () => Promise<void>
  pipToggle: () => Promise<{ open: boolean; error?: string }>
  pipStatus: () => Promise<{ open: boolean }>
  onPipState: (cb: (s: { open: boolean }) => void) => () => void
  onXmasShow: (cb: (data: { port: number; duration: number; scene?: string; greeting?: string }) => void) => () => void
  onPlayerStateChanged: (cb: (state: any) => void) => () => void
  onPlayUrl: (cb: (data: any) => void) => () => void
  onPlayerPause: (cb: () => void) => () => void
  onPlayerResume: (cb: () => void) => () => void
  onPlayerSeek: (cb: (time: number) => void) => () => void
  onPlayerReplay: (cb: () => void) => () => void
  playerEnded: () => void
  onLyricUpdate: (cb: (lyric: any[]) => void) => () => void
  getPlaylist: () => Promise<any[]>
  getHistory: (limit?: number) => Promise<any[]>
  clearHistory: () => Promise<boolean>
  replayHistory: (songId: string) => Promise<{ success: boolean }>
  favoritesList: () => Promise<any[]>
  favoritesToggle: (song: any) => Promise<{ success: boolean; favorited: boolean }>
  favoritesRemove: (songId: string) => Promise<boolean>
  favoritesClear: () => Promise<boolean>
  favoritesPlay: (songId: string) => Promise<{ success: boolean; reason?: string }>
  favoritesLoopStart: () => Promise<{ success: boolean; reason?: string }>
  favoritesLoopStop: () => Promise<{ success: boolean }>
  favoritesLoopStatus: () => Promise<{ active: boolean }>
  playlistRemove: (songId: string) => Promise<void>
  playlistClear: () => Promise<void>
  playlistAddSong: (song: any) => Promise<void>
  playlistInsertTop: (song: any) => Promise<{ success: boolean }>
  onPlaylistUpdated: (cb: (list: any[]) => void) => void
  getIdlePlaylistInfo: () => Promise<{ name: string; owner: string; source: string } | null>
  getIdleQueueStartIndex: () => Promise<number>
  refreshIdlePlaylist: (neteaseId: string, bilibiliId: string) => Promise<{ success: boolean; count?: number; info?: { name: string; owner: string; source: string } | null; unchanged: boolean; cached?: boolean; queue?: any[]; firstSong?: any }>
  refreshIdlePlaylistSingle: (source: 'netease' | 'bilibili' | 'qq', id: string, force: boolean) => Promise<{ success: boolean; count?: number; info?: { name: string; owner: string; source: string } | null; unchanged: boolean; cached?: boolean; queue?: any[]; firstSong?: any }>
  getIdlePlaylistCacheInfo: (source: 'netease' | 'bilibili' | 'qq', id: string) => Promise<{ name: string; songCount: number; cached: boolean }>
  loadIdlePlaylistFromCache: (source: 'netease' | 'bilibili' | 'qq', id: string) => Promise<{ success: boolean; reason?: string; queue?: any[]; firstSong?: any; count?: number }>
  cacheOnlyIdlePlaylist: (source: 'netease' | 'bilibili' | 'qq', id: string) => Promise<{ success: boolean }>
  getSettings: () => Promise<any>
  saveSettings: (settings: any) => Promise<{ success: boolean }>
  // 启动加载
  loadBootData: () => Promise<{ theme: 'dark' | 'light'; accentColor: string; alwaysOnTop: boolean; resizable: boolean; closeToTray: boolean; closeToTrayPrompt: boolean; autoUpdate: boolean; windowPosition: { x: number; y: number; width: number; height: number } | null }>
  loadAppData: () => Promise<Record<string, string>>
  getIdleQueueSize: () => Promise<number>
  setIdleQueueSize: (size: number) => Promise<{ success: boolean }>
  getLastIdleSource: () => Promise<'netease' | 'bilibili' | 'qq'>
  setLastIdleSource: (source: 'netease' | 'bilibili' | 'qq') => Promise<{ success: boolean }>
  resetAllData: () => Promise<{ success: boolean }>
  getBilibiliQRCode: () => Promise<{ qrcodeKey: string; url: string } | null>
  checkBilibiliQRCode: (oauthKey: string) => Promise<{ success: boolean; status: number; uname?: string; face?: string; faceDataUrl?: string; uid?: number } | null>
  getBilibiliLiveRoom: () => Promise<{ roomId: number; liveStatus: number } | null>
  getNeteaseQRCode: () => Promise<{ unikey: string; url: string } | null>
  checkNeteaseQRCode: (unikey: string) => Promise<{ success: boolean; status: number; uname?: string; face?: string; uid?: number } | null>
  logoutBilibili: () => Promise<void>
  qqStatus: () => Promise<{ loggedIn: boolean; uin: string }>
  qqLogin: () => Promise<{ success?: boolean; pending?: boolean; uin?: string; cancelled?: boolean; timeout?: boolean }>
  qqLogout: () => Promise<{ success: boolean }>
  logoutNetease: () => Promise<void>
  onAuthStateChanged: (cb: (state: any) => void) => void
  searchSong: (keyword: string) => Promise<any>
  minimizeWindow: () => Promise<void>
  maximizeWindow: () => Promise<void>
  closeWindow: () => Promise<void>
  setAlwaysOnTop: (flag: boolean) => Promise<boolean>
  isAlwaysOnTop: () => Promise<boolean>
  setResizable: (flag: boolean) => Promise<boolean>
  setHideFromCapture: (hide: boolean) => Promise<boolean>
  triggerXmas: () => Promise<boolean>
  triggerFestival: (id: string) => Promise<boolean>
  getScRequestEnabled: () => Promise<boolean>
  setScRequestEnabled: (enabled: boolean) => Promise<boolean>
  openLogsDir: () => Promise<string>
  onScRequestChanged: (cb: (enabled: boolean) => void) => () => void
  isHideFromCapture: () => Promise<boolean>
  isResizable: () => Promise<boolean>
  onLogAdd: (cb: (msg: string) => void) => void
  onBeforeClose: (cb: () => void) => void
  appSaveDone: () => void
  appRelaunch: () => Promise<void>
  // 关闭到托盘对话框
  onShowCloseToTrayDialog: (cb: () => void) => void
  sendCloseToTrayResult: (result: { action: string; remember: boolean }) => void
  setLoginPhase: (inLogin: boolean) => void
  openDevTools: () => Promise<void>
  openExternal: (url: string) => Promise<void>
  exportConfig: () => Promise<string | null>
  importConfig: () => Promise<boolean>
  selectImageFile: () => Promise<string | null>
  openStyleWindow: (port: number) => Promise<boolean>
  openHeartRateStyleWindow: (port: number) => Promise<boolean>
  // 自动更新
  checkForUpdates: () => Promise<{ status: string; version?: string; message?: string; error?: string }>
  downloadUpdate: () => Promise<{ success: boolean; error?: string }>
  installUpdate: () => Promise<boolean>
  onUpdateStatus: (cb: (status: { status: string; version?: string; percent?: number; error?: string; message?: string }) => void) => void
  liveGetRoomInfo: (uid: number) => Promise<any>
  liveGetRoomInfoByRoom: (roomId: number) => Promise<any>
  liveGetFollowerCount: (vmid: number) => Promise<{ code: number; follower: number }>
  liveUpdateTitle: (roomId: number, title: string) => Promise<any>
  liveUpdateArea: (roomId: number, areaId: number) => Promise<any>
  liveGetAreaList: () => Promise<any>
  liveStart: (roomId: number, areaId: number) => Promise<any>
  liveStop: (roomId: number) => Promise<any>
  // 检查人脸认证是否完成
  liveCheckFaceAuth: (roomId: number) => Promise<{ code: number; message: string; identified: boolean }>
  // blivechat 身份码
  fetchIdentityCode: () => Promise<{ success: boolean; code?: string; message?: string }>
  // blivechat CSS 注入（通过主进程在子 frame 中执行 JavaScript）
  injectCssToBlivechatFrame: (css: string) => Promise<{ success: boolean; error?: string }>
  // 表情包图片缓存
  cacheEmoticonImages: (packages: any[]) => Promise<{ success: boolean; urlMap: Record<string, string> }>
  // OBS 捕获 - 广播数据
  obsBroadcastLyric: (text: string, translation: string) => void
  obsBroadcastQueue: (songs: Array<{ index: number; title: string; artist: string; requesterName: string }>, currentIndex: number) => void
  obsBroadcastNowPlaying: (data: any) => void
  obsBroadcastSongInfo: (title: string, artist: string, requester: string) => void
  // OBS 捕获
  getObsPort: () => Promise<number>
  toggleObsOverlay: (enabled: boolean) => Promise<{ port: number; error?: string }>
  startObsIfEnabled: () => Promise<{ port: number; error?: string }>
  // 心率监测
  autoConnectHeartRate: () => Promise<boolean>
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
  }) => Promise<boolean>
  getAudioCacheList: () => Promise<Array<{ songId: string; title: string; artist: string; size: number; timestamp: number; hasAudio: boolean; hasMv: boolean }>>
  clearAudioCache: () => Promise<void>
  prefetchQueueOnStartup: () => Promise<void>
  // 弹幕窗口
  openDanmakuWindow: (url: string, css: string, bgColor?: string, opacity?: number) => Promise<boolean>
  closeDanmakuWindow: () => Promise<boolean>
  setDanmakuWindowFixed: (fixed: boolean) => Promise<boolean>
  toggleDanmakuWindowFixed: () => Promise<boolean>
  setDanmakuWindowShowBorder: (show: boolean) => Promise<boolean>
  setDanmakuWindowCollapseInput: (collapse: boolean) => Promise<boolean>
  setDanmakuWindowBgColor: (color: string) => Promise<boolean>
  setDanmakuWindowOpacity: (opacity: number) => Promise<boolean>
  updateDanmakuWindowCss: (css: string) => Promise<boolean>
  updateDanmakuWindowUrl: (url: string) => Promise<boolean>
  isDanmakuWindowOpen: () => Promise<boolean>
  getDanmakuWindowConfig: () => Promise<{ url: string; roomId: number; bgColor: string; css: string; borderColor: string; showBorder: boolean; isFixed: boolean; collapseInput: boolean; connected: boolean }>
  onDanmakuWindowConfig: (cb: (config: { url: string; roomId: number; bgColor: string; css: string; borderColor: string; showBorder: boolean; isFixed: boolean; collapseInput: boolean; connected: boolean }) => void) => void
  onDanmakuWindowFixedChanged: (cb: (fixed: boolean) => void) => void
  onDanmakuWindowClosed: (cb: () => void) => void
  onDanmakuWindowOpened: (cb: () => void) => void
  registerDanmakuFixShortcut: (shortcut: string) => Promise<void>
  setMousePassthrough: (passthrough: boolean) => Promise<void>
}
interface Window {
  electronAPI: ElectronAPI
}
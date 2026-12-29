import { BrowserWindow, ipcMain, screen, shell } from 'electron'
import { registerDanmakuIpc } from './danmaku.ipc'
import { registerPlayerIpc } from './player.ipc'
import { registerPlaylistIpc } from './playlist.ipc'
import { registerAuthIpc, registerQqIpc } from './auth.ipc'
import { registerPipIpc } from '../services/pip-window'
import { registerSettingsIpc } from './settings.ipc'
import { registerLiveIpc } from './live.ipc'
import { triggerXmas, triggerFestival } from '../services/xmas'
import { getFestival } from '../../shared/constants/festival'
import { getLogDir } from '../services/logger'
import { broadcastObsData, startObsServer, stopObsServer, autoConnectHeartRate, broadcastHeartRateStyle } from '../services/obs'
import { store } from '../services/store'
import { openDanmakuWindow, closeDanmakuWindow, setDanmakuWindowFixed, toggleDanmakuWindowFixed, setDanmakuWindowShowBorder, setDanmakuWindowCollapseInput, setDanmakuWindowBgColor, setDanmakuWindowOpacity, updateDanmakuWindowCss, updateDanmakuWindowUrl, isDanmakuWindowOpen, getDanmakuWindowConfig, setMousePassthrough, registerDanmakuFixShortcut, setDanmakuWindowHideFromCapture, sendScRequestToDanmakuWindow } from '../services/danmaku/danmaku-window'

export function registerIpcHandlers(mainWindow: BrowserWindow) {
  registerDanmakuIpc(mainWindow)
  registerPlayerIpc(mainWindow)
  registerPlaylistIpc(mainWindow)
  registerAuthIpc(mainWindow)
  registerQqIpc(mainWindow)
  registerPipIpc(mainWindow)
  registerSettingsIpc()
  registerLiveIpc(mainWindow)

  ipcMain.handle('window:minimize', () => mainWindow.minimize())
  ipcMain.handle('window:maximize', () => {
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
  })
  ipcMain.handle('window:close', () => mainWindow.close())
  ipcMain.handle('window:set-always-on-top', (_event, flag: boolean) => {
    mainWindow.setAlwaysOnTop(flag)
    return flag
  })
  ipcMain.handle('window:is-always-on-top', () => mainWindow.isAlwaysOnTop())
  ipcMain.handle('window:set-resizable', (_event, flag: boolean) => {
    mainWindow.setResizable(flag)
    if (flag) {
      // 恢复可缩放后，重新设置最小尺寸（setResizable(false) 会清除原生窗口最小尺寸约束）
      mainWindow.setMinimumSize(700, 500)
    }
    return flag
  })
  ipcMain.handle('window:is-resizable', () => mainWindow.isResizable())

  // 对屏幕捕获隐身：Windows 10 2004+ 的 WDA_EXCLUDEFROMCAPTURE，
  // 开启后 OBS（显示器/窗口捕获）、录屏、截图都拍不到本窗口，但本机仍正常显示。
  const applyHideFromCapture = (hide: boolean) => {
    try { mainWindow.setContentProtection(hide) } catch (e) {
      console.warn('[Capture] 主窗口设置隐身失败:', (e as Error).message)
    }
    setDanmakuWindowHideFromCapture(hide)
  }
  ipcMain.handle('window:set-hide-from-capture', (_event, hide: boolean) => {
    applyHideFromCapture(hide)
    return hide
  })
  ipcMain.handle('window:is-hide-from-capture', () => store.get('app_hideFromCapture') === 'true')

  // 打开日志目录
  ipcMain.handle('logs:open', async () => {
    const dir = getLogDir()
    try { await shell.openPath(dir) } catch (e) { console.warn('[Logger] 打开日志目录失败:', (e as Error).message) }
    return dir
  })

  // SC（醒目留言）点歌开关
  ipcMain.handle('sc-request:get', () => {
    const raw = store.get('app_scRequestEnabled')
    return raw === 'true' || raw === '1'
  })
  ipcMain.handle('sc-request:set', (_e, enabled: boolean) => {
    store.set('app_scRequestEnabled', enabled ? 'true' : 'false')
    if (!mainWindow.isDestroyed()) {
      mainWindow.webContents.send('settings:sc-request', enabled)
    }
    sendScRequestToDanmakuWindow(enabled)
    return enabled
  })

  // 节日彩蛋：设置页手动触发（测试用）
  ipcMain.handle('xmas:trigger', async () => {
    await triggerXmas(mainWindow, { manual: true })
    return true
  })
  ipcMain.handle('festival:trigger', async (_e, id: string) => {
    const def = getFestival(String(id))
    if (!def) return false
    await triggerFestival(mainWindow, def, { manual: true })
    return true
  })

  // 启动时按配置恢复
  if (store.get('app_hideFromCapture') === 'true') applyHideFromCapture(true)

  // 打开 OBS 样式设置窗口（独立窗口，位置/大小持久化）
  ipcMain.handle('window:open-style', (_event, port: number) => {
    const DEFAULT_WIDTH = 1200
    const DEFAULT_HEIGHT = 700
    const MIN_WIDTH = 385
    const MIN_HEIGHT = 450

    // 从存储读取之前的位置/大小
    const saved = store.getStyleWindowBounds()

    let winOptions: Electron.BrowserWindowConstructorOptions = {
      width: DEFAULT_WIDTH,
      height: DEFAULT_HEIGHT,
      minWidth: MIN_WIDTH,
      minHeight: MIN_HEIGHT,
      title: 'OBS 捕获样式设置',
      autoHideMenuBar: true,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
      },
    }

    if (saved) {
      // 验证保存的位置是否在当前可用的显示器范围内
      const displays = screen.getAllDisplays()
      let visible = false
      for (const d of displays) {
        const bx = d.workArea
        // 窗口至少有 100x100 的可见区域才认为是有效的
        if (saved.x + saved.width > bx.x + 100 &&
            saved.x < bx.x + bx.width - 100 &&
            saved.y + saved.height > bx.y + 100 &&
            saved.y < bx.y + bx.height - 100) {
          visible = true
          break
        }
      }
      if (visible) {
        winOptions.x = saved.x
        winOptions.y = saved.y
        winOptions.width = Math.max(MIN_WIDTH, saved.width)
        winOptions.height = Math.max(MIN_HEIGHT, saved.height)
      }
    }

    const styleWin = new BrowserWindow(winOptions)
    styleWin.loadURL(`http://localhost:${port}/style`)

    // 位置/大小变化时防抖保存
    let saveTimer: ReturnType<typeof setTimeout> | null = null
    const scheduleSave = () => {
      if (saveTimer) clearTimeout(saveTimer)
      saveTimer = setTimeout(() => {
        try {
          if (styleWin.isDestroyed()) return
          const [x, y] = styleWin.getPosition()
          const [width, height] = styleWin.getSize()
          store.setStyleWindowBounds({ x, y, width, height })
        } catch { /* ignore */ }
      }, 500)
    }

    styleWin.on('move', scheduleSave)
    styleWin.on('resize', scheduleSave)
    styleWin.on('closed', () => {
      if (saveTimer) clearTimeout(saveTimer)
    })

    return true
  })

  // 打开心率工具样式设置窗口（独立窗口，位置/大小独立持久化，与 OBS 样式窗口区分）
  ipcMain.handle('window:open-heart-rate-style', (_event, port: number) => {
    const DEFAULT_WIDTH = 1200
    const DEFAULT_HEIGHT = 700
    const MIN_WIDTH = 385
    const MIN_HEIGHT = 450

    const saved = store.getHeartRateStyleWindowBounds()

    let winOptions: Electron.BrowserWindowConstructorOptions = {
      width: DEFAULT_WIDTH,
      height: DEFAULT_HEIGHT,
      minWidth: MIN_WIDTH,
      minHeight: MIN_HEIGHT,
      title: '心率工具样式设置',
      autoHideMenuBar: true,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
      },
    }

    if (saved) {
      const displays = screen.getAllDisplays()
      let visible = false
      for (const d of displays) {
        const bx = d.workArea
        if (saved.x + saved.width > bx.x + 100 &&
            saved.x < bx.x + bx.width - 100 &&
            saved.y + saved.height > bx.y + 100 &&
            saved.y < bx.y + bx.height - 100) {
          visible = true
          break
        }
      }
      if (visible) {
        winOptions.x = saved.x
        winOptions.y = saved.y
        winOptions.width = Math.max(MIN_WIDTH, saved.width)
        winOptions.height = Math.max(MIN_HEIGHT, saved.height)
      }
    }

    const hrStyleWin = new BrowserWindow(winOptions)
    hrStyleWin.loadURL(`http://localhost:${port}/heart-rate-style`)

    let saveTimer: ReturnType<typeof setTimeout> | null = null
    const scheduleSave = () => {
      if (saveTimer) clearTimeout(saveTimer)
      saveTimer = setTimeout(() => {
        try {
          if (hrStyleWin.isDestroyed()) return
          const [x, y] = hrStyleWin.getPosition()
          const [width, height] = hrStyleWin.getSize()
          store.setHeartRateStyleWindowBounds({ x, y, width, height })
        } catch { /* ignore */ }
      }, 500)
    }

    hrStyleWin.on('move', scheduleSave)
    hrStyleWin.on('resize', scheduleSave)
    hrStyleWin.on('closed', () => {
      if (saveTimer) clearTimeout(saveTimer)
    })

    return true
  })
  ipcMain.handle('window:open-devtools', () => {
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  })
  ipcMain.handle('window:open-external', (_event, url: string) => {
    shell.openExternal(url)
  })

  // OBS 捕获：渲染进程推送歌词数据到 WebSocket 客户端
  ipcMain.on('obs:broadcast-lyric', (_event, data: { text: string; translation: string }) => {
    broadcastObsData('lyric', {
      text: data.text || '',
      translation: data.translation || ''
    })
  })

  // OBS 捕获动态启停
  ipcMain.handle('obs-overlay:toggle', async (_event, enabled: boolean) => {
    try {
      if (enabled) {
        const port = await startObsServer()
        return { port }
      } else {
        stopObsServer()
        return { port: 0 }
      }
    } catch (e) {
      console.error('[IPC] obs-overlay:toggle 失败:', (e as Error).message)
      return { port: 0, error: (e as Error).message }
    }
  })

  // 渲染进程加载完成后，由主界面触发 OBS 服务启动（仅当设置中已启用时）
  ipcMain.handle('obs-overlay:start-if-enabled', async () => {
    try {
      const port = await startObsServer()
      return { port }
    } catch (e) {
      console.error('[IPC] obs-overlay:start-if-enabled 失败:', (e as Error).message)
      return { port: 0, error: (e as Error).message }
    }
  })

  // OBS 捕获：渲染进程推送队列数据到 WebSocket 客户端
  ipcMain.on('obs:broadcast-queue', (_event, data: { songs: Array<{ index: number; title: string; artist: string; requesterName: string }>; currentIndex: number }) => {
    broadcastObsData('queue', {
      songs: data.songs || [],
      currentIndex: data.currentIndex ?? 0
    })
  })

  // OBS 捕获：当前播放（歌词 or 视频），供 /nowplaying 页面
  ipcMain.on('obs:broadcast-nowplaying', (_event, data: any) => {
    broadcastObsData('nowplaying', data || {})
  })

  // OBS 捕获：渲染进程推送歌曲信息到 WebSocket 客户端
  ipcMain.on('obs:broadcast-songinfo', (_event, data: { title: string; artist: string; requester: string }) => {
    broadcastObsData('songinfo', {
      title: data.title || '',
      artist: data.artist || '',
      requester: data.requester || ''
    })
  })

  // 心率监测：启动时自动连接
  ipcMain.handle('heart-rate:auto-connect', async () => {
    try {
      // 确保 OBS 服务器在运行中（心率监测依赖它）
      if (!startObsServer) {
        console.warn('[IPC] heart-rate:auto-connect: OBS 服务未导入')
        return false
      }
      // 先启动 OBS 服务器（如果未启动）
      await startObsServer()
      // 自动连接心率设备
      return await autoConnectHeartRate()
    } catch (e) {
      console.error('[IPC] heart-rate:auto-connect 失败:', (e as Error).message)
      return false
    }
  })

  // 心率监测：更新 OBS 显示样式
  ipcMain.handle('heart-rate:update-style', async (_event, style: {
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
  }) => {
    broadcastHeartRateStyle(style)
    return true
  })

  // 弹幕窗口
  ipcMain.handle('danmaku-window:open', (_event, url: string, css: string, bgColor?: string, opacity?: number) => {
    return openDanmakuWindow(url, css, bgColor, opacity)
  })
  ipcMain.handle('danmaku-window:close', () => {
    return closeDanmakuWindow()
  })
  ipcMain.handle('danmaku-window:set-fixed', (_event, fixed: boolean) => {
    return setDanmakuWindowFixed(fixed)
  })
  ipcMain.handle('danmaku-window:toggle-fixed', () => {
    return toggleDanmakuWindowFixed()
  })
  ipcMain.handle('danmaku-window:set-show-border', (_event, show: boolean) => {
    return setDanmakuWindowShowBorder(show)
  })
  ipcMain.handle('danmaku-window:set-collapse-input', (_event, collapse: boolean) => {
    return setDanmakuWindowCollapseInput(collapse)
  })
  ipcMain.handle('danmaku-window:set-bg-color', (_event, color: string) => {
    return setDanmakuWindowBgColor(color)
  })
  ipcMain.handle('danmaku-window:set-opacity', (_event, opacity: number) => {
    return setDanmakuWindowOpacity(opacity)
  })
  ipcMain.handle('danmaku-window:update-css', (_event, css: string) => {
    return updateDanmakuWindowCss(css)
  })
  ipcMain.handle('danmaku-window:update-url', (_event, url: string) => {
    return updateDanmakuWindowUrl(url)
  })
  ipcMain.handle('danmaku-window:is-open', () => {
    return isDanmakuWindowOpen()
  })
  ipcMain.handle('danmaku-window:get-config', () => {
    return getDanmakuWindowConfig()
  })
  ipcMain.handle('danmaku-window:register-fix-shortcut', (_event, shortcut: string) => {
    registerDanmakuFixShortcut(shortcut)
  })
  ipcMain.handle('danmaku-window:set-mouse-passthrough', (_event, passthrough: boolean) => {
    setMousePassthrough(passthrough)
  })
}
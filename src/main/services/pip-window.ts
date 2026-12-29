// ---------- 原地画中画：把主窗口缩成小窗（OBS 窗口采集仍是同一个窗口） ----------

import { BrowserWindow, ipcMain, screen } from 'electron'

let owner: BrowserWindow | null = null
let pipActive = false
interface SavedWin {
  bounds: Electron.Rectangle
  alwaysOnTop: boolean
  minimumSize: number[]
  resizable: boolean
}
let saved: SavedWin | null = null

function notify(open: boolean): void {
  try {
    if (owner && !owner.isDestroyed()) owner.webContents.send('pip:state', { open })
  } catch { /* ignore */ }
}

function enterPip(): { open: boolean; error?: string } {
  const win = owner
  if (!win || win.isDestroyed()) return { open: false, error: 'no window' }
  try {
    if (!pipActive) {
      saved = {
        bounds: win.getBounds(),
        alwaysOnTop: win.isAlwaysOnTop(),
        minimumSize: win.getMinimumSize(),
        resizable: win.isResizable()
      }
    }
    pipActive = true
    win.setResizable(true)
    win.setMinimumSize(200, 130)
    const b = saved!.bounds
    const area = screen.getDisplayMatching(b).workArea
    const width = Math.min(420, area.width)
    const height = Math.min(280, area.height)
    // 尽量保留原位置，但保证小窗完整地在屏幕内
    const x = Math.min(Math.max(b.x, area.x), area.x + area.width - width)
    const y = Math.min(Math.max(b.y, area.y), area.y + area.height - height)
    win.setBounds({ x, y, width, height })
    win.setAlwaysOnTop(true)
    notify(true)
    return { open: true }
  } catch (e) {
    return { open: false, error: (e as Error).message }
  }
}

function exitPip(): { open: boolean; error?: string } {
  const win = owner
  if (!win || win.isDestroyed()) return { open: false }
  try {
    pipActive = false
    if (saved) {
      win.setBounds(saved.bounds)
      win.setMinimumSize(saved.minimumSize[0] || 700, saved.minimumSize[1] || 500)
      win.setResizable(saved.resizable)
      win.setAlwaysOnTop(saved.alwaysOnTop)
      saved = null
    }
    notify(false)
    return { open: false }
  } catch (e) {
    return { open: false, error: (e as Error).message }
  }
}

export function registerPipIpc(mainWindow: BrowserWindow): void {
  owner = mainWindow

  ipcMain.handle('pip:status', () => ({ open: pipActive }))

  ipcMain.handle('pip:toggle', () => {
    if (pipActive) return exitPip()
    return enterPip()
  })

  mainWindow.on('closed', () => {
    pipActive = false
    saved = null
    owner = null
  })
}

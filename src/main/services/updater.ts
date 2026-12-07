import { app, BrowserWindow, ipcMain } from 'electron'
import { autoUpdater } from 'electron-updater'
import { spawn } from 'child_process'
import { createHash } from 'crypto'
import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'fs'
import { join } from 'path'
import { Readable } from 'stream'
import { store } from './store'

/**
 * 多源更新器
 *
 * 1) 首选源：自有服务器（generic），走 electron-updater → 支持 blockmap 差分，
 *    老用户只需下载差异块，不用重下整个安装包。
 * 2) 兜底源：GitHub 直连 + 多个国内加速镜像（完整包下载），保证服务器挂了也能更新。
 * 3) 全部走 updater:status 事件，界面无需改动。
 */

const OWNER = 'Yuanloss'
const REPO = 'YuanDJ'
const DEFAULT_SERVER = 'http://58.87.104.12/yuandj/updates/'
const CHECK_TIMEOUT = 9000
const DOWNLOAD_TIMEOUT = 10 * 60 * 1000

const DEFAULT_MIRRORS = [
  '',
  'https://ghfast.top/',
  'https://gh-proxy.com/',
  'https://hk.gh-proxy.com/',
  'https://ghproxy.net/',
  'https://github.moeyy.xyz/'
]

interface LatestInfo {
  version: string
  fileName: string
  sha512: string
  size: number
  mirror: string
}

let mainWindow: BrowserWindow | null = null
let latestCache: LatestInfo | null = null
let downloadedFile = ''
let downloading = false
let primaryVersion: string | null = null
let primaryDownloaded = false
let autoUpdaterReady = false

function sendStatus(status: Record<string, unknown>) {
  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('updater:status', status)
    }
  } catch {}
}

function jsonString(raw: string | undefined | null, fallback: string): string {
  if (!raw) return fallback
  try {
    const v = JSON.parse(raw)
    return typeof v === 'string' ? v : fallback
  } catch {
    return raw
  }
}

/** 首选更新源（可在配置里用 app_updateServer 覆盖） */
function serverUrl(): string {
  const custom = jsonString(store.get('app_updateServer'), '').trim()
  const url = custom || DEFAULT_SERVER
  return url.endsWith('/') ? url : url + '/'
}

/* ------------------------------------------------------------------ */
/* 主源：electron-updater + generic（支持差分）                         */
/* ------------------------------------------------------------------ */

function setupAutoUpdater() {
  if (autoUpdaterReady) return
  autoUpdaterReady = true

  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.allowDowngrade = false

  try {
    autoUpdater.setFeedURL({
      provider: 'generic',
      url: serverUrl(),
      channel: 'latest',
      useMultipleRangeRequest: true
    } as any)
    console.log('[Updater] 主更新源:', serverUrl())
  } catch (e) {
    console.warn('[Updater] 设置主更新源失败:', (e as Error).message)
  }

  autoUpdater.on('download-progress', (p) => {
    sendStatus({
      status: 'downloading',
      percent: Math.round(p.percent),
      transferred: p.transferred,
      total: p.total
    })
  })
  autoUpdater.on('update-downloaded', (info) => {
    primaryDownloaded = true
    sendStatus({ status: 'downloaded', version: info.version })
  })
  autoUpdater.on('error', (err) => {
    console.warn('[Updater] electron-updater 错误:', err?.message)
  })
}

function compareVersion(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0)
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0)
  const len = Math.max(pa.length, pb.length)
  for (let i = 0; i < len; i++) {
    const x = pa[i] || 0
    const y = pb[i] || 0
    if (x !== y) return x > y ? 1 : -1
  }
  return 0
}

/* ------------------------------------------------------------------ */
/* 兜底源：GitHub + 镜像（完整包）                                      */
/* ------------------------------------------------------------------ */

function mirrorList(): string[] {
  const custom = jsonString(store.get('app_updateMirror'), '').trim()
  const list = custom
    ? [custom.endsWith('/') ? custom : custom + '/', ...DEFAULT_MIRRORS]
    : [...DEFAULT_MIRRORS]
  return [...new Set(list)]
}

function githubAssetUrl(fileName: string): string {
  return `https://github.com/${OWNER}/${REPO}/releases/latest/download/${encodeURIComponent(fileName)}`
}

async function fetchTextWithFallback(
  fileName: string
): Promise<{ text: string; mirror: string } | null> {
  for (const mirror of mirrorList()) {
    const url = `${mirror}${githubAssetUrl(fileName)}`
    try {
      const res = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(CHECK_TIMEOUT),
        headers: { 'User-Agent': `YuanDJ/${app.getVersion()} updater` }
      } as any)
      if (!res.ok) continue
      const text = await res.text()
      if (!text || !text.includes('version')) continue
      console.log(`[Updater] 镜像命中: ${mirror || 'direct'} (${fileName})`)
      return { text, mirror }
    } catch (e) {
      console.warn(`[Updater] 镜像失败 ${mirror || 'direct'}: ${(e as Error).message}`)
    }
  }
  return null
}

function parseLatestYml(yml: string, mirror: string): LatestInfo | null {
  const version = /^version:\s*(.+)$/m.exec(yml)?.[1]?.trim() || ''
  const url = /^\s*-\s*url:\s*(.+)$/m.exec(yml)?.[1]?.trim() || /^path:\s*(.+)$/m.exec(yml)?.[1]?.trim() || ''
  const sha512 = /^\s*sha512:\s*(.+)$/m.exec(yml)?.[1]?.trim() || ''
  const size = Number(/^\s*size:\s*(\d+)$/m.exec(yml)?.[1] || 0)
  if (!version || !url) return null
  return { version, fileName: url, sha512, size, mirror }
}

async function getLatest(): Promise<LatestInfo | null> {
  if (latestCache) return latestCache
  const hit = await fetchTextWithFallback('latest.yml')
  if (!hit) return null
  const info = parseLatestYml(hit.text, hit.mirror)
  if (info) latestCache = info
  return info
}

/* ------------------------------------------------------------------ */
/* 对外：检查 / 下载 / 安装                                             */
/* ------------------------------------------------------------------ */

export async function checkUpdateCore(): Promise<
  { status: 'available'; version: string } | { status: 'not-available' } | { status: 'error'; error: string }
> {
  if (!app.isPackaged) return { status: 'not-available' }
  sendStatus({ status: 'checking' })

  // 1) 主源：自有服务器（差分）
  setupAutoUpdater()
  try {
    const result = await autoUpdater.checkForUpdates()
    const remote = result?.updateInfo?.version
    if (remote && compareVersion(remote, app.getVersion()) > 0) {
      primaryVersion = remote
      primaryDownloaded = false
      sendStatus({ status: 'available', version: remote })
      return { status: 'available', version: remote }
    }
    primaryVersion = null
    sendStatus({ status: 'not-available', version: remote })
    return { status: 'not-available' }
  } catch (e) {
    console.warn('[Updater] 主源不可用，回退镜像:', (e as Error).message)
  }

  // 2) 兜底：镜像（完整包）
  const info = await getLatest()
  if (!info) {
    sendStatus({ status: 'error', error: '所有更新源都无法连接（服务器 / GitHub / 镜像均失败）' })
    return { status: 'error', error: '更新服务器连接失败，请检查网络后重试' }
  }
  if (compareVersion(info.version, app.getVersion()) > 0) {
    sendStatus({ status: 'available', version: info.version })
    return { status: 'available', version: info.version }
  }
  sendStatus({ status: 'not-available', version: info.version })
  return { status: 'not-available' }
}

export async function downloadUpdateCore(): Promise<{ success: boolean; error?: string; version?: string }> {
  if (downloading) return { success: false, error: '正在下载中' }
  if (!app.isPackaged) return { success: false, error: '开发模式不支持下载更新' }

  downloading = true
  try {
    // 1) 主源：electron-updater（差量下载）
    if (primaryVersion) {
      try {
        setupAutoUpdater()
        sendStatus({ status: 'downloading', percent: 0 })
        console.log('[Updater] 主源下载（差分）:', primaryVersion)
        await autoUpdater.downloadUpdate()
        primaryDownloaded = true
        sendStatus({ status: 'downloaded', version: primaryVersion })
        return { success: true, version: primaryVersion }
      } catch (e) {
        console.warn('[Updater] 主源下载失败，回退镜像完整包:', (e as Error).message)
        primaryVersion = null
      }
    }

    // 2) 兜底：镜像完整包
    return await downloadFromMirrors()
  } finally {
    downloading = false
  }
}

async function downloadFromMirrors(): Promise<{ success: boolean; error?: string; version?: string }> {
  const info = await getLatest()
  if (!info) return { success: false, error: '无法获取更新信息' }

  const dir = join(app.getPath('userData'), 'updates')
  const target = join(dir, info.fileName)
  mkdirSync(dir, { recursive: true })

  if (existsSync(target) && info.size > 0 && statSync(target).size === info.size) {
    downloadedFile = target
    sendStatus({ status: 'downloaded', version: info.version })
    return { success: true, version: info.version }
  }

  const candidates = [info.mirror, ...mirrorList().filter((m) => m !== info.mirror)]
  for (const mirror of candidates) {
    const url = `${mirror}${githubAssetUrl(info.fileName)}`
    const part = `${target}.part`
    try {
      console.log(`[Updater] 镜像下载: ${mirror || 'direct'}`)
      const res = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT),
        headers: { 'User-Agent': `YuanDJ/${app.getVersion()} updater` }
      } as any)
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`)

      const total = Number(res.headers.get('content-length')) || info.size || 0
      let received = 0
      let lastEmit = 0
      const hash = createHash('sha512')
      const ws = createWriteStream(part)
      const bodyStream = Readable.fromWeb(res.body as any)

      await new Promise<void>((resolve, reject) => {
        bodyStream.on('data', (chunk: Buffer) => {
          received += chunk.length
          hash.update(chunk)
          const now = Date.now()
          if (now - lastEmit > 200) {
            lastEmit = now
            sendStatus({
              status: 'downloading',
              percent: total > 0 ? Math.min(99, Math.round((received / total) * 100)) : 0,
              transferred: received,
              total
            })
          }
        })
        bodyStream.on('error', reject)
        ws.on('error', reject)
        ws.on('finish', () => resolve())
        bodyStream.pipe(ws)
      })

      const digest = hash.digest('base64')
      if (info.sha512 && digest !== info.sha512) throw new Error('sha512 校验失败（文件可能不完整）')
      if (existsSync(target)) rmSync(target, { force: true })
      renameSync(part, target)
      downloadedFile = target
      sendStatus({ status: 'downloaded', version: info.version })
      return { success: true, version: info.version }
    } catch (e) {
      console.warn(`[Updater] 镜像下载失败 ${mirror || 'direct'}: ${(e as Error).message}`)
      try { rmSync(`${part}`, { force: true }) } catch {}
    }
  }
  sendStatus({ status: 'error', error: '所有下载源均失败' })
  return { success: false, error: '所有下载源均失败，请稍后重试' }
}

export function installUpdateCore(): boolean {
  // 主源（electron-updater）下载完成 → 走官方安装流程
  if (primaryDownloaded) {
    try {
      autoUpdater.quitAndInstall()
      return true
    } catch (e) {
      console.warn('[Updater] quitAndInstall 失败:', (e as Error).message)
    }
  }

  // 兜底：运行已下载的安装包
  if (!downloadedFile || !existsSync(downloadedFile)) return false
  try {
    const child = spawn(downloadedFile, [], { detached: true, stdio: 'ignore' })
    child.unref()
  } catch (e) {
    console.error('[Updater] 启动安装包失败:', (e as Error).message)
    return false
  }
  setTimeout(() => app.quit(), 300)
  return true
}

export async function checkForUpdatesExternal() {
  if (!app.isPackaged) return
  await checkUpdateCore()
}

export async function checkForUpdatesFromTray(): Promise<{ available: boolean; version?: string; error?: string }> {
  const r = await checkUpdateCore()
  if (r.status === 'available') return { available: true, version: r.version }
  if (r.status === 'error') return { available: false, error: r.error }
  return { available: false }
}

export async function downloadUpdateExternal() {
  if (!app.isPackaged) return
  await downloadUpdateCore()
}

export function initUpdater(window: BrowserWindow) {
  mainWindow = window
  setupAutoUpdater()

  ipcMain.handle('updater:check', async () => {
    if (!app.isPackaged) {
      return { status: 'not-available', message: '开发模式不支持更新检查' }
    }
    return await checkUpdateCore()
  })

  ipcMain.handle('updater:download', async () => {
    return await downloadUpdateCore()
  })

  ipcMain.handle('updater:install', () => installUpdateCore())

  if (!app.isPackaged) {
    console.log('[Updater] 开发模式，跳过自动更新检查')
    return
  }

  const boot = store.loadBootData()
  if (boot.autoUpdate) {
    setTimeout(() => {
      checkUpdateCore().catch((err) => console.warn('[Updater] 启动检查失败:', err?.message))
    }, 3000)
  }
}

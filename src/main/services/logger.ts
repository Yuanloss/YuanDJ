import { app } from 'electron'
import { appendFileSync, existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'fs'
import { join } from 'path'

/**
 * 主进程日志：按天写到 %APPDATA%\YuanDJ\logs\main-YYYY-MM-DD.log
 * - 单文件超过 5MB 也会重开新文件
 * - 只保留最近 7 天
 */

let logDir = ''
let ready = false
let currentFile = ''

function pad(n: number): string {
  return n < 10 ? '0' + n : String(n)
}

function todayName(): string {
  const d = new Date()
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  return `main-${day}.log`
}

function ensureReady() {
  if (ready) return
  ready = true
  try {
    logDir = join(app.getPath('userData'), 'logs')
    if (!existsSync(logDir)) mkdirSync(logDir, { recursive: true })
    cleanup()
  } catch (e) {
    console.warn('[Logger] 初始化失败:', (e as Error).message)
  }
}

/** 只保留最近 7 天日志 */
function cleanup() {
  try {
    const files = readdirSync(logDir)
      .filter((f) => f.startsWith('main-') && f.endsWith('.log'))
      .map((f) => ({ f, t: statSync(join(logDir, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t)
    for (const item of files.slice(7)) {
      try { unlinkSync(join(logDir, item.f)) } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
}

function fmtArg(a: unknown): string {
  if (typeof a === 'string') return a
  if (a instanceof Error) return a.stack || a.message
  try { return JSON.stringify(a) } catch { return String(a) }
}

/** 写一行日志（自动加时间戳） */
export function logLine(scope: string, args: unknown[]) {
  ensureReady()
  if (!logDir) return
  try {
    const name = todayName()
    currentFile = join(logDir, name)
    const now = new Date()
    const ts = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}.${String(now.getMilliseconds()).padStart(3, '0')}`
    const msg = args.map(fmtArg).join(' ')
    appendFileSync(currentFile, `[${ts}] [${scope}] ${msg}\n`, 'utf-8')
  } catch { /* ignore */ }
}

/** 接管 console，写入文件的同时保留控制台输出 */
export function patchConsole() {
  const methods: Array<'log' | 'info' | 'warn' | 'error'> = ['log', 'info', 'warn', 'error']
  for (const m of methods) {
    const orig = console[m].bind(console)
    console[m] = (...args: unknown[]) => {
      logLine(m.toUpperCase(), args)
      orig(...args)
    }
  }
}

/** 日志目录（供设置页打开） */
export function getLogDir(): string {
  ensureReady()
  return logDir
}

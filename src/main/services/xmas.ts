import { BrowserWindow } from 'electron'
import { startObsServer, broadcastXmas } from './obs/server'
import { getFestival, type FestivalDef } from '../../shared/constants/festival'
import { store } from './store'

/**
 * 圣诞树彩蛋：确保页面服务在跑，然后
 *   1) 广播给所有 OBS 客户端（/xmas 浏览器源会播放动画）
 *   2) 通知软件主窗口在「播放区域」内弹出浮层
 *
 * 自动触发（manual=false）受这些限制：
 *   - 彩蛋总开关 app_xmasEggEnabled
 *   - 仅 12 月（app_xmasEggDecemberOnly）
 *   - 每天最多 app_xmasEggPerDay 次（默认 3，0=不限）
 * 手动触发（设置页按钮）不受限制，方便测试。
 */
export async function triggerFestival(
  win: BrowserWindow | null,
  festival: Pick<FestivalDef, 'id' | 'name' | 'scene' | 'greeting'>,
  opts: { manual?: boolean; duration?: number } = {}
): Promise<boolean> {
  const { manual = false, duration = 30 } = opts
  const log = (msg: string) => {
    if (win && !win.isDestroyed()) win.webContents.send('log:add', msg)
    console.log('[XMAS]', msg)
  }

  if (!manual) {
    if (store.get('app_xmasEggEnabled') === 'false') {
      log('🎄 圣诞彩蛋已关闭（设置 → 基础设置）')
      return false
    }

    const now = new Date()
    if (store.get('app_xmasEggDecemberOnly') !== 'false' && now.getMonth() !== 11) {
      log('🎄 圣诞彩蛋仅 12 月显示，已跳过')
      return false
    }

    const today = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`
    const lastDate = store.get('app_xmasEggLastDate') || ''
    const rawCount = parseInt(store.get('app_xmasEggCount') || '0', 10) || 0
    const count = lastDate === today ? rawCount : 0
    const limitRaw = parseInt(store.get('app_xmasEggPerDay') || '1', 10)
    const limit = isNaN(limitRaw) ? 1 : limitRaw

    if (limit > 0 && count >= limit) {
      log(`🎄 圣诞彩蛋今日已触发 ${count}/${limit} 次，跳过`)
      return false
    }

    store.set('app_xmasEggLastDate', today)
    store.set('app_xmasEggCount', String(count + 1))
  }

  let port = 0
  try {
    port = await startObsServer()
  } catch (e) {
    console.warn('[XMAS] 页面服务启动失败:', (e as Error).message)
  }

  try {
    broadcastXmas(duration, festival.scene, festival.greeting)
  } catch { /* ignore */ }

  if (port && win && !win.isDestroyed()) {
    win.webContents.send('xmas:show', { port, duration, scene: festival.scene, greeting: festival.greeting })
  }
  console.log('[FESTIVAL] 彩蛋触发', festival.name, manual ? '(手动)' : '(自动)', '端口:', port || '(未启动)')
  return true
}

/** 兼容旧调用：手动触发圣诞树 */
export async function triggerXmas(
  win: BrowserWindow | null,
  opts: { manual?: boolean; duration?: number } = {}
): Promise<boolean> {
  const xmas = getFestival('xmas')
  if (!xmas) return false
  return triggerFestival(win, xmas, opts)
}

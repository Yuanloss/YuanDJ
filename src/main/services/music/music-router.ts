// ---------- 点歌音源路由 ----------
// 规则：优先网易云；若网易云未登录 或 非会员 → 优先 QQ 音乐；
// 若首选源搜不到 / 拿不到播放地址，自动回退另一家。

import { neteaseApi } from './netease-api'
import { qqMusicApi } from './qqmusic-api'
import type { SongItem } from '../../../shared/types/song'
import { store } from '../store'

function sourcePreference(): 'auto' | 'netease' | 'qq' {
  try {
    const raw = store.get('app_musicSourcePreference')
    const v = raw ? JSON.parse(raw) : 'auto'
    if (v === 'netease' || v === 'qq') return v
  } catch { /* ignore */ }
  return 'auto'
}

export async function chooseSearchSource(): Promise<'netease' | 'qq'> {
  const pref = sourcePreference()
  if (pref === 'netease') return 'netease'
  if (pref === 'qq' && qqMusicApi.status().loggedIn) return 'qq'
  try {
    const st = await neteaseApi.getVipStatus()
    if (st.loggedIn && st.vip) return 'netease'
  } catch { /* ignore */ }
  if (qqMusicApi.status().loggedIn) return 'qq'
  return 'netease'
}

export async function searchPreferred(keyword: string): Promise<SongItem | null> {
  const source = await chooseSearchSource()
  console.log(`[Router] 「${keyword}」使用音源: ${source === 'qq' ? 'QQ音乐' : '网易云'}`)
  if (source === 'qq') {
    const q = await qqMusicApi.search(keyword)
    if (q) return q
    console.log('[Router] QQ 搜索无结果，回退网易云:', keyword)
    return neteaseApi.searchByKeyword(keyword)
  }
  const n = await neteaseApi.searchByKeyword(keyword)
  if (n) return n
  if (qqMusicApi.status().loggedIn) {
    console.log('[Router] 网易云搜索无结果，回退 QQ 音乐:', keyword)
    return qqMusicApi.search(keyword)
  }
  return null
}

// ---------- QQ 音乐（非官方 Web 接口） ----------
// 搜索：c.y.qq.com client_search_cp；播放地址：musicu.fcg vkey.GetVkeyServer；
// 歌词：music.musichallSong.PlayLyricInfo；登录：内嵌窗口登录后保存 cookie。

import { store } from '../store'
import { setSecret, getSecret } from '../secure-store'
import { fetchWithTimeout } from '../../utils/fetch'
import type { SongItem, LyricLine } from '../../../shared/types/song'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
const REFERER = 'https://y.qq.com/'
const COOKIE_KEY = 'qq_cookie'

export interface QqSession {
  uin: string
  keyst: string
  /** 完整 Cookie 头（网页登录后抓到的所有 qq.com cookie） */
  cookie: string
}

let sessionCache: QqSession | null | undefined

function readSession(): QqSession | null {
  if (sessionCache !== undefined) return sessionCache
  try {
    const raw = getSecret(COOKIE_KEY)
    sessionCache = raw ? (JSON.parse(raw) as QqSession) : null
    if (sessionCache && !sessionCache.keyst) sessionCache = null
  } catch {
    sessionCache = null
  }
  return sessionCache
}

export function saveQqSession(s: QqSession): void {
  sessionCache = s
  setSecret(COOKIE_KEY, JSON.stringify(s))
}

export function clearQqSession(): void {
  sessionCache = null
  store.delete(COOKIE_KEY)
}

export function qqLoggedIn(): boolean {
  return !!readSession()
}

export function qqUin(): string {
  return readSession()?.uin || ''
}

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const s = readSession()
  return { 'User-Agent': UA, Referer: REFERER, ...(s ? { Cookie: s.cookie } : {}), ...extra }
}

/** 简单 LRC 解析（秒） */
function parseLrc(text: string): LyricLine[] {
  const out: LyricLine[] = []
  if (!text) return out
  for (const raw of text.split(/\r?\n/)) {
    const m = raw.match(/^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]\s*(.*)$/)
    if (!m) continue
    const body = (m[4] || '').trim()
    if (!body) continue
    const ms = m[3] ? parseInt(m[3].padEnd(3, '0'), 10) : 0
    const time = parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + ms / 1000
    out.push({ time, text: body })
  }
  out.sort((a, b) => a.time - b.time)
  return out
}

function decodeB64Maybe(s: string): string {
  if (!s) return ''
  if (s.includes('[')) return s
  try {
    const d = Buffer.from(s, 'base64').toString('utf-8')
    return d
  } catch {
    return s
  }
}

function mapQqSong(s: any): SongItem | null {
  if (!s) return null
  const mid = s.songmid || s.mid || ''
  const name = s.songname || s.name || s.songName || ''
  if (!mid || !name) return null
  const singerArr = s.singer || s.singers || []
  const singer = singerArr.map((x: any) => (typeof x === 'string' ? x : x?.name || x?.title || '')).filter(Boolean).join(' / ')
  const albumMid = s.albummid || s.album?.mid || s.albumMid || ''
  const albumName = s.albumname || s.album?.name || s.albumName || ''
  return {
    id: `qq_${mid}`,
    source: 'qq',
    sourceId: mid,
    title: String(name),
    artist: singer || '未知歌手',
    album: albumName,
    coverUrl: albumMid ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${albumMid}.jpg` : '',
    duration: Number(s.interval || s.duration || 0) || 0,
    playUrl: '',
    playUrlExpire: 0,
    requesterName: '',
    requesterUid: 0,
    qqMediaMid: String(s.media_mid || s.strMediaMid || s.file?.media_mid || mid)
  }
}

async function qqSearch(keyword: string): Promise<SongItem | null> {
  try {
    const url = `https://c.y.qq.com/soso/fcgi-bin/client_search_cp?p=1&n=5&w=${encodeURIComponent(keyword)}&format=json`
    const res = await fetchWithTimeout(url, { headers: baseHeaders(), timeoutMs: 10000 })
    const j: any = await res.json()
    const list = j?.data?.song?.list || []
    for (const item of list) {
      const song = mapQqSong(item)
      if (song) return song
    }
  } catch (e) {
    console.error('[QQMusic] 搜索失败:', (e as Error).message)
  }
  return null
}

async function qqVipCheck(s: QqSession): Promise<{ vip: boolean }> {
  try {
    const ck: Record<string, string> = {}
    for (const part of (s.cookie || '').split('; ')) {
      const i = part.indexOf('=')
      if (i > 0) ck[part.slice(0, i)] = part.slice(i + 1)
    }
    const body = {
      req_0: { module: 'VipLogin.VipLoginInter', method: 'vip_login_base', param: {} },
      comm: { uin: s.uin, format: 'json', ct: 24, cv: 0, authst: ck.qqmusic_key || ck.qm_keyst || s.keyst, tmeLoginType: Number(ck.tmeLoginType) || 1 }
    }
    const res = await fetchWithTimeout('https://u.y.qq.com/cgi-bin/musicu.fcg', {
      method: 'POST', headers: baseHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(body), timeoutMs: 10000
    })
    const j: any = await res.json()
    const id = j?.req_0?.data?.identity || {}
    const vip = Number(id.vip || 0) > 0
    console.log(`[QQMusic] 会员状态: vip=${vip} level=${id.level} overdate=${id.overdate || ''}`)
    return { vip }
  } catch (e) {
    console.log('[QQMusic] 会员状态查询失败:', (e as Error).message)
    return { vip: false }
  }
}

async function qqGetPlayUrl(songmid: string, mediaMid?: string): Promise<string> {
  const s = readSession()
  if (!s) return ''
  const ck: Record<string, string> = {}
  for (const part of (s.cookie || '').split('; ')) {
    const i = part.indexOf('=')
    if (i > 0) ck[part.slice(0, i)] = part.slice(i + 1)
  }
  const uin = s.uin || '0'
  const mid = mediaMid || songmid
  const filename = `M500${mid}.mp3` // 128k mp3：M500 + media_mid + .mp3
  const loginType = Number(ck.tmeLoginType || 0)
  const keys = loginType === 1 ? ['qm_keyst', 'qqmusic_key'] : ['qqmusic_key', 'qm_keyst']

  for (const k of keys) {
    const authst = ck[k]
    if (!authst) continue
    try {
      const body = {
        req_0: {
          module: 'vkey.GetVkeyServer',
          method: 'CgiGetVkey',
          param: { guid: '10000', songmid: [songmid], songtype: [0], uin, loginflag: 1, platform: '20', filename: [filename] }
        },
        loginUin: uin,
        comm: { uin, format: 'json', ct: 24, cv: 0, authst, tmeLoginType: loginType || (k === 'qqmusic_key' ? 2 : 1) }
      }
      const res = await fetchWithTimeout('https://u.y.qq.com/cgi-bin/musicu.fcg', {
        method: 'POST',
        headers: baseHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(body),
        timeoutMs: 12000
      })
      const j: any = await res.json()
      const d = j?.req_0?.data
      const info = d?.midurlinfo?.[0]
      const purl = String(info?.purl || '')
      if (purl) {
        const sip = (d?.sip || [])[0] || 'https://ws.stream.qqmusic.qq.com/'
        return purl.startsWith('http') ? purl : sip + purl
      }
    } catch (e) {
      console.error('[QQMusic] 获取播放地址失败:', (e as Error).message)
    }
  }
  await qqVipCheck(s)
  console.warn(`[QQMusic] 无播放地址: ${songmid}（可能不是 QQ音乐绿钻会员，或歌曲受版权限制）`)
  return ''
}

async function qqGetLyric(songmid: string): Promise<LyricLine[]> {
  try {
    const body = {
      req_0: {
        module: 'music.musichallSong.PlayLyricInfo',
        method: 'GetPlayLyricInfo',
        // trans:1 才会返回翻译歌词（QQ 音乐接口默认不返回翻译）
        param: { songMID: songmid, songID: 0, type: 0, trans: 1, trans_t: 0 }
      },
      comm: { format: 'json', ct: 24, cv: 0 }
    }
    const res = await fetchWithTimeout('https://u.y.qq.com/cgi-bin/musicu.fcg', {
      method: 'POST',
      headers: baseHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
      timeoutMs: 10000
    })
    const j: any = await res.json()
    const data = j?.req_0?.data || {}
    const lrcText = decodeB64Maybe(String(data.lyric || ''))
    const lines = parseLrc(lrcText)
    const transText = decodeB64Maybe(String(data.trans || ''))
    const trans = parseLrc(transText)
    if (trans.length > 0) {
      for (const line of lines) {
        const m = trans.find((t) => Math.abs(t.time - line.time) < 1)
        if (m) line.translation = m.text
      }
    }
    return lines
  } catch (e) {
    console.error('[QQMusic] 获取歌词失败:', (e as Error).message)
    return []
  }
}

async function qqGetLikedPlaylist(): Promise<{ name: string; songs: SongItem[] }> {
  const s = readSession()
  if (!s) return { name: '我喜欢的音乐', songs: [] }
  try {
    const ck: Record<string, string> = {}
    for (const part of (s.cookie || '').split('; ')) {
      const i = part.indexOf('=')
      if (i > 0) ck[part.slice(0, i)] = part.slice(i + 1)
    }
    const authst = ck.qqmusic_key || ck.qm_keyst || s.keyst
    const body = {
      comm: { uin: s.uin, format: 'json', ct: 24, cv: 0, authst, tmeLoginType: Number(ck.tmeLoginType) || 1 },
      req_0: {
        module: 'music.srfDissInfo.DissInfo',
        method: 'CgiGetDiss',
        param: { disstid: 0, dirid: 201, tag: true, song_begin: 0, song_num: 100, userinfo: true, orderlist: true }
      }
    }
    const res = await fetchWithTimeout('https://u.y.qq.com/cgi-bin/musicu.fcg', {
      method: 'POST', headers: baseHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(body), timeoutMs: 15000
    })
    const j: any = await res.json()
    const d = j?.req_0?.data
    const raw = d?.songlist || d?.songList || []
    console.log('[QQMusic] 我喜欢: total=', d?.total_song_num, 'got=', raw.length, raw[0] ? Object.keys(raw[0]).join(',') : '')
    const songs = raw.map(mapQqSong).filter(Boolean) as SongItem[]
    return { name: d?.dirinfo?.title || d?.dirinfo?.name || '我喜欢的音乐', songs }
  } catch (e) {
    console.error('[QQMusic] 获取「我喜欢」失败:', (e as Error).message)
    return { name: '我喜欢的音乐', songs: [] }
  }
}

async function qqGetPlaylist(disstid: string): Promise<{ name: string; songs: SongItem[] }> {
  if (disstid === '201' || disstid.toLowerCase() === 'mylike' || disstid === 'like') return qqGetLikedPlaylist()
  try {
    const url = `https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?type=1&json=1&utf8=1&onlysong=0&disstid=${encodeURIComponent(disstid)}&format=json&inCharset=utf8&outCharset=utf-8`
    const res = await fetchWithTimeout(url, { headers: baseHeaders(), timeoutMs: 15000 })
    const j: any = await res.json()
    const cd = j?.cdlist?.[0]
    const songs = (cd?.songlist || []).map(mapQqSong).filter(Boolean) as SongItem[]
    return { name: String(cd?.dissname || ''), songs }
  } catch (e) {
    console.error('[QQMusic] 获取歌单失败:', (e as Error).message)
    return { name: '', songs: [] }
  }
}

export const qqMusicApi = {
  status(): { loggedIn: boolean; uin: string } {
    const s = readSession()
    return { loggedIn: !!s, uin: s?.uin || '' }
  },
  search: qqSearch,
  getPlayUrl: qqGetPlayUrl,
  getLyric: qqGetLyric,
  getPlaylist: qqGetPlaylist,
  clearLogin: clearQqSession
}

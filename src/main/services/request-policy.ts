import { store } from './store'
import { playlistManager } from './player/playlist-manager'
import { isBlacklisted, countUserRequests, parseStoredBlacklist } from '../../shared/constants/blacklist'

export interface RequestCheck {
  ok: boolean
  reason?: 'blacklist' | 'userLimit'
  detail?: string
}

/** 主持人自己的来源不参与「每人上限」，只受黑名单限制 */
const HOST_REQUESTERS = new Set(['控制台', '历史'])

/**
 * 点歌准入检查：
 *   1) 禁歌名单（歌名 / 歌手 / BV号 / 歌曲ID）
 *   2) 每人队列上限（可防止一个人刷屏占满队列）
 */
export function checkRequestAllowed(
  song: {
    title?: string
    artist?: string
    id?: string
    sourceId?: string
    requesterName?: string
  },
  requesterName?: string
): RequestCheck {
  // 1) 禁歌名单
  const hit = isBlacklisted(parseStoredBlacklist(store.get('app_blacklist')), [
    song.title,
    song.artist,
    song.id,
    song.sourceId
  ])
  if (hit) {
    return { ok: false, reason: 'blacklist', detail: hit }
  }

  // 2) 每人队列上限
  const name = (requesterName || song.requesterName || '').trim()
  if (name && !HOST_REQUESTERS.has(name)) {
    const rawLimit = parseInt(store.get('app_requestPerUserLimit') || '3', 10)
    const limit = isNaN(rawLimit) ? 3 : rawLimit
    if (limit > 0) {
      const used = countUserRequests(playlistManager.getQueue(), name)
      if (used >= limit) {
        return { ok: false, reason: 'userLimit', detail: `${used}/${limit}` }
      }
    }
  }

  return { ok: true }
}

/** 只检查黑名单（用于历史重播等场景） */
export function checkBlacklisted(song: { title?: string; artist?: string; id?: string; sourceId?: string }): string | null {
  return isBlacklisted(parseStoredBlacklist(store.get('app_blacklist')), [song.title, song.artist, song.id, song.sourceId])
}

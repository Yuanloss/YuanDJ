// ---------- B站点歌输入解析 ----------

export interface BiliInput {
  bvid: string
  part?: number
}

/**
 * 从用户输入里提取 BV 号（支持多种写法）：
 *   BV1t54y1t7KB
 *   点歌 BV1t54y1t7KB
 *   点歌BV1t54y1t7KB
 *   https://www.bilibili.com/video/BV1t54y1t7KB/?p=2
 *   BV1t54y1t7KB p2
 */
export function parseBiliInput(text: string | undefined | null): BiliInput | null {
  if (!text) return null

  // 去掉开头的「点歌 / 點歌」
  let t = String(text).trim().replace(/^[点點]歌\s*/, '').trim()
  if (!t) return null

  const m = /(BV[0-9A-Za-z]{10})(?:[^\s]*?(?:\?|&)p=(\d{1,3})|\s*[pP]\s*(\d{1,3}))?/.exec(t)
  if (!m) return null

  const bvid = m[1].replace(/^bv/i, 'BV')
  const partRaw = m[2] || m[3] || ''
  const part = partRaw ? parseInt(partRaw, 10) : undefined
  return { bvid, part: part && part > 0 ? part : undefined }
}

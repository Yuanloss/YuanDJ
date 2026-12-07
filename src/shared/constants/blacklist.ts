// ---------- 禁歌 / 黑名单 ----------

/**
 * 设置里的字符串是 JSON.stringify 存的（例如 `"圣诞"` 带引号），
 * 这里统一解析回真实文本，避免把引号当成规则的一部分。
 */
export function parseStoredBlacklist(raw: string | undefined | null): string {
  if (!raw) return ''
  try {
    const v = JSON.parse(raw)
    return typeof v === 'string' ? v : String(v ?? '')
  } catch {
    return raw
  }
}

/**
 * 判断是否命中禁播名单。
 * 规则（每行一条，忽略空行）：
 *   - 普通文本：歌名 / 歌手 / BV号 / 歌曲ID 包含即命中（不区分大小写）
 *   - 以 id: 开头：按歌曲 ID / BV 号精确匹配
 */
export function isBlacklisted(
  blacklist: string | undefined | null,
  candidates: Array<string | number | undefined | null>
): string | null {
  if (!blacklist) return null
  const rules = String(blacklist)
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (rules.length === 0) return null

  const vals = candidates
    .filter((c) => c !== undefined && c !== null && String(c) !== '')
    .map((c) => String(c).toLowerCase())

  for (const rule of rules) {
    if (rule.toLowerCase().startsWith('id:')) {
      const exact = rule.slice(3).trim().toLowerCase()
      if (exact && vals.some((v) => v === exact)) return rule
    } else {
      const needle = rule.toLowerCase()
      if (vals.some((v) => v.includes(needle))) return rule
    }
  }
  return null
}

/** 统计某用户当前在队列中的点歌数（用于每人上限） */
export function countUserRequests(queue: Array<{ requesterName?: string }>, name: string): number {
  const target = name.trim()
  if (!target) return 0
  return queue.filter((s) => (s.requesterName || '') === target).length
}

// ---------- 圣诞彩蛋关键词 ----------

/** 命中这些词就触发圣诞树彩蛋（点歌名、BV 标题、点歌人输入都算） */
export const XMAS_KEYWORD_RE =
  /圣诞|聖誕|christmas|xmas|merry|noel|クリスマス|silent\s?night|jingle\s?bell|last\s?christmas|santa|圣诞树|雪花/i

export function isXmasText(text?: string | null): boolean {
  if (!text) return false
  return XMAS_KEYWORD_RE.test(text)
}

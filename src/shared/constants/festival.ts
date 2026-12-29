// ---------- 节日彩蛋框架 ----------

export type FestivalScene = 'tree' | 'fireworks' | 'hearts'

export interface FestivalDef {
  id: string
  name: string
  /** 生效月份（1-12），空数组=全年可触发 */
  months: number[]
  /** 固定日期（MM-DD，可选）：设置后优先按日期判断（如生日） */
  defaultDate?: string
  keywords: string[]
  greeting: string
  scene: FestivalScene
  defaultEnabled: boolean
}

export interface FestivalUserConfig {
  enabled?: boolean
  keywords?: string[]
  /** 自定义固定日期 MM-DD（留空=按月份） */
  date?: string
}

/** 内置节日（可在设置里启用/改关键词） */
export const FESTIVALS: FestivalDef[] = [
  {
    id: 'xmas',
    name: '圣诞节',
    months: [12],
    keywords: ['圣诞', '聖誕', 'christmas', 'xmas', 'merry', 'noel', 'クリスマス', 'jingle bells', 'last christmas'],
    greeting: 'Merry Christmas',
    scene: 'tree',
    defaultEnabled: true,
    defaultDate: '12-25'
  },
  {
    id: 'newyear',
    name: '新年',
    months: [1, 12],
    keywords: [
      '新年', '元旦', '跨年', '跨年夜', '年末', '岁末', '春节', '过年', '新春', '贺岁', '拜年',
      '恭喜发财', '新年好', '新年快乐', 'happy new year', 'new year', 'あけおめ'
    ],
    greeting: 'Happy New Year',
    scene: 'fireworks',
    defaultEnabled: true,
    defaultDate: '01-01'
  },
  {
    id: 'halloween',
    name: '万圣节',
    months: [10],
    keywords: ['万圣', '萬聖', 'halloween', 'pumpkin', 'trick or treat', '南瓜灯'],
    greeting: 'Happy Halloween',
    scene: 'fireworks',
    defaultEnabled: true,
    defaultDate: '10-31'
  },
  {
    id: 'birthday',
    name: '生日',
    months: [],
    keywords: ['生日快乐', '生日歌', 'happy birthday', 'birthday', '生日'],
    greeting: 'Happy Birthday',
    scene: 'hearts',
    defaultEnabled: true,
    defaultDate: '07-19'
  }
]

export function getFestival(id: string): FestivalDef | undefined {
  return FESTIVALS.find((f) => f.id === id)
}

/** 解析设置里保存的 JSON 配置（容错） */
export function parseFestivalConfig(raw: string | undefined | null): Record<string, FestivalUserConfig> {
  if (!raw) return {}
  try {
    let text = raw
    // 设置值可能被 JSON.stringify 过一层
    if (text.startsWith('"')) {
      const inner = JSON.parse(text)
      if (typeof inner === 'string') text = inner
    }
    const obj = JSON.parse(text)
    if (!obj || typeof obj !== 'object') return {}
    const out: Record<string, FestivalUserConfig> = {}
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue
      const item = v as Record<string, unknown>
      out[k] = {
        enabled: typeof item.enabled === 'boolean' ? item.enabled : undefined,
        keywords: Array.isArray(item.keywords)
          ? item.keywords.map(String).map((s) => s.trim()).filter(Boolean)
          : undefined,
        date: typeof item.date === 'string' ? item.date.trim() : undefined
      }
    }
    return out
  } catch {
    return {}
  }
}

export function serializeFestivalConfig(cfg: Record<string, FestivalUserConfig>): string {
  return JSON.stringify(cfg)
}

/** 取出某节日的最终配置（结合默认值） */
export function resolveFestival(
  def: FestivalDef,
  cfg: Record<string, FestivalUserConfig>
): { enabled: boolean; keywords: string[]; date: string } {
  const u = cfg[def.id] || {}
  return {
    enabled: u.enabled === undefined ? def.defaultEnabled : u.enabled,
    keywords: u.keywords && u.keywords.length ? u.keywords : def.keywords,
    date: (u.date !== undefined ? u.date : def.defaultDate || '').trim()
  }
}

/** 判断文本命中了哪个节日（考虑启用状态与月份） */
export function matchFestival(
  text: string,
  cfg: Record<string, FestivalUserConfig>,
  monthLimited: boolean,
  now: Date = new Date()
): FestivalDef | null {
  if (!text) return null
  const lower = text.toLowerCase()
  const month = now.getMonth() + 1

  const today = `${String(month).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

  for (const def of FESTIVALS) {
    const resolved = resolveFestival(def, cfg)
    if (!resolved.enabled) continue
    if (resolved.date) {
      // 固定日期（如生日 07-19）：只有当天才触发
      if (resolved.date !== today) continue
    } else if (monthLimited && def.months.length > 0 && !def.months.includes(month)) {
      continue
    }
    if (resolved.keywords.some((k) => k && lower.includes(k.toLowerCase()))) {
      return def
    }
  }
  return null
}

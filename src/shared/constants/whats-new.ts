// ---------- 更新说明（更新后弹窗展示的主要新功能） ----------
// 每个版本一段；弹窗按当前 app 版本匹配，也可在发新版时补充。

export interface WhatsNewItem {
  title: string
  desc?: string
}

export interface WhatsNewEntry {
  version: string
  items: WhatsNewItem[]
}

export const WHATS_NEW: WhatsNewEntry[] = [
  {
    version: '2.3.2',
    items: [
      {
        title: 'QQ 音乐歌词翻译',
        desc: '选择 QQ 音乐作为音源时，歌词的中文翻译现在也能正常显示。'
      }
    ]
  },
  {
    version: '2.3.1',
    items: [
      {
        title: '收藏功能',
        desc: '正在播放的歌曲/视频旁新增 ☆ 收藏按钮，队列里也可收藏；左侧新增「收藏」标签页，可查看、加入队列播放、取消收藏，并支持「循环播放收藏」（不影响点歌，点歌会插到下一首）。'
      }
    ]
  },
  {
    version: '2.2.0',
    items: [
      {
        title: 'QQ 音乐支持',
        desc: '设置或登录页内嵌窗口登录 QQ 音乐；支持搜索点歌、播放、歌词、空闲歌单；「我喜欢」歌单在歌单ID 填 201。'
      },
      {
        title: '点歌音源可选',
        desc: '默认自动：网易云会员优先，否则自动用 QQ 音乐；也可在 设置 → 点歌设置 里手动指定。'
      },
      {
        title: '画中画',
        desc: '点播放区右上角的画中画按钮，主窗口原地缩小成可缩放小窗（OBS 窗口采集同一个窗口仍有效）；右上角半透明图标返回原页面。'
      },
      {
        title: 'OBS「当前播放」页面',
        desc: '浏览器源填 http://localhost:4680/nowplaying —— 一个链接同时显示视频或同步歌词，默认静音（设置 → OBS捕获 可开启声音）。'
      },
      {
        title: '性能提升',
        desc: '硬件视频解码默认开启；彩蛋动画降低粒子数并改在主进程画布绘制，CPU 占用明显降低。'
      }
    ]
  }
]

export function getWhatsNew(version: string): { version: string; items: WhatsNewItem[] } {
  const hit = WHATS_NEW.find((e) => e.version === version)
  if (hit) return hit
  // 没匹配到就返回最新一条（方便新版本直接沿用）
  return WHATS_NEW[WHATS_NEW.length - 1] || { version, items: [] }
}

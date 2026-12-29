// ---------- 「当前播放」OBS 页面：视频播放 / 歌词，同一个链接 ----------

export function getNowPlayingPage(port: number): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>YuanDJ 当前播放</title>
<style>
  html, body { margin: 0; height: 100%; background: transparent; overflow: hidden; font-family: 'Microsoft YaHei', 'Segoe UI', sans-serif; }
  #stage { position: relative; width: 100vw; height: 100vh; display: flex; align-items: center; justify-content: center; }
  #vid { width: 100%; height: 100%; object-fit: contain; background: #000; display: none; }
  #lyrics { display: none; text-align: center; padding: 24px; width: 92%; box-sizing: border-box; }
  #cur { font-size: 44px; font-weight: bold; color: #fff; text-shadow: 0 2px 12px rgba(0,0,0,.85); line-height: 1.3; }
  #trans { font-size: 26px; color: rgba(255,255,255,.78); margin-top: 8px; line-height: 1.3; }
  #next { font-size: 26px; color: rgba(255,255,255,.42); margin-top: 22px; line-height: 1.3; }
  #meta { position: absolute; left: 16px; bottom: 10px; color: rgba(255,255,255,.55); font-size: 14px; text-shadow: 0 1px 4px #000; pointer-events: none; }
  #meta b { color: rgba(255,255,255,.82); }
  #empty { display: none; font-size: 28px; color: rgba(255,255,255,.4); }
  /* ---- 画中画小窗模式 (?mini=1) ---- */
  #minibar { display: none; position: fixed; left: 0; right: 0; top: 0; height: 24px; z-index: 30; align-items: center; gap: 2px;
    background: rgba(18,18,18,.8); color: #ddd; font-size: 11px; padding: 0 4px 0 8px; -webkit-app-region: drag; user-select: none;
    opacity: 0; transition: opacity .15s; }
  body.mini:hover #minibar { opacity: 1; }
  #minibar .sp { flex: 1; }
  #minibar button { -webkit-app-region: no-drag; border: 0; background: transparent; color: #ddd; cursor: pointer; font-size: 13px; padding: 2px 7px; border-radius: 3px; }
  #minibar button:hover { background: rgba(255,255,255,.18); }
  #minibar #miniclose:hover { background: #c0392b; color: #fff; }
  body.mini #meta { display: none; }
  body.mini #lyrics { padding: 26px 10px 8px; }
  body.mini #cur { font-size: clamp(13px, 6.6vw, 40px); }
  body.mini #trans { font-size: clamp(10px, 3.8vw, 22px); }
  body.mini #next { font-size: clamp(10px, 3.4vw, 20px); margin-top: 10px; }
  body.mini #empty { font-size: clamp(12px, 5vw, 24px); }
</style>
</head>
<body>
<div id="minibar">
  <span>YuanDJ 画中画</span>
  <span class="sp"></span>
  <button id="miniprev" title="上一首">⏮</button>
  <button id="minitoggle" title="播放/暂停">⏯</button>
  <button id="mininext" title="下一首">⏭</button>
  <button id="miniclose" title="关闭">✕</button>
</div>
<div id="stage">
  <video id="vid" playsinline></video>
  <div id="lyrics">
    <div id="cur"></div>
    <div id="trans"></div>
    <div id="next"></div>
  </div>
  <div id="empty">等待播放…</div>
</div>
<div id="meta"></div>
<script>
var PORT = ${port}
var VID = document.getElementById('vid')
var LYR = document.getElementById('lyrics')
var CUR = document.getElementById('cur')
var TRANS = document.getElementById('trans')
var NEXT = document.getElementById('next')
var META = document.getElementById('meta')
var EMPTY = document.getElementById('empty')
var curSrc = ''
var lastSig = ''
var IS_MINI = /[?&]mini=1/.test(location.search)

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function apply(s) {
  if (!s) return
  var hasSong = !!(s.title || s.songId)
  META.innerHTML = hasSong ? ('<b>' + esc(s.title || '') + '</b>' + (s.artist ? ' · ' + esc(s.artist) : '') + (s.requester ? '  ·  点歌：' + esc(s.requester) : '')) : ''

  var isVideo = s.playerType === 'video' && !!s.playUrl
  if (!hasSong) {
    LYR.style.display = 'none'; VID.style.display = 'none'; EMPTY.style.display = 'block'
    return
  }
  EMPTY.style.display = 'none'
  window.__npPlaying = !!s.playing
  VID.muted = IS_MINI ? true : !s.sound
  if (isVideo) {
    LYR.style.display = 'none'; VID.style.display = 'block'
    var src = '/nowplaying/media?sid=' + encodeURIComponent(s.songId || '') + '&ts=' + Date.now()
    // 同一首歌不重复刷新播放器（只有换歌或 URL 变化才重设 src）
    var sig = (s.songId || '') + '|' + (s.playUrl || '')
    if (sig !== lastSig) { lastSig = sig; curSrc = src; VID.src = src; VID.load() }
    if (s.duration > 0 && VID.duration && Math.abs(VID.currentTime - s.currentTime) > 1.2) {
      try { VID.currentTime = s.currentTime } catch (e) {}
    }
    if (s.playing && VID.paused) { var p = VID.play(); if (p && p.catch) p.catch(function () {}) }
    if (!s.playing && !VID.paused) VID.pause()
    return
  }
  // 音频 / 歌词
  VID.style.display = 'none'; LYR.style.display = 'block'
  var lines = s.lyrics || []
  if (!lines.length) { CUR.textContent = s.title || ''; TRANS.textContent = ''; NEXT.textContent = ''; return }
  var idx = -1
  for (var i = 0; i < lines.length; i++) {
    if (lines[i].time <= s.currentTime + 0.2) idx = i
    else break
  }
  if (idx < 0) idx = 0
  var line = lines[idx]
  CUR.textContent = line.text || ''
  TRANS.textContent = line.translation || ''
  NEXT.textContent = lines[idx + 1] ? lines[idx + 1].text : ''
}
</script>
<script>
(function () {
  var ws = new WebSocket('ws://127.0.0.1:' + PORT)
  ws.onopen = function () { ws.send(JSON.stringify({ type: 'request-state', page: 'nowplaying' })) }
  ws.onmessage = function (ev) {
    try {
      var m = JSON.parse(ev.data)
      if (m && m.type === 'nowplaying') apply(m)
    } catch (e) {}
  }
})()
</script>
<script>
(function () {
  if (!IS_MINI) return
  document.body.classList.add('mini')
  document.getElementById('minibar').style.display = 'flex'
  var api = window.electronAPI || {}
  document.getElementById('miniprev').onclick = function () { if (api.playerPrev) api.playerPrev() }
  document.getElementById('mininext').onclick = function () { if (api.playerNext) api.playerNext() }
  document.getElementById('minitoggle').onclick = function () {
    if (!api.playerPause || !api.playerResume) return
    if (window.__npPlaying) api.playerPause(); else api.playerResume()
  }
  document.getElementById('miniclose').onclick = function () { window.close() }
})()
</script>
</body>
</html>`
}

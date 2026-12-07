// ---------- 圣诞树彩蛋页面（粒子树 + 飘雪 + 星星） ----------
// 既作为 OBS 浏览器源（/xmas），也作为软件内浮层（iframe /xmas?once=1）

export function getXmasPage(port: number): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Merry Christmas</title>
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: transparent; }
  canvas { display: block; width: 100%; height: 100%; opacity: 0; transition: opacity 0.8s ease; }
  canvas.on { opacity: 1; }
</style>
</head>
<body>
<canvas id="c"></canvas>
<script>
(function () {
  var PORT = ${port}
  var canvas = document.getElementById('c')
  var ctx = canvas.getContext('2d')
  var W = 0, H = 0, DPR = 1
  var particles = [], snow = [], star = null
  var raf = null, startTs = 0, durMs = 0, looping = false, running = false, rot = 0

  var params = new URLSearchParams(location.search)
  var once = params.get('once') === '1'
  var always = params.get('always') === '1'
  var presetDur = parseInt(params.get('dur') || '0', 10)

  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1)
    W = canvas.clientWidth || window.innerWidth
    H = canvas.clientHeight || window.innerHeight
    canvas.width = Math.max(1, Math.round(W * DPR))
    canvas.height = Math.max(1, Math.round(H * DPR))
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0)
    build()
  }

  function hsl(h, s, l) {
    h = ((h % 360) + 360) % 360
    s /= 100; l /= 100
    var c = (1 - Math.abs(2 * l - 1)) * s
    var x = c * (1 - Math.abs(((h / 60) % 2) - 1))
    var m = l - c / 2
    var r, g, b
    if (h < 60) { r = c; g = x; b = 0 }
    else if (h < 120) { r = x; g = c; b = 0 }
    else if (h < 180) { r = 0; g = c; b = x }
    else if (h < 240) { r = 0; g = x; b = c }
    else if (h < 300) { r = x; g = 0; b = c }
    else { r = c; g = 0; b = x }
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)]
  }

  function build() {
    particles = []
    var cx = W / 2
    var treeH = Math.min(H * 0.62, W * 0.92)
    var baseY = H * 0.97
    var topY = baseY - treeH
    var maxR = treeH * 0.34
    var N = Math.min(2400, Math.max(900, Math.round(treeH * 2.4)))

    function rAt(t) { return maxR * Math.pow(t, 0.92) }

    // 实心圆锥 + 表面灯串
    for (var i = 0; i < N; i++) {
      var t = i / (N - 1)
      var y = topY + t * treeH
      var rMax = rAt(t)
      var ang = Math.random() * Math.PI * 2
      var gold = Math.random() < 0.10
      var surface = Math.random() < 0.22
      var r = surface ? rMax * (0.94 + Math.random() * 0.06) : rMax * Math.sqrt(Math.random())
      var col = gold ? [255, 226, 150] : hsl(146 + Math.random() * 48, 80, 52 + Math.random() * 16)
      particles.push({
        y: y, ang: ang, r: r, col: col,
        ph: Math.random() * Math.PI * 2,
        sp: 0.7 + Math.random() * 1.9,
        size: (gold ? 2.1 : 1.15) + Math.random() * 1.4
      })
    }

    // 金色螺旋灯串（绕树 4 圈）
    var G = 160
    for (var k = 0; k < G; k++) {
      var gt = 0.06 + (k / G) * 0.92
      particles.push({
        y: topY + gt * treeH,
        ang: gt * Math.PI * 2 * 4,
        r: rAt(gt) * 1.01,
        col: [255, 214, 120],
        ph: k * 0.35,
        sp: 1.6 + Math.random(),
        size: 2.4 + Math.random() * 1.2
      })
    }

    snow = []
    var SN = Math.max(60, Math.round(W / 14))
    for (var j = 0; j < SN; j++) {
      snow.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 0.8 + Math.random() * 2.0,
        vx: (Math.random() - 0.5) * 0.25,
        vy: 0.25 + Math.random() * 0.7,
        ph: Math.random() * Math.PI * 2
      })
    }

    star = { x: cx, y: topY - treeH * 0.05, r: treeH * 0.035, maxR: maxR }
  }

  function frame(now) {
    if (!running) return
    var elapsed = now - startTs
    var fadeIn = Math.min(1, elapsed / 900)
    var fadeOut = 1
    if (!looping && durMs > 0) {
      var left = durMs - elapsed
      if (left < 1500) fadeOut = Math.max(0, left / 1500)
      if (left <= 0) { stop(); return }
    }
    var alpha = fadeIn * fadeOut

    // 全黑背景（播放期间遮住原有画面，播完淡出恢复）
    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = 'rgba(0,0,0,' + alpha.toFixed(3) + ')'
    ctx.fillRect(0, 0, W, H)
    rot += 0.007

    var cx = W / 2
    var maxR = star.maxR

    // 开场艺术字：Merry Christmas
    var textAlpha = 0
    if (elapsed > 350 && elapsed < 5600) {
      if (elapsed < 1300) textAlpha = (elapsed - 350) / 950
      else if (elapsed < 4200) textAlpha = 1
      else textAlpha = Math.max(0, 1 - (elapsed - 4200) / 1400)
    }
    if (textAlpha > 0) {
      var fs = Math.max(20, Math.round(H * 0.115))
      ctx.save()
      ctx.globalAlpha = textAlpha
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '700 ' + fs + "px 'Script MT Bold','Lucida Calligraphy','Gabriola','Segoe Script',cursive"
      var tg = ctx.createLinearGradient(0, H * 0.10 - fs, 0, H * 0.10 + fs)
      tg.addColorStop(0, '#FFF8DC')
      tg.addColorStop(0.42, '#FFD97A')
      tg.addColorStop(1, '#F0A83C')
      ctx.shadowColor = 'rgba(255,205,110,' + (0.75 * textAlpha).toFixed(3) + ')'
      ctx.shadowBlur = Math.round(fs * 0.55)
      ctx.fillStyle = tg
      ctx.fillText('Merry Christmas', W / 2, H * 0.15)
      ctx.restore()
    }

    // 星星光晕
    var pulse = 0.72 + 0.28 * Math.sin(now * 0.004)
    var g = ctx.createRadialGradient(star.x, star.y, 0, star.x, star.y, star.r * 9 * pulse)
    g.addColorStop(0, 'rgba(255,245,200,' + (0.9 * alpha) + ')')
    g.addColorStop(0.32, 'rgba(255,220,120,' + (0.32 * alpha) + ')')
    g.addColorStop(1, 'rgba(255,200,80,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(star.x, star.y, star.r * 9 * pulse, 0, Math.PI * 2)
    ctx.fill()

    // 树体：绕竖轴旋转的圆锥粒子
    ctx.globalCompositeOperation = 'lighter'
    var cosR = Math.cos(rot), sinR = Math.sin(rot)
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i]
      var px = Math.cos(p.ang) * p.r
      var pz = Math.sin(p.ang) * p.r
      var rx = px * cosR - pz * sinR
      var rz = px * sinR + pz * cosR
      var x = cx + rx
      var depth = (rz / (maxR * 1.1) + 1) / 2
      var twinkle = 0.35 + 0.65 * Math.abs(Math.sin(now * 0.0021 * p.sp + p.ph))
      var pa = alpha * twinkle * (0.28 + 0.72 * depth)
      var sz = p.size * (0.72 + 0.55 * depth)

      ctx.fillStyle = 'rgba(' + p.col[0] + ',' + p.col[1] + ',' + p.col[2] + ',' + pa.toFixed(3) + ')'
      ctx.beginPath()
      ctx.arc(x, p.y, sz, 0, Math.PI * 2)
      ctx.fill()
    }

    // 雪花
    for (var k = 0; k < snow.length; k++) {
      var sNow = snow[k]
      sNow.x += sNow.vx + Math.sin(now * 0.0008 + sNow.ph) * 0.35
      sNow.y += sNow.vy
      if (sNow.y > H + 4) { sNow.y = -4; sNow.x = Math.random() * W }
      if (sNow.x < -4) sNow.x = W + 4
      if (sNow.x > W + 4) sNow.x = -4
      ctx.fillStyle = 'rgba(235,248,255,' + (alpha * 0.5).toFixed(3) + ')'
      ctx.beginPath()
      ctx.arc(sNow.x, sNow.y, sNow.r, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalCompositeOperation = 'source-over'

    raf = requestAnimationFrame(frame)
  }

  function play(durationSec) {
    if (!particles.length) resize()
    if (raf) cancelAnimationFrame(raf)
    running = true
    startTs = performance.now()
    looping = always
    durMs = looping ? 0 : (durationSec > 0 ? durationSec * 1000 : 29000)
    canvas.classList.add('on')
    raf = requestAnimationFrame(frame)
  }

  function stop() {
    running = false
    if (raf) cancelAnimationFrame(raf)
    raf = null
    canvas.classList.remove('on')
    ctx.clearRect(0, 0, W, H)
  }

  window.addEventListener('resize', function () { if (running) resize() })

  // 软件内浮层：?once=1 直接播放
  if (once || always) {
    resize()
    play(presetDur || (always ? 0 : 29))
  } else {
    resize()
  }

  // OBS 浏览器源：等主程序广播 xmas:show
  try {
    var ws = new WebSocket('ws://127.0.0.1:' + PORT)
    ws.onmessage = function (ev) {
      try {
        var msg = JSON.parse(ev.data)
        if (msg && msg.type === 'xmas:show') play(msg.duration || 30)
      } catch (e) {}
    }
  } catch (e) {}

  // 供 iframe 外部停止
  window.stopXmas = stop
})()
</script>
</body>
</html>`
}

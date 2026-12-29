// ---------- 节日彩蛋页面（树 / 烟花 / 爱心 三种场景 + 合成配乐） ----------

export function getXmasPage(port: number): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Festival Egg</title>
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: transparent; }
  canvas { display: block; width: 100%; height: 100%; opacity: 0; transition: opacity 0.8s ease; }
  canvas.on { opacity: 1; }
  #badge { position: absolute; left: 50%; bottom: 2%; transform: translateX(-50%); font: 600 12px/1.4 'Segoe UI', sans-serif;
    color: rgba(255,255,255,0.55); letter-spacing: 2px; opacity: 0; transition: opacity 0.6s; pointer-events: none; }
  #badge.on { opacity: 1; }
</style>
</head>
<body>
<canvas id="c"></canvas>
<div id="badge">YUANDJ · FESTIVAL EGG</div>
<script>
(function () {
  var PORT = ${port}
  var canvas = document.getElementById('c')
  var ctx = canvas.getContext('2d')
  var badge = document.getElementById('badge')
  var W = 0, H = 0, DPR = 1
  var particles = [], snow = [], star = null, rockets = [], hearts = []
  var raf = null, startTs = 0, durMs = 0, looping = false, running = false, rot = 0, lastDraw = 0

  var params = new URLSearchParams(location.search)
  var once = params.get('once') === '1'
  var always = params.get('always') === '1'
  var presetDur = parseInt(params.get('dur') || '0', 10)
  var SCENE = params.get('scene') || 'tree'
  var GREETING = params.get('greeting') || 'Merry Christmas'

  /* ---------------- 配乐（Web Audio 合成，无需音频文件） ---------------- */
  var AC = null, tuneNodes = []

  function noteFreq(n) { return 440 * Math.pow(2, (n - 69) / 12) }

  // 简单旋律：[midi 音高, 起始拍, 时值(拍)]
  var TUNES = {
    tree: [
      [76, 0, 1], [76, 1, 1], [76, 2, 1], [76, 3, 1], [76, 4, 1], [76, 5, 1],
      [76, 6, 1], [71, 7, 1], [74, 8, 1], [72, 9, 2], [71, 11, 1], [74, 12, 1],
      [76, 13, 1], [79, 14, 2]
    ],
    fireworks: [
      [72, 0, 1], [72, 1, 1], [72, 2, 1], [77, 3, 2], [79, 5, 2],
      [77, 7, 1], [76, 8, 1], [74, 9, 1], [72, 10, 2], [67, 12, 2], [72, 14, 2]
    ],
    hearts: [
      [79, 0, 0.75], [79, 0.75, 0.25], [81, 1, 1], [79, 2, 1], [84, 3, 1], [83, 4, 2],
      [79, 6, 0.75], [79, 6.75, 0.25], [81, 7, 1], [79, 8, 1], [86, 9, 1], [84, 10, 2]
    ]
  }

  function stopTune() {
    for (var i = 0; i < tuneNodes.length; i++) {
      try { tuneNodes[i].stop() } catch (e) {}
    }
    tuneNodes = []
  }

  function playTune(scene) {
    try {
      var seq = TUNES[scene] || TUNES.tree
      AC = AC || new (window.AudioContext || window.webkitAudioContext)()
      if (AC.state === 'suspended') AC.resume()
      stopTune()
      var beat = 0.28
      var t0 = AC.currentTime + 0.15
      for (var i = 0; i < seq.length; i++) {
        var n = seq[i]
        var osc = AC.createOscillator()
        var gain = AC.createGain()
        osc.type = scene === 'tree' ? 'triangle' : (scene === 'hearts' ? 'sine' : 'square')
        osc.frequency.value = noteFreq(n[0])
        var start = t0 + n[1] * beat
        var end = start + n[2] * beat
        gain.gain.setValueAtTime(0.0001, start)
        gain.gain.exponentialRampToValueAtTime(0.16, start + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, end)
        osc.connect(gain); gain.connect(AC.destination)
        osc.start(start); osc.stop(end + 0.05)
        tuneNodes.push(osc)
      }
    } catch (e) { /* 无声音环境忽略 */ }
  }

  /* ---------------- 基础工具 ---------------- */
  function hsl(h, s, l) {
    h = ((h % 360) + 360) % 360; s /= 100; l /= 100
    var c = (1 - Math.abs(2 * l - 1)) * s
    var x = c * (1 - Math.abs(((h / 60) % 2) - 1))
    var m = l - c / 2, r, g, b
    if (h < 60) { r = c; g = x; b = 0 } else if (h < 120) { r = x; g = c; b = 0 }
    else if (h < 180) { r = 0; g = c; b = x } else if (h < 240) { r = 0; g = x; b = c }
    else if (h < 300) { r = x; g = 0; b = c } else { r = c; g = 0; b = x }
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)]
  }

  function resize() {
    DPR = Math.min(1.25, window.devicePixelRatio || 1)
    W = canvas.clientWidth || window.innerWidth
    H = canvas.clientHeight || window.innerHeight
    canvas.width = Math.max(1, Math.round(W * DPR))
    canvas.height = Math.max(1, Math.round(H * DPR))
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0)
    build()
  }

  /* ---------------- 场景 1：圣诞树 ---------------- */
  function buildTree() {
    particles = []
    var cx = W / 2
    var treeH = Math.min(H * 0.62, W * 0.92)
    var baseY = H * 0.97
    var topY = baseY - treeH
    var maxR = treeH * 0.34
    var N = Math.min(1100, Math.max(420, Math.round(treeH * 1.2)))
    function rAt(t) { return maxR * Math.pow(t, 0.92) }
    for (var i = 0; i < N; i++) {
      var t = i / (N - 1)
      var rMax = rAt(t)
      var ang = Math.random() * Math.PI * 2
      var gold = Math.random() < 0.10
      var surface = Math.random() < 0.22
      var r = surface ? rMax * (0.94 + Math.random() * 0.06) : rMax * Math.sqrt(Math.random())
      particles.push({
        y: topY + t * treeH, ang: ang, r: r,
        col: gold ? [255, 226, 150] : hsl(146 + Math.random() * 48, 80, 52 + Math.random() * 16),
        ph: Math.random() * Math.PI * 2, sp: 0.7 + Math.random() * 1.9,
        size: (gold ? 2.1 : 1.15) + Math.random() * 1.4
      })
    }
    var G = 70
    for (var k = 0; k < G; k++) {
      var gt = 0.06 + (k / G) * 0.92
      particles.push({
        y: topY + gt * treeH, ang: gt * Math.PI * 2 * 4, r: rAt(gt) * 1.01,
        col: [255, 214, 120], ph: k * 0.35, sp: 1.6 + Math.random(), size: 2.4 + Math.random() * 1.2
      })
    }
    star = { x: cx, y: topY - treeH * 0.05, r: treeH * 0.035, maxR: maxR }
    buildSnow()
  }

  /* ---------------- 场景 2：烟花 ---------------- */
  var fxState = { nextAt: 0 }

  function buildFireworks() {
    rockets = []
    particles = []
    fxState.nextAt = 0
    buildSnow()
  }

  function addBurst(hue) {
    var cx = W * (0.18 + Math.random() * 0.64)
    var cy = H * (0.16 + Math.random() * 0.38)
    var count = 70 + Math.floor(Math.random() * 30)
    var baseHue = hue === undefined ? Math.random() * 360 : hue
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2
      var speed = 90 + Math.random() * 280
      particles.push({
        x: cx, y: cy,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life: 1,
        decay: 0.55 + Math.random() * 0.7,
        col: hsl(baseHue + Math.random() * 50 - 25, 92, 60 + Math.random() * 20),
        size: 1.6 + Math.random() * 2.4
      })
    }
  }

  /* ---------------- 场景 3：爱心 ---------------- */
  function buildHearts() {
    hearts = []
    for (var i = 0; i < 30; i++) {
      hearts.push({
        x: Math.random() * W,
        y: H + Math.random() * H,
        size: 8 + Math.random() * 22,
        vy: -(25 + Math.random() * 55),
        sway: 10 + Math.random() * 30,
        ph: Math.random() * Math.PI * 2,
        col: hsl(330 + Math.random() * 30, 85, 62 + Math.random() * 12)
      })
    }
    buildSnow()
  }

  /* ---------------- 通用：雪 ---------------- */
  function buildSnow() {
    snow = []
    var SN = Math.max(50, Math.round(W / 16))
    for (var j = 0; j < SN; j++) {
      snow.push({
        x: Math.random() * W, y: Math.random() * H,
        r: 0.8 + Math.random() * 2.0,
        vx: (Math.random() - 0.5) * 0.25, vy: 0.25 + Math.random() * 0.7,
        ph: Math.random() * Math.PI * 2
      })
    }
  }

  function build() {
    if (SCENE === 'fireworks') { buildFireworks(); return }
    if (SCENE === 'hearts') { buildHearts(); return }
    buildTree()
  }

  /* ---------------- 渲染 ---------------- */
  function drawGreeting(alpha, elapsed) {
    var textAlpha = 0
    if (elapsed > 350 && elapsed < 5600) {
      if (elapsed < 1300) textAlpha = (elapsed - 350) / 950
      else if (elapsed < 4200) textAlpha = 1
      else textAlpha = Math.max(0, 1 - (elapsed - 4200) / 1400)
    }
    if (textAlpha <= 0) return
    var fs = Math.max(20, Math.round(H * 0.115))
    ctx.save()
    ctx.globalAlpha = textAlpha * alpha
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '700 ' + fs + "px 'Script MT Bold','Lucida Calligraphy','Gabriola','Segoe Script',cursive"
    var tg = ctx.createLinearGradient(0, H * 0.10 - fs, 0, H * 0.10 + fs)
    tg.addColorStop(0, '#FFF8DC'); tg.addColorStop(0.42, '#FFD97A'); tg.addColorStop(1, '#F0A83C')
    ctx.shadowColor = 'rgba(255,205,110,' + (0.75 * textAlpha).toFixed(3) + ')'
    ctx.shadowBlur = Math.round(fs * 0.55)
    ctx.fillStyle = tg
    ctx.fillText(GREETING, W / 2, H * 0.15)
    ctx.restore()
  }

  function drawSnow(now, alpha) {
    for (var k = 0; k < snow.length; k++) {
      var s = snow[k]
      s.x += s.vx + Math.sin(now * 0.0008 + s.ph) * 0.35
      s.y += s.vy
      if (s.y > H + 4) { s.y = -4; s.x = Math.random() * W }
      if (s.x < -4) s.x = W + 4
      if (s.x > W + 4) s.x = -4
      ctx.fillStyle = 'rgba(235,248,255,' + (alpha * 0.5).toFixed(3) + ')'
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill()
    }
  }

  function drawTreeScene(now, alpha) {
    var cx = W / 2
    var maxR = star ? star.maxR : 100
    var pulse = 0.72 + 0.28 * Math.sin(now * 0.004)
    var g = ctx.createRadialGradient(star.x, star.y, 0, star.x, star.y, star.r * 9 * pulse)
    g.addColorStop(0, 'rgba(255,245,200,' + (0.9 * alpha) + ')')
    g.addColorStop(0.32, 'rgba(255,220,120,' + (0.32 * alpha) + ')')
    g.addColorStop(1, 'rgba(255,200,80,0)')
    ctx.fillStyle = g
    ctx.beginPath(); ctx.arc(star.x, star.y, star.r * 9 * pulse, 0, Math.PI * 2); ctx.fill()

    ctx.globalCompositeOperation = 'lighter'
    var cosR = Math.cos(rot), sinR = Math.sin(rot)
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i]
      var px = Math.cos(p.ang) * p.r
      var pz = Math.sin(p.ang) * p.r
      var rx = px * cosR - pz * sinR
      var rz = px * sinR + pz * cosR
      var depth = (rz / (maxR * 1.1) + 1) / 2
      var twinkle = 0.35 + 0.65 * Math.abs(Math.sin(now * 0.0021 * p.sp + p.ph))
      var pa = alpha * twinkle * (0.28 + 0.72 * depth)
      var sz = p.size * (0.72 + 0.55 * depth)
      ctx.fillStyle = 'rgba(' + p.col[0] + ',' + p.col[1] + ',' + p.col[2] + ',' + pa.toFixed(3) + ')'
      ctx.beginPath(); ctx.arc(cx + rx, p.y, sz, 0, Math.PI * 2); ctx.fill()
    }
    ctx.globalCompositeOperation = 'source-over'
  }

  function drawFireworksScene(now, alpha) {
    if (now >= fxState.nextAt) {
      addBurst()
      if (Math.random() < 0.5) addBurst()
      fxState.nextAt = now + 450 + Math.random() * 500
    }
    ctx.globalCompositeOperation = 'lighter'
    for (var j = particles.length - 1; j >= 0; j--) {
      var p = particles[j]
      p.x += p.vx * 0.016
      p.y += p.vy * 0.016
      p.vy += 110 * 0.016
      p.vx *= 0.985
      p.vy *= 0.985
      p.life -= p.decay * 0.016
      if (p.life <= 0) { particles.splice(j, 1); continue }
      var rr = p.size * (0.45 + p.life * 0.85)
      ctx.fillStyle = 'rgba(' + p.col[0] + ',' + p.col[1] + ',' + p.col[2] + ',' + (alpha * Math.min(1, p.life)).toFixed(3) + ')'
      ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, Math.PI * 2); ctx.fill()
    }
    ctx.globalCompositeOperation = 'source-over'
  }

  function heartPath(cx, cy, size) {
    ctx.beginPath()
    ctx.moveTo(cx, cy + size * 0.3)
    ctx.bezierCurveTo(cx - size, cy - size * 0.3, cx - size * 0.5, cy - size, cx, cy - size * 0.45)
    ctx.bezierCurveTo(cx + size * 0.5, cy - size, cx + size, cy - size * 0.3, cx, cy + size * 0.3)
    ctx.closePath()
  }

  function drawHeartsScene(now, alpha) {
    ctx.globalCompositeOperation = 'lighter'
    for (var i = 0; i < hearts.length; i++) {
      var h = hearts[i]
      h.y += h.vy * 0.016
      var x = h.x + Math.sin(now * 0.0012 + h.ph) * h.sway
      if (h.y < -40) { h.y = H + 30; h.x = Math.random() * W }
      var pulse = 0.85 + 0.15 * Math.sin(now * 0.003 + h.ph)
      ctx.save()
      ctx.translate(x, h.y)
      ctx.rotate(Math.sin(now * 0.0009 + h.ph) * 0.15)
      ctx.fillStyle = 'rgba(' + h.col[0] + ',' + h.col[1] + ',' + h.col[2] + ',' + (0.85 * alpha).toFixed(3) + ')'
      heartPath(0, 0, h.size * pulse)
      ctx.fill()
      ctx.restore()
    }
    ctx.globalCompositeOperation = 'source-over'
  }

  function frame(now) {
    if (!running) return
    // 限到约 30fps，降低 CPU 占用
    if (now - lastDraw < 30) { raf = requestAnimationFrame(frame); return }
    lastDraw = now
    var elapsed = now - startTs
    var fadeIn = Math.min(1, elapsed / 900)
    var fadeOut = 1
    if (!looping && durMs > 0) {
      var left = durMs - elapsed
      if (left < 1500) fadeOut = Math.max(0, left / 1500)
      if (left <= 0) { stop(); return }
    }
    var alpha = fadeIn * fadeOut

    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = 'rgba(0,0,0,' + alpha.toFixed(3) + ')'
    ctx.fillRect(0, 0, W, H)
    rot += 0.007

    drawGreeting(alpha, elapsed)

    if (SCENE === 'fireworks') {
      drawFireworksScene(now, alpha, elapsed)
    } else if (SCENE === 'hearts') {
      drawHeartsScene(now, alpha)
    } else {
      drawTreeScene(now, alpha)
    }
    drawSnow(now, alpha)

    raf = requestAnimationFrame(frame)
  }

  function play(durationSec) {
    if (!W) resize()
    else if (SCENE === 'fireworks') { buildFireworks(); addBurst(); addBurst() } else if (SCENE === 'hearts') { buildHearts() }
    if (raf) cancelAnimationFrame(raf)
    running = true
    startTs = performance.now()
    looping = always
    durMs = looping ? 0 : (durationSec > 0 ? durationSec * 1000 : 29000)
    canvas.classList.add('on')
    badge.classList.add('on')
    if (!looping) playTune(SCENE)
    raf = requestAnimationFrame(frame)
  }

  function stop() {
    running = false
    if (raf) cancelAnimationFrame(raf)
    raf = null
    stopTune()
    canvas.classList.remove('on')
    badge.classList.remove('on')
    ctx.clearRect(0, 0, W, H)
  }

  window.addEventListener('resize', function () { resize() })

  if (once || always) {
    resize()
    play(presetDur || (always ? 0 : 29))
  } else {
    resize()
  }

  try {
    var ws = new WebSocket('ws://127.0.0.1:' + PORT)
    ws.onmessage = function (ev) {
      try {
        var msg = JSON.parse(ev.data)
        if (msg && msg.type === 'xmas:show') {
          if (msg.greeting) GREETING = String(msg.greeting)
          if (msg.scene) SCENE = String(msg.scene)
          play(msg.duration || 30)
        }
      } catch (e) {}
    }
  } catch (e) {}

  window.stopXmas = stop
})()
</script>
</body>
</html>`
}

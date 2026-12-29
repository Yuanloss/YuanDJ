<script setup lang="ts">
/**
 * 节日彩蛋画布（主渲染进程内直接绘制，替代原来的 iframe，省掉一个渲染进程）
 * 三种场景：tree / fireworks / hearts，带 Web Audio 合成配乐
 */
import { ref, onMounted, onBeforeUnmount } from 'vue'

const props = defineProps<{ scene: string; greeting: string; duration: number }>()
const emit = defineEmits<{ (e: 'done'): void }>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
let ctx: CanvasRenderingContext2D | null = null
let W = 0, H = 0, DPR = 1
let raf = 0, startTs = 0, durMs = 30000, lastDraw = 0, rot = 0, running = false
let AC: AudioContext | null = null
let tuneNodes: OscillatorNode[] = []

interface P { x?: number; y?: number; ang?: number; r?: number; col: number[]; ph: number; sp: number; size: number; vx?: number; vy?: number; life?: number; decay?: number }
let particles: P[] = []
let snow: { x: number; y: number; r: number; vx: number; vy: number; ph: number }[] = []
let star: { x: number; y: number; r: number; maxR: number } | null = null
let hearts: { x: number; y: number; size: number; vy: number; sway: number; ph: number; col: number[] }[] = []
let nextBurst = 0

function hsl(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  let r = 0, g = 0, b = 0
  if (h < 60) { r = c; g = x } else if (h < 120) { r = x; g = c }
  else if (h < 180) { g = c; b = x } else if (h < 240) { g = x; b = c }
  else if (h < 300) { r = x; b = c } else { r = c; b = x }
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)]
}

function buildSnow() {
  snow = []
  const n = Math.max(40, Math.round(W / 20))
  for (let j = 0; j < n; j++) {
    snow.push({ x: Math.random() * W, y: Math.random() * H, r: 0.8 + Math.random() * 1.8, vx: (Math.random() - 0.5) * 0.25, vy: 0.25 + Math.random() * 0.6, ph: Math.random() * Math.PI * 2 })
  }
}

function build() {
  particles = []; hearts = []; star = null; nextBurst = 0
  if (props.scene === 'fireworks') { buildSnow(); return }
  if (props.scene === 'hearts') {
    for (let i = 0; i < 30; i++) {
      hearts.push({ x: Math.random() * W, y: H + Math.random() * H, size: 8 + Math.random() * 20, vy: -(22 + Math.random() * 50), sway: 10 + Math.random() * 26, ph: Math.random() * Math.PI * 2, col: hsl(330 + Math.random() * 30, 85, 62 + Math.random() * 12) })
    }
    buildSnow(); return
  }
  // tree
  const cx = W / 2
  const treeH = Math.min(H * 0.62, W * 0.92)
  const baseY = H * 0.97
  const topY = baseY - treeH
  const maxR = treeH * 0.34
  const N = Math.min(1100, Math.max(420, Math.round(treeH * 1.2)))
  const rAt = (t: number) => maxR * Math.pow(t, 0.92)
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1)
    const rMax = rAt(t)
    const gold = Math.random() < 0.10
    const surface = Math.random() < 0.22
    const r = surface ? rMax * (0.94 + Math.random() * 0.06) : rMax * Math.sqrt(Math.random())
    particles.push({ y: topY + t * treeH, ang: Math.random() * Math.PI * 2, r, col: gold ? [255, 226, 150] : hsl(146 + Math.random() * 48, 80, 52 + Math.random() * 16), ph: Math.random() * Math.PI * 2, sp: 0.7 + Math.random() * 1.9, size: (gold ? 2.1 : 1.15) + Math.random() * 1.4 })
  }
  const G = 70
  for (let k = 0; k < G; k++) {
    const gt = 0.06 + (k / G) * 0.92
    particles.push({ y: topY + gt * treeH, ang: gt * Math.PI * 2 * 4, r: rAt(gt) * 1.01, col: [255, 214, 120], ph: k * 0.35, sp: 1.6 + Math.random(), size: 2.4 + Math.random() * 1.2 })
  }
  star = { x: cx, y: topY - treeH * 0.05, r: treeH * 0.035, maxR }
  buildSnow()
}

function addBurst() {
  const cx = W * (0.18 + Math.random() * 0.64)
  const cy = H * (0.16 + Math.random() * 0.38)
  const count = 70 + Math.floor(Math.random() * 30)
  const baseHue = Math.random() * 360
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2
    const speed = 90 + Math.random() * 280
    particles.push({ x: cx, y: cy, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 1, decay: 0.55 + Math.random() * 0.7, col: hsl(baseHue + Math.random() * 50 - 25, 92, 60 + Math.random() * 20), ph: 0, sp: 0, size: 1.6 + Math.random() * 2.4 })
  }
}

function drawGreeting(alpha: number, elapsed: number) {
  if (!ctx) return
  let textAlpha = 0
  if (elapsed > 350 && elapsed < 5600) {
    if (elapsed < 1300) textAlpha = (elapsed - 350) / 950
    else if (elapsed < 4200) textAlpha = 1
    else textAlpha = Math.max(0, 1 - (elapsed - 4200) / 1400)
  }
  if (textAlpha <= 0) return
  const fs = Math.max(20, Math.round(H * 0.115))
  ctx.save()
  ctx.globalAlpha = textAlpha * alpha
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `700 ${fs}px 'Script MT Bold','Lucida Calligraphy','Gabriola','Segoe Script',cursive`
  const tg = ctx.createLinearGradient(0, H * 0.10 - fs, 0, H * 0.10 + fs)
  tg.addColorStop(0, '#FFF8DC'); tg.addColorStop(0.42, '#FFD97A'); tg.addColorStop(1, '#F0A83C')
  ctx.shadowColor = `rgba(255,205,110,${(0.75 * textAlpha).toFixed(3)})`
  ctx.shadowBlur = Math.round(fs * 0.55)
  ctx.fillStyle = tg
  ctx.fillText(props.greeting, W / 2, H * 0.15)
  ctx.restore()
}

function drawSnow(now: number, alpha: number) {
  if (!ctx) return
  for (const s of snow) {
    s.x += s.vx + Math.sin(now * 0.0008 + s.ph) * 0.35
    s.y += s.vy
    if (s.y > H + 4) { s.y = -4; s.x = Math.random() * W }
    if (s.x < -4) s.x = W + 4
    if (s.x > W + 4) s.x = -4
    ctx.fillStyle = `rgba(235,248,255,${(alpha * 0.5).toFixed(3)})`
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill()
  }
}

function drawTree(now: number, alpha: number) {
  if (!ctx || !star) return
  const cx = W / 2
  const maxR = star.maxR
  const pulse = 0.72 + 0.28 * Math.sin(now * 0.004)
  const g = ctx.createRadialGradient(star.x, star.y, 0, star.x, star.y, star.r * 9 * pulse)
  g.addColorStop(0, `rgba(255,245,200,${0.9 * alpha})`)
  g.addColorStop(0.32, `rgba(255,220,120,${0.32 * alpha})`)
  g.addColorStop(1, 'rgba(255,200,80,0)')
  ctx.fillStyle = g
  ctx.beginPath(); ctx.arc(star.x, star.y, star.r * 9 * pulse, 0, Math.PI * 2); ctx.fill()
  ctx.globalCompositeOperation = 'lighter'
  const cosR = Math.cos(rot), sinR = Math.sin(rot)
  for (const p of particles) {
    const px = Math.cos(p.ang!) * p.r!
    const pz = Math.sin(p.ang!) * p.r!
    const rx = px * cosR - pz * sinR
    const rz = px * sinR + pz * cosR
    const depth = (rz / (maxR * 1.1) + 1) / 2
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(now * 0.0021 * p.sp + p.ph))
    const pa = alpha * twinkle * (0.28 + 0.72 * depth)
    const sz = p.size * (0.72 + 0.55 * depth)
    ctx.fillStyle = `rgba(${p.col[0]},${p.col[1]},${p.col[2]},${pa.toFixed(3)})`
    ctx.beginPath(); ctx.arc(cx + rx, p.y!, sz, 0, Math.PI * 2); ctx.fill()
  }
  ctx.globalCompositeOperation = 'source-over'
}

function drawFireworks(now: number, alpha: number) {
  if (!ctx) return
  if (now >= nextBurst) { addBurst(); if (Math.random() < 0.5) addBurst(); nextBurst = now + 450 + Math.random() * 500 }
  ctx.globalCompositeOperation = 'lighter'
  for (let j = particles.length - 1; j >= 0; j--) {
    const p = particles[j]
    p.x! += p.vx! * 0.016
    p.y! += p.vy! * 0.016
    p.vy! += 110 * 0.016
    p.vx! *= 0.985
    p.vy! *= 0.985
    p.life! -= p.decay! * 0.016
    if (p.life! <= 0) { particles.splice(j, 1); continue }
    const rr = p.size * (0.45 + p.life! * 0.85)
    ctx.fillStyle = `rgba(${p.col[0]},${p.col[1]},${p.col[2]},${(alpha * Math.min(1, p.life!)).toFixed(3)})`
    ctx.beginPath(); ctx.arc(p.x!, p.y!, rr, 0, Math.PI * 2); ctx.fill()
  }
  ctx.globalCompositeOperation = 'source-over'
}

function heartPath(cx: number, cy: number, size: number) {
  if (!ctx) return
  ctx.beginPath()
  ctx.moveTo(cx, cy + size * 0.3)
  ctx.bezierCurveTo(cx - size, cy - size * 0.3, cx - size * 0.5, cy - size, cx, cy - size * 0.45)
  ctx.bezierCurveTo(cx + size * 0.5, cy - size, cx + size, cy - size * 0.3, cx, cy + size * 0.3)
  ctx.closePath()
}

function drawHearts(now: number, alpha: number) {
  if (!ctx) return
  ctx.globalCompositeOperation = 'lighter'
  for (const h of hearts) {
    h.y += h.vy * 0.016
    const x = h.x + Math.sin(now * 0.0012 + h.ph) * h.sway
    if (h.y < -40) { h.y = H + 30; h.x = Math.random() * W }
    const pulse = 0.85 + 0.15 * Math.sin(now * 0.003 + h.ph)
    ctx.save()
    ctx.translate(x, h.y)
    ctx.rotate(Math.sin(now * 0.0009 + h.ph) * 0.15)
    ctx.fillStyle = `rgba(${h.col[0]},${h.col[1]},${h.col[2]},${(0.85 * alpha).toFixed(3)})`
    heartPath(0, 0, h.size * pulse)
    ctx.fill()
    ctx.restore()
  }
  ctx.globalCompositeOperation = 'source-over'
}

function frame(now: number) {
  if (!running || !ctx) return
  if (now - lastDraw < 30) { raf = requestAnimationFrame(frame); return }
  lastDraw = now
  const elapsed = now - startTs
  const fadeIn = Math.min(1, elapsed / 900)
  let fadeOut = 1
  if (durMs > 0) {
    const left = durMs - elapsed
    if (left < 1500) fadeOut = Math.max(0, left / 1500)
    if (left <= 0) { finish(); return }
  }
  const alpha = fadeIn * fadeOut
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = `rgba(0,0,0,${alpha.toFixed(3)})`
  ctx.fillRect(0, 0, W, H)
  rot += 0.007
  drawGreeting(alpha, elapsed)
  if (props.scene === 'fireworks') drawFireworks(now, alpha)
  else if (props.scene === 'hearts') drawHearts(now, alpha)
  else drawTree(now, alpha)
  drawSnow(now, alpha)
  raf = requestAnimationFrame(frame)
}

/* ---------------- 配乐 ---------------- */
const TUNES: Record<string, number[][]> = {
  tree: [[76,0,1],[76,1,1],[76,2,1],[76,3,1],[76,4,1],[76,5,1],[76,6,1],[71,7,1],[74,8,1],[72,9,2],[71,11,1],[74,12,1],[76,13,1],[79,14,2]],
  fireworks: [[72,0,1],[72,1,1],[72,2,1],[77,3,2],[79,5,2],[77,7,1],[76,8,1],[74,9,1],[72,10,2],[67,12,2],[72,14,2]],
  hearts: [[79,0,0.75],[79,0.75,0.25],[81,1,1],[79,2,1],[84,3,1],[83,4,2],[79,6,0.75],[79,6.75,0.25],[81,7,1],[79,8,1],[86,9,1],[84,10,2]]
}
function playTune() {
  try {
    AC = AC || new (window.AudioContext || (window as any).webkitAudioContext)()
    if (AC.state === 'suspended') AC.resume()
    const seq = TUNES[props.scene] || TUNES.tree
    const beat = 0.28
    const t0 = AC.currentTime + 0.15
    for (const n of seq) {
      const osc = AC.createOscillator()
      const gain = AC.createGain()
      osc.type = props.scene === 'tree' ? 'triangle' : (props.scene === 'hearts' ? 'sine' : 'square')
      osc.frequency.value = 440 * Math.pow(2, (n[0] - 69) / 12)
      const start = t0 + n[1] * beat
      const end = start + n[2] * beat
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, end)
      osc.connect(gain); gain.connect(AC.destination)
      osc.start(start); osc.stop(end + 0.05)
      tuneNodes.push(osc)
    }
  } catch { /* ignore */ }
}
function stopTune() { for (const n of tuneNodes) { try { n.stop() } catch {} } tuneNodes = [] }

function finish() {
  stop()
  emit('done')
}

function stop() {
  running = false
  cancelAnimationFrame(raf)
  stopTune()
}

onMounted(() => {
  const cv = canvasRef.value
  if (!cv) return
  const c2d = cv.getContext('2d')
  if (!c2d) return
  ctx = c2d
  DPR = Math.min(1.25, window.devicePixelRatio || 1)
  W = cv.clientWidth || 400
  H = cv.clientHeight || 300
  cv.width = Math.max(1, Math.round(W * DPR))
  cv.height = Math.max(1, Math.round(H * DPR))
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0)
  build()
  running = true
  startTs = performance.now()
  durMs = Math.max(1, props.duration) * 1000
  playTune()
  raf = requestAnimationFrame(frame)
})

onBeforeUnmount(() => stop())
</script>

<template>
  <canvas ref="canvasRef" class="festival-canvas"></canvas>
</template>

<style scoped>
.festival-canvas {
  display: block;
  width: 100%;
  height: 100%;
  background: transparent;
  opacity: 0;
  animation: festival-fade-in 0.8s ease forwards;
}
@keyframes festival-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
</style>

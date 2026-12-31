// 电子捏捏乐 · 流心咸鸭蛋（落地页）
// 玩法核心直迁自标杆 round19-v16/index.html（v17 驱动层）：
// 损伤场 24x24 驱动帧序列 / 击穿感 / 塑性残留+多指 / 声音绑损伤增量 /
// 双模态回弹 / 满幅融合 / 单点也是捏 / 24 下上限成泥 / 不显示次数。
// 宿主适配：Canvas 2D 节点 + createOffscreenCanvas 预混、InnerAudioContext
// 播放离线合成的裂壳/黏滞/袋膜音（标杆 WebAudio 合成参数离线渲染）、
// vibrateShort 震动。无服务端、无存档。

export type SquishyItem = {
  id: string
  name: string
  type: 'crispy' | 'bingzhou' | 'paomo' | 'guodong'
  frames: string[]
}
export type SquishyOptions = {
  api: any
  pixelRatio?: number
  items: SquishyItem[]
  audio?: Record<string, string>
  onHint?: (visible: boolean) => void
  onMud?: (mud: boolean) => void
  onFirstFrame?: () => void
  webPreview?: boolean
}

const FW = 960
const FH = 792
const TAP_A = 0.185
const EGG_ANCHORS = [0, 0.07, 0.14, 0.21, 0.28, 0.36, 0.45, 0.55, 0.66, 0.78, 0.89, 1]
// 类型行为：decayTau=0 永久损伤（脆皮）；>0 松手后深度按 tau 秒回流/回弹
const TYPE_PARAMS: Record<string, any> = {
  crispy:   { tapGain: 1,    decayTau: 0,   maxDepth: 1,    crackMix: 0,    mud: true },
  bingzhou: { tapGain: 0.8,  decayTau: 6,   maxDepth: 0.95, crackMix: 0.85, mud: false },
  paomo:    { tapGain: 0.55, decayTau: 3.5, maxDepth: 0.9,  crackMix: 1,    mud: false },
  guodong:  { tapGain: 0.7,  decayTau: 1.6, maxDepth: 0.85, crackMix: 1,    mud: false },
}
// 硅胶手感四档：resist 越大越难捏，rebound 越大回弹越快，vol 音量，vib 震感
export const FEEL_PRESETS = [
  { id: 'shui', name: '水感', resist: 0.7, rebound: 1.5, vol: 1.1, vib: 0.7 },
  { id: 'shuini', name: '水泥感', resist: 1.0, rebound: 1.0, vol: 1.0, vib: 1.0 },
  { id: 'naiyou', name: '奶油感', resist: 1.35, rebound: 0.65, vol: 0.9, vib: 1.1 },
  { id: 'ni', name: '泥感', resist: 1.8, rebound: 0.4, vol: 0.8, vib: 1.25 },
]
const smoothstep = (t: number) => {
  t = Math.max(0, Math.min(1, t))
  return t * t * (3 - 2 * t)
}
const nowMs = () =>
  typeof performance !== 'undefined' && performance && performance.now
    ? performance.now()
    : Date.now()

export function createSquishy(canvas: any, opts: SquishyOptions) {
  const api = opts.api
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context unavailable')
  const DPR = Math.min(opts.pixelRatio || 2, 2)
  let W = 0
  let H = 0
  let GRID = 14
  let needDraw = true
  let awake = true
  let running = false
  let disposed = false
  let firstFrameSent = false

  function makeOffscreen(w: number, h: number): any {
    try {
      const c = api.createOffscreenCanvas({ type: '2d', width: w, height: h })
      if (c) {
        if (c.width !== w) c.width = w
        if (c.height !== h) c.height = h
        return c
      }
    } catch {
      // fall through
    }
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h)
    return null
  }

  /* ---------- 帧图：多款懒加载 ---------- */
  let itemIdx = 0
  let feelIdx = 1
  const itemFrames: any[][] = opts.items.map(() => [])
  const itemLoaded: boolean[][] = opts.items.map(() => [])
  let premixKey = -1
  let bgKey = -1
  const curItem = () => opts.items[itemIdx]
  const tp = () => TYPE_PARAMS[curItem().type]
  const feel = () => FEEL_PRESETS[feelIdx]
  const FRAME_COUNT = () => curItem().frames.length
  const anchors = () =>
    FRAME_COUNT() === 12 ? EGG_ANCHORS : curItem().frames.map((_, i) => i / (FRAME_COUNT() - 1))
  function loadItem(idx: number) {
    const it = opts.items[idx]
    if (itemFrames[idx].length) return
    it.frames.forEach((src, i) => {
      let img: any = null
      try {
        img = typeof canvas.createImage === 'function' ? canvas.createImage() : null
      } catch { img = null }
      if (!img && typeof Image !== 'undefined') img = new Image()
      if (img) {
        try { img.crossOrigin = 'anonymous' } catch { /* ignore */ }
        img.onload = () => {
          itemLoaded[idx][i] = true
          if (idx === itemIdx && i <= 1) { premixKey = -1; bgKey = -1; wake() }
        }
        img.onerror = () => console.warn('[squishy] frame load failed', it.id, i)
        img.src = src
      }
      itemFrames[idx].push(img)
      itemLoaded[idx].push(false)
    })
  }
  loadItem(0)
  const frames = () => itemFrames[itemIdx]
  const frameOk = (img: any) => {
    const i = frames().indexOf(img)
    return !!img && i >= 0 && itemLoaded[itemIdx][i]
  }

  /* ---------- 损伤场 24x24 ---------- */
  const N = 24
  const field = new Float32Array(N * N)
  const mask = new Uint8Array(N * N)
  let maskCount = 0
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const u = (i + 0.5) / N
      const v = (j + 0.5) / N
      if (((u - 0.5) / 0.42) ** 2 + ((v - 0.52) / 0.4) ** 2 <= 1) {
        mask[j * N + i] = 1
        maskCount++
      }
    }
  let shell = 0.92 + Math.random() * 0.16
  let depth = 0
  let localMax = 0
  let meanD = 0
  let coverage = 0
  let visualDepth = 0
  function recomputeDepth() {
    let sum = 0
    let cov = 0
    let mx = 0
    for (let k = 0; k < N * N; k++)
      if (mask[k]) {
        const d = field[k]
        sum += d
        const t = Math.max(0, Math.min(1, (d - 0.18) / 0.34))
        cov += t * t * (3 - 2 * t)
        if (d > mx) mx = d
      }
    meanD = sum / maskCount
    coverage = cov / maskCount
    localMax = mx
    depth = Math.min(1, 0.55 * meanD + 0.3 * coverage + 0.15 * mx)
    // 全局帧只随覆盖面推进：单点猛捏不让整颗蛋中心先爆浆，局部靠热点贴片
    visualDepth = Math.min(1, depth * (0.32 + 0.9 * coverage) + 0.18 * mx * coverage)
    return depth
  }
  function localD(u: number, v: number) {
    const i = Math.max(0, Math.min(N - 1, (u * N) | 0))
    const j = Math.max(0, Math.min(N - 1, (v * N) | 0))
    return field[j * N + i]
  }
  function inject(u: number, v: number, A: number) {
    if (A <= 0) return 0
    const before = depth
    const weak = 1 - 0.35 * depth
    const denom = shell * weak * feel().resist
    const i0 = Math.max(0, ((u - 0.55) * N) | 0)
    const i1 = Math.min(N - 1, Math.ceil((u + 0.55) * N))
    const j0 = Math.max(0, ((v - 0.65) * N) | 0)
    const j1 = Math.min(N - 1, Math.ceil((v + 0.65) * N))
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * N + i
        if (!mask[k]) continue
        const du = (i + 0.5) / N - u
        const dv = ((j + 0.5) / N - v) * (FH / FW)
        const d2 = du * du + dv * dv
        // 点哪捏哪：损伤核收紧，宽尾巴压到极小，捏左只裂左
        const delta =
          (A * 1.55 * Math.exp(-d2 / (2 * 0.082 * 0.082)) +
            0.035 * A * Math.exp(-d2 / (2 * 0.2 * 0.2))) /
          denom
        field[k] = 1 - (1 - field[k]) * Math.exp(-delta)
      }
    recomputeDepth()
    return depth - before
  }
  function hotspots() {
    const cand: { u: number; v: number; d: number }[] = []
    for (let j = 1; j < N - 1; j++)
      for (let i = 1; i < N - 1; i++) {
        const k = j * N + i
        if (!mask[k]) continue
        const d = field[k]
        if (d < depth + 0.07 || d < 0.2) continue
        if (d >= field[k - 1] && d >= field[k + 1] && d >= field[k - N] && d >= field[k + N])
          cand.push({ u: (i + 0.5) / N, v: (j + 0.5) / N, d })
      }
    cand.sort((a, b) => b.d - a.d)
    const out: typeof cand = []
    for (const c of cand) {
      if (out.length >= 3) break
      if (out.every((o) => Math.hypot(o.u - c.u, o.v - c.v) > 0.2)) out.push(c)
    }
    return out
  }

  /* ---------- 状态 ---------- */
  let vibOn = true
  let taps = 0
  let mudShown = false
  let hintGone = false
  const pointers = new Map<number, any>()
  const dents: any[] = []
  let bodyS = 0
  let bodyV = 0
  let pairDist: number | null = null
  let pairStretchFired = 0
  const stats = { soundEvents: 0, vibEvents: 0, breakthroughs: 0, drawnFrames: 0 }

  function imgRect() {
    const w = W * 1.3
    const h = (w * FH) / FW
    return { x: (W - w) / 2, y: H * 0.485 - h / 2, w, h }
  }
  function toUV(x: number, y: number): [number, number] {
    const r = imgRect()
    return [(x - r.x) / r.w, (y - r.y) / r.h]
  }
  let lastVibT = 0
  function vibrate(strong = false) {
    stats.vibEvents++
    if (!vibOn) return
    const t = nowMs()
    if (t - lastVibT < 170) return
    lastVibT = t
    try {
      api.vibrateShort?.({ type: 'light' }) // B4: 震动一律轻档，防增压
    } catch {
      // 不支持震动时静默
    }
  }

  /* ---------- 声音：离线合成音 + InnerAudioContext 池 ---------- */
  const pools: Record<string, { items: any[]; next: number }> = {}
  const allAudio: any[] = []
  function makePool(name: string, count: number) {
    const url = opts.audio?.[name]
    const items: any[] = []
    if (url && typeof api.createInnerAudioContext === 'function') {
      for (let i = 0; i < count; i++) {
        try {
          const a = api.createInnerAudioContext()
          a.src = url
          a.obeyMuteSwitch = false
          items.push(a)
          allAudio.push(a)
        } catch {
          // 音频不可用时静默
        }
      }
    }
    pools[name] = { items, next: 0 }
  }
  // 新声音池（2026-12-30 复刻路线：真实音效颗粒切片+合成底层，离线渲染，
  // 源文件 src/game/sound-pool/*.mp3，上传 CDN 后在 assets.json 填同名 URL；
  // URL 未填时自动回退旧 crack/squelch/crinkle，不静默无声。
  // 颗粒源 crispy-squishy-pro (Tianxu Yang, MIT) + Freesound CC0，见 SOUND_CREDITS.md）
  const NEW_POOLS = [
    'crispy_crack1', 'crispy_crack2', 'crispy_crack3',
    'crispy_snap1', 'crispy_snap2', 'crispy_snap3',
    'crispy_mud1', 'crispy_mud2', 'crispy_mud3',
    'bingzhou1', 'bingzhou2', 'bingzhou3',
    'paomo_press1', 'paomo_press2', 'paomo_press3',
    'paomo_release1', 'paomo_release2', 'paomo_release3',
    'guodong1', 'guodong2', 'guodong3',
  ]
  for (const n of NEW_POOLS) makePool(n, 2)
  makePool('crack1', 2)
  makePool('crack2', 2)
  makePool('squelch1', 2)
  makePool('squelch2', 2)
  makePool('crinkle', 2)
  let crackFlip = false
  let squelchFlip = false
  const variant = (base: string) => base + (1 + Math.floor(Math.random() * 3))
  const hasPool = (name: string) => !!pools[name]?.items.length
  let lastSfxT = 0
  function playSfx(name: string, volume: number) {
    const pool = pools[name]
    if (!pool || !pool.items.length) return
    // B4 防刺耳防增压：连点限流更严+自动压低更狠，避免叠成噪声墙
    const nowS = nowMs()
    const gap = nowS - lastSfxT
    if (gap < 95) return
    lastSfxT = nowS
    const duck = gap < 260 ? 0.32 : gap < 480 ? 0.58 : 1
    volume *= duck
    const a = pool.items[pool.next % pool.items.length]
    pool.next++
    try {
      a.volume = Math.max(0.05, Math.min(1, volume * feel().vol))
      a.seek(0)
      a.play()
    } catch {
      // 音频未就绪时忽略
    }
  }
  function crackCluster(intensity: number) {
    stats.soundEvents++
    const v = 0.12 + 0.26 * Math.min(1, intensity)
    if (hasPool('crispy_crack1')) playSfx(variant('crispy_crack'), v)
    else { crackFlip = !crackFlip; playSfx(crackFlip ? 'crack1' : 'crack2', v) }
  }
  function snapCrack(intensity: number) {
    // 击穿专用：shatter 颗粒簇，阻力跌落那一下
    stats.soundEvents++
    if (hasPool('crispy_snap1')) playSfx(variant('crispy_snap'), 0.18 + 0.22 * Math.min(1, intensity))
    else crackCluster(intensity)
  }
  function squelch(intensity: number) {
    stats.soundEvents++
    const v = 0.12 + 0.26 * Math.min(1, intensity)
    const type = curItem().type
    if (type === 'bingzhou' && hasPool('bingzhou1')) playSfx(variant('bingzhou'), v)
    else if (type === 'paomo' && hasPool('paomo_press1')) playSfx(variant('paomo_press'), v)
    else if (type === 'guodong' && hasPool('guodong1')) playSfx(variant('guodong'), v)
    else if (type === 'crispy' && hasPool('crispy_mud1')) playSfx(variant('crispy_mud'), v)
    else { squelchFlip = !squelchFlip; playSfx(squelchFlip ? 'squelch1' : 'squelch2', v) }
  }
  function releaseSound(intensity: number) {
    // 松手回弹声：泡沫慢回弹排气、果冻啵、冰粥回流沙沙；脆皮无回弹声
    const type = curItem().type
    if (type === 'paomo' && hasPool('paomo_release1')) {
      stats.soundEvents++
      playSfx(variant('paomo_release'), 0.1 + 0.2 * Math.min(1, intensity))
    } else if (type === 'guodong' && hasPool('guodong1')) {
      stats.soundEvents++
      playSfx(variant('guodong'), 0.09 + 0.18 * Math.min(1, intensity))
    } else if (type === 'bingzhou' && hasPool('bingzhou1')) {
      stats.soundEvents++
      playSfx(variant('bingzhou'), 0.08 + 0.16 * Math.min(1, intensity))
    }
  }
  function crinkle(_intensity: number) {
    // B3：不再叠袋膜底噪层，每下只留一个主颗粒，安静克制
    return
  }
  let lastCrackT = 0
  let lastSquelchT = 0
  let pendingDD = 0
  function soundFromDamage(dD: number, force: boolean) {
    pendingDD += dD
    const now = nowMs()
    const mix = Math.max(tp().crackMix, smoothstep((depth - 0.25) / 0.3))
    if (pendingDD > 0.014 || force) {
      const I = Math.max(0.25, Math.min(1, pendingDD * 10 + (force ? 0.55 : 0)))
      let fired = false
      if (mix < 0.85 && now - lastCrackT >= 95) {
        crackCluster(I * (1 - mix * 0.7))
        lastCrackT = now
        fired = true
      }
      if (mix > 0.15 && now - lastSquelchT >= 115) {
        squelch(I * (0.35 + mix * 0.65))
        lastSquelchT = now
        fired = true
      }
      if (fired || force) pendingDD = 0
    }
  }

  /* ---------- 帧位置 / 预混缓存 / 背景融合 ---------- */
  function framePos() {
    const A = anchors()
    const d = Math.min(visualDepth, tp().maxDepth)
    for (let i = 0; i < FRAME_COUNT() - 1; i++)
      if (d <= A[i + 1])
        return i + (d - A[i]) / Math.max(1e-6, A[i + 1] - A[i])
    return FRAME_COUNT() - 1
  }
  const premix = makeOffscreen(FW, FH)
  const masked = makeOffscreen(FW, FH)
  let bgTop = 'rgb(201,168,126)'
  let bgBot = 'rgb(201,168,126)'
  const patchCv = makeOffscreen(256, 256)
  const pctx = premix?.getContext('2d')
  const mctx = masked?.getContext('2d')
  function updatePremix() {
    if (!pctx || !mctx) return
    const pos = framePos()
    const key = Math.round(pos * 160)
    if (key === premixKey) return
    const i0 = Math.min(FRAME_COUNT() - 1, Math.floor(pos))
    const i1 = Math.min(FRAME_COUNT() - 1, i0 + 1)
    if (!frameOk(frames()[i0])) return
    premixKey = key
    pctx.globalAlpha = 1
    pctx.drawImage(frames()[i0], 0, 0, FW, FH)
    const frac = smoothstep(pos - i0)
    if (frac > 0.01 && i1 !== i0 && frameOk(frames()[i1])) {
      pctx.globalAlpha = frac
      pctx.drawImage(frames()[i1], 0, 0, FW, FH)
      pctx.globalAlpha = 1
    }
    mctx.globalCompositeOperation = 'source-over'
    mctx.globalAlpha = 1
    mctx.clearRect(0, 0, FW, FH)
    mctx.drawImage(premix, 0, 0)
    mctx.globalCompositeOperation = 'destination-in'
    const mg = mctx.createLinearGradient(0, 0, 0, FH)
    mg.addColorStop(0, 'rgba(0,0,0,0)')
    mg.addColorStop(0.14, 'rgba(0,0,0,1)')
    mg.addColorStop(0.86, 'rgba(0,0,0,1)')
    mg.addColorStop(1, 'rgba(0,0,0,0)')
    mctx.fillStyle = mg
    mctx.fillRect(0, 0, FW, FH)
    mctx.globalCompositeOperation = 'source-over'
    if (Math.abs(key - bgKey) > 10 || bgKey < 0) {
      bgKey = key
      try {
        const px = pctx.getImageData(8, 8, 1, 1).data
        const py = pctx.getImageData(8, FH - 9, 1, 1).data
        bgTop = `rgb(${px[0]},${px[1]},${px[2]})`
        bgBot = `rgb(${py[0]},${py[1]},${py[2]})`
      } catch {
        // 采样失败用纸色兜底
      }
    }
  }
  function drawHotspotPatches(r: any) {
    if (!patchCv) return
    for (const hs of hotspots()) {
      const ahead = Math.min(FRAME_COUNT() - 2, Math.floor(2 + hs.d * (FRAME_COUNT() - 4)))
      const img = frames()[ahead]
      if (!frameOk(img)) continue
      const rad = W * 0.185
      const pc = patchCv.getContext('2d')
      if (!pc) continue
      pc.globalCompositeOperation = 'source-over'
      pc.globalAlpha = 1
      pc.clearRect(0, 0, 256, 256)
      const srcR = (rad / r.w) * FW
      // 帧序列的裂纹/流心烘焙在画面中心：把中心裂口移植到触点，点哪裂哪
      pc.drawImage(
        img,
        FW * 0.5 - srcR,
        FH * 0.45 - (srcR * FH) / FW,
        srcR * 2,
        (srcR * 2 * FH) / FW,
        0,
        0,
        256,
        256,
      )
      pc.globalCompositeOperation = 'destination-in'
      const g = pc.createRadialGradient(128, 128, 0, 128, 128, 128)
      g.addColorStop(0, 'rgba(0,0,0,1)')
      g.addColorStop(0.45, 'rgba(0,0,0,0.92)')
      g.addColorStop(0.78, 'rgba(0,0,0,0.4)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      pc.fillStyle = g
      pc.fillRect(0, 0, 256, 256)
      pc.globalCompositeOperation = 'source-over'
      ctx.save()
      ctx.globalAlpha = Math.min(0.95, 0.3 + hs.d * 0.75)
      ctx.drawImage(patchCv, r.x + hs.u * r.w - rad, r.y + hs.v * r.h - rad, rad * 2, rad * 2)
      ctx.restore()
    }
  }

  /* ---------- 网格形变 ---------- */
  function warpPoint(u: number, v: number, r: any): [number, number] {
    let x = r.x + u * r.w
    let y = r.y + v * r.h
    for (const d of dents) {
      const amp = d.amp + d.plastic
      if (amp < 0.003) continue
      const cxp = d.amp >= d.plastic ? d.x : d.px
      const cyp = d.amp >= d.plastic ? d.y : d.py
      const dx = x - cxp
      const dy = y - cyp
      const dist2 = dx * dx + dy * dy
      const sigma = W * 0.125
      const g = Math.exp(-dist2 / (2 * sigma * sigma))
      const pull = amp * 0.3 * g
      x -= dx * pull
      y -= dy * pull
      const dl = Math.sqrt(dist2) || 1
      const ring = Math.exp(-((dl - sigma * 1.3) ** 2) / (2 * sigma * sigma * 0.3))
      const push = amp * 0.055 * ring * W * 0.1
      x += (dx / dl) * push
      y += (dy / dl) * push
      y += amp * g * H * 0.011
    }
    const spread = (1 + depth * 0.03) * (1 + 0.012 * bodyS)
    const squash = (1 - depth * 0.025) * (1 - 0.018 * bodyS)
    const cx = r.x + r.w / 2
    const cy = r.y + r.h / 2
    return [cx + (x - cx) * spread, cy + (y - cy) * squash]
  }
  function drawTri(
    sx0: number, sy0: number, sx1: number, sy1: number, sx2: number, sy2: number,
    p0: number[], p1: number[], p2: number[],
  ) {
    ctx.save()
    const cx = (p0[0] + p1[0] + p2[0]) / 3
    const cy = (p0[1] + p1[1] + p2[1]) / 3
    const ex = (p: number[]) => {
      const dx = p[0] - cx
      const dy = p[1] - cy
      const l = Math.hypot(dx, dy) || 1
      return [p[0] + (dx / l) * 2.4, p[1] + (dy / l) * 2.4]
    }
    const q0 = ex(p0)
    const q1 = ex(p1)
    const q2 = ex(p2)
    ctx.beginPath()
    ctx.moveTo(q0[0], q0[1])
    ctx.lineTo(q1[0], q1[1])
    ctx.lineTo(q2[0], q2[1])
    ctx.closePath()
    ctx.clip()
    const A = p1[0] - p0[0]
    const B = p2[0] - p0[0]
    const C = p1[1] - p0[1]
    const D = p2[1] - p0[1]
    const E = sx1 - sx0
    const F = sx2 - sx0
    const G = sy1 - sy0
    const Hh = sy2 - sy0
    const det = E * Hh - F * G
    if (!det) {
      ctx.restore()
      return
    }
    const mA = (A * Hh - B * G) / det
    const mB = (B * E - A * F) / det
    const mC = (C * Hh - D * G) / det
    const mD = (D * E - C * F) / det
    ctx.transform(mA, mC, mB, mD, p0[0] - mA * sx0 - mB * sy0, p0[1] - mC * sx0 - mD * sy0)
    const bx = Math.min(sx0, sx1, sx2)
    const by = Math.min(sy0, sy1, sy2)
    const bw = Math.max(sx0, sx1, sx2) - bx
    const bh = Math.max(sy0, sy1, sy2) - by
    ctx.drawImage(masked, bx, by, bw, bh, bx, by, bw, bh)
    ctx.restore()
  }
  function drawWarped(r: any) {
    const G = GRID
    const pts: number[][][] = []
    for (let j = 0; j <= G; j++) {
      pts.push([])
      for (let i = 0; i <= G; i++) pts[j].push(warpPoint(i / G, j / G, r))
    }
    for (let j = 0; j < G; j++)
      for (let i = 0; i < G; i++) {
        const u0 = i / G
        const u1 = (i + 1) / G
        const v0 = j / G
        const v1 = (j + 1) / G
        const p00 = pts[j][i]
        const p10 = pts[j][i + 1]
        const p01 = pts[j + 1][i]
        const p11 = pts[j + 1][i + 1]
        drawTri(u0 * FW, v0 * FH, u1 * FW, v0 * FH, u0 * FW, v1 * FH, p00, p10, p01)
        drawTri(u1 * FW, v0 * FH, u1 * FW, v1 * FH, u0 * FW, v1 * FH, p10, p11, p01)
      }
  }
  function drawDirect(r: any) {
    // 直绘帧图路径：宿主 drawImage(离屏) 慢时用（H5 预览 shim 走导出编码），
    // 整体形变近似凹陷；真机探测通过后切完整网格形变。
    const pos = framePos()
    const i0 = Math.min(FRAME_COUNT() - 1, Math.floor(pos))
    const i1 = Math.min(FRAME_COUNT() - 1, i0 + 1)
    if (!frameOk(frames()[i0])) return false
    let amp = 0
    for (const d of dents) amp = Math.max(amp, d.amp + d.plastic)
    const spread = (1 + depth * 0.05) * (1 + 0.02 * bodyS) * (1 + amp * 0.03)
    const squash = (1 - depth * 0.04) * (1 - 0.03 * bodyS) * (1 - amp * 0.05)
    const cx = r.x + r.w / 2
    const cy = r.y + r.h / 2
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(spread, squash)
    ctx.drawImage(frames()[i0], -r.w / 2, -r.h / 2, r.w, r.h)
    const frac = smoothstep(pos - i0)
    if (frac > 0.01 && i1 !== i0 && frameOk(frames()[i1])) {
      ctx.globalAlpha = frac
      ctx.drawImage(frames()[i1], -r.w / 2, -r.h / 2, r.w, r.h)
      ctx.globalAlpha = 1
    }
    ctx.restore()
    // 上下羽化：纸色渐变盖边，近似预混 alpha 羽化
    const feather = r.h * 0.14
    const topG = ctx.createLinearGradient(0, r.y, 0, r.y + feather)
    topG.addColorStop(0, bgTop)
    topG.addColorStop(1, 'rgba(201,168,126,0)')
    ctx.fillStyle = topG
    ctx.fillRect(r.x, r.y, r.w, feather)
    const botG = ctx.createLinearGradient(0, r.y + r.h - feather, 0, r.y + r.h)
    botG.addColorStop(0, 'rgba(201,168,126,0)')
    botG.addColorStop(1, bgBot)
    ctx.fillStyle = botG
    ctx.fillRect(r.x, r.y + r.h - feather, r.w, feather)
    return true
  }
  function draw() {
    if (!W || !H) return
    stats.drawnFrames++
    ctx.imageSmoothingEnabled = true
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H)
    bgGrad.addColorStop(0, bgTop)
    bgGrad.addColorStop(1, bgBot)
    ctx.fillStyle = bgGrad
    ctx.fillRect(0, 0, W, H)
    // 纸面纵深：中心柔光 + 四角暗角，消上下空带
    const vg = ctx.createRadialGradient(W / 2, H * 0.47, W * 0.18, W / 2, H * 0.5, H * 0.72)
    vg.addColorStop(0, 'rgba(255,248,236,0.20)')
    vg.addColorStop(0.55, 'rgba(255,248,236,0)')
    vg.addColorStop(1, 'rgba(90,60,20,0.20)')
    ctx.fillStyle = vg
    ctx.fillRect(0, 0, W, H)
    const r = imgRect()
    // 点哪捏哪：永远走网格形变（局部凹陷在指尖），直绘整图压扁只作预混未就绪兜底。
    // 旧逻辑慢宿主探测一次 >40ms 就永久整图居中压扁，是用户感知不到局部的根因。
    updatePremix()
    if (masked && premixKey >= 0) {
      ctx.drawImage(masked, r.x, r.y, r.w, r.h)
      drawWarped(r)
      drawHotspotPatches(r)
      if (!firstFrameSent) {
        firstFrameSent = true
        opts.onFirstFrame?.()
      }
    } else if (drawDirect(r) && !firstFrameSent) {
      firstFrameSent = true
      opts.onFirstFrame?.()
    }
  }

  /* ---------- 物理 ---------- */
  function springParams() {
    const t = smoothstep((depth - 0.3) / 0.5)
    const rb = feel().rebound
    return { freq: (7 - 2 * t) * Math.sqrt(rb), zeta: 0.85 + 0.1 * t, bodyFreq: (1.2 - 0.3 * t) * Math.sqrt(rb), bodyZeta: 0.9 }
  }
  function newDent(x: number, y: number, pid: number) {
    if (dents.length >= 4) {
      let idx = dents.findIndex((d) => d.pointerId === null)
      if (idx < 0) idx = 0
      dents.splice(idx, 1)
    }
    const d = { x, y, tx: x, ty: y, px: x, py: y, amp: 0, vel: 0, target: 0, plastic: 0, pointerId: pid as number | null }
    dents.push(d)
    return d
  }
  function stepPhysics(dt: number) {
    const sp = springParams()
    const omega = 2 * Math.PI * sp.freq
    const sub = Math.max(2, Math.ceil(dt / (0.22 / omega)))
    for (let s = 0; s < sub; s++) {
      const h = dt / sub
      for (const d of dents) {
        const acc = (d.target - d.amp) * omega * omega - 2 * sp.zeta * omega * d.vel
        d.vel += acc * h
        d.amp += d.vel * h
      }
      const bo = 2 * Math.PI * sp.bodyFreq
      bodyV += (-bodyS * bo * bo - 2 * sp.bodyZeta * bo * bodyV) * h
      bodyS += bodyV * h
    }
    for (const d of dents) {
      d.x += (d.tx - d.x) * Math.min(1, dt * 34)
      d.y += (d.ty - d.y) * Math.min(1, dt * 34)
      if (d.pointerId !== null && d.amp > 0.55 && depth > 0.3) {
        const goal = d.amp * (0.3 + 0.2 * depth)
        d.plastic += (goal - d.plastic) * Math.min(1, dt * 2.6)
        d.px = d.x
        d.py = d.y
      } else if (d.pointerId === null && d.plastic > 0) {
        d.plastic *= Math.exp(-dt / (1.2 + 2.2 * depth))
        if (d.plastic < 0.004) d.plastic = 0
      }
    }
    for (let i = dents.length - 1; i >= 0; i--)
      if (dents[i].pointerId === null && Math.abs(dents[i].amp) < 0.004 && dents[i].plastic === 0)
        dents.splice(i, 1)
  }
  function settled() {
    return (
      pointers.size === 0 &&
      (tp().decayTau === 0 || depth <= 0.002) &&
      Math.abs(bodyS) < 0.004 &&
      Math.abs(bodyV) < 0.02 &&
      dents.every((d) => Math.abs(d.amp) < 0.004 && Math.abs(d.vel) < 0.02 && d.plastic === 0)
    )
  }
  function updateHint() {
    if (depth > 0.05 && !hintGone) {
      hintGone = true
      opts.onHint?.(false)
    }
    if (tp().mud && !mudShown && depth >= 0.85) {
      mudShown = true
      opts.onMud?.(true)
      vibrate(true)
    }
  }

  /* ---------- 输入 ---------- */
  function wake() {
    awake = true
    schedule()
  }
  function breakthroughCheck(p: any) {
    const [u, v] = toUV(p.x, p.y)
    const ld = localD(u, v)
    const thr = 0.38 * Math.pow(shell, 1.5)
    if (!p.broke && p.startLocal < thr && ld >= thr && depth < 0.85) {
      p.broke = true
      stats.breakthroughs++
      p.dent.vel += 1.2
      bodyV += 0.8
      snapCrack(0.95)
      lastCrackT = nowMs()
      vibrate(true)
    }
    p.dent.target = p.broke || depth > 0.55 ? 1.15 : 0.8
  }
  function applyInject(p: any, u: number, v: number, A: number) {
    const dD = inject(u, v, A)
    soundFromDamage(dD, false)
    breakthroughCheck(p)
    updateHint()
    wake()
    return dD
  }
  function flushPending(p: any) {
    if (p.intentDone) return
    p.intentDone = true
    for (const [u, v, A] of p.pending) applyInject(p, u, v, A)
    p.pending = []
  }
  function pointerDown(x: number, y: number, id = 1) {
    if (disposed) return
    const dent = newDent(x, y, id)
    dent.target = 0.8
    pointers.set(id, {
      id, x, y, downX: x, downY: y, t0: nowMs(), lastX: x, lastY: y,
      moved: 0, lastDir: null, curv: 0, dent, broke: false, pending: [],
      intentDone: false, cancelled: false,
      startLocal: localD(...toUV(x, y)),
    })
    crinkle(0.7)
    // 按下即捏：先注入四成损伤，裂纹/凹陷当场出现在指尖，不等松手
    {
      const p0 = pointers.get(id)
      const [u0, v0] = toUV(x, y)
      if (u0 > -0.05 && u0 < 1.05 && v0 > -0.05 && v0 < 1.05) {
        p0.downA = TAP_A * tp().tapGain * 0.55
        applyInject(p0, u0, v0, p0.downA)
        soundFromDamage(0.012, true)
      }
    }
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()]
      pairDist = Math.hypot(a.x - b.x, a.y - b.y)
      pairStretchFired = 0
    }
    wake()
  }
  function pointerMove(x: number, y: number, id = 1) {
    const p = pointers.get(id)
    if (!p || p.cancelled) return
    const now = nowMs()
    const dx = x - p.lastX
    const dy = y - p.lastY
    const dist = Math.hypot(dx, dy)
    p.moved += dist
    p.lastX = x
    p.lastY = y
    p.x = x
    p.y = y
    p.dent.tx = x
    p.dent.ty = y
    const totalDy = y - p.downY
    const totalDx = x - p.downX
    const age = now - p.t0
    if (
      !p.intentDone && Math.abs(totalDy) > 90 && age < 260 &&
      Math.abs(totalDy) > 2.2 * Math.abs(totalDx) && Math.abs(totalDy) / (age / 1000) > 900
    ) {
      p.cancelled = true
      p.pending = []
      p.dent.target = 0
      p.dent.pointerId = null
      return
    }
    if (dist > 1) {
      const dir = Math.atan2(dy, dx)
      if (p.lastDir !== null) {
        let turn = Math.abs(dir - p.lastDir)
        if (turn > Math.PI) turn = 2 * Math.PI - turn
        p.curv = p.curv * 0.8 + Math.min(1, turn / 1.2) * 0.2
      }
      p.lastDir = dir
      const [u, v] = toUV(x, y)
      const A = (dist / (W * 6)) * 4.2 * (0.8 + 0.5 * p.curv)
      if (!p.intentDone && age < 110) p.pending.push([u, v, A])
      else {
        flushPending(p)
        applyInject(p, u, v, A)
      }
    }
    if (pointers.size === 2 && pairDist !== null) {
      const [a, b] = [...pointers.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      const delta = d - pairDist
      if (delta > 32 && pairStretchFired < 1) {
        pairStretchFired = 1
        squelch(0.9)
        vibrate()
        bodyV += 0.8
      } else if (delta > 166 && pairStretchFired < 2) {
        pairStretchFired = 2
        squelch(1)
        vibrate(true)
        bodyV += 1.0
      }
      if (delta < 8) pairStretchFired = 0
    }
    wake()
  }
  function pointerUp(x: number, y: number, id = 1) {
    const p = pointers.get(id)
    if (!p) return
    p.x = x
    p.y = y
    pointers.delete(id)
    if (pointers.size < 2) pairDist = null
    if (p.cancelled) return
    flushPending(p)
    const dur = nowMs() - p.t0
    const isTap = dur < 340 && p.moved < 14
    if (isTap) {
      taps++
      const impact = Math.max(0.9, Math.min(1.6, 130 / Math.max(dur, 70)))
      const A = Math.max(0.02, TAP_A * tp().tapGain * (0.7 + 0.6 * impact) - (p.downA || 0))
      const [u, v] = toUV(p.x, p.y)
      const dD = inject(u, v, A)
      if (tp().mud && taps >= 24 && depth < 0.86) {
        for (let k = 0; k < N * N; k++) if (mask[k] && field[k] < 0.8) field[k] = 0.8
        recomputeDepth()
      }
      p.dent.amp = Math.max(p.dent.amp, 0.55)
      p.dent.vel = Math.max(p.dent.vel, 1.0)
      bodyV += 0.8
      soundFromDamage(Math.max(dD, 0.012), true)
      breakthroughCheck(p)
      vibrate(depth >= 0.4)
      updateHint()
    }
    bodyV += p.dent.amp * 2.5
    releaseSound(Math.min(1, p.dent.amp + dur / 1200))
    p.dent.target = 0
    p.dent.pointerId = null
    wake()
  }
  function pointerCancel(id = 1) {
    const p = pointers.get(id)
    if (!p) return
    pointers.delete(id)
    if (pointers.size < 2) pairDist = null
    p.dent.target = 0
    p.dent.pointerId = null
    wake()
  }

  /* ---------- 主循环：静止停绘 ---------- */
  let lastT = nowMs()
  let frameEma = 16
  let slowFrames = 0
  let rafHandle: any = null
  let cancelRaf: ((h: any) => void) | null = null
  function schedule() {
    if (!running || disposed || rafHandle !== null) return
    const cb = (t: number) => {
      rafHandle = null
      loop(typeof t === 'number' ? t : nowMs())
    }
    if (typeof canvas.requestAnimationFrame === 'function' &&
        typeof canvas.cancelAnimationFrame === 'function') {
      cancelRaf = (h) => canvas.cancelAnimationFrame(h)
      rafHandle = canvas.requestAnimationFrame(cb)
    } else if (typeof requestAnimationFrame === 'function' &&
               typeof cancelAnimationFrame === 'function') {
      cancelRaf = (h) => cancelAnimationFrame(h)
      rafHandle = requestAnimationFrame(cb)
    } else {
      cancelRaf = (h) => clearTimeout(h)
      rafHandle = setTimeout(() => cb(nowMs()), 16)
    }
  }
  function loop(now: number) {
    if (!running || disposed) return
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000))
    lastT = now
    if (!awake && !needDraw && settled()) return
    for (const p of pointers.values()) {
      if (p.cancelled) continue
      const holdT = (now - p.t0) / 1000
      if (holdT > 0.3 && p.moved < 40) {
        flushPending(p)
        const [u, v] = toUV(p.x, p.y)
        applyInject(p, u, v, 0.65 * Math.exp(-holdT / 1.8) * dt)
      }
    }
    if (tp().decayTau > 0 && pointers.size === 0 && depth > 0.001) {
      const k = Math.exp(-dt / (tp().decayTau / feel().rebound))
      let dirty = false
      for (let i = 0; i < N * N; i++) if (field[i] > 0) { field[i] *= k; dirty = true }
      if (dirty) { recomputeDepth(); premixKey = -1 }
    }
    stepPhysics(dt)
    draw()
    needDraw = false
    frameEma = frameEma * 0.92 + Math.min(50, dt * 1000) * 0.08
    if (frameEma > 24 && ++slowFrames > 20) {
      slowFrames = 0
      if (GRID > 9) GRID--
    } else if (frameEma <= 24) slowFrames = 0
    if (settled() && !needDraw) {
      awake = false
      return
    }
    schedule()
  }

  function layout(w: number, h: number) {
    if (w === W && h === H) {
      needDraw = true
      wake()
      return
    }
    W = w
    H = h
    canvas.width = Math.round(W * DPR)
    canvas.height = Math.round(H * DPR)
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0)
    bgKey = -1
    needDraw = true
    wake()
  }
  function resetEgg() {
    field.fill(0)
    recomputeDepth()
    shell = 0.92 + Math.random() * 0.16
    dents.length = 0
    pointers.clear()
    bodyS = 0
    bodyV = 0
    taps = 0
    mudShown = false
    hintGone = false
    opts.onMud?.(false)
    opts.onHint?.(true)
    premixKey = -1
    bgKey = -1
    needDraw = true
    wake()
  }

  return {
    layout,
    start() {
      if (disposed) return
      running = true
      lastT = nowMs()
      needDraw = true
      wake()
    },
    pause() {
      running = false
      if (rafHandle !== null && cancelRaf) cancelRaf(rafHandle)
      rafHandle = null
      for (const a of allAudio) {
        try { a.pause() } catch { /* ignore */ }
      }
    },
    dispose() {
      disposed = true
      running = false
      if (rafHandle !== null && cancelRaf) cancelRaf(rafHandle)
      rafHandle = null
      for (const a of allAudio) {
        try { a.destroy() } catch { /* ignore */ }
      }
    },
    pointerDown,
    pointerMove,
    pointerUp,
    pointerCancel,
    reset() {
      resetEgg()
      crinkle(0.5)
      vibrate()
    },
    next() {
      itemIdx = (itemIdx + 1) % opts.items.length
      loadItem(itemIdx)
      loadItem((itemIdx + 1) % opts.items.length)
      resetEgg()
      crinkle(0.6)
      vibrate()
      return itemIdx
    },
    setItem(idx: number) {
      itemIdx = ((idx % opts.items.length) + opts.items.length) % opts.items.length
      loadItem(itemIdx)
      resetEgg()
      crinkle(0.6)
      vibrate()
      return itemIdx
    },
    setFeel(idx: number) {
      feelIdx = ((idx % FEEL_PRESETS.length) + FEEL_PRESETS.length) % FEEL_PRESETS.length
      vibrate()
      wake()
      return feelIdx
    },
    toggleVib() {
      vibOn = !vibOn
      if (vibOn) vibrate()
      return vibOn
    },
    dex() {
      vibrate()
    },
    getState() {
      // 损伤质心（UV）供点哪捏哪实测：质心应贴近触点
      let sw = 0, su = 0, sv = 0
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const k = j * N + i
        if (!mask[k]) continue
        const w = field[k] * field[k]
        sw += w; su += w * (i + 0.5) / N; sv += w * (j + 0.5) / N
      }
      const r = imgRect()
      return {
        depth, taps, itemIdx, feelIdx, mudShown, stats: { ...stats },
        damageCentroid: sw > 0 ? { u: su / sw, v: sv / sw, x: r.x + (su / sw) * r.w, y: r.y + (sv / sw) * r.h } : null,
        hotspots: hotspots().map((h) => ({ u: h.u, v: h.v, d: h.d, x: r.x + h.u * r.w, y: r.y + h.v * r.h })),
        dents: dents.map((d) => ({ x: d.x, y: d.y, amp: d.amp })),
        imgRect: r,
      }
    },
  }
}

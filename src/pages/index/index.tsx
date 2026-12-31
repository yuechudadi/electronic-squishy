import { Canvas, Image, Text, View } from '@tarojs/components'
import Taro, { useDidHide, useDidShow, useReady, useUnload } from '@tarojs/taro'
import { useCallback, useRef, useState } from 'react'
import { useCustomNavLayout } from '@/hooks/use-custom-nav-layout'
import { createSquishy, FEEL_PRESETS } from '@/game/squishy'
import audioAssets from '@/game/assets.json'
import './index.css'

const ITEMS = (audioAssets as any).items as {
  id: string; name: string; type: 'crispy' | 'bingzhou' | 'paomo' | 'guodong'
  desc: string; frames: string[]
}[]
const TYPE_LABEL: Record<string, string> = { crispy: '脆皮', bingzhou: '冰粥', paomo: '泡沫', guodong: '果冻' }

type Game = ReturnType<typeof createSquishy>

export default function Index() {
  const gameRef = useRef<Game | null>(null)
  const activeRef = useRef(true)
  const visibleRef = useRef(true)
  const rectRef = useRef({ left: 0, top: 0, width: 0, height: 0 })
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [hintVisible, setHintVisible] = useState(true)
  const [mud, setMud] = useState(false)
  const [vibOn, setVibOn] = useState(true)
  const [dexOpen, setDexOpen] = useState(false)
  const [itemIdx, setItemIdx] = useState(0)
  const [feelIdx, setFeelIdx] = useState(1)
  const item = ITEMS[itemIdx]
  const [toast, setToast] = useState('')
  const [pressedBtn, setPressedBtn] = useState('')
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showToast = useCallback((msg: string) => {
    setToast(msg)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 1600)
  }, [])
  const pressFx = useCallback((key: string) => {
    setPressedBtn(key)
    setTimeout(() => setPressedBtn(''), 180)
  }, [])
  const { paddingTop: navTop, paddingLeft: navLeft, paddingRight: navRight } = useCustomNavLayout()

  const init = useCallback((attempt = 0) => {
    if (gameRef.current || !activeRef.current) return
    const query = Taro.createSelectorQuery()
    query.select('#sq-canvas').fields({ node: true, rect: true, size: true })
    query.exec((results: any[]) => {
      if (!activeRef.current || gameRef.current) return
      const info = results?.[0]
      if (!info?.node || !info.width || !info.height) {
        if (attempt < 10) setTimeout(() => init(attempt + 1), 200)
        else setFailed(true)
        return
      }
      try {
        let pixelRatio = 2
        let webPreview = Taro.getEnv() === 'WEB'
        try {
          const sys = Taro.getSystemInfoSync() as any
          if (typeof sys?.pixelRatio === 'number' && sys.pixelRatio > 0) {
            pixelRatio = sys.pixelRatio
          }
          const platform = String(sys?.platform || '')
          if (platform.includes('web') || platform.includes('devtools')) webPreview = true
        } catch {
          // 默认 2
        }
        const game = createSquishy(info.node, {
          api: Taro,
          pixelRatio,
          items: ITEMS,
          webPreview,
          audio: audioAssets as unknown as Record<string, string>,
          onHint: (v) => { if (activeRef.current) setHintVisible(v) },
          onMud: (v) => { if (activeRef.current) setMud(v) },
          onFirstFrame: () => { if (activeRef.current) setReady(true) },
        })
        gameRef.current = game
        rectRef.current = {
          left: info.left || 0,
          top: info.top || 0,
          width: info.width,
          height: info.height,
        }
        game.layout(info.width, info.height)
        if (visibleRef.current) game.start()
      } catch (error) {
        console.warn('[squishy] init failed', error)
        setFailed(true)
      }
    })
  }, [])

  useReady(() => { init() })
  useDidShow(() => {
    visibleRef.current = true
    if (gameRef.current) gameRef.current.start()
    else init()
  })
  useDidHide(() => {
    visibleRef.current = false
    gameRef.current?.pause()
  })
  useUnload(() => {
    activeRef.current = false
    gameRef.current?.dispose()
    gameRef.current = null
  })

  const touchesOf = (e: any, changed: boolean) => {
    const list = (changed ? e?.changedTouches : e?.touches) || []
    const rect = rectRef.current
    const out: { id: number; x: number; y: number }[] = []
    for (const t of list) {
      const cx = typeof t?.x === 'number' ? t.x : t?.clientX ?? t?.pageX
      const cy = typeof t?.y === 'number' ? t.y : t?.clientY ?? t?.pageY
      if (typeof cx !== 'number' || typeof cy !== 'number') continue
      out.push({
        id: typeof t?.identifier === 'number' ? t.identifier : 1,
        x: cx - rect.left,
        y: cy - rect.top,
      })
    }
    if (!out.length && typeof e?.clientX === 'number') {
      out.push({ id: 1, x: e.clientX - rect.left, y: e.clientY - rect.top })
    }
    return out
  }
  const onTouchStart = (e: any) => {
    for (const t of touchesOf(e, true)) gameRef.current?.pointerDown(t.x, t.y, t.id)
  }
  const onTouchMove = (e: any) => {
    for (const t of touchesOf(e, false)) gameRef.current?.pointerMove(t.x, t.y, t.id)
  }
  const onTouchEnd = (e: any) => {
    for (const t of touchesOf(e, true)) gameRef.current?.pointerUp(t.x, t.y, t.id)
  }
  const onTouchCancel = (e: any) => {
    for (const t of touchesOf(e, true)) gameRef.current?.pointerCancel(t.id)
  }

  return (
    <View className="sq-root">
      <Canvas
        id="sq-canvas"
        type="2d"
        className="sq-canvas"
        disableScroll
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchCancel}
      />
      <View className="sq-topbar" style={{ top: `${navTop + 8}px`, paddingLeft: `${Math.min(20, Math.max(16, navLeft))}px`, paddingRight: `${Math.min(20, Math.max(16, navRight))}px` }}>
        <View
          className="sq-icon-btn"
          style={pressedBtn === 'dex' ? { transform: 'scale(0.9)', background: '#ffe9c9' } : undefined}
          onClick={() => { pressFx('dex'); gameRef.current?.dex(); setDexOpen(true) }}
        >
          <Text className="sq-icon-glyph text-lg">▦</Text>
          <Text className="sq-icon-label text-xs">图鉴</Text>
        </View>
        <View className="sq-title">
          <Text className="sq-title-name text-2xl">{item.name}</Text>
          <View className="sq-title-chip"><Text className="sq-title-type text-xs">{TYPE_LABEL[item.type]}捏捏</Text></View>
        </View>
        <View
          className="sq-icon-btn"
          style={{
            opacity: vibOn ? 1 : 0.45,
            transform: pressedBtn === 'vib' ? 'scale(0.9)' : undefined,
            background: vibOn ? 'rgba(255, 252, 244, 0.85)' : '#b8a88f',
          }}
          onClick={() => {
            pressFx('vib')
            const v = gameRef.current?.toggleVib()
            if (typeof v === 'boolean') {
              setVibOn(v)
              showToast(v ? '震动已开' : '震动已关')
            }
          }}
        >
          <Text className="sq-icon-glyph text-lg">≋</Text>
          <Text className="sq-icon-label text-xs">{vibOn ? '震动开' : '震动关'}</Text>
        </View>
      </View>
      {mud ? (
        <View className="sq-mud text-base">
          <Text>成泥了 · 壳碎了一地，心是软的</Text>
        </View>
      ) : null}
      {hintVisible ? (
        <View className="sq-hint text-sm">
          <Text>{item.type === 'crispy' ? '随便捏，捏哪儿裂哪儿' : item.type === 'bingzhou' ? '随便揉，颗粒推来推去' : item.type === 'paomo' ? '压扁它，看它慢慢弹回来' : '戳它，看它晃'}</Text>
        </View>
      ) : null}
      <View className="sq-bottombar">
        <View className="sq-tray-feel-row">      <View
        className="sq-feel-btn"
        style={pressedBtn === 'feel' ? { transform: 'scale(0.94)', background: '#ffe9c9' } : undefined}
        onClick={() => {
          pressFx('feel')
          const nf = gameRef.current?.setFeel(feelIdx + 1)
          if (typeof nf === 'number') { setFeelIdx(nf); showToast(`手感：${FEEL_PRESETS[nf].name}`) }
        }}
      >
        <Text className="sq-feel-text text-sm">手感 · {FEEL_PRESETS[feelIdx].name}</Text>
      </View>
        </View>
        <View className="sq-tray-actions">
        <View
          className="sq-btn sq-btn-reset"
          style={pressedBtn === 'reset' ? { transform: 'scale(0.94)', background: '#ffe9c9' } : undefined}
          onClick={() => { pressFx('reset'); gameRef.current?.reset(); showToast('换了一个完整的，重新捏') }}
        >
          <Text className="sq-btn-text-reset text-lg">↺ 重捏</Text>
        </View>
        <View
          className="sq-btn sq-btn-next"
          style={pressedBtn === 'next' ? { transform: 'scale(0.94)', background: '#14503a' } : undefined}
          onClick={() => {
            pressFx('next')
            const ni = gameRef.current?.next()
            if (typeof ni === 'number') { setItemIdx(ni); setMud(false); showToast(`${ITEMS[ni].name}来了，捏它`) }
          }}
        >
          <Text className="sq-btn-text-next text-lg">下一个 →</Text>
        </View>
        </View>
      </View>
      {toast ? (
        <View className="sq-toast">
          <Text className="sq-toast-text text-base">{toast}</Text>
        </View>
      ) : null}
      {dexOpen ? (
        <View className="sq-dex-mask" onClick={() => setDexOpen(false)}>
          <View className="sq-dex-panel" style={{ paddingLeft: 18, paddingRight: 18 }} onClick={(e: any) => e?.stopPropagation?.()}>
            <View className="sq-dex-head">
              <View className="sq-dex-head-text">
                <Text className="sq-dex-title text-xl">捏捏图鉴</Text>
                <Text className="sq-dex-sub text-sm">30 款 · 点哪款捏哪款</Text>
              </View>
              <View className="sq-dex-x" onClick={() => { setDexOpen(false); showToast('回去捏啦') }}>
                <Text className="sq-dex-x-text text-base">✕</Text>
              </View>
            </View>
            <View className="sq-dex-scroll" style={{ width: '100%' }}>
              {(['crispy', 'bingzhou', 'paomo', 'guodong'] as const).map((t) => (
                <View key={t}>
                  <Text className="sq-dex-group text-base">{TYPE_LABEL[t]} · {ITEMS.filter((x) => x.type === t).length}款</Text>
                  <View className="sq-dex-grid">
                    {ITEMS.map((it, i) => it.type !== t ? null : (
                      <View
                        key={it.id}
                        className={i === itemIdx ? 'sq-dex-cell sq-dex-cell-on' : 'sq-dex-cell'}
                        onClick={() => {
                          gameRef.current?.setItem(i)
                          setItemIdx(i)
                          setMud(false)
                          setDexOpen(false)
                          showToast(`${it.name}，捏它`)
                        }}
                      >
                        <Image className="sq-dex-thumb" src={it.frames[0]} mode="aspectFill" />
                        <Text className="sq-dex-cell-name text-sm">{it.name}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))}
            </View>
            <View
              className="sq-btn sq-btn-next sq-dex-close"
              style={pressedBtn === 'dexclose' ? { transform: 'scale(0.94)' } : undefined}
              onClick={() => { pressFx('dexclose'); setDexOpen(false); showToast('回去捏啦') }}
            >
              <Text className="sq-btn-text-next text-lg">开始捏</Text>
            </View>
          </View>
        </View>
      ) : null}
      {!ready ? (
        <View className="sq-overlay" onClick={() => { showToast('正在装袋，马上好'); if (failed) { setFailed(false); init() } }}>
          <Text className="sq-overlay-title text-2xl">电子捏捏乐</Text>
          <Text className="sq-overlay-sub text-sm">
            {failed ? '没捏成，点这里重试' : '正在装袋…'}
          </Text>
          {failed ? (
            <View
              className="sq-btn sq-btn-next"
              style={{ flex: 'none', width: '160px', marginTop: '18px' }}
              onClick={() => { setFailed(false); init() }}
            >
              <Text className="sq-btn-text-next text-lg">重试</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}

import { Canvas, Text, View } from '@tarojs/components'
import Taro, { useDidHide, useDidShow, useReady, useUnload } from '@tarojs/taro'
import { useCallback, useRef, useState } from 'react'
import { createTaozhu } from '@/game/taozhu'
import { CustomNavSpace } from '@/components/custom-nav-space'
import assets from '@/game/assets.json'
import './index.css'

type Game = ReturnType<typeof createTaozhu>

export default function Index() {
  const gameRef = useRef<Game | null>(null)
  const activeRef = useRef(true)
  const visibleRef = useRef(true)
  const rectRef = useRef({ left: 0, top: 0, width: 0, height: 0 })
  const [failed, setFailed] = useState(false)
  const [debug, setDebug] = useState('')
  // 真机 fields({size}) 返回的不是显示逻辑像素（实测约 2 倍），
  // 拿它做 layout 会把整帧放大裁切。显示尺寸只认 windowWidth/Height，
  // 并给 Canvas 写死 px 样式尺寸，buffer 在 game.layout 里设为 显示×DPR。
  const [winSize] = useState(() => {
    try {
      const sys = Taro.getSystemInfoSync() as any
      if (sys?.windowWidth > 0 && sys?.windowHeight > 0) {
        return { width: sys.windowWidth, height: sys.windowHeight }
      }
    } catch {
      // 走兜底
    }
    return { width: 390, height: 844 }
  })

  const init = useCallback((attempt = 0) => {
    if (gameRef.current || !activeRef.current) return
    const query = Taro.createSelectorQuery()
    query.select('#tz-canvas').fields({ node: true })
    query.select('#tz-canvas').boundingClientRect()
    query.exec((results: any[]) => {
      if (!activeRef.current || gameRef.current) return
      const info = results?.[0]
      const rect = results?.[1]
      if (!info?.node) {
        if (attempt < 10) setTimeout(() => init(attempt + 1), 200)
        else { setFailed(true); setDebug('画布没准备好') }
        return
      }
      try {
        let pixelRatio = 2
        let winW = winSize.width
        let winH = winSize.height
        try {
          const sys = Taro.getSystemInfoSync() as any
          if (typeof sys?.pixelRatio === 'number' && sys.pixelRatio > 0) {
            pixelRatio = sys.pixelRatio
          }
          if (sys?.windowWidth > 0 && sys?.windowHeight > 0) {
            winW = sys.windowWidth
            winH = sys.windowHeight
          }
        } catch {
          // 默认 2
        }
        const game = createTaozhu(info.node, {
          api: Taro,
          pixelRatio,
          assets: (assets as any).images,
          audio: (assets as any).audio,
        })
        gameRef.current = game
        rectRef.current = {
          left: rect?.left || 0,
          top: rect?.top || 0,
          width: winW,
          height: winH,
        }
        game.layout(winW, winH)
        if (visibleRef.current) game.start()
      } catch (error) {
        console.warn('[taozhu] init failed', error)
        setFailed(true); setDebug(String((error as any)?.message || error))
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
    const out: { x: number; y: number }[] = []
    for (const t of list) {
      const cx = typeof t?.x === 'number' ? t.x : t?.clientX ?? t?.pageX
      const cy = typeof t?.y === 'number' ? t.y : t?.clientY ?? t?.pageY
      if (typeof cx !== 'number' || typeof cy !== 'number') continue
      out.push({ x: cx - rect.left, y: cy - rect.top })
    }
    if (!out.length && typeof e?.clientX === 'number') {
      out.push({ x: e.clientX - rect.left, y: e.clientY - rect.top })
    }
    return out
  }
  const onTouchStart = (e: any) => {
    const t = touchesOf(e, true)[0]
    if (t) gameRef.current?.pointerDown(t.x, t.y)
  }
  const onTouchMove = (e: any) => {
    const t = touchesOf(e, false)[0]
    if (t) gameRef.current?.pointerMove(t.x, t.y)
  }
  const onTouchEnd = () => { gameRef.current?.pointerUp() }
  const onTouchCancel = () => { gameRef.current?.pointerCancel() }

  return (
    <View className="tz-root">
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2, pointerEvents: 'none' }}>
        <CustomNavSpace />
      </View>
      <Canvas
        id="tz-canvas"
        type="2d"
        className="tz-canvas"
        style={{ width: `${winSize.width}px`, height: `${winSize.height}px` }}
        disableScroll
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchCancel}
      />
      {failed ? (
        <View className="tz-overlay" onClick={() => { setFailed(false); init() }}>
          <Text className="tz-overlay-title text-3xl">套住一二</Text>
          <Text className="tz-overlay-sub text-base">没打开，点这里重试</Text>
        </View>
      ) : null}
    </View>
  )
}

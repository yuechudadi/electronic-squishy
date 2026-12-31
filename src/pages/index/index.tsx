import { localPoint, measureCanvas } from '@/game/huabu'
import { Canvas, Text, View } from '@tarojs/components'
import Taro, { useDidHide, useDidShow, useResize, useReady, useUnload } from '@tarojs/taro'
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


  const refresh = useCallback(() => {
    const game = gameRef.current
    const api = Taro
    if (!game || !api) return
    const query = api.createSelectorQuery()
    query.select('#tz-canvas').boundingClientRect()
    query.exec((results: any[]) => {
      const info = results?.[0]
      if (gameRef.current !== game || !info?.width || !info.height) return
      const { rect } = measureCanvas(info, api)
      const prev = rectRef.current
      rectRef.current = rect
      if (prev.width !== rect.width || prev.height !== rect.height) game.layout(rect.width, rect.height)
    })
  }, [])

  const init = useCallback((attempt = 0) => {
    if (gameRef.current || !activeRef.current) return
    const query = Taro.createSelectorQuery()
    query.select('#tz-canvas').fields({ node: true })
    query.select('#tz-canvas').boundingClientRect()
    query.exec((results: any[]) => {
      if (!activeRef.current || gameRef.current) return
      const info = { ...results?.[1], node: results?.[0]?.node }
      if (!info?.node || !info.width || !info.height) {
        if (attempt < 10) setTimeout(() => init(attempt + 1), 200)
        else { setFailed(true) }
        return
      }
      try {
        const { rect, pixelRatio } = measureCanvas(info, Taro)
        const game = createTaozhu(info.node, {
          api: Taro,
          pixelRatio,
          assets: (assets as any).images,
          audio: (assets as any).audio,
        })
        game.layout(rect.width, rect.height)
        rectRef.current = rect
        gameRef.current = game
        setFailed(false)
        setTimeout(() => refresh(), 600)
        if (visibleRef.current) game.start()
      } catch (error) {
        console.warn('[taozhu] init failed', error)
        setFailed(true)
      }
    })
  }, [refresh])

  useResize(refresh)
  useReady(() => { init() })
  useDidShow(() => {
    visibleRef.current = true
    if (gameRef.current) { refresh(); gameRef.current.start() }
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

  const onTouchCancel = () => gameRef.current?.pointerCancel()
  const onTouchStart = (e: any) => {
    if (e.touches?.length > 1) return onTouchCancel()
    const t = localPoint(e, rectRef.current)
    if (t) gameRef.current?.pointerDown(t.x, t.y)
  }
  const onTouchMove = (e: any) => {
    if (e.touches?.length > 1) return onTouchCancel()
    const t = localPoint(e, rectRef.current)
    if (t) gameRef.current?.pointerMove(t.x, t.y)
  }
  const onTouchEnd = (e: any) => {
    if (e.touches?.length) return onTouchCancel()
    // 快速划动时宿主可能合并最后一次 move。
    const end = localPoint(e, rectRef.current)
    if (end) gameRef.current?.pointerMove(end.x, end.y)
    gameRef.current?.pointerUp()
  }

  return (
    <View className="tz-root">
      <CustomNavSpace />
      <Canvas
        id="tz-canvas"
        type="2d"
        className="tz-canvas"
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

import { Canvas, Text, View } from '@tarojs/components'
import Taro, { useDidHide, useDidShow, useReady, useUnload } from '@tarojs/taro'
import { useCallback, useRef, useState } from 'react'
import { createMatch3 } from '@/game/match3'
import { CustomNavSpace } from '@/components/custom-nav-space'
import assets from '@/game/assets.json'
import './index.css'

type Game = ReturnType<typeof createMatch3>

export default function Index() {
  const gameRef = useRef<Game | null>(null)
  const activeRef = useRef(true)
  const visibleRef = useRef(true)
  const rectRef = useRef({ left: 0, top: 0, width: 0, height: 0 })
  const [failed, setFailed] = useState(false)
  const [debug, setDebug] = useState('')

  const init = useCallback((attempt = 0) => {
    if (gameRef.current || !activeRef.current) return
    const query = Taro.createSelectorQuery()
    query.select('#m3-canvas').fields({ node: true, rect: true, size: true })
    query.exec((results: any[]) => {
      if (!activeRef.current || gameRef.current) return
      const info = results?.[0]
      if (!info?.node || !info.width || !info.height) {
        if (attempt < 10) setTimeout(() => init(attempt + 1), 200)
        else { setFailed(true); setDebug('画布没准备好') }
        return
      }
      try {
        let pixelRatio = 2
        try {
          const sys = Taro.getSystemInfoSync() as any
          if (typeof sys?.pixelRatio === 'number' && sys.pixelRatio > 0) {
            pixelRatio = sys.pixelRatio
          }
        } catch {
          // 默认 2
        }
        // 真机修复(小鸡实证):创建游戏前先预设画布缓冲=显示尺寸xDPR,
        // 否则缓冲只有逻辑尺寸,绘制按DPR放大后右半/底部被裁。
        // 尺寸单位归一化:info 若为物理像素(>窗口宽1.2倍)先除回CSS像素。
        let viewW = info.width, viewH = info.height
        try {
          const sys2 = Taro.getSystemInfoSync() as any
          if (sys2?.windowWidth && viewW > sys2.windowWidth * 1.2) {
            const k = viewW / sys2.windowWidth
            viewW = sys2.windowWidth; viewH = viewH / k
          }
        } catch {}
        try {
          info.node.width = Math.round(viewW * Math.min(pixelRatio, 3))
          info.node.height = Math.round(viewH * Math.min(pixelRatio, 3))
        } catch {}
        const game = createMatch3(info.node, {
          api: Taro,
          pixelRatio,
          assets: (assets as any).images,
          audio: (assets as any).audio,
        })
        gameRef.current = game
        rectRef.current = {
          left: info.left || 0,
          top: info.top || 0,
          width: viewW,
          height: viewH,
        }
        game.layout(viewW, viewH)
        // 宿主容器尺寸可能在首帧后变化,延迟复测重排一次
        setTimeout(() => {
          const q2 = Taro.createSelectorQuery()
          q2.select('#m3-canvas').fields({ rect: true, size: true })
          q2.exec((r2: any[]) => {
            const i2 = r2?.[0]
            if (i2?.width && i2?.height && gameRef.current) {
              let w2 = i2.width, h2 = i2.height
              try {
                const sys3 = Taro.getSystemInfoSync() as any
                if (sys3?.windowWidth && w2 > sys3.windowWidth * 1.2) {
                  const k2 = w2 / sys3.windowWidth
                  w2 = sys3.windowWidth; h2 = h2 / k2
                }
              } catch {}
              rectRef.current = { left: i2.left || 0, top: i2.top || 0, width: w2, height: h2 }
              gameRef.current.layout(w2, h2)
            }
          })
        }, 600)
        if (visibleRef.current) game.start()
      } catch (error) {
        console.warn('[match3] init failed', error)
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
  const onTouchCancel = () => { gameRef.current?.pointerUp() }

  return (
    <View className="m3-root">
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2, pointerEvents: 'none' }}>
        <CustomNavSpace />
      </View>
      <Canvas
        id="m3-canvas"
        type="2d"
        className="m3-canvas"
        disableScroll
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchCancel}
      />
      {failed ? (
        <View className="m3-overlay" onClick={() => { setFailed(false); init() }}>
          <Text className="m3-overlay-title text-3xl">布布一二消消乐</Text>
          <Text className="m3-overlay-sub text-base">没打开，点这里重试</Text>
        </View>
      ) : null}
    </View>
  )
}

import { Canvas, Text, View } from '@tarojs/components'
import Taro, { useDidHide, useDidShow, useReady, useUnload } from '@tarojs/taro'
import { useCallback, useRef, useState } from 'react'
import { createScopedThreejs, type MiniappRuntimeApi } from '@open-dy/threejs'
import { measureCustomNavLayout } from '@/lib/custom-nav-layout'
import { CustomNavSpace } from '@/components/custom-nav-space'
import { getPointerPoint } from '@/lib/pointer'
import { createGame } from '@/game/index.js'
import audioAssets from '@/game/assets.json'
import './index.css'

type GameInstance = {
  layout: (w: number, h: number, safe?: { top?: number; right?: number }) => void
  start: () => void
  pause: () => void
  tap: (x: number, y: number) => string
  pointerDown: (x: number, y: number, id?: number) => string
  pointerMove: (x: number, y: number, id?: number) => string
  pointerUp: (x: number, y: number, id?: number) => string
  pointerCancel: (id?: number) => void
  getPerf: () => Record<string, unknown>
  dispose: () => void
}


// 阶段错误码：E1 画布节点未就绪，E2 三维引擎创建失败，E3 游戏创建失败，
// E4 布局启动失败，E5 运行帧失败。原文只进 console，不上屏堆叠。
const BUILD_TAG = '版本 1.0.4'
function stageFail(code: string, e?: any): string {
  console.warn('[wwc] fail', code, String(e?.message || e || ''))
  return `错误代码 ${code} · ${BUILD_TAG}`
}

export default function Index() {
  const gameRef = useRef<GameInstance | null>(null)
  const threeRef = useRef<{ dispose: () => void } | null>(null)
  const activeRef = useRef(true)
  const visibleRef = useRef(true)
  const rectRef = useRef({ left: 0, top: 0, width: 0, height: 0 })
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [failMsg, setFailMsg] = useState('')

  const init = useCallback((attempt = 0) => {
    if (gameRef.current || !activeRef.current) return
    const query = Taro.createSelectorQuery()
    query.select('#wwc-canvas').fields({ node: true, rect: true, size: true })
    query.exec((results: any[]) => {
      if (!activeRef.current || gameRef.current) return
      const info = results?.[0]
      if (!info?.node || !info.width || !info.height) {
        if (attempt < 30) {
          setTimeout(() => init(attempt + 1), 200)
        } else {
          setFailMsg(stageFail('E1'))
          setFailed(true)
        }
        return
      }
      let stage = 'E2'
      try {
        const nav = measureCustomNavLayout()
        let pixelRatio = 2
        try {
          const sys = Taro.getSystemInfoSync() as any
          if (typeof sys?.pixelRatio === 'number' && sys.pixelRatio > 0) {
            pixelRatio = sys.pixelRatio
          }
        } catch {
          // 取不到时默认 2（画布像素比约定）
        }
        // 真机关键修复：小程序 canvas 节点缓冲不会被 renderer.setSize 自动放大，
        // 不预设 node.width/height 时缓冲只有逻辑尺寸，WebGL 视口却是逻辑尺寸×DPR，
        // 画面只剩左下四分之一被拉满全屏（鸡跑右上角、极度模糊）。
        // 对照组电子捏捏乐真机实证：手动 canvas.width = 逻辑宽 × DPR。
        const bufferRatio = Math.min(pixelRatio, 3)
        try {
          info.node.width = Math.round(info.width * bufferRatio)
          info.node.height = Math.round(info.height * bufferRatio)
        } catch {
          // 宿主不允许写时靠 game.layout 兜底再试
        }
        const THREE = createScopedThreejs(info.node, {
          api: Taro as unknown as MiniappRuntimeApi,
          displaySize: {
            width: info.width,
            height: info.height,
            left: info.left || 0,
            top: info.top || 0,
          },
        })
        threeRef.current = THREE as unknown as { dispose: () => void }
        stage = 'E3'
        const game: GameInstance = createGame(THREE, info.node, {
          api: Taro,
          pixelRatio,
          safeTop: nav.paddingTop,
          safeRight: nav.paddingRight,
          audio: audioAssets,
          onFirstFrame: () => {
            if (activeRef.current) setReady(true)
          },
          onError: (e: any) => {
            if (activeRef.current) {
              setFailMsg(stageFail('E5', e))
              setReady(false)
              setFailed(true)
            }
          },
        })
        gameRef.current = game
        rectRef.current = {
          left: info.left || 0,
          top: info.top || 0,
          width: info.width,
          height: info.height,
        }
        stage = 'E4'
        game.layout(info.width, info.height)
        if (visibleRef.current) game.start()
        // 性能自检读数（沙箱浏览器 console 可见，真机不展示）
        setTimeout(() => {
          try {
            console.log('[wwc-perf]', JSON.stringify(game.getPerf()))
          } catch {
            // 忽略
          }
        }, 8000)
      } catch (error: any) {
        setFailMsg(stageFail(stage, error))
        setFailed(true)
      }
    })
  }, [])

  useReady(() => {
    init()
  })

  useDidShow(() => {
    visibleRef.current = true
    if (gameRef.current) {
      gameRef.current.start()
    } else {
      init()
    }
  })

  useDidHide(() => {
    visibleRef.current = false
    gameRef.current?.pause()
  })

  useUnload(() => {
    activeRef.current = false
    gameRef.current?.dispose()
    gameRef.current = null
    try {
      threeRef.current?.dispose()
    } catch {
      // 忽略
    }
    threeRef.current = null
  })

  // 滑动+点击共存：三段触摸转发给游戏内判定（tap/拖动/上滑）
  const touchPoint = (e: any) => {
    const point = getPointerPoint(e)
    const game = gameRef.current
    if (!point || !game) return null
    const rect = rectRef.current
    return { game, x: point.clientX - rect.left, y: point.clientY - rect.top }
  }
  const onTouchStart = (e: any) => {
    const t = touchPoint(e)
    if (t) t.game.pointerDown(t.x, t.y, 1)
  }
  const onTouchMove = (e: any) => {
    const t = touchPoint(e)
    if (t) t.game.pointerMove(t.x, t.y, 1)
  }
  const onTouchEnd = (e: any) => {
    const t = touchPoint(e)
    if (t) t.game.pointerUp(t.x, t.y, 1)
  }
  const onTouchCancel = () => {
    gameRef.current?.pointerCancel(1)
  }

  return (
    <View className="wwc-root">
      <View className="wwc-navspace">
        <CustomNavSpace />
      </View>
      <Canvas
        id="wwc-canvas"
        type="webgl"
        className="wwc-canvas"
        disableScroll
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchCancel}
      />
      {!ready ? (
        <View className="wwc-overlay">
          <Text className="wwc-overlay-title text-2xl">小鸡跌下车了，快救它！</Text>
          <Text className="wwc-overlay-sub text-base">
            {failed ? '上高速失败，点这里重试' : '正在上高速…'}
          </Text>
          {failed && failMsg ? (
            <Text className="wwc-overlay-err text-base">{failMsg}</Text>
          ) : (
            <Text className="wwc-overlay-err text-base">{BUILD_TAG}</Text>
          )}
          {failed ? (
            <View
              className="wwc-retry"
              onClick={() => {
                setFailed(false)
                setFailMsg('')
                try { gameRef.current?.dispose() } catch { /* 忽略 */ }
                gameRef.current = null
                try { threeRef.current?.dispose() } catch { /* 忽略 */ }
                threeRef.current = null
                init()
              }}
            >
              <Text className="wwc-retry-text text-base">重试</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}

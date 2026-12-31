import { localPoint, measureCanvas } from '@/game/huabu'
import { useCallback, useEffect, useRef, useState } from "react";
import { Canvas, Text, View } from "@tarojs/components";
import { useCardTaro } from "@tarojs/taro";
import { navigateToMiniProgram } from "@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard";
import { createXiaoxiaole } from "@/game/xiaoxiaole";
import assets from "@/game/assets.json";
import "./index.css";

// 卡面完整可玩：与落地页同一份 v9 游戏代码。平台卡面仅支持点击，
// 用点选两块交换（tap-tap），其余画面/规则/粒子与落地页一致。
// 底部按钮是全卡唯一落地页入口。
export default function IndexPage() {
  const taroRef = useRef<any>(undefined);
  const gameRef = useRef<any>(null);
  const rectRef = useRef({ left: 0, top: 0, width: 0, height: 0 });
  const [failed, setFailed] = useState(false);
  const [ctaPressed, setCtaPressed] = useState(false);

  const refresh = useCallback(() => {
    const game = gameRef.current
    const api = taroRef.current
    if (!game || !api) return
    const query = api.createSelectorQuery()
    query.select('#m3-card-canvas').fields({ rect: true, size: true })
    query.exec((results: any[]) => {
      const info = results?.[0]
      if (gameRef.current !== game || !info?.width || !info.height) return
      const { rect } = measureCanvas(info, api)
      const prev = rectRef.current
      rectRef.current = rect
      if (prev.width !== rect.width || prev.height !== rect.height) game.layout(rect.width, rect.height)
    })
  }, [])

  const init = (attempt = 0) => {
    const taro = taroRef.current;
    if (!taro || gameRef.current) return;
    const query = taro.createSelectorQuery();
    query.select("#m3-card-canvas").fields({ node: true, rect: true, size: true });
    query.exec((results: any[]) => {
      if (gameRef.current || taroRef.current !== taro) return;
      const info = results?.[0];
      if (!info?.node || !info.width || !info.height) {
        if (attempt < 20) setTimeout(() => init(attempt + 1), 300);
        else setFailed(true);
        return;
      }
      try {
        const { rect, pixelRatio } = measureCanvas(info, taro)
        const game = createXiaoxiaole(info.node, {
          api: taro,
          pixelRatio,
          assets: (assets as any).images,
          audio: (assets as any).audio,
          tapOnly: true,
        });
        game.layout(rect.width, rect.height)
        rectRef.current = rect
        gameRef.current = game
        setFailed(false)
        setTimeout(() => refresh(), 600)
        game.start();
      } catch (error) {
        console.warn("[xiaoxiaole-card] init failed", error);
        setFailed(true);
      }
    });
  };

  useCardTaro((taro) => {
    taroRef.current = taro;
    init();
  });

  useEffect(() => {
    const api = taroRef.current
    api?.onWindowResize?.(refresh)
    return () => {
      api?.offWindowResize?.(refresh)
      taroRef.current = null
      gameRef.current?.dispose();
      gameRef.current = null;
    };
  }, [refresh]);

  const onCanvasClick = (e: any) => {
    const hit = localPoint(e, rectRef.current)
    if (!hit) return
    gameRef.current?.pointerDown(hit.x, hit.y)
    gameRef.current?.pointerUp();
  };

  const openGame = () => {
    setCtaPressed(true);
    setTimeout(() => setCtaPressed(false), 600);
    const taro = taroRef.current;
    if (!taro) return;
    void navigateToMiniProgram(taro, { path: "pages/index/index" });
  };

  return (
    <View className="widget-root m3-card-root">
      <View className="widget-body m3-card-body" __lynx_timing_flag="__lynx_timing_actual_fmp">
        <Canvas id="m3-card-canvas" type="2d" className="m3-card-canvas" />
        <View className="m3-card-touch" onClick={onCanvasClick} />
        {failed ? (
          <View className="m3-card-fallback">
            <Text className="m3-card-fallback-title">布布一二消消乐</Text>
            <Text className="m3-card-fallback-sub">五关大冒险，点下方按钮开始</Text>
          </View>
        ) : null}
      </View>
      <View className="widget-footer m3-card-footer">
        <View
          className="m3-card-cta"
          style={ctaPressed ? { transform: "scale(0.95)", background: "#0f5c33" } : undefined}
          onClick={openGame}
        >
          <Text className="m3-card-cta-text">{ctaPressed ? "正在打开…" : "开始消除"}</Text>
        </View>
      </View>
    </View>
  );
}

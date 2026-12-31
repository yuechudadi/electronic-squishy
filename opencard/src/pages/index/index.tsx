import { useEffect, useRef, useState } from "react";
import { Canvas, Text, View } from "@tarojs/components";
import { useCardTaro } from "@tarojs/taro";
import { navigateToMiniProgram } from "@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard";
import { createMatch3 } from "@/game/match3";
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

  const init = (attempt = 0) => {
    const taro = taroRef.current;
    if (!taro || gameRef.current) return;
    const query = taro.createSelectorQuery();
    query.select("#m3-card-canvas").fields({ node: true, rect: true, size: true });
    query.exec((results: any[]) => {
      const info = results?.[0];
      if (!info?.node || !info.width || !info.height) {
        if (attempt < 20) setTimeout(() => init(attempt + 1), 300);
        else setFailed(true);
        return;
      }
      try {
        let pixelRatio = 2;
        try {
          const sys = taro.getSystemInfoSync?.() as any;
          if (typeof sys?.pixelRatio === "number" && sys.pixelRatio > 0) {
            pixelRatio = sys.pixelRatio;
          }
        } catch {
          // 默认 2
        }
        // 真机修复:创建前预设缓冲=显示尺寸xDPR;尺寸单位归一化同落地页。
        let viewW = info.width, viewH = info.height
        try {
          const sys2 = taro.getSystemInfoSync?.() as any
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
          api: taro,
          pixelRatio,
          assets: (assets as any).images,
          audio: (assets as any).audio,
          tapOnly: true,
        });
        gameRef.current = game;
        rectRef.current = {
          left: info.left || 0,
          top: info.top || 0,
          width: viewW,
          height: viewH,
        };
        game.layout(viewW, viewH);
        game.start();
      } catch (error) {
        console.warn("[match3-card] init failed", error);
        setFailed(true);
      }
    });
  };

  useCardTaro((taro) => {
    taroRef.current = taro;
    init();
  });

  useEffect(() => {
    return () => {
      gameRef.current?.dispose();
      gameRef.current = null;
    };
  }, []);

  const onCanvasClick = (e: any) => {
    const rect = rectRef.current;
    if (!rect.width) return;
    const t = e?.changedTouches?.[0] || e?.touches?.[0];
    const candidates: Array<[number, number]> = [];
    if (t && typeof t.pageX === "number" && typeof t.pageY === "number") {
      candidates.push([t.pageX - rect.left, t.pageY - rect.top]);
    }
    if (e?.detail && typeof e.detail.x === "number" && typeof e.detail.y === "number") {
      candidates.push([e.detail.x - rect.left, e.detail.y - rect.top]);
      candidates.push([e.detail.x, e.detail.y]);
    }
    if (t && typeof t.x === "number" && typeof t.y === "number") {
      candidates.push([t.x, t.y]);
    }
    const hit = candidates.find(
      ([x, y]) => x >= 0 && x <= rect.width && y >= 0 && y <= rect.height
    );
    if (!hit) return;
    try {
      taroRef.current?.vibrateShort?.({ type: "light" });
    } catch {
      // 不支持震动时静默
    }
    gameRef.current?.pointerDown(hit[0], hit[1]);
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

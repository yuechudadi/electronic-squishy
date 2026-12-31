import { useRef, useState } from "react";
import { Canvas, Text, View } from "@tarojs/components";
import { useCardTaro, useDidHide, useDidShow, useReady, useUnload } from "@tarojs/taro";
import { navigateToMiniProgram } from "@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard";
import { createCardScene } from "@/game/index.js";
import "./index.css";

type CanvasInfo = {
  node: any;
  width: number;
  height: number;
};

// 常驻画布挂载（canvas-3d.md §2.4 useOpenCardCanvas 同款生命周期）：
// 尺寸为零时等进入视口再查，隐藏/卸载释放，首轮 show 去重。
function useOpenCardCanvas(
  selector: string,
  mount: (taro: openCardTaro, info: CanvasInfo) => () => void,
) {
  const api = useRef<openCardTaro | undefined>(undefined);
  const ready = useRef(false);
  const active = useRef(false);
  const cleanup = useRef<(() => void) | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const mountRef = useRef(mount);
  mountRef.current = mount;

  function start() {
    const taro = api.current;
    if (!taro || !ready.current || !active.current || cleanup.current) return;
    setFailed(false);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let observer: ReturnType<openCardTaro["createIntersectionObserver"]> | undefined;
    let waiting = false;
    let observerAttempted = false;

    function cancel() {
      clearTimeout(timer);
      observer?.disconnect?.();
    }
    cleanup.current = cancel;

    const query = (misses = 0) => {
      if (cleanup.current !== cancel) return;
      waiting = false;
      clearTimeout(timer);
      const id = setTimeout(() => {
        if (cleanup.current !== cancel || timer !== id) return;
        if (misses < 5) return query(misses + 1);
        release();
        setFailed(true);
      }, 200);
      timer = id;
      const q = taro.createSelectorQuery();
      q.select(selector).fields({ node: true, rect: true, size: true });
      q.exec((results: any[]) => {
        if (cleanup.current !== cancel || timer !== id) return;
        const info = results?.[0] as CanvasInfo | undefined;
        if (!info?.node) return;
        if (info.width === 0 || info.height === 0) {
          clearTimeout(id);
          waiting = true;
          const next = setTimeout(() => { if (timer === next) query(); }, 1000);
          timer = next;
          if (observerAttempted) return;
          observerAttempted = true;
          try {
            observer = taro.createIntersectionObserver?.({ thresholds: [0, 0.01] });
            observer?.relativeToViewport();
            observer?.observe(selector, ({ intersectionRatio = 0 }: any) => {
              if (waiting && intersectionRatio > 0) query();
            });
          } catch { /* 旧宿主继续用定时复查 */ }
          return;
        }
        if (!(info.width > 0 && info.height > 0)) return;
        release();
        try {
          cleanup.current = mountRef.current(taro, info);
        } catch (error) {
          console.warn("[wwc-card] init failed", error);
          setFailed(true);
        }
      });
    };
    query();
  }

  function release() {
    const stop = cleanup.current;
    cleanup.current = undefined;
    stop?.();
  }
  function hide() {
    active.current = false;
    release();
  }
  useCardTaro((taro) => {
    api.current = taro;
    start();
    return () => { api.current = undefined; release(); };
  });
  useReady(() => { ready.current = true; start(); });
  useDidShow(() => { active.current = true; start(); });
  useDidHide(hide);
  useUnload(hide);
  return { failed, retry: start };
}

export default function IndexPage() {
  const taroRef = useRef<openCardTaro | undefined>(undefined);
  useCardTaro((taro) => { taroRef.current = taro; });

  const { failed, retry } = useOpenCardCanvas("#wwc-card-canvas", (taro, info) => {
    taroRef.current = taro;
    const canvas = info.node;
    let pixelRatio = 2;
    try {
      const sys = taro.getSystemInfoSync() as any;
      if (typeof sys?.pixelRatio === "number" && sys.pixelRatio > 0) {
        pixelRatio = Math.min(sys.pixelRatio, 2);
      }
    } catch { /* 默认 2 */ }
    canvas.width = Math.round(info.width * pixelRatio);
    canvas.height = Math.round(info.height * pixelRatio);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    ctx.scale(pixelRatio, pixelRatio);
    const scene = createCardScene(ctx, info.width, info.height);

    let stopped = false;
    let handle: number | null = null;
    let cancelFrame: ((h: number) => void) | null = null;
    const schedule = (cb: (t: number) => void) => {
      if (typeof canvas.requestAnimationFrame === "function" &&
          typeof canvas.cancelAnimationFrame === "function") {
        cancelFrame = (h) => canvas.cancelAnimationFrame(h);
        handle = canvas.requestAnimationFrame(cb);
      } else if (typeof requestAnimationFrame === "function" &&
                 typeof cancelAnimationFrame === "function") {
        cancelFrame = (h) => cancelAnimationFrame(h);
        handle = requestAnimationFrame(cb);
      } else {
        cancelFrame = (h) => clearTimeout(h);
        handle = setTimeout(() => cb(Date.now()), 33) as unknown as number;
      }
    };
    const loop = (t: number) => {
      if (stopped) return;
      scene.draw(t);
      schedule(loop);
    };
    scene.draw(Date.now());
    schedule(loop);
    return () => {
      stopped = true;
      if (handle !== null && cancelFrame) cancelFrame(handle);
      handle = null;
    };
  });

  const openGame = () => {
    const taro = taroRef.current;
    if (!taro) return;
    void navigateToMiniProgram(taro, { path: "pages/index/index" });
  };

  return (
    <View className="widget-root wwc-card-root">
      <View
        className="widget-body wwc-card-body"
        __lynx_timing_flag="__lynx_timing_actual_fmp"
      >
        <Canvas id="wwc-card-canvas" type="2d" className="wwc-card-canvas" />
        <View className="wwc-card-hook">
          <Text className="wwc-card-hook-text">小鸡高速跌下车了</Text>
          <Text className="wwc-card-hook-text">快来救救它！</Text>
        </View>
        {failed && (
          <View className="wwc-card-failed" onClick={retry}>
            <Text className="wwc-card-failed-text">点这里重试</Text>
          </View>
        )}
      </View>
      <View className="widget-footer wwc-card-footer">
        <View className="wwc-card-cta" onClick={openGame}>
          <Text className="wwc-card-cta-text">快来救它</Text>
        </View>
      </View>
    </View>
  );
}

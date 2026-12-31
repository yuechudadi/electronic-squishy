import { useEffect, useRef, useState } from "react";
import { Image, Text, View } from "@tarojs/components";
import { useCardTaro } from "@tarojs/taro";
import { navigateToMiniProgram } from "@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard";
import "./index.css";

// 卡面试玩（仅点击）：一二在货架上来回走，点任意处抛圈，
// 圈落下时一二的头在圈里就算套中。底部按钮是全卡唯一落地页入口。
const YIER = "https://lf-aihub.douyinpic.com/obj/developer/card_7725038036702956331_ext/3fcfe78c6c95.png";
const BUBU = "https://lf-aihub.douyinpic.com/obj/developer/card_7725038036702956331_ext/01eb4f97ec08.png";

export default function IndexPage() {
  const taroRef = useRef<openCardTaro | undefined>(undefined);
  const [pos, setPos] = useState(18); // 一二横向位置 12..76 (%)
  const dirRef = useRef(1);
  const [phase, setPhase] = useState<"idle" | "flying" | "caught" | "miss">("idle");
  const [score, setScore] = useState(0);
  const [ctaPressed, setCtaPressed] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useCardTaro((taro) => {
    taroRef.current = taro;
  });

  useEffect(() => {
    const id = setInterval(() => {
      setPos((p) => {
        let next = p + dirRef.current * 2.2;
        if (next > 76) { next = 76; dirRef.current = -1; }
        if (next < 12) { next = 12; dirRef.current = 1; }
        return next;
      });
    }, 50);
    return () => {
      clearInterval(id);
      timers.current.forEach(clearTimeout);
    };
  }, []);

  const throwRing = () => {
    if (phase === "flying") return;
    setPhase("flying");
    try {
      (taroRef.current as any)?.vibrateShort?.({ type: "light" });
    } catch {
      // 不支持震动时静默
    }
    timers.current.push(setTimeout(() => {
      setPos((p) => {
        const caught = Math.abs(p + 9 - 50) < 15;
        if (caught) {
          setScore((s) => s + 30);
          setPhase("caught");
          try {
            (taroRef.current as any)?.vibrateShort?.({ type: "medium" });
          } catch {
            // 不支持震动时静默
          }
        } else {
          setPhase("miss");
        }
        return p;
      });
      timers.current.push(setTimeout(() => setPhase("idle"), 1100));
    }, 520));
  };

  const openGame = () => {
    setCtaPressed(true);
    setTimeout(() => setCtaPressed(false), 600);
    const taro = taroRef.current;
    if (!taro) return;
    void navigateToMiniProgram(taro, { path: "pages/index/index" });
  };

  const hint =
    phase === "caught" ? "套中啦！加 30 分"
    : phase === "miss" ? "差一点点，再点一次"
    : phase === "flying" ? "圈飞过去啦"
    : "点任意处抛圈，套住一二的头";

  return (
    <View className="widget-root tz-card-root">
      <View
        className="widget-body tz-card-body"
        __lynx_timing_flag="__lynx_timing_actual_fmp"
        onClick={throwRing}
      >
        <View className="tz-card-hook">
          <Text className="tz-card-hook-text">套住一二</Text>
          <Text className="tz-card-hook-sub">{hint}</Text>
        </View>
        <View className="tz-card-score">
          <Text className="tz-card-score-text">已套 {score} 分</Text>
        </View>
        <View className="tz-shelf" />
        <Image
          src={YIER}
          mode="aspectFit"
          className="tz-yier"
          style={{ left: `${pos}%` }}
        />
        <View
          className={
            phase === "flying" ? "tz-ring tz-ring-flying"
            : phase === "caught" ? "tz-ring tz-ring-caught"
            : "tz-ring"
          }
        />
        <Image src={BUBU} mode="aspectFit" className="tz-bubu" />
      </View>
      <View className="widget-footer tz-card-footer">
        <View
          className="tz-card-cta"
          style={ctaPressed ? { transform: "scale(0.95)", background: "#8f1d4e" } : undefined}
          onClick={openGame}
        >
          <Text className="tz-card-cta-text">{ctaPressed ? "正在打开…" : "来套一二"}</Text>
        </View>
      </View>
    </View>
  );
}

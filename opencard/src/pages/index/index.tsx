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
  const motion = useRef({ x: 18, dir: 1, busy: false, hold: false })
  const [phase, setPhase] = useState<"idle" | "flying" | "caught" | "miss">("idle");
  const [score, setScore] = useState(0);
  const [ctaPressed, setCtaPressed] = useState(false);
  const reset = useRef<ReturnType<typeof setTimeout> | null>(null)
  const landing = useRef<ReturnType<typeof setTimeout> | null>(null)
  const feedback = useRef<ReturnType<typeof setTimeout> | null>(null)

  useCardTaro((taro) => {
    taroRef.current = taro;
  });

  useEffect(() => {
    const id = setInterval(() => {
      const m = motion.current
      if (m.hold) return
      m.x += m.dir * 1.65
      if (m.x >= 70 || m.x <= 6) {
        m.x = Math.min(70, Math.max(6, m.x))
        m.dir *= -1
      }
      setPos(m.x)
    }, 50)
    return () => {
      clearInterval(id)
      for (const ref of [landing, reset, feedback]) if (ref.current !== null) clearTimeout(ref.current)
    }
  }, [])

  const throwRing = () => {
    const m = motion.current
    if (m.busy) return
    m.busy = true
    setPhase('flying')
    landing.current = setTimeout(() => {
      // 一二宽 24%，以图片中心对准圈心。判定后让圈随头部停留。
      const caught = Math.abs(m.x + 12 - 50) <= 10
      m.hold = caught
      if (caught) {
        setScore(s => s + 30)
        try { (taroRef.current as any)?.vibrateShort?.({ type: 'light' }) } catch {}
      }
      setPhase(caught ? 'caught' : 'miss')
      reset.current = setTimeout(() => {
        m.hold = false
        m.busy = false
        setPhase('idle')
      }, 550)
    }, 520)
  }

  const openGame = () => {
    if (feedback.current !== null) clearTimeout(feedback.current)
    setCtaPressed(true);
    feedback.current = setTimeout(() => setCtaPressed(false), 600);
    const taro = taroRef.current;
    if (!taro) return;
    void navigateToMiniProgram(taro, { path: "pages/index/index" });
  };

  const hint =
    phase === "caught" ? "套中啦！加 30 分"
    : phase === "miss" ? "差一点点，再点一次"
    : phase === "flying" ? "圈飞过去啦"
    : "提前点一下，套住一二";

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
          <Text className="tz-card-score-text">得分 {score}</Text>
        </View>
        <View className="tz-shelf" />
        <View className="tz-target" />
        <Image
          src={YIER}
          mode="aspectFit"
          className="tz-yier"
          style={{ left: `${pos}%` }}
        />
        <View
          style={{ left: phase === 'caught' ? (pos + 12) + '%' : '50%' }}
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

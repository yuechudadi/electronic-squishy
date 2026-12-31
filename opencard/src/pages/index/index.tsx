import { useEffect, useRef, useState } from "react";
import { Image, Text, View } from "@tarojs/components";
import { useCardTaro } from "@tarojs/taro";
import { navigateToMiniProgram } from "@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard";
import "./index.css";

// 卡面试捏：单击蛋面推进裂纹帧 + 按压回弹 + 震动（不跳转）；
// 底部按钮是全卡唯一落地页入口。
const TRIAL_FRAMES = ["https://lf-aihub.douyinpic.com/obj/developer/card_7724983937551616794_ext/imagex-q75/597441d51961.jpg", "https://lf-aihub.douyinpic.com/obj/developer/card_7724983937551616794_ext/imagex-q75/25442fc1129a.jpg", "https://lf-aihub.douyinpic.com/obj/developer/card_7724983937551616794_ext/imagex-q75/492385ff5fa4.jpg", "https://lf-aihub.douyinpic.com/obj/developer/card_7724983937551616794_ext/imagex-q75/1817e13f5bdb.jpg"];
const TRIAL_HINTS = [
  "点我捏一下，听听壳裂的声音",
  "裂了裂了，再捏",
  "流心要出来了",
  "进里面捏个够，捏成泥为止",
];

export default function IndexPage() {
  const taroRef = useRef<openCardTaro | undefined>(undefined);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [step, setStep] = useState(0);
  const [pressed, setPressed] = useState(false);
  const [ctaPressed, setCtaPressed] = useState(false);
  useCardTaro((taro) => {
    taroRef.current = taro;
  });
  useEffect(() => () => clearTimeout(timerRef.current), []);

  const squeeze = () => {
    setStep((s) => (s >= TRIAL_FRAMES.length - 1 ? 0 : s + 1));
    setPressed(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setPressed(false), 160);
    try {
      (taroRef.current as any)?.vibrateShort?.({ type: "light" });
    } catch {
      // 不支持震动时静默
    }
  };

  const openGame = () => {
    setCtaPressed(true);
    setTimeout(() => setCtaPressed(false), 600);
    const taro = taroRef.current;
    if (!taro) return;
    void navigateToMiniProgram(taro, { path: "pages/index/index" });
  };

  return (
    <View className="widget-root sq-card-root">
      <View
        className="widget-body sq-card-body"
        __lynx_timing_flag="__lynx_timing_actual_fmp"
        onClick={squeeze}
      >
        <Image
          src={TRIAL_FRAMES[step]}
          mode="aspectFill"
          className={pressed ? "sq-card-egg sq-card-egg-pressed" : "sq-card-egg"}
        />
        <View className="sq-card-hook">
          <Text className="sq-card-hook-text">流心咸鸭蛋</Text>
          <Text className="sq-card-hook-sub">{TRIAL_HINTS[step]}</Text>
        </View>
      </View>
      <View className="widget-footer sq-card-footer">
        <View
          className="sq-card-cta"
          style={ctaPressed ? { transform: "scale(0.95)", background: "#14503a" } : undefined}
          onClick={openGame}
        >
          <Text className="sq-card-cta-text">{ctaPressed ? "正在打开…" : "来捏一捏"}</Text>
        </View>
      </View>
    </View>
  );
}

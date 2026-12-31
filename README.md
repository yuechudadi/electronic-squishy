# 套住一二

抖音兴趣卡小游戏，发布账号「说一布二（接投稿）」。夜市套圈玩法。

## 玩法

- 上滑瞄准、松手抛圈，抛物线落点判定；套中头部才算，套身体不算
- 三层移动货架，分数按远近分布：一二 30/20/10，金色一二 100/80/60
- 完美落点加分（远 +20/中 +10/近 +5）；特殊奖品：幸运星 +5 秒、
  爱心护连套、辣椒 -20 分；45 秒限时连套倍率
- 瞄准虚线锁头显示奖品名，松手有吸附修正
- 角色全部使用布布一二空间原图抠图，不用矢量重画

## 结构

- `src/` 落地页游戏（Taro + TypeScript，Canvas 2D）
- `feed/` Feed 卡面配置；`opencard/` 卡面工程
- `DESIGN.md` 设计文档

## taozhu-yier 更新说明

- 第一圈抛出才开始 45 秒计时。瞄准虚线和飞行使用同一轨迹，锁头后预估奖品移动距离。最后一圈落地后判分，幸运星可以续时。
- 保留原图和 taozhuBest 最高分。图像不可用时暂显名称。卡面单击向中间抛圈，落地页上滑调整方向和力度。
- 落地页入口为 src/pages/index/index.tsx，游戏为 src/game/taozhu.ts，测量和坐标换算为 src/game/huabu.ts。卡面入口为 opencard/src/pages/index/index.tsx。
- 使用 Node 24。按各目录锁文件安装依赖后，根目录执行 `node scripts/huigui.mjs` 和 `node scripts/kapian.mjs`。安装 Python Playwright 和 Chrome 后执行 `python scripts/chukong.py`，截图保存在 .tmp。
- 根目录执行 `pnpm exec taro build --type tt`，opencard 下执行 `pnpm exec vibecoding-interest-card build`，两处分别执行 `pnpm exec tsc --noEmit`。真机待验项见 ISSUES.md。

## 历史状态

2026-12-31 上午送审后发布失败（文字裁切、按钮无响应），
根因画布缓冲未设尺寸，已修复（canvas.width = 逻辑宽 × DPR），
修复版待重新发布审核。问题记录见 ISSUES.md。
二进制素材（图片/音效）未包含在本快照内。

# 布布一二消消乐

抖音兴趣卡小游戏，发布账号「说一布二（接投稿）」。
图块全部布布一二原图，不加杂项道具。

## 玩法

- 5 关，配色/主题/难度逐关变化，底部贴图每关换
- 开心消消乐式步数制：不用消除加时间；达到目标分不进下一关，
  必须把步数用完才结算
- 夸奖词混合布布一二可爱词汇和热梗
- 清新版视觉（天蓝草绿白卡、原图约七成、背景色铺满）为定版基准

## 结构

- `src/` 落地页游戏（Taro + TypeScript，Canvas 2D）
- `feed/` Feed 卡面配置；`opencard/` 卡面工程
- `DESIGN.md` 设计文档

## 拼音版 bubu-yier-xiaoxiaole

- 落地页与卡面分别使用各自 src/game 下的 xiaoxiaole.ts 和 huabu.ts，提交前用 scripts/chukong.py 检查两份实现一致。原存档键 match3Levels 保留。
- 保留五关、角色原图和耗尽步数再结算。收集目标显示对应图块，双金交换清除普通图块和特殊图块。无效交换、点锁定关和点灯笼都有提示。
- Node 24 下运行 `node scripts/huigui.mjs`。另需 Python Playwright 与 Chrome 运行 `python scripts/chukong.py`，截图保存在 .tmp。脚本直接加载游戏和坐标转换模块，不能替代抖音容器验收。
- 依赖按各自锁文件安装。在根目录运行 `pnpm exec taro build --type tt`，在 opencard 目录运行 `pnpm exec vibecoding-interest-card build`。两端分别运行 `pnpm exec tsc --noEmit`。

## 历史状态

2026-12-31 01:22 送审 V1.0.0，真机画面放大裁切，
根因画布缓冲未设尺寸，已修复（canvas.width = 逻辑宽 × DPR），
修复版待重新发布审核。问题记录见 ISSUES.md。
二进制素材（图片/音效）未包含在本快照内。

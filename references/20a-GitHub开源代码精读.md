# 20a · GitHub 开源捏捏/解压项目代码级精读（子任务A）

日期：2026-12-30。背景：v16 标杆 = 写实袋装 12 帧状态序列 + 22×22 网格凹陷（`experiments/round19-v16/`，见 19 号册）；2D 叠加线条、程序化 3D 造型已被用户判劣质，本册只借**手感/声音/震动/手势/性能**原理，不回退造型路线。

## 0. 方法与安全边界

- 检索：GitHub API 仓库搜索 20 组中英文查询（squishy/slime simulator/stress ball/fidget toy/捏捏/脆皮捏捏/电子捏捏/捏捏乐/paper squishy/softbody jelly/ASMR game/bubble wrap pop/解压玩具/squishy toy/jelly squish/pop it/antistress/XPBD 等）+ 网页搜索交叉核对。星数/许可证为 2026-12-30 GitHub API 返回值，存各仓 `_meta.json`。
- 已知三仓（online-squishy-model ★156、crispy-squishy-pro ★91、crunchy-squish-lab ★64，均 MIT）已在 18 号册精读，本册不重复，只在共性规律里引用。
- **未做 git clone**：本机执行风险检查对克隆内容发出警告（hooks/filters 可执行代码），故改为 GitHub API + raw 文本快照，只读存 `research/refs/<owner>__<repo>/`（仅代码/文档文本，未下图片/音频/模型素材，未运行任何外部代码，未复制素材进原型）。无许可证标注的仓一律只学原理、不抄代码。
- 新精读 16 仓（12 深读 + 4 简读），另 2 个查无可读源码单列 §17。

## 1. Tyler-Ruiche/zainieyike《再捏一颗》★5 · 无许可证（只学原理）

链接 https://github.com/Tyler-Ruiche/zainieyike ｜42 款（描述称）+ catalogExtra1–10 扩款、微信小游戏/抖音双移植（`wechat/game.js`、`douyin/game.js` 各约 527KB 单文件）、拆袋、双指拉丝、调馅工坊。**这是与 v16 形态最接近的竞品：2D 袋装食物 + 局部场形变，不是 3D。**

- **形变 = 多张标量场，不是网格弹簧**（`web/liquid.js` + `web/physics.js`）：逻辑画布 432×432，场分辨率 N=216（每格 2px）。场包括 `strain/cut/shearX/shearY/sink/stretchX/stretchY`（壳与形变）+ `stain/depth/mixing/foam/gloss/velX/velY/mixRGB/stainRGB`（流体）。渲染时逐像素按场采样位移源图（`rebuild()`），所以裂口、流心、碎渣与主体同图层——与 v16「帧序列同图层」殊途同归，但它**裂在哪由手指决定**，v16 裂纹位置是帧里烘死的。
- **材料配方表**（`web/materials.js` recipes，42 条）：每款 9 元组 `[mode, hit声, rub声, yield延迟ms, 接触半径, memory永久位移, flex柔顺, flow横向流动, tip文案]`。例：咸鸭蛋 egg `[178ms, r56, memory.25, flex.36, flow1]`；面包 bun `[210, 67, .43, .95, .12]`（慢回弹）；肉垫 paw `[120, 42, .04, 1.34, 0]`（几乎全回弹）；冰壳 snow `[362, 61, .21, .61, 1.45]`。**一款 = 一行参数**，五类手感全靠这张表，不靠换引擎。
- **按压深度模型**（`physics.js advance()`）：`depth = clamp(age/recipe.delay + drag/38 + (pressure-.5)*.24, .12, 1)`——时间、拖动距离、硬件压感三路合成；depth≥0.99 才 `interact()` 真正破壳，之前只有凹陷；硬壳 depth>0.39 先预裂一圈（`splitShell(force=.5)`）。松手未破则强制 depth≥.54 触发一次（单点也是一种捏，与我们原则一致）。揉动沿路径插值子步 `n=min(18, ceil(dist/12))`，防快速拖动漏裂。
- **破壳**：`splitShell()` 按 tile 状态机（完好→裂纹 state1→碎裂 state2），`d<r*t.weight && force>=.98` 才碎；`expose()` 用椭圆场 + foam/gloss 噪声抖边写 `cut` 场，裂口边缘不规则。碎片三级生命周期：飞溅 parts（上限 web158/小程序80）→ 粘在表面的 stuckShards（76/44）随流体速度场滑动、被揉 `grind` 累积，≥.46 二次分裂成两半（scale .46–.58），≥1 融化为 slimeSpecks 并注入颜色滴——**碎壳最终揉进流心**，不是消失。
- **流体**：有限包裹 drops（上限 160/96），只在新破口时 `releasePocket()` 释放，绝不凭空生成；包裹间短程排斥+长程内聚（coh .075/.23/.34 三档黏度）、颜色互渗、手指速度场拖拽 + 径向挤压；`drawSurface()` 把包裹重构成平滑表面场，`stain` 场留薄涂层桥接断流（memory .17–.44 按 mode）。袋壁四边是可屈服的墙（`walls[]` stretch/spring），流体被袋封住、压袋边袋子鼓。
- **声音**：采样（ASMR 原声，`sound/*.wav`，每 key 2 变体交替防复读）+ 合成 accent 叠加；`getAudioProfile()` 按材料给 playbackRate/滤波，黏度改 rate ×1.05/.92，款号哈希微调 ±3% 防每款同声；同时最多 2 个 clip、第二指增益 ×.83；rub 声交叉淡化尾部 58ms 无缝续。**事件分级**：press/crack/rub/hold/release 五类，crack 按材料有震动节奏谱（如 shell `[1,.51,.23]`、ice `[.88,.45,.38,.27,.2]`，间隔 hard64ms/bun127ms）。
- **震动**：四档强度（关/轻柔/标准/强烈，增益 0/.57/1/1.39），最小间隔 web [90,76,45,36]ms、抖音 [90,97,60,46]ms，积压只保留最强、过期 115ms 丢弃不补播；无 vibrate 时降级 gamepad rumble + 合成低频 thump + 画面 hapticKick 位移/缩放/光圈。微信 `vibrateShort` 按 gain 分 heavy/medium/light（阈值 .77/.42）。
- **手势**：最多 5 指（`fingers` Map）；双指距离变化累积 >32px 触发拉丝声+震（合拢 .62/拉开 hard.4/软.26，拉开 >166px 二段震）；双指同时按蛋、间距 <158px 时在中点开连接裂缝放流心——**双指合力有专属效果**。整袋随手指平均位移/扭矩轻移（dxBag/angle，τ≈77ms 平滑）。
- **性能降档**：小程序档粒子/碎片上限约砍半（见上）；无手指且无活动时停 `moveFluid/rebuild`（`animate` 门控），静止零重绘。
- **首屏**：直接进一款可捏（hint 文案随进度换：破壳后提示双指挤/拉），图鉴/设置后置。
- **对 v16 落地**：① depth 三路合成公式替代线性 `dt*0.16`；② 材料配方表（delay/radius/memory/flex/flow）做五类参数层；③ crack 事件谱 + 震动间隔/积压丢弃；④ 双指合力/拉丝；⑤ 静止停绘。裂口位置自由化需场渲染，与帧序列冲突，见优化清单 P2 讨论。

## 2. AhoStudio/cuipi-nienie《脆皮捏捏》★6 · MIT（据 MRT 仓 LICENSE-AhoStudio.txt；API 识别为 NOASSERTION）

链接 https://github.com/AhoStudio/cuipi-nienie ｜6 款 Three.js 蜡壳+塑性黏土，鼠标/触屏/摄像头手势（MediaPipe Hand Landmarker，模型 7.8MB）。V2EX「脆皮捏捏游乐场」（54 片壳、松手留坑）与此同源思路；该帖仓库链接查不到（搜索无果），以本仓为准。

- **塑性记忆是核心**（`app/src/physics/clay-solver.js`）：边约束屈服——边长误差超 2% 时静止长度以 0.15 速率跟随（钳制 0.3–3.5 倍）；`matchClay` 记忆点距离 >0.008 时以 0.15 跟随。松手只围新形状晃，不弹回原形。体积守恒用面片梯度（同 online-squishy-model 路线）。
- **压力场**（`clay-pressure.js`）：21×21 场，`target=0.045p+0.114max(0,p-0.21)` 两段屈服，弹簧 k330/邻居耦合 47/阻尼 32；`p>0.12` 且凹陷超塑性面 0.019 时塑性面以 12/s 爬升——**长按留坑、轻点回弹**的数值分界。
- **蜡壳**（`wax-shell.js`）：100 片 Voronoi（最远点采样 18 候选 + 权重 rand(.82,1.2)²），片间 joint 带强度 str rand(.75,1.25)；裂纹边 3 遍切平面平滑去锯齿；断面带厚度+发白 whiten 属性，压碎后嵌黏土的蜡在 shader 里发白+细裂纹噪声。**裂缝传播**（`soft-body.js shellLogic`）：joint 应变 = 转角/ANG + 分离/SEP + 累积损伤 dmg（手指应力高斯衰减积分），超 str 才裂，裂一片邻居 str×0.97——裂纹会自己往下走。
- **流汁**：juice 是有限预算（juiceLeft），大爆/渗出按量扣，汁在袋膜 canvas 上画轨迹（512²，stroke 渐细）、在芯上留 juiceStain 顶点属性（湿亮、粗糙度×(1-0.7j)）。袋膜 shader：贴主体处光透、平躺处褶皱发白，Fresnel 控透明度。
- **声音**（`feedback.js`，全合成）：令牌桶限流（50 突发、140/s），主链 DynamicsCompressor（-16dB/ratio4）；事件累积合并（crack 55ms 窗口、crush 70ms、tick 30ms、squish 110ms），强度随累积量 `0.55+0.22n`；crack = 2–7 个 bandpass 噪声粒（2600–5600Hz×1.18）错峰 3–14ms。iOS：`navigator.audioSession.type='playback'` 绕静音键、pointerup/touchend 才解锁、震动用 label click 触发 Taptic（无 vibrate API 时）。
- **手势**：双指左右拉苹果片（每片保留拉长+捏痕）；摄像头握拳张开拿起、拇指定位、握紧捏（pinch 阈值迟滞 0.25/0.42 + 0.12s 去抖）。
- **对 v16 落地**：① 塑性残留凹陷（dent 分弹性+塑性两层，塑性只在 depth 高时爬升）；② 声音令牌桶+事件合并窗口；③ iOS 音频解锁/静音键处理；④ 裂纹邻居弱化×0.97 的「连锁感」可映射到帧推进的非线性（越裂越快）。

## 3. MRT1123/crispy-squish ★2 · MIT

链接 https://github.com/MRT1123/crispy-squish ｜Aho 引擎 + 300 款（原版 6 + Q 版 294）。独门绝活是**扩款工厂**：`src/toys/chibi-library-data.js`（325 行配方数据）+ `chibi-library.js`（1120 行工厂）生成全部款式，每款只是配色/馅料/纹样/文案配方，共享同一求解器；透明扭结糖纸包装统一视觉。`config.js` 的 order 数组 + levelCount 控制启用数，URL `?toy=` 直达单款、收藏位置 localStorage。对 v16 的启示：**扩款成本不在引擎在素材**——我们每款 12 帧约 15–25 分钟（19 号册），300 款路线对帧序列不成立，精选 12 款 + 参数变体（换色/换声/换手感档冒充新款）才是可比的扩款法。

## 4. Daniele-Cangi/squishy-lab ★4 · MIT

链接 https://github.com/Daniele-Cangi/squishy-lab ｜16 款 XPBD 软体，工程严谨度全场最高（docs/TECHNICAL-NOTES.md 有完整参数合同与实测）。

- **形变**：216 粒子/750 四面体 XPBD 笼驱动 5402 顶点焊接表面（`src/physics/cage.ts/solver.ts`），120Hz 固定步、6 次迭代、合规度/h²；延迟位移场 m（按下 τ=0.6s 跟随 memoryFraction、松手按 recoverySeconds 指数衰减到 10%）——**慢回弹是空间场不是全局动画**，重复按同一处会叠加。接触单边（手指只能推不能拉，修了回弹中轻按的 snap）；高斯半径 `minR*(0.65+0.48√intensity)*(1+0.22sustain)`，深度 `0.65*minR*intensity*(1+0.95sustain)`；长按 sustain smoothstep 1–6s 渐深。
- **手势强度**（`gesture.ts`）：`intensity=0.88*(1-(1-age/0.85)²)+下拖/220px`，在 120Hz 物理步内采样不用帧采样。
- **声音**（`sound.ts`）：真实录音采样（gel/crinkle，Pixabay 许可，见 docs/AUDIO-LICENSE.md）随机偏移切片，时长 gel 1.1+0.25i s、峰值 0.2+0.5i、35ms 起音、尾部 120ms 淡出，脉冲间隔 duration-0.08s，最多 2 声部，松手专属 0.28s 弱声。无震动（查不到 vibrate 调用）。
- **性能实测**（其 docs，Chrome154/Vega8/DPR1）：求解器中位 1.90ms、表面/法线 3.80ms、帧间隔 8.3ms；透明透射款帧间隔中位 24.9ms/P95 41.7ms——**透射材质是性能杀手**的实证。固定步最多追 8 步、间隔 >250ms 当暂停不追赶。
- **首屏**：直接可捏 + 每日饺子盲盒（24h、15% 闪光）做回访钩子，reduced-motion 尊重。
- **对 v16 落地**：① 长按渐深 sustain 曲线（1s 后才开始、6s 到顶）替代匀速推进；② 采样声随机切片+包络（比纯合成噪声更像 ASMR）；③ 固定步长+追赶上限的帧率无关性；④ 每日一款盲盒回访（兴趣卡慎用，见清单）。

## 5. krisyangdev/jelly《Jelly Zoo》★3 · MIT

链接 https://github.com/krisyangdev/jelly ｜针毡动物软体乐园。形变：无网格形状匹配（Müller 2005）+ 稳健旋转提取（2016），stiffness .25/beta .35（体积保持）/damping .995，6 substep、dt 钳 1/30，空间哈希碰撞，抓取半径 2.2 间距、单步位移钳 0.06 防爆。**声音全合成且量化到 C 大调五声音阶**（`src/audio.js` PENTA=[0,2,4,7,9]，quantize 加权就近）——乱戳也成调；0.8s 生成混响；拉伸 creak 是持续声（bandpass 450→1800Hz 随拉伸量、saw 55+40a Hz），不是触发式。手势分工：点=凹陷+眯眼+邻居受惊、长按压扁松手弹飞、拖=拉伸抛掷、不按压划过=抚摸（毛顺方向倒、脸红、呼噜持续声、pet 值累积/衰减 .35/s、迟滞开关）。闲置 25s 睡觉、呼吸 1+0.03sin。对 v16：① 五声音阶量化让连点声不刺耳；② 持续型揉声（随速度调滤波）替代离散触发；③ 闲置呼吸/待机微动；④ 抚摸手势（轻划不推进 depth、只给反馈）丰富手势谱。

## 6. HRuiCcc/RuiC-SquishLab《捏捏工坊》★3 · MIT

链接 https://github.com/HRuiCcc/RuiC-SquishLab ｜**与 v16 渲染路线最亲**：照片三角网格 WebGL2 顶点着色器形变，笔刷遮罩决定哪块能捏。参数逆向自もちほっぺ・メーカー：falloff 五次平滑 `(1-t)³(6t²+3t+1)`、ring 鼓起 `6.75t(1-t)²`（t=1/3 最大）、lmax 饱和、多 grab 权重归一 `disp*=m/max(1,wsum)` 防叠加过冲；网格短边 128 段（上限 192），最多 8 指，弹簧 240Hz 子步；四档手感 PRESETS（麻薯 r.22/freq9/ζ.19/bulge.10、果冻 .20/11.5/.08/.16、棉花糖 .27/6.5/.12/.08、橡皮 .16/13/.30/.18）；tap 判定 moved<6px 且 ease<0.35，给 0.18*lmax 径向冲量；抓取点用 3 次迭代逆映射找材质坐标（捏已变形处不漂移）。声音极简两声（戳 500→290Hz、松 196→96Hz）。对 v16：① **WebGL 网格替代 Canvas2D 逐三角 drawImage**——v16 现 22×22×2 三角×2 帧 ≈1936 次全图 clip 绘制/帧，是最大性能隐患；② falloff/ring 函数与多指归一；③ 手感档参数化（freq/ζ/bulge）。

## 7. walkyufeng-hue/nie-ge-ruan-ruan《捏个软软》★3 · 无许可证

链接 https://github.com/walkyufeng-hue/nie-ge-ruan-ruan ｜Canvas2D、适配小红书小工具，7 款 AI 图 + Voronoi 碎壳。`squishy.js`（76 行压缩风格）：壳 tile 损伤累积 `damage+=dt*2.8*(1-d/.36)`、阈值 .13+rand*.22 逐片破（破的顺序由距离决定）；破片 flake 留在表面随揉嵌入（embedded 上限 .9、透明度降）；两阶段 phase shell→dough，破够后整图轮廓烘进 17×17 塑性网格不再回弹；20×20 网格三角仿射绘制（与 v16 同法，接缝外扩 .32px）；三芯参数 spring/damping（面团 42/14、软糯 35/12、雪泥 26/11）。声音 8 组采样（CC0 雪地/史莱姆 + 合成，CREDITS.md 标注），**每次重开随机搭配内馅+声音**——同款每次不一样；单声部抢占、间隔 .11s、rate .94–1.06 随机。对 v16：① 随机配方（芯色/声音/手感）让重捏有新鲜感；② 破壳阈值随机化防节奏单调；③ CC0 采样来源可查（opengameart/freesound），是合规 ASMR 采样路线。

## 8. sunnyyang0822-stack/squishy-studio ★3 · 无许可证

链接 https://github.com/sunnyyang0822-stack/squishy-studio ｜中文拟真 3D，仓库 1.4GB（大量 artifacts 视频）。可学的是参数工程：手感与模型/颜色/材质解耦（`src/orb-feels.mjs` 三档黏土/棉花糖/慢回弹同一 API）；慢回弹逐顶点接触时间积分（`orb-slow-rebound.mjs`：pressSpeed 1.05 单位/s、recoveryRate .80、接触记忆衰减 4、路径采样间距 .035）；薄蜡参数表（thickness .014/gap .004/dwell .5/chainDuration .063/maxFragments 180、活碎片上限 24）。**活碎片上限**与链式碎裂延迟是性能/节奏控制的现成数值。对 v16：碎片/粒子类效果设 living 上限、碎裂链延迟 .06s 量级。

## 9. atlasman/pixpop ★1 · MIT

链接 https://github.com/atlasman/pixpop ｜图片切果冻，13 刀揭示。`springField.ts` 冲量场：波以 DELAY_PER_UNIT .11 传播、DECAY 3.3、寿命 1.7s、squash 比 1.22——**捏压涟漪向外扩散**的现成模型。`chopSynth.ts` 颗粒合成教科书：数百个 1ms 纤维断裂粒（阻尼正弦降调+噪声）按三簇分布、种子 RNG 可复现、8 变体/档、峰值归一 .62。对 v16：① 触点涟漪扩散（果冻/流心款）；② 脆裂声用颗粒簇合成替代单噪声爆，密度随破裂量。

## 10. nhatbien/fidget-toy-box ★0 · 无许可证

链接 https://github.com/nhatbien/fidget-toy-box ｜12 玩具 Canvas2D 全合成声、build 约 1.1MB、YouTube Playables 适配。slime 是 48 点轮廓弹簧（K_SHAPE38/K_EDGE900/K_BEND160/K_AREA26 面积压力使一侧压另一侧鼓、DAMP2.2）；sand 动力沙 MAX_GRAINS1500/高度图 bin10/纹理上限 2048。平台层：visibilitychange 暂停、震动须用户手势后、DPR 钳 3、smoke-test 工具自动开全部玩具乱触测帧耗时。对 v16：① 面积守恒鼓起的廉价实现；② 自动冒烟测试脚本思路；③ 包体纪律（12 玩具 1.1MB vs 我们 1 款 1.1MB）。

## 11. kamenseven/jelly-bloom ★0 · 无许可证

链接 https://github.com/kamenseven/jelly-bloom ｜2D XPBD 水球：28 节点膜、1/60 固定步、2 substep、8 迭代（README 称 4–6，config 实为 8，以代码为准）、边/弯曲/面积三约束 compliance 5.5e-5/7.5e-4/2.2e-6、虚拟液体质心弹簧（k48/damp4.4）+ 径向偶极形变模拟晃动。对 v16 果冻款：晃动不用真流体，质心+偶极足够。

## 12. zqxliubo0310-collab/paper-squishy-templates（Squishy Maker）★0 · 无许可证

链接 https://github.com/zqxliubo0310-collab/paper-squishy-templates ｜纸捏捏 DIY→捏→盲盒→打印闭环。弹簧 pressing k320/c22、松手 k160/c11（`squishy-maker.ts`）；combo 连击（间隔窗口、≥5 心形≥8 星光粒子、pop 音高 160+min(80,combo*8)Hz、震动 10/18ms）；表情随 spring 值变（眯眼/张嘴/脸红）。对 v16：连点 combo 的声高/震动递进（自由把玩不结算的前提下只做反馈递进，不做计数 UI）。

## 13–16. 简读

- **estherliu-lab/momo-soft-play ★61 无许可证**：单图 MOMO，双指 pinch scale .65–1.65 按角度分解 sx/sy、拖拽速度>55 触发 tickle 声（350ms 节流）、双击隐藏表情、收藏生成当日 JPG 卡。星数最高说明「一只可爱主体+双指拉+收藏卡」传播力强于多款图鉴。
- **cheeaun/bubble-wrap ★6 无许可证**：DOM 气泡+Howler 采样声，全部捏完自动 unpop 再生+升级——**无限再生**是解压玩具的留存基本盘，对应我们重捏/自动换新。
- **lumiocraft/squish ★0 MIT**：Go 桌面 blob，物理在 `internal/blob/model.go`（抓/抛/boop/呼吸），无声无震，学闲置呼吸与落地 squash 时序即可。
- **jianyouren/cuipi-nienie ★1 无许可证**：index.html 661KB 压缩打包，源码不可读，糖珠玩法细节查不到，不引数值。

## 17. 查不到源码的两项

- **squish.labs**（Ritwic Singh）：只有作品集页（11 款、五参数 softness/bounce/wobble/recovery/hold、三表面 powder/gloss/clear、四声 puff/squeak/squelch/ooze、控件 80–140ms 无回弹与玩具柔软形成对比），GitHub 源码查不到。五参数命名可借鉴做手感档 UI 文案。
- **脆皮捏捏游乐场**（royluo，V2EX）：帖称 54 片壳/留坑/6 款/微信+网页共用逻辑，仓库链接在搜索结果中查不到；Aho 仓（100 片）为同思路可读替代。

## 18. 跨项目共性规律

1. **深度是合成量不是计时器**：时间+拖距+压感（zainieyike）、强度斜坡+sustain（squishy-lab）、接触时间积分（sunny）。v16 线性 dt 推进是最弱一环。
2. **塑性与弹性分开存**：记忆点/塑性场/延迟场三家同构——轻捏回弹、重捏留痕，松手围新形状晃。纯弹性=皮球感，是所有作者点名修的第一版缺陷。
3. **破裂是事件流不是状态切换**：joint 损伤积分→逐片裂→邻居弱化→碎片二次碾碎→融进流心。声音/震动都挂在事件上并做窗口合并+限流（55–110ms、令牌桶、积压丢弃），从不逐帧随机触发（v16 现 `Math.random()<0.3` 触发是反模式）。
4. **声音三层**：采样切片（随机偏移+rate 微调+2 变体交替）打底、合成颗粒/accent 补材质、持续声（揉/拉伸/呼噜）随速度调制；五声音阶量化防刺耳；同时声部 ≤2。
5. **震动是节奏谱**：按材料给脉冲序列与间隔，四档强度可调，最小间隔 36–97ms，过期不补；无震动设备用画面 kick+低频声降级。
6. **多指有专属语义**：双指合力开缝、拉开拉丝、pinch 拉伸、抚摸不推进——不是单指的复制。v16 现单 press 变量，第二指会覆盖第一指。
7. **静止零成本**：无活动停物理/停绘、visibility 暂停、固定步长+追赶上限、粒子/碎片 living 上限、小程序档参数砍半。透射/大纹理是已实测的性能杀手。
8. **首屏即玩**：全部项目打开就是一只可捏主体，提示文案随进度变，图鉴/设置/DIY 后置；随机配方/每日盲盒/无限再生做回访，不做结算门槛（与用户自由把玩原则一致）。
9. **一款一行配方**：扩款靠参数表+工厂，不靠新引擎；素材成本决定款数上限。

## 19. v16 优化动作清单（按重要性，每条带验收）

**P0 手感地基**
1. depth 合成公式：`depth += (age斜坡 + 拖距/38等效 + 压感项)`，长按 sustain 1s 后渐深、6s 到顶；破壳阈值分预裂（depth≈0.39 微裂帧/声）与主裂。验收：脚本模拟单点/长按 0.5/2/6s/拖 200px，depth 增量符合公式±10%，连点 18 下左右成泥（单点 .055 现值保留校准）。
2. 多指 Map 化：每指独立 dent（上限 4 指），双指合拢/拉开距离变化 >32px 触发拉丝声+震，双指同按加速 depth。验收：双指同时按两处凹陷并存、第二指不覆盖第一指；拉开 166px 有二段反馈。
3. 塑性残留凹陷：dent 分弹性层（现有弹簧 k90/c11）+ 塑性层（depth>0.5 时以慢速爬升、松手保留 30–50%），重捏清零。验收：深按松手 2s 后凹陷残留可见且不回满；轻点无残留。
4. 声音事件化：crack/rub/hold/release 四事件，窗口合并（crack55/rub90/hold230–340ms）、令牌桶限流、采样切片（CC0 或自录）+合成 accent、五声音阶量化连点声、声像随触点 x。验收：连点 20 下无爆音/无复读感（变体交替）、长按揉声连续不断续、静音开关即时生效。
5. 震动节奏谱：按 depth 段给脉冲序列（预裂轻、主裂 [18,24,30] 类、成泥长震），最小间隔 45ms、积压丢弃、四档强度设置。验收：快速连点震动不糊成一片；关震动后画面 kick 仍有反馈。

**P1 性能与平台**
6. 渲染降本：网格改 WebGL2 顶点形变（RuiC 路线）或 Canvas 降到 14×14+只绘变化区；DPR 按帧耗时自适应（>20ms 降档）。验收：中端安卓真机（或 headless 模拟）深压帧间隔 P95 <20ms；静止时 rAF 停绘（CPU 近零）。
7. 帧加载策略：首帧+邻帧优先、其余懒加载，540px 档做兴趣卡包。验收：首屏可捏时间、整包体积实测记录（目标单款 <0.7MB 档）。
8. iOS/容器适配：pointerup 解锁音频、`audioSession=playback`、visibility 暂停、pointercancel 清理。验收：iPhone Safari 静音键下有声（或明确记录不支持）、切后台回来不跳 depth。

**P2 内容与留存**
9. 材料配方表：五类各一行（delay/radius/memory/flex/flow/声/震谱），硅胶手感档=改行参数。验收：五类各 1 款标杆手感可盲辨（内部盲测记录）。
10. 随机配方重捏：重捏随机芯色倾向/声音变体/手感微调；hint 文案随 depth 段变化。验收：连重捏 5 次至少 3 种可感知差异。
11. 抚摸手势：轻划（低速小压）不推进 depth、给涟漪+柔声；触点涟漪扩散（pixpop 冲量场简化版）用于果冻/成泥后。验收：轻划 depth 不变、反馈可见。
12. 裂口位置自由化评估（大改，须用户拍板）：zainieyike 场渲染证明 2D 同图层自由裂口可行，但与写实帧序列冲突；可选折中=帧序列 + 局部 cut 场遮罩让流心从触点渗出。验收：先做单款 spike 对比截图，用户看过再定，不直接替换标杆。

## 20. 来源索引

各仓链接见各节；星数/许可证/文件清单存 `refs/<owner>__<repo>/_meta.json`，代码快照同目录。已知三仓见 18 号册。squish.labs 作品集 https://www.ritwicdesign.com/project/squish-labs/index.html ；脆皮捏捏游乐场 V2EX https://www.v2ex.com/t/1264247 。查不到的已在 §17 与各节标注，未编造数值。

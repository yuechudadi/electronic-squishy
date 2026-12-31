// 《小鸡高速跌下车了，快来救救它！》落地页游戏模块（飞行耐力救援版）。
// 玩法/场景/动画核心直迁自小站转换版 shared/game.js（其核心源自 v3 原版），
// 本文件只换宿主适配层：@open-dy/threejs scope 注入、离屏画布纹理/HUD、
// InnerAudioContext 音效（转存 URL）、本地 storage 存 BEST、custom-nav 安全区。
// WebGL 纹理上传检查：全部 CanvasTexture 默认 RGBA/UnsignedByte（RGBA8），
// 无 RenderTarget/DataTexture/DepthTexture，不命中 canvas-3d.md 禁用组合。

export function createGame(THREE, canvas, opts) {
  var api = opts.api;
  var pixelRatio = opts.pixelRatio || 2;
  var safeTop = opts.safeTop || 0;
  var safeRight = opts.safeRight || 0;
  var audioUrls = opts.audio || {};
  var nowMs = function () {
    return (typeof performance !== 'undefined' && performance && performance.now)
      ? performance.now() : Date.now();
  };

  function makeCanvas2d(w, h) {
    // 对照组电子捏捏乐真机实证：Taro options 式 createOffscreenCanvas 可用，
    // 优先走它；tt 原生无参式只作兜底（其画布 getImageData 行为未实证）。
    var attempts = [];
    if (api && typeof api.createOffscreenCanvas === 'function') {
      attempts.push(function () { return api.createOffscreenCanvas({ type: '2d', width: w, height: h }); });
      attempts.push(function () { return api.createOffscreenCanvas(); });
    }
    if (typeof tt !== 'undefined' && tt && typeof tt.createOffscreenCanvas === 'function') {
      attempts.push(function () { return tt.createOffscreenCanvas(); });
    }
    if (typeof OffscreenCanvas !== 'undefined') {
      attempts.push(function () { return new OffscreenCanvas(w, h); });
    }
    var lastErr = null;
    for (var i = 0; i < attempts.length; i++) {
      try {
        var c = attempts[i]();
        if (!c || typeof c.getContext !== 'function') continue;
        if (c.width !== w) c.width = w;
        if (c.height !== h) c.height = h;
        if (!c.getContext('2d')) continue;
        return c;
      } catch (e) { lastErr = e; }
    }
    throw new Error('offscreen canvas unavailable: ' + (lastErr && lastErr.message ? lastErr.message : 'no host route'));
  }

  /* ---------- 音效：离线合成 MP3（转存 URL）+ InnerAudioContext 池 ---------- */
  var muted = false, audioStarted = false, pausedFlag = true;
  var pools = {}, allAudio = [];
  function makeAudio(url, loop) {
    if (!url) return null;
    try {
      var a = api.createInnerAudioContext();
      a.src = url;
      a.obeyMuteSwitch = false;
      if (loop) a.loop = true;
      allAudio.push(a);
      return a;
    } catch (e) { return null; }
  }
  function makePool(name, count) {
    var items = [];
    for (var i = 0; i < count; i++) {
      var a = makeAudio(audioUrls[name], false);
      if (a) items.push(a);
    }
    pools[name] = { items: items, next: 0 };
  }
  // 音频池懒创建：init 期不建 InnerAudioContext，避免真机宿主差异拖垮首屏
  var wind = null, audioBuilt = false;
  function buildAudio() {
    if (audioBuilt) return;
    audioBuilt = true;
    makePool('whoosh', 2);
    makePool('cluck', 3);
    makePool('flap', 3);
    makePool('scream', 2);
    makePool('crash', 2);
    wind = makeAudio(audioUrls.wind, true);
  }
  function playSfx(name) {
    if (muted || !audioStarted) return;
    var pool = pools[name];
    if (!pool || !pool.items.length) return;
    var a = pool.items[pool.next % pool.items.length];
    pool.next++;
    try { a.seek(0); a.play(); } catch (e) { /* 音频未就绪时忽略 */ }
  }
  function ensureAudio() {
    buildAudio();
    if (!audioStarted) audioStarted = true;
    if (!muted && !pausedFlag && wind) {
      try { wind.play(); } catch (e) { /* 忽略 */ }
    }
  }
  function sndWhoosh() { playSfx('whoosh'); }
  function sndCluck() { playSfx('cluck'); }
  function sndFlap() { playSfx('flap'); }
  function sndScream() { playSfx('scream'); }
  function sndCrash() { playSfx('crash'); }
  function setMuted(v) {
    muted = v;
    if (wind) { try { wind.volume = muted ? 0 : 1; } catch (e) { /* 忽略 */ } }
    if (!muted) ensureAudio();
    hudDirty = true;
  }

  /* ---------- BEST：本地 storage ---------- */
  var best = 0;
  try { best = parseInt(api.getStorageSync('wwc_best') || '0', 10) || 0; } catch (e) { best = 0; }
  function saveBest(v) {
    try { api.setStorageSync('wwc_best', String(v)); } catch (e) { /* 忽略 */ }
  }

  /* ---------- 渲染器 ---------- */
  // 按 @open-dy/threejs 官方示例：scoped THREE 已绑定 canvas，renderer 不再传 canvas 节点
  var renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(pixelRatio, 3));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.autoClear = false;

  /* ---------- HUD 画布层（离屏 canvas + CanvasTexture + 正交叠加） ---------- */
  var W = 360, H = 640;
  var muteRect = { x: 8, y: 8, width: 56, height: 56 };
  var hudCx = 158, hudTop = 29, hintY = 600;
  var fontFamily = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  var hudState = {
    hookOpacity: 1, hintOpacity: 1,
    popupText: '', popupOpacity: 0, popupShift: 0,
    deathOpacity: 0, deathTitle: '', deathDist: '', deathBest: ''
  };
  var hudDirty = true, lastHudDrawAt = 0;
  var hudCanvas = makeCanvas2d(540, 960);
  var hud = hudCanvas.getContext('2d');
  function makeHudTexture() {
    var t = new THREE.CanvasTexture(hudCanvas);
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    return t;
  }
  var hudTexture = makeHudTexture();
  var overlayScene = new THREE.Scene();
  var overlayCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 5);
  overlayCamera.position.z = 1;
  var overlayMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.MeshBasicMaterial({ map: hudTexture, transparent: true, depthTest: false, depthWrite: false })
  );
  overlayScene.add(overlayMesh);

  function layout(w, h, safe) {
    W = Math.max(1, Math.round(w));
    H = Math.max(1, Math.round(h));
    if (safe) {
      if (typeof safe.top === 'number') safeTop = safe.top;
      if (typeof safe.right === 'number') safeRight = safe.right;
    }
    var bufRatio = Math.min(pixelRatio, 3);
    // 兜底校准真机 canvas 缓冲 = 逻辑尺寸 × DPR，否则视口大于缓冲只显示左下四分之一
    try {
      var bw = Math.round(W * bufRatio), bh = Math.round(H * bufRatio);
      if (canvas && (canvas.width !== bw || canvas.height !== bh)) {
        canvas.width = bw;
        canvas.height = bh;
      }
    } catch (e) { /* 宿主不允许写缓冲时保持原状 */ }
    renderer.setPixelRatio(bufRatio);
    renderer.setSize(W, H, false);
    // 保持原版 9:16 水平视场：更窄竖屏靠加大垂直 FOV 保住路面宽度观感（路宽鸡小）
    var aspect = W / H;
    camera.aspect = aspect;
    camera.fov = 2 * Math.atan(Math.tan(63 * Math.PI / 360) * (9 / 16) / aspect) * 180 / Math.PI;
    camera.updateProjectionMatrix();
    // HUD 避开右上胶囊：中心放在胶囊左侧可用区中点，顶部在导航安全区之下
    var rightLimit = Math.max(W * 0.55, W - Math.max(safeRight, W * 0.12));
    hudCx = rightLimit / 2;
    hudTop = Math.max(H * 0.045, safeTop + 6);
    muteRect = { x: 10, y: Math.max(8, safeTop + 6), width: 56, height: 56 };
    hintY = H * 0.925;
    var pr = Math.min(pixelRatio, 3);
    var hw = Math.min(1440, Math.round(W * pr));
    var hh = Math.min(2560, Math.round(H * pr));
    if (hudCanvas.width !== hw || hudCanvas.height !== hh) {
      hudTexture.dispose();
      hudCanvas.width = hw;
      hudCanvas.height = hh;
      hudTexture = makeHudTexture();
      overlayMesh.material.map = hudTexture;
      overlayMesh.material.needsUpdate = true;
    }
    hudDirty = true;
  }

  function hudText(text, x, y, size, weight, color, opacity) {
    hud.globalAlpha = opacity;
    hud.font = weight + ' ' + size + 'px ' + fontFamily;
    hud.fillStyle = color;
    hud.shadowColor = 'rgba(0,0,0,0.55)';
    hud.shadowBlur = Math.max(3, size * 0.18);
    hud.shadowOffsetY = 2;
    hud.lineWidth = Math.max(3, size * 0.16);
    hud.strokeStyle = 'rgba(10,14,26,0.78)';
    hud.lineJoin = 'round';
    hud.strokeText(text, x, y);
    hud.fillText(text, x, y);
    hud.shadowBlur = 0;
    hud.shadowOffsetY = 0;
    hud.globalAlpha = 1;
  }

  function drawHud() {
    var sx = hudCanvas.width / W, sy = hudCanvas.height / H;
    hud.setTransform(sx, 0, 0, sy, 0, 0);
    hud.clearRect(0, 0, W, H);
    var vg = hud.createRadialGradient(W / 2, H * 0.46, Math.min(W, H) * 0.42, W / 2, H * 0.46, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(8,10,20,0)');
    vg.addColorStop(0.62, 'rgba(8,10,20,0)');
    vg.addColorStop(1, 'rgba(8,10,20,0.45)');
    hud.fillStyle = vg;
    hud.fillRect(0, 0, W, H);
    if (flashRed > 0) {
      hud.fillStyle = 'rgba(220,50,40,' + (flashRed * 0.45) + ')';
      hud.fillRect(0, 0, W, H);
    }
    /* 低体力：屏幕边缘泛红脉动 */
    if (state === 'run' && stamina < 30 && mode !== 'rest') {
      var pulse = 0.16 + 0.12 * Math.sin(nowMs() / 180);
      var rg = hud.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.34, W / 2, H * 0.5, Math.max(W, H) * 0.72);
      rg.addColorStop(0, 'rgba(220,40,30,0)');
      rg.addColorStop(1, 'rgba(220,40,30,' + pulse + ')');
      hud.fillStyle = rg;
      hud.fillRect(0, 0, W, H);
    }
    hud.textAlign = 'center';
    hud.textBaseline = 'top';
    var distSize = Math.min(W * 0.115, 52);
    var bestSize = Math.max(16, Math.min(W * 0.045, 19));
    var multSize = Math.min(W * 0.06, 27);
    hudText(Math.floor(dist) + ' m', hudCx, hudTop, distSize, 900, '#ffffff', 1);
    hudText('BEST  ' + Math.max(best, Math.floor(dist)) + ' m', hudCx,
      hudTop + Math.min(W * 0.13, 60), bestSize, 700, '#ffffff', 0.92);
    /* 体力条（避开右上胶囊：居中于可用区） */
    var barW = Math.min(W * 0.52, 240), barH = 13;
    var barX = hudCx - barW / 2, barY = hudTop + Math.min(W * 0.185, 84);
    hud.beginPath();
    hud.arc(barX, barY + barH / 2, barH / 2, Math.PI / 2, Math.PI * 1.5);
    hud.arc(barX + barW, barY + barH / 2, barH / 2, Math.PI * 1.5, Math.PI / 2);
    hud.closePath();
    hud.fillStyle = 'rgba(10,14,26,0.55)';
    hud.fill();
    hud.lineWidth = 1.5;
    hud.strokeStyle = 'rgba(255,255,255,0.5)';
    hud.stroke();
    var stamRatio = Math.max(0, Math.min(1, stamina / 100));
    if (stamRatio > 0.01) {
      var fillW = Math.max(barH, barW * stamRatio);
      hud.save();
      hud.beginPath();
      hud.arc(barX, barY + barH / 2, barH / 2, Math.PI / 2, Math.PI * 1.5);
      hud.arc(barX + barW, barY + barH / 2, barH / 2, Math.PI * 1.5, Math.PI / 2);
      hud.closePath();
      hud.clip();
      hud.fillStyle = stamina > 50 ? '#43c92e' : (stamina > 28 ? '#ffd94d' : '#ff5040');
      hud.fillRect(barX, barY, fillW, barH);
      hud.restore();
    }
    hudText(mode === 'rest' ? '休息回体力…' : '体力', hudCx, barY + barH + 4,
      Math.max(15, Math.min(W * 0.042, 17)), 700, stamina < 28 && mode !== 'rest' ? '#ff8a7a' : '#ffffff', 0.95);
    if (mult > 1 && state === 'run') {
      hudText('×' + mult, hudCx, barY + barH + Math.min(W * 0.055, 26), multSize, 900, '#ffd94d', 1);
    }
    if (hudState.hookOpacity > 0.01 && hudState.deathOpacity <= 0.01) {
      var hookSize = Math.min(W * 0.064, 29);
      hudText('小鸡高速跌下车了', hudCx, H * 0.27, hookSize, 900, '#ffe9a3', hudState.hookOpacity);
      hudText('快来救救它！', hudCx, H * 0.27 + hookSize * 1.45, hookSize, 900, '#ffe9a3', hudState.hookOpacity);
    }
    if (hudState.popupOpacity > 0.01 && hudState.popupText) {
      hudText(hudState.popupText, hudCx, H * 0.46 - hudState.popupShift,
        Math.min(W * 0.066, 30), 900, '#ffd94d', hudState.popupOpacity);
    }
    if (hudState.deathOpacity > 0.01) {
      var dy0 = H * 0.29;
      hudText(hudState.deathTitle, hudCx, dy0, Math.min(W * 0.095, 43), 900, '#ff6b57', hudState.deathOpacity);
      hudText(hudState.deathDist, hudCx, dy0 + Math.min(W * 0.115, 52), Math.min(W * 0.075, 34), 900, '#ffffff', hudState.deathOpacity);
      hudText(hudState.deathBest, hudCx, dy0 + Math.min(W * 0.115, 52) + Math.min(W * 0.09, 42),
        Math.max(16, Math.min(W * 0.047, 20)), 700, '#ffffff', hudState.deathOpacity * 0.95);
    }
    if (hudState.hintOpacity > 0.01) {
      var hintSize = Math.max(16, Math.min(W * 0.045, 18));
      hud.font = '700 ' + hintSize + 'px ' + fontFamily;
      var label = currentHint;
      var tw = hud.measureText(label).width;
      hudText(label, hudCx, hintY, hintSize, 700, '#ffffff', hudState.hintOpacity);
      hud.globalAlpha = hudState.hintOpacity;
      hud.fillStyle = '#ffffff';
      hud.shadowColor = 'rgba(0,0,0,0.55)';
      hud.shadowBlur = 4;
      var tri = hintSize * 0.42, cy = hintY + hintSize * 0.55, gap = W * 0.035;
      hud.beginPath();
      hud.moveTo(hudCx - tw / 2 - gap - tri, cy);
      hud.lineTo(hudCx - tw / 2 - gap, cy - tri);
      hud.lineTo(hudCx - tw / 2 - gap, cy + tri);
      hud.closePath(); hud.fill();
      hud.beginPath();
      hud.moveTo(hudCx + tw / 2 + gap + tri, cy);
      hud.lineTo(hudCx + tw / 2 + gap, cy - tri);
      hud.lineTo(hudCx + tw / 2 + gap, cy + tri);
      hud.closePath(); hud.fill();
      /* 手指滑动示意：圆点左右摆动 */
      var fx = hudCx + Math.sin(nowMs() / 420) * W * 0.20, fy = hintY - hintSize * 1.15;
      hud.beginPath(); hud.arc(fx, fy, hintSize * 0.62, 0, Math.PI * 2);
      hud.fillStyle = 'rgba(255,233,163,0.92)'; hud.fill();
      hud.lineWidth = 2; hud.strokeStyle = 'rgba(90,60,20,0.65)'; hud.stroke();
      hud.shadowBlur = 0;
      hud.globalAlpha = 1;
    }
    // 静音按钮（左上安全区下方，命中区 56px）
    var mcx = muteRect.x + muteRect.width / 2, mcy = muteRect.y + muteRect.height / 2;
    hud.beginPath();
    hud.arc(mcx, mcy, 21, 0, Math.PI * 2);
    hud.fillStyle = 'rgba(16,20,34,0.45)';
    hud.fill();
    hud.lineWidth = 2;
    hud.strokeStyle = 'rgba(255,255,255,0.45)';
    hud.stroke();
    hud.fillStyle = '#ffffff';
    hud.strokeStyle = '#ffffff';
    hud.lineWidth = 2;
    hud.beginPath();
    hud.moveTo(mcx - 9, mcy - 3);
    hud.lineTo(mcx - 4, mcy - 3);
    hud.lineTo(mcx + 2, mcy - 8);
    hud.lineTo(mcx + 2, mcy + 8);
    hud.lineTo(mcx - 4, mcy + 3);
    hud.lineTo(mcx - 9, mcy + 3);
    hud.closePath(); hud.fill();
    if (muted) {
      hud.beginPath();
      hud.moveTo(mcx + 5, mcy - 5); hud.lineTo(mcx + 11, mcy + 5);
      hud.moveTo(mcx + 11, mcy - 5); hud.lineTo(mcx + 5, mcy + 5);
      hud.stroke();
    } else {
      hud.beginPath();
      hud.arc(mcx + 3, mcy, 6, -0.9, 0.9);
      hud.stroke();
      hud.beginPath();
      hud.arc(mcx + 3, mcy, 10, -0.9, 0.9);
      hud.stroke();
    }
    hudTexture.needsUpdate = true;
    hudDirty = false;
    lastHudDrawAt = nowMs();
  }

/* ================= 以下为 v3 原版核心直迁 ================= */
/* 材质说明（2026-12-30 沙箱实测）：MeshStandardMaterial 在兴趣卡沙箱
   WebGL1 下 program not valid（路面粉屏/物件消失），故用 MeshPhongMaterial
   承接小站版 Standard 参数：roughness→shininess、metalness→specular，
   保留镜面高光（湿路/车漆/玻璃），质感对齐小站版。 */
/* ================= Three.js 写实场景 =================
   比例（米）：车道宽 3.75；鸡侧 4 车道逆行 + 中央隔离带 + 对向 3 车道，
   路面总宽约 33 米；轿车 1.82 宽 1.45 高；鸡高约 0.55，只占半个车道。 */
var LANE_W=3.75, LANES=4;
var laneX=function(l){return (l-1.5)*LANE_W;};            // 鸡侧车道中心 -5.625..5.625
var OPP_X=[-17.9,-14.15,-10.4];                          // 对向车道中心
var ROAD_L=-22.9, ROAD_R=10.1;                            // 路面左右边缘

renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.38;

var scene=new THREE.Scene();
scene.fog=new THREE.Fog(0xa8827c,55,235);
var camera=new THREE.PerspectiveCamera(63,9/16,0.1,600);
/* 尺寸/相机由 layout() 按宿主视口与安全区统一处理 */

/* ---------- 程序化纹理 ---------- */
function cnv(w,h){var c=makeCanvas2d(w,h);return [c,c.getContext('2d')];}
function tex(c,rx,ry){
  // 离屏画布在部分宿主是单例共享的，CanvasTexture 会互相覆盖；
  // 立即快照像素为 DataTexture（RGBA/UnsignedByte = RGBA8，合规组合）
  var g=c.getContext('2d');
  var t;
  try {
    var img=g.getImageData(0,0,c.width,c.height);
    if (!img || !img.data || !img.data.length) throw new Error('empty image data');
    t=new THREE.DataTexture(img.data,c.width,c.height);
  } catch (e) {
    // 真机离屏画布 getImageData 不可用时退回 CanvasTexture，不拖垮启动
    t=new THREE.CanvasTexture(c);
  }
  t.flipY=true;
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx||1,ry||1);
  t.anisotropy=8;t.colorSpace=THREE.SRGBColorSpace;
  t.needsUpdate=true;
  return t;
}
/* 黄昏天空 */
(function(){
  var a=cnv(64,512),g=a[1],gr=g.createLinearGradient(0,0,0,512);
  gr.addColorStop(0,'#2c3a5f');gr.addColorStop(0.34,'#54618c');
  gr.addColorStop(0.55,'#a87a92');gr.addColorStop(0.76,'#e0956a');
  gr.addColorStop(0.93,'#f2b073');gr.addColorStop(1,'#f7c489');
  g.fillStyle=gr;g.fillRect(0,0,64,512);
  scene.background=tex(a[0]);
})();
/* 湿沥青：深灰 + 细骨料噪点 + 修补痕 */
function asphaltCanvas(){
  var a=cnv(512,512),g=a[1];
  g.fillStyle='#33363d';g.fillRect(0,0,512,512);
  for(var i=0;i<26000;i++){
    var v=38+Math.random()*55;
    g.fillStyle='rgba('+v+','+(v+3)+','+(v+10)+','+(0.25+Math.random()*0.6)+')';
    g.fillRect(Math.random()*512,Math.random()*512,1.6,1.6);
  }
  for(var j=0;j<40;j++){ /* 浅色骨料反光点 */
    g.fillStyle='rgba(190,198,212,'+(0.05+Math.random()*0.13)+')';
    g.fillRect(Math.random()*512,Math.random()*512,2.2,1.4);
  }
  for(var k=0;k<7;k++){ /* 轮胎磨痕/修补带 */
    g.fillStyle='rgba(18,19,24,'+(0.05+Math.random()*0.08)+')';
    var x=Math.random()*512;g.fillRect(x,0,14+Math.random()*40,512);
  }
  return a[0];
}
/* 草地边坡 */
function grassCanvas(){
  var a=cnv(256,256),g=a[1];
  g.fillStyle='#3a4630';g.fillRect(0,0,256,256);
  for(var i=0;i<9000;i++){
    var gr2=52+Math.random()*46;
    g.fillStyle='rgba('+(gr2*0.62)+','+gr2+','+(gr2*0.5)+','+(0.3+Math.random()*0.6)+')';
    g.fillRect(Math.random()*256,Math.random()*256,1.5,3.2);
  }
  for(var j=0;j<26;j++){
    g.fillStyle='rgba(96,80,52,'+(0.08+Math.random()*0.16)+')';
    g.beginPath();g.ellipse(Math.random()*256,Math.random()*256,10+Math.random()*26,5+Math.random()*10,Math.random()*3,0,6.29);g.fill();
  }
  return a[0];
}
/* 混凝土 */
function concreteCanvas(){
  var a=cnv(256,128),g=a[1];
  g.fillStyle='#8d8f92';g.fillRect(0,0,256,128);
  for(var i=0;i<6000;i++){
    var v=118+Math.random()*52;
    g.fillStyle='rgba('+v+','+v+','+(v+2)+','+(0.25+Math.random()*0.5)+')';
    g.fillRect(Math.random()*256,Math.random()*128,1.6,1.6);
  }
  g.fillStyle='rgba(60,60,64,0.35)';g.fillRect(0,124,256,4);
  return a[0];
}
/* 羽毛 */
function featherCanvas(){
  var a=cnv(256,256),g=a[1];
  g.fillStyle='#f4efe4';g.fillRect(0,0,256,256);
  for(var y=0;y<16;y++)for(var x=0;x<10;x++){
    var cx=x*28+(y%2)*14,cy=y*17;
    var gr=g.createRadialGradient(cx,cy,2,cx,cy+16,20);
    gr.addColorStop(0,'rgba(255,255,255,0.95)');
    gr.addColorStop(0.75,'rgba(238,230,214,0.9)');
    gr.addColorStop(1,'rgba(196,184,158,0.95)');
    g.fillStyle=gr;
    g.beginPath();g.ellipse(cx,cy+12,15,13,0,0,6.29);g.fill();
    g.strokeStyle='rgba(176,164,140,0.35)';g.lineWidth=1;g.stroke();
  }
  return a[0];
}
/* 光晕精灵 */
function glowCanvas(inner,outer){
  var a=cnv(128,128),g=a[1];
  var gr=g.createRadialGradient(64,64,2,64,64,64);
  gr.addColorStop(0,inner);gr.addColorStop(0.35,outer);gr.addColorStop(1,'rgba(255,220,150,0)');
  g.fillStyle=gr;g.fillRect(0,0,128,128);
  return a[0];
}
var glowTex=tex(glowCanvas('rgba(255,246,205,1)','rgba(255,214,140,0.42)'));
var sunTex=tex(glowCanvas('rgba(255,226,170,1)','rgba(255,150,80,0.38)'));

/* ---------- 光照 ---------- */
scene.add(new THREE.HemisphereLight(0x9db1d6,0x5c4a3a,1.18*Math.PI));
var sun=new THREE.DirectionalLight(0xffb877,1.68*Math.PI);
sun.position.set(-38,30,-70);
sun.castShadow=true;
sun.shadow.mapSize.set(1024,1024);
sun.shadow.camera.left=-34;sun.shadow.camera.right=26;
sun.shadow.camera.top=46;sun.shadow.camera.bottom=-26;
sun.shadow.camera.near=10;sun.shadow.camera.far=190;
sun.shadow.bias=-0.0006;
scene.add(sun);scene.add(sun.target);
var fill=new THREE.DirectionalLight(0x7d90bd,0.32*Math.PI);
fill.position.set(30,42,50);scene.add(fill);

/* 落日 + 云 + 远山 */
(function(){
  var sm=new THREE.Sprite(new THREE.SpriteMaterial({map:sunTex,transparent:true,depthWrite:false,fog:false}));
  sm.position.set(-52,22,-290);sm.scale.set(165,165,1);scene.add(sm);
  var core=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,transparent:true,depthWrite:false,fog:false}));
  core.position.set(-52,20,-288);core.scale.set(46,46,1);scene.add(core);
  /* 云层 */
  var a=cnv(256,128),g=a[1];
  for(var i=0;i<34;i++){
    var x=30+Math.random()*196,y=44+Math.random()*40,r=16+Math.random()*34;
    var gr=g.createRadialGradient(x,y,1,x,y,r);
    gr.addColorStop(0,'rgba(255,214,190,0.30)');gr.addColorStop(1,'rgba(255,214,190,0)');
    g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,6.29);g.fill();
  }
  var cloudTex=tex(a[0]);
  [[-90,64,-300,240,64],[70,84,-310,280,72],[-10,104,-320,320,80],[120,52,-295,190,52]].forEach(function(p){
    var s=new THREE.Sprite(new THREE.SpriteMaterial({map:cloudTex,transparent:true,depthWrite:false,fog:false,opacity:0.55,color:0xe6c4b4}));
    s.position.set(p[0],p[1],p[2]);s.scale.set(p[3],p[4],1);scene.add(s);
  });
  /* 远山剪影 */
  var m=cnv(1024,160),mg=m[1];
  mg.clearRect(0,0,1024,160);
  function ridge(base,amp,col,seed){
    mg.fillStyle=col;mg.beginPath();mg.moveTo(0,160);
    for(var x=0;x<=1024;x+=16){
      var y=base-Math.abs(Math.sin(x*0.008+seed))*amp-Math.sin(x*0.021+seed*2)*amp*0.35;
      mg.lineTo(x,y);
    }
    mg.lineTo(1024,160);mg.closePath();mg.fill();
  }
  ridge(112,58,'rgba(84,84,112,0.75)',1.7);
  ridge(132,44,'rgba(58,60,88,0.92)',4.2);
  var mt=tex(m[0]);mt.wrapS=mt.wrapT=THREE.ClampToEdgeWrapping;
  var mtn=new THREE.Mesh(new THREE.PlaneGeometry(720,112),
    new THREE.MeshBasicMaterial({map:mt,transparent:true,fog:false,depthWrite:false}));
  mtn.position.set(-20,26,-300);scene.add(mtn);
})();

/* ---------- 地面与路面 ---------- */
var scrollTex=[]; /* {t,per} 随距离滚动的纹理 */
function regScroll(t,per){scrollTex.push({t:t,per:per});return t;}
(function(){
  var grassT=regScroll(tex(grassCanvas(),26,60),7);
  var grass=new THREE.Mesh(new THREE.PlaneGeometry(420,420),
    new THREE.MeshPhongMaterial({map:grassT,color:0x5f6a58,shininess:2,specular:0x0f0f0f}));
  grass.rotation.x=-Math.PI/2;grass.position.set(-6,-0.06,-150);
  grass.receiveShadow=true;scene.add(grass);

  var asphT=regScroll(tex(asphaltCanvas(),9,90),4.67);
  var road=new THREE.Mesh(new THREE.PlaneGeometry(ROAD_R-ROAD_L,420),
    new THREE.MeshPhongMaterial({map:asphT,color:0xc9cdd6,shininess:52,specular:0x363636}));
  road.rotation.x=-Math.PI/2;
  road.position.set((ROAD_L+ROAD_R)/2,0,-150);
  road.receiveShadow=true;scene.add(road);

  /* 湿路夕阳反光带 */
  var a=cnv(128,16),g=a[1];
  var gr=g.createLinearGradient(0,0,128,0);
  gr.addColorStop(0,'rgba(255,160,90,0)');gr.addColorStop(0.5,'rgba(255,170,100,0.10)');
  gr.addColorStop(1,'rgba(255,160,90,0)');
  g.fillStyle=gr;g.fillRect(0,0,128,16);
  var sheen=new THREE.Mesh(new THREE.PlaneGeometry(17,420),
    new THREE.MeshBasicMaterial({map:tex(a[0]),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:0.85}));
  sheen.rotation.x=-Math.PI/2;sheen.position.set(-5,0.015,-150);scene.add(sheen);
})();

/* 车道线：虚线用带透明的条带纹理滚动 */
function dashStrip(x,color,opacity){
  var a=cnv(16,128),g=a[1];
  g.clearRect(0,0,16,128);
  g.fillStyle=color;g.fillRect(1,0,14,58);       /* 6m 线 + 9m 空（周期 15m 纹理高对应） */
  g.fillStyle='rgba(60,60,60,0.25)';
  for(var i=0;i<130;i++)g.fillRect(Math.random()*16,Math.random()*58,1.6,1.6); /* 磨损 */
  var t=regScroll(tex(a[0],1,28),15);
  var m=new THREE.Mesh(new THREE.PlaneGeometry(0.16,420),
    new THREE.MeshBasicMaterial({map:t,transparent:true,opacity:opacity,depthWrite:false}));
  m.rotation.x=-Math.PI/2;m.position.set(x,0.02,-150);scene.add(m);
  return m;
}
function solidStrip(x,w,color,opacity){
  var m=new THREE.Mesh(new THREE.PlaneGeometry(w,420),
    new THREE.MeshBasicMaterial({color:color,transparent:true,opacity:opacity,depthWrite:false}));
  m.rotation.x=-Math.PI/2;m.position.set(x,0.02,-150);scene.add(m);
}
/* 鸡侧车道虚线 */
for(var li=1;li<LANES;li++)dashStrip((li-2)*LANE_W,'rgba(238,238,228,0.92)',0.9);
/* 对向车道虚线 */
dashStrip(-16.02,'rgba(238,238,228,0.9)',0.85);
dashStrip(-12.28,'rgba(238,238,228,0.9)',0.85);
/* 边缘实线：鸡侧右黄线、隔离带侧白线、对向左白线 */
solidStrip(7.55,0.18,0xf2c14e,0.95);
solidStrip(-7.55,0.16,0xecece2,0.9);
solidStrip(-20.2,0.16,0xecece2,0.85);
solidStrip(9.9,0.14,0xecece2,0.7);

/* ---------- 路侧设施（循环回收） ---------- */
var recyclers=[]; /* {obj,spacing} */
function recycle(obj,spacing){recyclers.push({obj:obj,spacing:spacing});scene.add(obj);return obj;}
var metalMat=new THREE.MeshPhongMaterial({color:0x8f979f,shininess:52,specular:0xdddddd});
var darkMetal=new THREE.MeshPhongMaterial({color:0x4b5158,shininess:45,specular:0xb8b8b8});
var concT=tex(concreteCanvas(),1,1);
var concMat=new THREE.MeshPhongMaterial({map:concT,shininess:7,specular:0x0f0f0f});

/* 护栏：横梁长条 + 立柱循环 */
function guardrail(x){
  [0.42,0.68].forEach(function(h){
    var rail=new THREE.Mesh(new THREE.BoxGeometry(0.06,0.21,420),metalMat);
    rail.position.set(x,h,-150);scene.add(rail);
  });
  var postGeo=new THREE.BoxGeometry(0.14,0.78,0.14);
  for(var i=0;i<12;i++){
    var p=new THREE.Mesh(postGeo,darkMetal);
    p.position.set(x+(x>0?0.22:-0.22),0.39,12-i*18);
    recycle(p,216);
    var refl=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.09,0.16),
      new THREE.MeshBasicMaterial({color:0xff5a3c}));
    refl.position.set(x+(x>0?-0.06:0.06),0.70,0);p.add(refl);
    refl.position.y=0.31;
  }
}
guardrail(10.55);guardrail(-23.3);

/* 中央隔离带：混凝土防撞墩连续 + 上方防眩板 */
(function(){
  var segGeo=new THREE.BoxGeometry(0.62,0.95,18);
  for(var i=0;i<12;i++){
    var s=new THREE.Mesh(segGeo,concMat);
    s.position.set(-8.55,0.475,14-i*18);
    s.castShadow=true;s.receiveShadow=true;
    recycle(s,216);
    var cap=new THREE.Mesh(new THREE.BoxGeometry(0.30,0.16,18),concMat);
    cap.position.y=0.55;s.add(cap);
  }
  var boardMat=new THREE.MeshPhongMaterial({color:0x274a3a,shininess:14,specular:0x0f0f0f});
  var boardGeo=new THREE.BoxGeometry(0.05,0.46,1.5);
  for(var j=0;j<20;j++){
    var b=new THREE.Mesh(boardGeo,boardMat);
    b.position.set(-8.55,1.32,12-j*10.8);
    recycle(b,216);
  }
})();

/* 路灯：双侧高杆，灯头辉光 */
function streetLights(x,armDir,phase){
  var poleGeo=new THREE.CylinderGeometry(0.09,0.13,10.5,8);
  for(var i=0;i<7;i++){
    var grp=new THREE.Group();
    var pole=new THREE.Mesh(poleGeo,darkMetal);
    pole.position.y=5.25;pole.castShadow=true;grp.add(pole);
    var arm=new THREE.Mesh(new THREE.BoxGeometry(2.6,0.12,0.12),darkMetal);
    arm.position.set(armDir*1.25,10.45,0);grp.add(arm);
    var head=new THREE.Mesh(new THREE.BoxGeometry(0.85,0.14,0.34),
      new THREE.MeshPhongMaterial({color:0x33383f,
        emissive:0xffc98a,emissiveIntensity:0.9,shininess:45,specular:0xa2a2a2}));
    head.position.set(armDir*2.45,10.38,0);grp.add(head);
    var glow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,transparent:true,
      depthWrite:false,opacity:0.75}));
    glow.position.set(armDir*2.45,10.3,0);glow.scale.set(4.6,4.6,1);grp.add(glow);
    grp.position.set(x,0,phase-i*42);
    recycle(grp,294);
  }
}
streetLights(11.6,-1,6);
streetLights(-24.4,1,-15);

/* 路边松树剪影（黄昏暗色针叶） */
(function(){
  var trunkMat=new THREE.MeshPhongMaterial({color:0x2e2620,shininess:2,specular:0x0f0f0f});
  var pineMats=[0x1e2b20,0x24331f,0x1b281e].map(function(c){
    return new THREE.MeshPhongMaterial({color:c,shininess:2,specular:0x0f0f0f});});
  function tree(x,z,s){
    var grp=new THREE.Group();
    var trunk=new THREE.Mesh(new THREE.CylinderGeometry(0.10*s,0.18*s,2.2*s,7),trunkMat);
    trunk.position.y=1.1*s;grp.add(trunk);
    for(var i=0;i<3;i++){
      var cone=new THREE.Mesh(new THREE.ConeGeometry((1.65-i*0.38)*s,2.9*s,9),pineMats[i%3]);
      cone.position.set((Math.random()-0.5)*0.22*s,(2.7+i*1.35)*s,(Math.random()-0.5)*0.22*s);
      grp.add(cone);
    }
    grp.position.set(x,0,z);recycle(grp,300);
  }
  for(var i=0;i<9;i++){
    tree(18+Math.random()*12,10-i*33-Math.random()*9,1.0+Math.random()*1.1);
    tree(-31-Math.random()*13,2-i*33-Math.random()*9,1.0+Math.random()*1.2);
  }
})();

/* 龙门架 + 路牌 */
function signCanvas(lines,bg){
  var a=cnv(1024,256),g=a[1];
  g.fillStyle=bg;g.fillRect(0,0,1024,256);
  g.strokeStyle='rgba(255,255,255,0.95)';g.lineWidth=8;
  g.strokeRect(14,14,996,228);
  g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';
  g.font='900 92px "PingFang SC","Microsoft YaHei",sans-serif';
  g.fillText(lines[0],512,lines[1]?88:128);
  if(lines[1]){g.font='700 58px "PingFang SC","Microsoft YaHei",sans-serif';g.fillText(lines[1],512,188);}
  return a[0];
}
var gantries=[];
(function(){
  var signT=tex(signCanvas(['小鸡跌下车 快救它'],'#1d6b45'));
  signT.wrapS=signT.wrapT=THREE.ClampToEdgeWrapping;
  for(var k=0;k<2;k++){
    var grp=new THREE.Group();
    [-8.2,10.2].forEach(function(x){
      var leg=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.26,7.6,10),darkMetal);
      leg.position.set(x,3.8,0);leg.castShadow=true;grp.add(leg);
    });
    var beam=new THREE.Mesh(new THREE.BoxGeometry(19.4,0.5,0.4),darkMetal);
    beam.position.set(1,7.35,0);grp.add(beam);
    var beam2=new THREE.Mesh(new THREE.BoxGeometry(19.4,0.22,0.22),darkMetal);
    beam2.position.set(1,6.55,0);grp.add(beam2);
    for(var i=0;i<12;i++){
      var diag=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.95,0.09),darkMetal);
      diag.position.set(-7.6+i*1.58,6.95,0);diag.rotation.z=(i%2?0.6:-0.6);grp.add(diag);
    }
    var sign=new THREE.Mesh(new THREE.BoxGeometry(9.6,2.4,0.14),
      [darkMetal,darkMetal,darkMetal,darkMetal,
       new THREE.MeshPhongMaterial({map:signT,shininess:40,specular:0x1d1d1d}),
       darkMetal]);
    sign.position.set(0.6,5.15,0);sign.castShadow=true;grp.add(sign);
    grp.position.z=-95-k*190;
    recycle(grp,380);gantries.push(grp);
  }
})();

/* HOT WINGS 广告牌 */
(function(){
  var a=cnv(512,320),g=a[1];
  var gr=g.createLinearGradient(0,0,0,320);
  gr.addColorStop(0,'#2b1c26');gr.addColorStop(1,'#170f18');
  g.fillStyle=gr;g.fillRect(0,0,512,320);
  g.strokeStyle='#ff8c42';g.lineWidth=10;g.strokeRect(12,12,488,296);
  g.textAlign='center';
  g.fillStyle='#ffb347';g.font='900 118px sans-serif';g.fillText('HOT',256,138);
  g.fillStyle='#ff5d47';g.fillText('WINGS',256,258);
  var bt=tex(a[0]);bt.wrapS=bt.wrapT=THREE.ClampToEdgeWrapping;
  for(var k=0;k<2;k++){
    var grp=new THREE.Group();
    var side=k===0?1:-1;
    var pole=new THREE.Mesh(new THREE.CylinderGeometry(0.20,0.26,7.2,10),darkMetal);
    pole.position.y=3.6;pole.castShadow=true;grp.add(pole);
    var board=new THREE.Mesh(new THREE.BoxGeometry(8.4,5.25,0.22),
      [darkMetal,darkMetal,darkMetal,darkMetal,
       new THREE.MeshPhongMaterial({map:bt,emissive:0xffffff,
         emissiveMap:bt,emissiveIntensity:0.34,shininess:45,specular:0x202020}),
       darkMetal]);
    board.position.y=9.4;board.castShadow=true;grp.add(board);
    grp.position.set(side>0?17.5:-30.5,0,-150-k*260);
    grp.rotation.y=side>0?-0.16:0.16;
    recycle(grp,520);
  }
})();

/* ---------- 车辆（程序化建模，真实尺寸） ---------- */
var CAR_PAINTS=[0xb8bcc2,0x2e3238,0x7d1f24,0x1f3f6e,0xe8e6e0,0x3d4a55,0x8c9299,
                0x5d2a35,0x274e43,0xc7c9cc,0x24304a,0x6e1f1f];
var glassMat=new THREE.MeshPhongMaterial({color:0x2a3c50,emissive:0x101c2a,emissiveIntensity:0.55,shininess:79,specular:0xf0f0f0});
var tireMat=new THREE.MeshPhongMaterial({color:0x141519,shininess:5,specular:0x0f0f0f});
var hubMat=new THREE.MeshPhongMaterial({color:0xb9bec6,shininess:63,specular:0xf0f0f0});
var chromeMat=new THREE.MeshPhongMaterial({color:0xd6dae0,shininess:70,specular:0x100100100});
var blackTrim=new THREE.MeshPhongMaterial({color:0x1d1f24,shininess:27,specular:0x3e3e3e});
var headlampMat=new THREE.MeshPhongMaterial({color:0xfff3cf,emissive:0xffe9ae,emissiveIntensity:2.6,shininess:18,specular:0x0f0f0f});
var tailMat=new THREE.MeshPhongMaterial({color:0x7d1216,emissive:0xd81f26,emissiveIntensity:1.5,shininess:18,specular:0x0f0f0f});
var plateMat=new THREE.MeshPhongMaterial({color:0xe8edf4,shininess:54,specular:0x262626});
var plateBlue=new THREE.MeshPhongMaterial({color:0x1c4f9c,shininess:54,specular:0x262626});

var wheelGeo=new THREE.CylinderGeometry(0.335,0.335,0.23,20);
wheelGeo.rotateZ(Math.PI/2);
var hubGeo=new THREE.CylinderGeometry(0.17,0.17,0.24,14);
hubGeo.rotateZ(Math.PI/2);

function profileGeo(pts,width,bevel){
  var sh=new THREE.Shape();
  sh.moveTo(pts[0][0],pts[0][1]);
  for(var i=1;i<pts.length;i++)sh.lineTo(pts[i][0],pts[i][1]);
  sh.closePath();
  var geo=new THREE.ExtrudeGeometry(sh,{depth:width-bevel*2,bevelEnabled:true,
    bevelThickness:bevel,bevelSize:bevel*0.85,bevelSegments:2,steps:1});
  geo.rotateY(-Math.PI/2);            /* 形状x(车长,前+)→世界z+；挤出z(车宽)→世界x- */
  geo.translate(width/2-bevel,0,0);
  return geo;
}
var sedanBody=profileGeo([[-2.28,0.30],[-2.30,0.72],[-1.95,0.86],[-0.9,0.90],
  [0.85,0.88],[1.85,0.78],[2.26,0.60],[2.30,0.34]],1.82,0.07);
var sedanCabin=profileGeo([[-1.42,0.86],[-1.02,1.36],[-0.25,1.45],[0.55,1.40],
  [1.18,0.88]],1.62,0.06);
var suvBody=profileGeo([[-2.32,0.34],[-2.34,0.98],[-1.7,1.06],[0.95,1.04],
  [1.95,0.94],[2.32,0.72],[2.34,0.36]],1.90,0.07);
var suvCabin=profileGeo([[-2.05,1.02],[-1.95,1.72],[-0.2,1.78],[0.72,1.72],
  [1.42,1.05]],1.72,0.06);

function addWheels(grp,halfTrack,zf,zr,r){
  [[-halfTrack,zf],[halfTrack,zf],[-halfTrack,zr],[halfTrack,zr]].forEach(function(p){
    var w=new THREE.Mesh(wheelGeo,tireMat);
    w.scale.set(1,r/0.335,r/0.335);
    w.position.set(p[0],r,p[1]);w.castShadow=true;grp.add(w);
    var hub=new THREE.Mesh(hubGeo,hubMat);
    hub.scale.copy(w.scale);hub.position.copy(w.position);grp.add(hub);
  });
}
function lampGlow(grp,x,y,z,scale,color,opacity){
  var s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,transparent:true,
    depthWrite:false,opacity:opacity,color:color,blending:THREE.AdditiveBlending}));
  s.position.set(x,y,z);s.scale.set(scale,scale,1);grp.add(s);
}
/* 车头灯在湿路面的光池 */
var poolTex=(function(){
  var a=cnv(128,256),g=a[1];
  var gr=g.createRadialGradient(64,40,4,64,110,130);
  gr.addColorStop(0,'rgba(255,232,175,0.55)');
  gr.addColorStop(0.5,'rgba(255,214,140,0.20)');
  gr.addColorStop(1,'rgba(255,210,140,0)');
  g.fillStyle=gr;g.fillRect(0,0,128,256);
  var t=tex(a[0]);t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;return t;
})();

function buildCar(kind){
  var grp=new THREE.Group();
  var paint=new THREE.MeshPhongMaterial({
    color:CAR_PAINTS[Math.floor(Math.random()*CAR_PAINTS.length)],shininess:61,specular:0xb8b8b8});
  paint.userData.own=true;
  var frontZ,halfW,lampY,lampX;
  if(kind==='truck'){
    var cab=new THREE.Mesh(new THREE.BoxGeometry(2.44,1.72,1.9),paint);
    cab.position.set(0,1.32,2.55);cab.castShadow=true;grp.add(cab);
    var shield=new THREE.Mesh(new THREE.BoxGeometry(2.18,0.92,0.08),glassMat);
    shield.position.set(0,1.72,3.52);shield.rotation.x=0.10;grp.add(shield);
    var cargo=new THREE.Mesh(new THREE.BoxGeometry(2.54,2.62,5.6),
      new THREE.MeshPhongMaterial({color:0xd9d5cc,shininess:36,specular:0x505050}));
    cargo.position.set(0,1.95,-1.35);cargo.castShadow=true;grp.add(cargo);
    var bumper=new THREE.Mesh(new THREE.BoxGeometry(2.5,0.42,0.18),blackTrim);
    bumper.position.set(0,0.42,3.55);grp.add(bumper);
    addWheels(grp,1.02,2.45,-2.6,0.46);
    frontZ=3.56;halfW=1.22;lampY=0.82;lampX=0.88;
  }else{
    var suv=kind==='suv';
    var body=new THREE.Mesh(suv?suvBody:sedanBody,paint);
    body.castShadow=true;grp.add(body);
    var cabin=new THREE.Mesh(suv?suvCabin:sedanCabin,glassMat);
    cabin.castShadow=true;grp.add(cabin);
    /* B柱与车顶同色条 */
    var roof=new THREE.Mesh(new THREE.BoxGeometry(suv?1.58:1.48,0.07,suv?1.9:1.15),paint);
    roof.position.set(0,suv?1.80:1.47,suv?-0.55:-0.05);grp.add(roof);
    addWheels(grp,0.80,1.48,-1.48,0.335);
    frontZ=2.31;halfW=suv?0.95:0.91;lampY=suv?0.86:0.68;lampX=0.63;
    /* 后视镜 */
    [-1,1].forEach(function(sd){
      var mir=new THREE.Mesh(new THREE.BoxGeometry(0.24,0.13,0.10),paint);
      mir.position.set(sd*(halfW+0.10),suv?1.28:1.06,0.92);grp.add(mir);
    });
  }
  /* 格栅 / 保险杠 / 车牌 */
  var grille=new THREE.Mesh(new THREE.BoxGeometry(halfW*1.05,0.20,0.06),blackTrim);
  grille.position.set(0,lampY-0.04,frontZ);grp.add(grille);
  var chrome=new THREE.Mesh(new THREE.BoxGeometry(halfW*1.05,0.045,0.065),chromeMat);
  chrome.position.set(0,lampY+0.05,frontZ);grp.add(chrome);
  var plate=new THREE.Mesh(new THREE.BoxGeometry(0.46,0.15,0.03),plateMat);
  plate.position.set(0,0.40,frontZ+0.01);grp.add(plate);
  var pblue=new THREE.Mesh(new THREE.BoxGeometry(0.46,0.05,0.032),plateBlue);
  pblue.position.set(0,0.455,frontZ+0.01);grp.add(pblue);
  /* 车头灯 + 光晕 + 路面光池 */
  [-1,1].forEach(function(sd){
    var lamp=new THREE.Mesh(new THREE.BoxGeometry(0.40,0.15,0.07),headlampMat);
    lamp.position.set(sd*lampX,lampY,frontZ);lamp.rotation.y=-sd*0.16;grp.add(lamp);
    lampGlow(grp,sd*lampX,lampY,frontZ+0.25,1.85,0xffe2a8,0.85);
  });
  var pool=new THREE.Mesh(new THREE.PlaneGeometry(4.6,10),
    new THREE.MeshBasicMaterial({map:poolTex,transparent:true,depthWrite:false,
      blending:THREE.AdditiveBlending,opacity:0.8}));
  pool.rotation.x=-Math.PI/2;pool.position.set(0,0.03,frontZ+4.4);grp.add(pool);
  /* 尾灯 */
  var rearZ=kind==='truck'?-4.16:-2.31;
  [-1,1].forEach(function(sd){
    var tl=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.14,0.06),tailMat);
    tl.position.set(sd*lampX,kind==='truck'?0.85:lampY+0.08,rearZ);grp.add(tl);
    lampGlow(grp,sd*lampX,kind==='truck'?0.85:lampY+0.08,rearZ-0.2,1.05,0xff5040,0.55);
  });
  grp.userData.frontZ=frontZ;
  return grp;
}

/* 路锥 */
function buildCone(){
  var grp=new THREE.Group();
  var orange=new THREE.MeshPhongMaterial({color:0xd95f22,shininess:31,specular:0x161616});orange.userData.own=true;
  var cone=new THREE.Mesh(new THREE.CylinderGeometry(0.045,0.19,0.72,16),orange);
  cone.position.y=0.38;cone.castShadow=true;grp.add(cone);
  var band=new THREE.Mesh(new THREE.CylinderGeometry(0.105,0.14,0.18,16),
    new THREE.MeshPhongMaterial({color:0xf2f2ee,
      emissive:0xffffff,emissiveIntensity:0.18,shininess:58,specular:0x292929}));
  band.position.y=0.44;grp.add(band);
  var base=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.045,0.42),orange);
  base.position.y=0.025;grp.add(base);
  return grp;
}

/* ---------- 鸡 A 圆润团子风：分层羽片翅膀/分叉尾扇/背羽行，合并几何 ---------- */
function scallopTexture(strong){
  var a=cnv(256,256),g=a[1];
  g.fillStyle=strong?'#f4efe4':'#fbf8f1';g.fillRect(0,0,256,256);
  for(var y=0;y<16;y++)for(var x=0;x<10;x++){
    var cx=x*28+(y%2)*14,cy=y*17;
    var gr=g.createRadialGradient(cx,cy,2,cx,cy+16,20);
    if(strong){
      gr.addColorStop(0,'rgba(255,255,255,0.95)');
      gr.addColorStop(0.75,'rgba(238,230,214,0.9)');
      gr.addColorStop(1,'rgba(196,184,158,0.95)');
    }else{
      gr.addColorStop(0,'rgba(255,255,255,0.55)');
      gr.addColorStop(0.78,'rgba(248,244,236,0.22)');
      gr.addColorStop(1,'rgba(226,216,196,0.34)');
    }
    g.fillStyle=gr;
    g.beginPath();g.ellipse(cx,cy+12,15,13,0,0,6.29);g.fill();
    g.strokeStyle=strong?'rgba(176,164,140,0.35)':'rgba(196,184,160,0.11)';
    g.lineWidth=1;g.stroke();
  }
  return a[0];
}
var bodyTex=tex(scallopTexture(false),3,2);

function phong(o){return new THREE.MeshPhongMaterial(o);}
function featherMat(shin){
  /* 羽片：顶点色渐变 + 双面 + 低高光，形体光影为主，无贴图 */
  return phong({vertexColors:true,side:THREE.DoubleSide,
    shininess:shin==null?7:shin,specular:0x2a2018});
}
function bodyMat(shin){
  return phong({map:bodyTex,vertexColors:true,
    shininess:shin==null?6:shin,specular:0x241c14});
}

/* ============ 羽片几何：弯曲叶形片，顶点色 基→尖 渐变 + 中央羽轴 ============ */
var featherCache={};
function featherGeo(len,wid,bend,camber,cBase,cTip,tipBand,fullness){
  var key=[len,wid,bend,camber,cBase,cTip,tipBand||0,fullness||0].join('|');
  if(featherCache[key])return featherCache[key];
  var segL=6,segW=4,pos=[],col=[],idx=[];
  var base=new THREE.Color(cBase),tip=new THREE.Color(cTip);
  var band=tipBand?new THREE.Color(tipBand):null;
  var tmp=new THREE.Color();
  for(var i=0;i<=segL;i++){
    var t=i/segL;
    /* 宽度剖面：根部窄、中段饱满、尖部收拢（fullness 越大越圆钝） */
    var wp=Math.pow(Math.sin(Math.PI*(0.06+0.86*t)),0.72-(fullness||0)*0.42);
    wp=Math.max(wp,(fullness||0)*0.34*Math.max(0,(t-0.78)/0.22));
    if(t>0.92)wp*=1-(t-0.92)/0.08*(0.55-(fullness||0)*0.30);
    var halfW=wid*0.5*Math.max(wp,0.03);
    var y=len*t*(1-bend*0.16*t);
    var zBend=-bend*len*t*t;                     /* 沿长度向后弯 */
    for(var j=0;j<=segW;j++){
      var u=j/segW*2-1;                          /* -1..1 横向 */
      var x=u*halfW;
      var z=zBend+camber*wid*(1-u*u)*0.38;       /* 横向拱起，中央羽轴隆起 */
      pos.push(x,y,z);
      tmp.copy(base).lerp(tip,Math.pow(t,0.85));
      if(band&&t>0.80)tmp.lerp(band,Math.min(1,(t-0.80)/0.20)*0.85);
      var shaft=1-Math.abs(u);                   /* 羽轴亮线 */
      var shade=0.94+0.10*shaft*shaft-0.05*Math.abs(u);
      col.push(Math.min(1,tmp.r*shade),Math.min(1,tmp.g*shade),Math.min(1,tmp.b*shade));
    }
  }
  for(var a=0;a<segL;a++)for(var b=0;b<segW;b++){
    var p=a*(segW+1)+b,q=p+segW+1;
    idx.push(p,q,p+1,q,q+1,p+1);
  }
  var geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  geo.setIndex(idx);geo.computeVertexNormals();
  featherCache[key]=geo;return geo;
}
/* 羽片定向：长度轴 +Y 对齐 dir，法线尽量朝 normalHint */
var _y=new THREE.Vector3(),_z=new THREE.Vector3(),_x=new THREE.Vector3(),_m=new THREE.Matrix4();
function placeFeather(mesh,px,py,pz,dir,normalHint){
  mesh.position.set(px,py,pz);
  _y.copy(dir).normalize();
  _z.copy(normalHint).addScaledVector(_y,-normalHint.dot(_y)).normalize();
  _x.crossVectors(_y,_z);
  _m.makeBasis(_x,_y,_z);
  mesh.quaternion.setFromRotationMatrix(_m);
  mesh.castShadow=true;
  return mesh;
}
function addFeather(parent,mat,len,wid,bend,camber,cBase,cTip,tipBand,fullness,
                    px,py,pz,dir,normalHint){
  var mesh=new THREE.Mesh(featherGeo(len,wid,bend,camber,cBase,cTip,tipBand,fullness),mat);
  placeFeather(mesh,px,py,pz,dir,normalHint);
  parent.add(mesh);return mesh;
}
function V(x,y,z){return new THREE.Vector3(x,y,z);}

/* ============ 躯干：球体顶点变形（收尾/挺胸/压底）+ 顶点色渐变斑驳 ============ */
function bodyGeo(rx,ry,rz,opt){
  opt=opt||{};
  var geo=new THREE.SphereGeometry(1,26,19);
  var p=geo.attributes.position,col=[];
  var cBack=new THREE.Color(opt.back),cBelly=new THREE.Color(opt.belly);
  var cRump=new THREE.Color(opt.rump||opt.back),tmp=new THREE.Color();
  var v=new THREE.Vector3();
  for(var i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);
    var nz=v.z,ny=v.y;
    var taper=1-(opt.taper||0.16)*Math.max(0,nz);        /* 向尾收窄 */
    var breast=1+(opt.breast||0.10)*Math.max(0,-nz)*Math.max(0,0.4-ny);
    var x=v.x*rx*taper*breast;
    var y=v.y*ry+(opt.rumpLift||0.03)*Math.max(0,nz)*Math.max(0,ny);
    if(ny<-0.55)y=(-0.55+(ny+0.55)*0.45)*ry;             /* 压平腹底 */
    var z=v.z*rz;
    p.setXYZ(i,x,y,z);
    var bellyMix=THREE.MathUtils.clamp(0.5-ny*0.85,0,1);
    tmp.copy(cBack).lerp(cBelly,bellyMix*bellyMix);
    if(nz>0.35)tmp.lerp(cRump,(nz-0.35)*0.55);           /* 臀部暖色过渡 */
    var mottle=0.965+0.05*Math.abs(Math.sin(v.x*23.7+v.y*31.1+v.z*17.3));
    var band=1-0.028*Math.max(0,Math.sin(nz*14+ny*3));   /* 隐约羽层横纹 */
    col.push(Math.min(1,tmp.r*mottle*band),Math.min(1,tmp.g*mottle*band),
             Math.min(1,tmp.b*mottle*band));
  }
  geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  geo.computeVertexNormals();
  return geo;
}
function ball(r,mat,sx,sy,sz,x,y,z,parent,seg){
  var m=new THREE.Mesh(new THREE.SphereGeometry(r,seg||16,seg?Math.round(seg*0.75):12),mat);
  m.scale.set(sx,sy,sz);m.position.set(x,y,z);m.castShadow=true;
  if(parent)parent.add(m);
  return m;
}
/* 水滴形（肉垂/大腿）：球体下端拉尖 */
function teardrop(r,mat,sx,sy,sz,x,y,z,parent){
  var geo=new THREE.SphereGeometry(r,16,13),p=geo.attributes.position;
  for(var i=0;i<p.count;i++){
    var vy=p.getY(i)/r;
    if(vy<0){var s=1+vy*0.42;p.setX(i,p.getX(i)*s);p.setZ(i,p.getZ(i)*s);}
  }
  geo.computeVertexNormals();
  var m=new THREE.Mesh(geo,mat);
  m.scale.set(sx,sy,sz);m.position.set(x,y,z);m.castShadow=true;
  if(parent)parent.add(m);
  return m;
}

/* ============ 翅膀：覆羽 2 层 + 次级飞羽 + 初级飞羽，全部独立羽片分层 ============ */
function buildWing(side,spec,mat,capMat){
  var pivot=new THREE.Group();
  pivot.position.set(side*0.155,0.42,-0.03);            /* 与正式版枢轴一致 */
  /* 肩部羽盖：遮住羽片根部接缝 */
  ball(0.068,capMat,0.46,0.58,0.95,side*0.016,-0.006,0.020,pivot,16);
  var nHint=V(side*0.25,1,0.42);
  var rows=[
    {n:spec.covert2,len:spec.len*0.44,wid:spec.wid*1.08,arm:0.52,back:0.96,out:0.15,lift:0.030,dy:0.030,dz:-0.050},
    {n:spec.covert1,len:spec.len*0.56,wid:spec.wid*1.12,arm:0.70,back:0.98,out:0.21,lift:0.020,dy:0.008,dz:-0.010},
    {n:spec.second,len:spec.len*0.80,wid:spec.wid,     arm:0.86,back:1.00,out:0.31,lift:0.010,dy:-0.014,dz:0.032},
    {n:spec.primary,len:spec.len,     wid:spec.wid*0.95,arm:1.00,back:0.94,out:0.38,lift:0.000,dy:-0.034,dz:0.078,band:true}
  ];
  rows.forEach(function(row,ri){
    for(var i=0;i<row.n;i++){
      var f=row.n===1?0.5:i/(row.n-1);                   /* 0=靠身 1=翼尖 */
      var bx=side*(0.015+spec.arm*row.arm*f);
      var by=row.dy+0.030*f-f*f*0.055;                   /* 翼面微拱后垂 */
      var bz=row.dz+0.085*f;
      var out=row.out*(0.35+0.85*f),back=row.back*(1.05-0.30*f);
      var dir=V(side*out,-0.40-0.14*f,back);
      var len=row.len*(0.82+0.34*f);                     /* 外侧羽更长，翼尖成叉口 */
      addFeather(pivot,mat,len,row.wid,spec.bend,0.55,
        spec.cBase,spec.cTip,row.band?spec.tipBand:null,spec.fullness,
        bx,by+row.lift,bz,dir,nHint);
    }
  });
  return pivot;
}

/* ============ 尾羽：扇形分叉上翘（中央留 V 形缺口或弧线收拢） ============ */
function buildTail(spec,mat){
  var tail=new THREE.Group();
  tail.position.set(0,0.44,0.24);                        /* 与正式版枢轴一致 */
  var n=spec.n;
  for(var i=0;i<n;i++){
    var f=n===1?0:(i/(n-1))*2-1;                         /* -1..1 */
    var ang=f*spec.spread;
    var notch=spec.fork?(1-Math.abs(f)):0;               /* fork: 中央短、外侧长 */
    var len=spec.len*(spec.fork?(0.72+0.42*Math.abs(f)):(1-0.20*Math.abs(f)));
    var dir=V(Math.sin(ang),Math.cos(ang)*spec.up,spec.back);
    addFeather(tail,mat,len,spec.wid,spec.bend,0.6,
      spec.cBase,spec.cTip,spec.tipBand,spec.fullness,
      Math.sin(ang)*0.055,0.010-Math.abs(f)*0.012,0.010*Math.abs(f),
      dir,V(Math.sin(ang)*0.4,0.38,1));
  }
  /* 尾基覆羽一圈，遮根部 */
  for(var j=0;j<5;j++){
    var fj=(j/4)*2-1;
    addFeather(tail,mat,spec.len*0.38,spec.wid*1.30,0.35,0.6,
      spec.cBase,spec.cTip,null,spec.fullness,
      fj*0.075,-0.015,0.030,V(fj*0.55,0.72,0.72),V(fj*0.3,0.4,1));
  }
  return tail;
}

/* ============ 背部羽片层：背面视角的主视觉，行行叠压指向尾 ============ */
function buildBackPlates(bodyG,spec,mat){
  for(var r=0;r<spec.rows;r++){
    var z=-0.10+r*0.105, y=spec.topY-r*0.018;
    var half=spec.halfW*(1-r*0.10);
    for(var i=0;i<spec.per;i++){
      var f=spec.per===1?0:(i/(spec.per-1))*2-1;
      addFeather(bodyG,mat,spec.len,spec.wid,0.42,0.7,
        spec.cBase,spec.cTip,null,spec.fullness,
        f*half,y-Math.abs(f)*Math.abs(f)*0.085,z,
        V(f*0.34,-0.30,1),V(f*0.55,1,0.30));
    }
  }
}

/* ============ 头：立体喙（上下喙+鼻孔+钩尖）/ 眼高光 / 冠 / 肉垂 / 腮红 ============ */
function buildHead(spec,mats){
  var headG=new THREE.Group();
  headG.position.set(0,0.50,-0.24);                      /* 与正式版一致，动画代码直写此位置 */
  var R=spec.headR, cy=spec.headY, cz=spec.headZ;
  /* 颈：锥台 + 颈羽（B 的 hackle 分层 / A·C 围脖绒羽） */
  var neck=new THREE.Mesh(new THREE.CylinderGeometry(R*0.52,R*0.74,0.19,16),mats.neck);
  neck.position.set(0,0.028,0.032);neck.rotation.x=0.42;neck.castShadow=true;headG.add(neck);
  if(spec.hackle){
    for(var ring=0;ring<3;ring++){
      var cnt=7+ring*2;
      for(var i=0;i<cnt;i++){
        var a=(i/(cnt-1)-0.5)*Math.PI*1.36;              /* 绕颈后侧与两侧 */
        var px=Math.sin(a)*(R*0.62+ring*0.016);
        var pz=0.045+Math.cos(a)*(R*0.55+ring*0.014);
        addFeather(headG,mats.feather,0.102-ring*0.010,0.054,0.30,0.6,
          spec.hackle[0],spec.hackle[1],null,0.2,
          px,0.085-ring*0.045,pz,
          V(Math.sin(a)*0.55,-1,Math.cos(a)*0.55+0.25),V(Math.sin(a),0.25,Math.cos(a)));
      }
    }
  }
  /* 头颅：脸颊饱满度可调 */
  ball(R,mats.head,spec.cheek,spec.headSquash,1.04,0,cy,cz,headG,24);
  if(spec.cheekFluff){                                   /* 脸颊两侧绒羽片 */
    [-1,1].forEach(function(sd){
      for(var i=0;i<3;i++){
        addFeather(headG,mats.feather,0.086,0.052,0.35,0.7,
          spec.fluff[0],spec.fluff[1],null,0.7,
          sd*R*0.80,cy-0.015-i*0.038,cz+0.045+i*0.012,
          V(sd*0.55,-0.75,0.55),V(sd*1,0.15,0.35));
      }
    });
  }
  /* 鸡冠 */
  spec.comb.forEach(function(c){
    ball(c[3]*0.84,mats.red,0.34,1,1,0,cy+c[1]*0.92,cz+c[0],headG,14);
  });
  /* 喙：上喙（扁锥+下钩尖+鼻孔）/ 下喙（浅色、微张） */
  var beakY=cy+spec.beakY, beakZ=cz-R*1.00;
  var upper=new THREE.Mesh(new THREE.ConeGeometry(spec.beakR,spec.beakLen,18),mats.beak);
  upper.scale.set(1.04,1,0.80);
  upper.rotation.x=-Math.PI/2-spec.beakDroop;
  upper.position.set(0,beakY,beakZ-spec.beakLen*0.30);
  upper.castShadow=true;headG.add(upper);
  var hook=new THREE.Mesh(new THREE.ConeGeometry(spec.beakR*0.52,spec.beakLen*0.42,12),mats.beakTip);
  hook.scale.set(0.9,1,0.62);
  hook.rotation.x=-Math.PI/2-spec.beakDroop-0.85;
  hook.position.set(0,beakY-spec.beakLen*0.16,beakZ-spec.beakLen*0.80);
  headG.add(hook);
  var lower=new THREE.Mesh(new THREE.ConeGeometry(spec.beakR*0.74,spec.beakLen*0.78,16),mats.beakLow);
  lower.scale.set(0.96,1,0.62);
  lower.rotation.x=-Math.PI/2+spec.beakOpen;
  lower.position.set(0,beakY-spec.beakR*0.92,beakZ-spec.beakLen*0.26);
  headG.add(lower);
  [-1,1].forEach(function(sd){                           /* 鼻孔 */
    ball(spec.beakR*0.20,mats.dark,0.7,0.55,1.25,
      sd*spec.beakR*0.52,beakY+spec.beakR*0.42,beakZ-spec.beakLen*0.10,headG,8);
  });
  /* 肉垂 */
  [-1,1].forEach(function(sd){
    teardrop(spec.wattleR,mats.red,0.55,1.55,0.82,
      sd*spec.wattleR*0.95,beakY-spec.beakR*1.15-spec.wattleR*0.7,beakZ+0.018,headG);
  });
  /* 眼：眼球 + 虹膜 + 瞳孔 + 双高光（C 大眼带睫毛） */
  [-1,1].forEach(function(sd){
    var ex=sd*R*spec.eyeX, ey=cy+R*spec.eyeY, ez=cz-R*spec.eyeZ;
    var er=spec.eyeR;
    ball(er,mats.eyeWhite,0.82,1,0.82,ex,ey,ez,headG,16);
    ball(er*0.78,mats.iris,0.62,1,0.62,ex+sd*er*0.34,ey,ez-er*0.42,headG,14);
    ball(er*0.46,mats.dark,0.55,1,0.55,ex+sd*er*0.48,ey,ez-er*0.60,headG,12);
    var glint=new THREE.Mesh(new THREE.SphereGeometry(er*0.30,8,8),
      new THREE.MeshBasicMaterial({color:0xffffff}));
    glint.position.set(ex+sd*er*0.62,ey+er*0.38,ez-er*0.72);headG.add(glint);
    var glint2=new THREE.Mesh(new THREE.SphereGeometry(er*0.15,8,8),
      new THREE.MeshBasicMaterial({color:0xfff2dd}));
    glint2.position.set(ex+sd*er*0.55,ey-er*0.34,ez-er*0.78);headG.add(glint2);
    if(spec.lashes){
      for(var li=0;li<3;li++){
        var lash=new THREE.Mesh(new THREE.ConeGeometry(er*0.10,er*0.85,6),mats.dark);
        lash.position.set(ex+sd*er*(0.55+li*0.16),ey+er*(0.95-li*0.10),ez-er*0.30);
        lash.rotation.z=sd*(-0.7-li*0.35);lash.rotation.x=-0.35;
        headG.add(lash);
      }
    }
    if(spec.earlobe){                                    /* B 白耳垂 */
      ball(R*0.24,mats.earlobe,0.26,0.75,0.62,sd*R*0.84,ey-R*0.50,ez+R*0.28,headG,12);
    }
    if(spec.blush){                                      /* 腮红：贴面薄片 */
      var bl=ball(R*0.34,mats.blush,0.28,0.72,1.0,sd*R*0.88,ey-R*0.48,ez-R*0.18,headG,14);
      bl.rotation.y=sd*0.5;
    }
  });
  return headG;
}

/* ============ 腿脚：羽绒大腿 + 鳞环胫 + 三前趾一后趾（两节+爪） ============ */
function buildLeg(side,spec,mats){
  var pivot=new THREE.Group();
  pivot.position.set(side*0.075,0.20,0.01);              /* 与正式版枢轴一致 */
  teardrop(0.084,mats.thigh,0.86,1.22,1.16,side*0.020,-0.034,0.005,pivot);
  var shin=new THREE.Mesh(new THREE.CylinderGeometry(0.019,0.015,0.185,10),mats.leg);
  shin.position.y=-0.132;shin.castShadow=true;pivot.add(shin);
  if(spec.scaleRings){
    for(var i=0;i<4;i++){
      var ring=new THREE.Mesh(new THREE.TorusGeometry(0.019,0.0042,6,14),mats.legDark);
      ring.rotation.x=Math.PI/2;ring.position.y=-0.075-i*0.038;pivot.add(ring);
    }
  }
  var toeLen=spec.toeLen;
  [[-0.62,1],[0,1.18],[0.62,1],[Math.PI,0.62]].forEach(function(td){
    var ang=td[0],len=toeLen*td[1];
    var dirx=Math.sin(ang),dirz=-Math.cos(ang);
    var seg1=new THREE.Mesh(new THREE.CylinderGeometry(0.011,0.009,len*0.58,8),mats.leg);
    seg1.rotation.x=Math.PI/2;seg1.rotation.y=ang;
    seg1.position.set(dirx*len*0.29,-0.228,dirz*len*0.29);pivot.add(seg1);
    var seg2=new THREE.Mesh(new THREE.CylinderGeometry(0.0088,0.0062,len*0.48,8),mats.leg);
    seg2.rotation.x=Math.PI/2+0.16;seg2.rotation.y=ang;
    seg2.position.set(dirx*len*0.78,-0.234,dirz*len*0.78);pivot.add(seg2);
    var claw=new THREE.Mesh(new THREE.ConeGeometry(0.0065,len*0.30,8),mats.claw);
    claw.rotation.x=-Math.PI/2-0.35;claw.rotation.y=ang;
    claw.position.set(dirx*len*1.08,-0.238,dirz*len*1.08);pivot.add(claw);
  });
  return pivot;
}

/* ============ 三个变体规格 ============ */
function matsFor(pal){
  return {
    feather:featherMat(pal.shin),
    body:bodyMat(pal.shin),
    head:phong({map:bodyTex,color:pal.head,shininess:pal.shin,specular:0x241c14}),
    neck:phong({map:bodyTex,color:pal.neck,shininess:pal.shin,specular:0x241c14}),
    thigh:phong({map:bodyTex,color:pal.thigh,shininess:pal.shin,specular:0x241c14}),
    red:phong({color:pal.red,shininess:22,specular:0x33201c}),
    beak:phong({color:pal.beak,shininess:42,specular:0x3a2a18}),
    beakTip:phong({color:pal.beakTip,shininess:38,specular:0x3a2a18}),
    beakLow:phong({color:pal.beakLow,shininess:30,specular:0x2e2114}),
    leg:phong({color:pal.leg,shininess:26,specular:0x2e2114}),
    legDark:phong({color:pal.legDark,shininess:20,specular:0x20180f}),
    claw:phong({color:0x8a6a4a,shininess:36,specular:0x33261a}),
    eyeWhite:phong({color:0x1c120c,shininess:70,specular:0x555555}),
    iris:phong({color:pal.iris,shininess:66,specular:0x444444}),
    dark:phong({color:0x17110c,shininess:60,specular:0x333333}),
    earlobe:phong({color:0xe9dab9,shininess:14,specular:0x2a2018}),
    blush:phong({color:0xf0a196,shininess:8,specular:0x2a1c16,emissive:0x401a14,emissiveIntensity:0.35})
  };
}

var SPEC_A={ id:'A', name:'A · 圆润团子风', tag:'推荐候选', tagColor:'#ff9a5c',
  desc:'大头小身、蓬松分层：翅膀覆羽2层+次级+初级共4层羽片，背部3行叠羽，尾羽8片分叉上翘留V口、尖端蜜桃色带。腮红+脸颊绒羽，背面轮廓圆而有层次，夕阳下奶油色不死白。',
  pal:{shin:6,head:0xa7875d,neck:0xa27f52,thigh:0xa27f52,red:0x6e130e,
       beak:0x974b0f,beakTip:0x803a0a,beakLow:0xa2662d,leg:0x8c4b17,legDark:0x814415,iris:0x4a230d},
  body:{rx:0.190,ry:0.185,rz:0.250,y:0.330,taper:0.20,breast:0.13,rumpLift:0.035,
        back:0xa58052,belly:0xb2946e,rump:0x9c723e},
  back:{rows:3,per:5,topY:0.470,halfW:0.100,len:0.125,wid:0.080,
        cBase:0xa8865a,cTip:0x9a7041,tipBand:null,fullness:0.75},
  wing:{arm:0.110,len:0.212,wid:0.098,bend:0.38,fullness:0.72,
        covert2:5,covert1:5,second:5,primary:5,
        cBase:0xa8865a,cTip:0x976b3b,tipBand:0x9c5525},
  tail:{n:8,spread:0.68,up:1.06,back:0.40,len:0.290,wid:0.122,bend:0.40,fork:true,fullness:0.68,
        cBase:0xa68254,cTip:0x976a38,tipBand:0x9b4c20},
  head:{headR:0.122,headY:0.140,headZ:-0.030,cheek:0.94,headSquash:0.96,
        comb:[[-0.082,0.112,0,0.040],[-0.028,0.132,0,0.050],[0.030,0.118,0,0.044],[0.078,0.092,0,0.034]],
        beakR:0.047,beakLen:0.135,beakY:-0.014,beakDroop:0.16,beakOpen:0.18,
        wattleR:0.033,eyeR:0.026,eyeX:0.76,eyeY:0.22,eyeZ:0.58,
        blush:true,cheekFluff:true,fluff:[0xae9471,0xa6885f]},
  leg:{toeLen:0.098,scaleRings:false}};
function buildVariant(spec){
  var mats=matsFor(spec.pal);
  var chicken=new THREE.Group();
  var parts={};
  var bodyG=new THREE.Group();chicken.add(bodyG);parts.body=bodyG;
  var body=new THREE.Mesh(bodyGeo(spec.body.rx,spec.body.ry,spec.body.rz,spec.body),mats.body);
  body.position.y=spec.body.y;body.rotation.x=spec.id==='B'?0.10:0.04;
  body.castShadow=true;bodyG.add(body);
  /* 胸脯绒羽片（侧面/正面可见） */
  for(var i=0;i<5;i++){
    var f=(i/4)*2-1;
    addFeather(bodyG,mats.feather,0.092,0.064,0.40,0.7,
      spec.back.cBase,spec.back.cTip,null,spec.back.fullness,
      f*0.085,0.400-Math.abs(f)*0.030,-0.205+Math.abs(f)*0.030,
      V(f*0.30,-1,-0.28),V(f*0.4,0.25,-1));
  }
  buildBackPlates(bodyG,spec.back,mats.feather);
  parts.tail=buildTail(spec.tail,mats.feather);bodyG.add(parts.tail);
  parts.wings=[-1,1].map(function(sd){
    var pivot=buildWing(sd,spec.wing,mats.feather,mats.thigh);
    bodyG.add(pivot);return {pivot:pivot,side:sd};
  });
  parts.head=buildHead(spec.head,mats);bodyG.add(parts.head);
  parts.legs=[-1,1].map(function(sd){
    var pivot=buildLeg(sd,spec.leg,mats);
    chicken.add(pivot);return {pivot:pivot,side:sd};
  });
  return {group:chicken,parts:parts};
}

/* ============ 旧鸡复刻（对照组，按正式代码参数） ============ */
/* 刚性组合并几何：135 部件压到约 15 draw call，羽片在枢轴内刚性 */
function mergeRigid(group,onlyDirect){
  var buckets={},order=[];
  var meshes=[];
  if(onlyDirect){group.children.forEach(function(c){if(c.isMesh)meshes.push(c);});}
  else group.traverse(function(c){if(c.isMesh)meshes.push(c);});
  group.updateMatrixWorld(true);
  var inv=new THREE.Matrix4().copy(group.matrixWorld).invert();
  meshes.forEach(function(m){
    var key=m.material.uuid;
    if(!buckets[key]){buckets[key]={mat:m.material,pos:[],nor:[],col:[],uv:[],idx:[],base:0};order.push(key);}
    var b=buckets[key],g=m.geometry;
    var rel=new THREE.Matrix4().multiplyMatrices(inv,m.matrixWorld);
    var nm=new THREE.Matrix3().getNormalMatrix(rel);
    var p=g.attributes.position,n=g.attributes.normal,c=g.attributes.color,u=g.attributes.uv;
    var v=new THREE.Vector3(),nv=new THREE.Vector3();
    for(var i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(rel);b.pos.push(v.x,v.y,v.z);
      if(n){nv.fromBufferAttribute(n,i).applyMatrix3(nm).normalize();}else nv.set(0,1,0);
      b.nor.push(nv.x,nv.y,nv.z);
      if(c)b.col.push(c.getX(i),c.getY(i),c.getZ(i));else b.col.push(1,1,1);
      if(u)b.uv.push(u.getX(i),u.getY(i));else b.uv.push(0,0);
    }
    if(g.index){for(var j=0;j<g.index.count;j++)b.idx.push(g.index.getX(j)+b.base);}
    else{for(var j2=0;j2<p.count;j2++)b.idx.push(j2+b.base);}
    b.base+=p.count;
  });
  meshes.forEach(function(m){if(m.parent)m.parent.remove(m);});
  if(!onlyDirect){while(group.children.length)group.remove(group.children[0]);}
  order.forEach(function(key){
    var b=buckets[key],geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(b.pos,3));
    geo.setAttribute('normal',new THREE.Float32BufferAttribute(b.nor,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(b.col,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2));
    geo.setIndex(b.idx);
    var mesh=new THREE.Mesh(geo,b.mat);mesh.castShadow=true;group.add(mesh);
  });
  return order.length;
}

var chickenParts={};
var chicken=(function(){
  var built=buildVariant(SPEC_A);
  chickenParts=built.parts;
  mergeRigid(chickenParts.tail,false);
  chickenParts.wings.forEach(function(w){mergeRigid(w.pivot,false);});
  mergeRigid(chickenParts.head,false);
  chickenParts.legs.forEach(function(l){mergeRigid(l.pivot,false);});
  mergeRigid(chickenParts.body,true);
  scene.add(built.group);
  return built.group;
})();

/* 羽毛粒子（擦车/撞车） */
var featherBits=[];
(function(){
  var geo=new THREE.PlaneGeometry(0.09,0.05);
  for(var i=0;i<36;i++){
    var m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:0xf6f1e4,
      transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false}));
    m.visible=false;scene.add(m);
    featherBits.push({m:m,vx:0,vy:0,vz:0,rx:0,rz:0,t:0,life:0});
  }
})();
function burstFeathers(x,y,z,n,spread){
  var c=0;
  for(var i=0;i<featherBits.length&&c<n;i++){
    var p=featherBits[i];
    if(p.life>0)continue;
    c++;p.t=0;p.life=0.7+Math.random()*0.7;
    p.m.visible=true;p.m.position.set(x,y,z);
    p.vx=(Math.random()-0.5)*spread;p.vy=1.2+Math.random()*2.4;
    p.vz=(Math.random()-0.5)*spread+2.2;
    p.rx=(Math.random()-0.5)*14;p.rz=(Math.random()-0.5)*14;
  }
}
function updateFeathers(dt){
  featherBits.forEach(function(p){
    if(p.life<=0)return;
    p.t+=dt;
    if(p.t>=p.life){p.life=0;p.m.visible=false;return;}
    p.vy-=5.5*dt;
    p.m.position.x+=p.vx*dt;p.m.position.y+=p.vy*dt;p.m.position.z+=p.vz*dt;
    if(p.m.position.y<0.04)p.m.position.y=0.04;
    p.m.rotation.x+=p.rx*dt;p.m.rotation.z+=p.rz*dt;
    p.m.material.opacity=1-p.t/p.life;
  });
}

/* ---------- 游戏状态（机制与 v1 一致） ---------- */
var state='run',dist=0,speed=14,mult=1,closeCount=0;
var playerLane=1,targetLane=1;
var jumpY=0,jumpV=0,jumping=false;
/* v3 受惊扑腾：panic 惊吓值 / flying 扑飞横移 / landT 落地踉跄 / dodge 本能躲闪 */
var panic=0.6,flying=false,flyT=0,flyDur=0.4,flyFrom=1,flyTo=1,flyY0=0,flyDir=0;
var landT=0,dodgeOff=0,dodgeT=0,speedBoost=0,flapPh=0,featherTimer=0.6,keyHoldT=0;
/* 救援机制：stamina 体力 / mode intro跌落 fly飞行 rest车顶休息 ground地面喘气 */
var stamina=100,mode='intro',introT=0,restCar=null,restT=0,exhausted=false,surviveTime=0,pantT=0;
var glideT=0,latVel=0,dragPending=0,closeCoolT=0;
var cars=[],cones=[],oppCars=[];
var spawnTimer=0,oppTimer=0.4,runTime=0,deathTimer=0,deathDist=0,newRecord=false;
var tapCount=0,shake=0,flashRed=0,keys={},popupT=9,worldOff=0;
var dragVelDecay=0;

/* HUD 元素已迁画布层，状态见 head 的 hudState */

function disposeEntity(grp){
  scene.remove(grp);
  grp.traverse(function(o){
    if(o.material&&o.material.userData&&o.material.userData.own)o.material.dispose();
  });
}
function clearEntities(){
  [cars,cones,oppCars].forEach(function(arr){
    arr.forEach(function(e){disposeEntity(e.grp);});arr.length=0;
  });
}
function reset(){
  clearEntities();
  dist=0;mult=1;closeCount=0;playerLane=1;targetLane=1;
  jumpY=3.1;jumpV=-0.6;jumping=true;
  stamina=100;mode='intro';introT=0;restCar=null;restT=0;exhausted=false;surviveTime=0;pantT=0;
  panic=0.6;flying=false;flyFrom=1;flyTo=1;landT=0;dodgeOff=0;dodgeT=0;speedBoost=0;
  spawnTimer=1.0;oppTimer=0.3;runTime=0;state='run';
  currentHint=pickLine('hint');lowWarned=false;dragId=null;dragVel=0;
  newRecord=false;shake=0;flashRed=0;
  hudState.deathOpacity=0;hudState.hookOpacity=1;
  spawnIntroTruck();
}
function carDims(kind){
  if(kind==='truck')return{h:3.26,halfLen:4.16};
  if(kind==='suv')return{h:1.84,halfLen:2.31};
  return{h:1.50,halfLen:2.31};
}
function spawnIntroTruck(){
  var grp=buildCar('truck');
  grp.position.set(laneX(2),0,-19);
  scene.add(grp);
  var d=carDims('truck');
  cars.push({grp:grp,lane:2,targetLane:2,z:-19,closeDone:true,intro:true,kind:'truck',
    h:d.h,halfLen:d.halfLen,ownSpeed:15});
}
function spawnCar(){
  var density=Math.min(dist/800,1);
  var n=(Math.random()<0.18+density*0.55)?2:1;
  var spawned=[];
  var used={};
  for(var i=0;i<n;i++){
    var lane=Math.floor(Math.random()*LANES),guard=0;
    while(used[lane]&&guard++<8)lane=Math.floor(Math.random()*LANES);
    if(used[lane])continue;
    used[lane]=1;
    var r=Math.random();
    var kind=dist<260?(r<0.07?'truck':(r<0.34?'suv':'sedan')):(r<0.16?'truck':(r<0.48?'suv':'sedan'));
    var grp=buildCar(kind);
    var z=-165-Math.random()*18;
    grp.position.set(laneX(lane),0,z);
    scene.add(grp);
    var dims=carDims(kind);
    var nc={grp:grp,lane:lane,targetLane:lane,z:z,closeDone:false,kind:kind,
      h:dims.h,halfLen:dims.halfLen,ownSpeed:11+Math.random()*5};
    cars.push(nc);spawned.push(nc);
  }
  /* 防必死墙：26m 内 4 车道全高车则降级本波一辆为轿车，保证有解 */
  var highLane={};
  cars.forEach(function(c){if(!c.intro&&c.kind!=='sedan'&&c.z<-140&&c.z>-195)highLane[Math.round(c.lane)]=1;});
  if(Object.keys(highLane).length>=LANES){
    for(var wi=spawned.length-1;wi>=0;wi--){
      if(spawned[wi].kind!=='sedan'){
        var wc=spawned[wi];scene.remove(wc.grp);disposeEntity(wc.grp);
        wc.kind='sedan';var wd=carDims('sedan');wc.h=wd.h;wc.halfLen=wd.halfLen;
        wc.grp=buildCar('sedan');wc.grp.position.set(laneX(wc.lane),0,wc.z);scene.add(wc.grp);
        break;
      }
    }
  }
  if(dist>200&&Math.random()<0.20){
    var cl=Math.floor(Math.random()*LANES);
    var cg=buildCone();cg.position.set(laneX(cl),0,-180);
    scene.add(cg);
    cones.push({grp:cg,lane:cl,z:-180});
  }
}
function spawnOpp(){
  var lane=Math.floor(Math.random()*3);
  var r=Math.random();
  var grp=buildCar(r<0.14?'truck':(r<0.46?'suv':'sedan'));
  grp.rotation.y=Math.PI;                 /* 与鸡同向行驶，看见车尾 */
  var z=speed<26?16:-175;
  grp.position.set(OPP_X[lane],0,z);
  scene.add(grp);
  oppCars.push({grp:grp,z:z,ownSpeed:24+Math.random()*4});
}
function popup(text){
  hudState.popupText=text;popupT=0;hudState.popupOpacity=1;hudState.popupShift=0;
}

/* ---------- 文案随机池：别一套固定话术，每次轮换有梗 ---------- */
var LINES={
  crash:['撞大运了！','这下真成走地鸡了','鸡生无常，大肠包小肠','保险买了吗？','翅膀：我尽力了','高速惊魂，鸡飞蛋打'],
  record:['新纪录！','这鸡有点东西！','救援队给你点赞！','飞得比车还远！'],
  rest:['搭上顺风车！','车顶休息回体力','蹭个车，喘口气','司机大哥别甩我！','车顶观光，顺便回血'],
  ground:['落地喘口气','脚踏实地真好','跑两步回回血','走地鸡模式启动'],
  close:['好险好险！','CLOSE +3 体力+8','贴贴！差点成鸡排','心跳加速了！','擦边球，漂亮！'],
  low:['要掉下去了！','翅膀在抖了…','救救孩子！','体力告急！','快找个车顶歇歇！'],
  exhausted:['翅膀罢工了…','飞不动啦，落地跑！','电量耗尽，跑步回血','扑腾不动了，先跑着'],
  shift:['车要变道了！','司机要甩客了！','坐稳，要拐弯啦！'],
  thrown:['被甩下来了！','顺风车到期了！','啊啊啊又飞了！'],
  bigflap:['大力扑飞！','起飞！','翅膀全开！','冲鸭——不对，冲鸡！'],
  deathQuip:['下次一定救回来','它还会再飞的','羽毛留了一地','救援失败，再来一次？','差一点就撑住了'],
  hint:['滑动移动 · 点击扑飞 · 上滑大力飞','左右滑躲车 · 点一点撑住它','飞起来躲矮车 · 高车滑动换道','滑着走，点着飞，别让它掉下去','滑动换道 · 落车顶休息回体力']
};
var lastPick={};
function pickLine(key){
  var pool=LINES[key];if(!pool||!pool.length)return '';
  var i=Math.floor(Math.random()*pool.length);
  if(pool.length>1&&i===lastPick[key])i=(i+1)%pool.length;
  lastPick[key]=i;return pool[i];
}
var currentHint=LINES.hint[0],lowWarned=false;

function die(reason){
  if(state!=='run')return;
  state='dying';deathTimer=0;deathDist=Math.floor(dist);
  shake=0.55;flashRed=0.5;
  sndCrash();sndCluck();
  if(deathDist>best){best=deathDist;newRecord=true;saveBest(best);}
  burstFeathers(laneX(playerLane),0.6,0,30,4.2);
  hudState.deathTitle=newRecord?pickLine('record'):pickLine('crash');
  hudState.deathDist=deathDist+' m · 坚持 '+Math.floor(surviveTime)+' 秒 · '+pickLine('deathQuip');
  hudState.deathBest='BEST '+best+' m'+(closeCount>0?'  ·  擦车 '+closeCount+' 次':'');
  hudState.deathOpacity=0;
}

/* 扑腾升力：耗体力换高度，体力越低升力越弱；车顶/地面起飞更省 */
function flapLift(){
  /* 体力耗尽不死：落地奔跑回体力，回过 25 阈值才能再飞，防贴地反复横跳 */
  if(exhausted&&stamina<20){if(mode==='ground'){jumpV=0;}return;}
  glideT=0.5;   /* 扑后滑翔：重力系数 0.32→1.0 线性衰减 */
  if(mode==='rest'){mode='fly';restCar=null;restT=0;jumpV=3.6;stamina=Math.max(0,stamina-2.5);}
  else if(mode==='ground'){mode='fly';jumpV=3.8;stamina=Math.max(0,stamina-3);}
  else if(stamina>0){jumpV=Math.max(jumpV,3.7*(0.68+0.32*stamina/100));stamina=Math.max(0,stamina-4.5);}
  else{jumpV=Math.max(jumpV,-1.2);}   /* 没力气了，扑腾也撑不住，落回地面跑 */
  jumping=true;
}
/* ---------- 输入 ---------- */
function moveDir(dir){
  ensureAudio();tapCount++;
  if(state==='dying'){reset();return;}
  var dest=Math.max(0,Math.min(LANES-1,Math.round(targetLane)+dir));
  targetLane=dest;
  /* 扑腾斜飞：腾空弧线 + 落点带随机偏差（<半车道，不致命）；空中再点续飞 */
  flyFrom=playerLane;
  flyTo=Math.max(0,Math.min(LANES-1,dest+(Math.random()-0.5)*0.44));
  flyY0=jumpY;flyDir=dir;flyT=0;
  flyDur=0.34+Math.abs(flyTo-flyFrom)*0.10;
  flying=true;panic=1;flapLift();
  sndFlap();if(Math.random()<0.45)sndCluck();
  burstFeathers(laneX(playerLane),0.45+jumpY,0.2,4,1.8);
}
function flapJump(){
  ensureAudio();
  if(state==='dying'){reset();return;}
  if(state!=='run')return;
  panic=1;sndFlap();sndCluck();
  flapLift();
  burstFeathers(laneX(playerLane),0.4+jumpY,0.2,5,2.0);
}

/* ---------- 滑动+点击共存输入 ----------
   滑动(主)：手指左右拖动鸡跟随横移，滑半屏约移 2.5 车道，松手停当前车道，不耗体力；
   点击(辅)：位移小+时长短 = tap，点左/右半屏带方向扑飞(原手感)，连点续飞；
   上滑：纵向位移够大且占主导 = 大力扑飞，升力更强耗体力更多，一次手势只触发一次。
   判定：tap 位移<=max(12px,屏宽3%) 且 <=300ms；超过位移阈值即进入滑动，拖动中绝不触发 tap。 */
var dragId=null,dragStartX=0,dragStartY=0,dragLastX=0,dragLastY=0,dragStartT=0,dragLastT=0;
var dragMoved=false,dragUpFired=false,dragVel=0;
function nowMsInput(){return (typeof performance!=='undefined'&&performance.now)?performance.now():Date.now();}
function tapDistMax(){return Math.max(12,W*0.03);}
function upDistMin(){return Math.max(46,H*0.065);}
function bigFlap(){
  if(state!=='run')return;
  panic=1;sndFlap();sndCluck();
  flapLift();
  if(stamina>0){jumpV=Math.max(jumpV,4.9*(0.7+0.3*stamina/100));stamina=Math.max(0,stamina-5);}
  popup(pickLine('bigflap'));
  burstFeathers(laneX(playerLane),0.4+jumpY,0.2,8,2.6);
}
function pointerDown(x,y,id){
  ensureAudio();
  if(state==='dying'){reset();return 'reset';}
  dragId=(id===undefined?1:id);dragStartX=dragLastX=x;dragStartY=dragLastY=y;
  dragStartT=dragLastT=nowMsInput();dragMoved=false;dragUpFired=false;
  return 'down';
}
function pointerMove(x,y,id){
  if(dragId===null||(id!==undefined&&id!==dragId))return 'idle';
  var now=nowMsInput(),dx=x-dragLastX,dtMs=Math.max(1,now-dragLastT);
  var totalDx=x-dragStartX,totalDy=y-dragStartY;
  if(!dragMoved&&Math.hypot(totalDx,totalDy)>tapDistMax()){
    dragMoved=true;tapCount++;
    if(mode==='rest'){mode='fly';restCar=null;restT=0;jumpV=Math.max(jumpV,1.4);} /* 滑动离车顶起飞 */
  }
  if(dragMoved&&state==='run'){
    var dLane=dx*(5.0/Math.max(1,W));           /* 相对位移：滑半屏≈2.5车道，进惯性队列 */
    if(dLane!==0){
      dragPending+=dLane;flying=false;
      dragVel=dragVel*0.55+(dLane/(dtMs/1000))*0.45;
      panic=Math.max(panic,0.55);
    }
    if(!dragUpFired&&totalDy<-upDistMin()&&Math.abs(totalDy)>Math.abs(totalDx)*1.1){
      dragUpFired=true;bigFlap();
    }
  }
  dragLastX=x;dragLastY=y;dragLastT=now;
  return dragMoved?'drag':'pending';
}
function pointerUp(x,y,id){
  if(dragId===null||(id!==undefined&&id!==dragId))return 'idle';
  var dur=nowMsInput()-dragStartT;
  var totalDx=x-dragStartX,totalDy=y-dragStartY;
  var wasMoved=dragMoved,wasUp=dragUpFired;
  dragId=null;dragMoved=false;dragUpFired=false;
  if(state!=='run')return 'up';
  if(!wasUp&&totalDy<-upDistMin()&&Math.abs(totalDy)>Math.abs(totalDx)*1.1){bigFlap();return 'bigflap';}
  if(!wasMoved&&dur<=300&&Math.hypot(totalDx,totalDy)<=tapDistMax()){
    moveDir(x<W/2?-1:1);return 'tap';
  }
  return wasMoved?'dragend':'up';
}
function pointerCancel(id){
  if(id!==undefined&&dragId!==null&&id!==dragId)return;
  dragId=null;dragMoved=false;dragUpFired=false;
}

/* ---------- 更新 ---------- */
function update(dt){
  runTime+=dt;
  if(runTime>3.2)hudState.hookOpacity=Math.max(0,hudState.hookOpacity-dt/0.6);
  if(runTime>7||tapCount>=6)hudState.hintOpacity=Math.max(0,hudState.hintOpacity-dt/0.8);
  if(shake>0)shake=Math.max(0,shake-dt*1.5);
  if(closeCoolT>0)closeCoolT=Math.max(0,closeCoolT-dt);
  if(mult>1)mult=Math.max(1,mult-0.03*dt);   /* 倍率缓慢衰减，不滚雪球 */
  if(flashRed>0)flashRed=Math.max(0,flashRed-dt*1.3);
  if(popupT<1.1){popupT+=dt;
    hudState.popupOpacity=popupT<0.75?1:Math.max(0,(1.1-popupT)/0.35);
    hudState.popupShift=popupT*26;}
  updateFeathers(dt);

  if(state==='dying'){
    deathTimer+=dt;
    speed=Math.max(0,speed-dt*26);
    if(deathTimer>0.35)hudState.deathOpacity=Math.min(1,hudState.deathOpacity+dt/0.25);
    if(deathTimer>1.55)reset();
  }else{
    surviveTime+=dt;
    if(speedBoost>0)speedBoost=Math.max(0,speedBoost-dt*0.55);
    speed=(13+Math.min(dist/42,23))*(1+speedBoost*0.38);
    dist+=speed*dt*(1+(mult-1)*0.45);
    spawnTimer-=dt;
    if(spawnTimer<=0){
      spawnCar();
      spawnTimer=(1.30-Math.min(dist/1200,1)*0.62)*(0.75+Math.random()*0.55);
    }
  }
  if(panic>0.25)panic=Math.max(0.25,panic-dt*0.5);
  dragVel*=Math.exp(-dt*7);if(Math.abs(dragVel)<0.02)dragVel=0;
  /* 滑动惯性：速度上限地面4.2/空中2.6 车道/s，加速度14，空中横移打折要提前量 */
  if(dragPending!==0||latVel!==0){
    var capV=(mode==='fly'||mode==='intro')?2.6:4.2;
    var wantV=Math.max(-capV,Math.min(capV,dragPending/Math.max(dt,0.001)));
    if(dragPending===0)wantV=0;
    var dv=wantV-latVel,maxDv=14*dt;
    latVel+=Math.max(-maxDv,Math.min(maxDv,dv));
    var step=latVel*dt;
    if(Math.abs(step)>Math.abs(dragPending))step=dragPending;
    if(step!==0&&state==='run'&&mode!=='rest'){
      playerLane=Math.max(0,Math.min(LANES-1,playerLane+step));
      dragPending-=step;flyTo=playerLane;targetLane=Math.round(playerLane);
    }else{dragPending=0;latVel=0;}
    if(Math.abs(dragPending)<0.001){dragPending=0;latVel*=0.6;}
  }
  /* 横移：扑飞换道（高度由体力/重力单独管） */
  if(flying){
    flyT+=dt/flyDur;
    var ft=Math.min(flyT,1),ease=ft*ft*(3-2*ft);
    playerLane=flyFrom+(flyTo-flyFrom)*ease;
    if(flyT>=1)flying=false;
  }else if(mode!=='rest'){
    playerLane+=(flyTo-playerLane)*Math.min(1,dt*7);
  }
  /* 飞行耐力：重力持续下拉，扑腾耗体力，车顶/地面回体力 */
  if(state==='run'){
    if(mode==='intro'){introT+=dt;if(introT>1.5)mode='fly';}
    if(mode==='rest'&&restCar){
      stamina=Math.min(100,stamina+30*dt);restT+=dt;
      jumpY=restCar.h;jumpV=0;
      playerLane+=(restCar.lane-playerLane)*Math.min(1,dt*8);flyTo=playerLane;targetLane=Math.round(playerLane);
      if(restT>2.6&&!restCar.shifted){
        restCar.shifted=true;
        restCar.targetLane=Math.max(0,Math.min(LANES-1,Math.round(restCar.lane)+(Math.random()<0.5?-1:1)));
        popup(pickLine('shift'));sndCluck();
      }
      if(restT>4.2){   /* 安全岛到期，被甩下来 */
        mode='fly';jumpV=2.0;panic=1;popup(pickLine('thrown'));sndScream();
        burstFeathers(laneX(playerLane),jumpY+0.4,0.3,10,2.4);
        restCar=null;restT=0;
      }
    }else if(mode==='ground'){
      stamina=Math.min(100,stamina+16*dt);jumpY=0;jumpV=0;
    }else{
      var drain=(5.2+Math.min(dist/800,1)*4.6)*(jumpV>0?1.25:1);
      stamina-=drain*dt;
      if(stamina<=0){
        stamina=0;
        if(!exhausted){exhausted=true;popup(pickLine('exhausted'));sndScream();panic=1;}
      }
      var glideK=1;
      if(glideT>0){glideK=0.32+0.68*(1-glideT/0.5);glideT=Math.max(0,glideT-dt);}
      jumpV-=(exhausted?10.5:7.6)*glideK*dt;
      if(jumpV<-8)jumpV=-8;
      jumpY+=jumpV*dt;
      /* 飞行高度封顶1.65m：能越轿车(1.5m)，越不过SUV(1.84m)/货车，高车必须滑动换道 */
      if(mode==='fly'&&jumpY>1.72){jumpY=1.72;jumpV=Math.min(jumpV,0);}   /* 封顶钳高度，判定确定 */
      if(jumpY>4.4){jumpY=4.4;jumpV=Math.min(jumpV,0);}
      /* 落到车顶休息：下降中压到车顶高度且在车身范围内 */
      if(jumpV<=0){
        for(var rc=0;rc<cars.length;rc++){
          var rcar=cars[rc];
          if(rcar.intro)continue;
          if(Math.abs(rcar.lane-playerLane)<0.50&&rcar.z>-3.2&&rcar.z<rcar.halfLen&&
             jumpY<=rcar.h+0.40&&jumpY>rcar.h-0.55){   /* 真贴近车顶才抓住，判定可学 */
            mode='rest';restCar=rcar;restT=0;jumpY=rcar.h;jumpV=0;landT=0.25;
            popup(pickLine('rest'));sndCluck();
            burstFeathers(laneX(playerLane),jumpY+0.3,0.3,6,1.8);
            break;
          }
        }
      }
      if(mode!=='rest'&&jumpY<=0){
        jumpY=0;
        /* 体力耗尽不死：落地继续奔跑回体力，失败只有撞车 */
        mode='ground';landT=0.30;popup(pickLine('ground'));
        burstFeathers(laneX(playerLane),0.15,0.3,5,1.6);
      }
    }
    if(stamina>=20)exhausted=false;   /* 回过阈值才能再飞 */
    /* 低体力喘气提示 */
    if(stamina<30&&mode!=='rest'){
      pantT-=dt;
      if(pantT<=0){pantT=1.6;sndCluck();}
      if(!lowWarned&&stamina>0){lowWarned=true;popup(pickLine('low'));}
    }
    if(stamina>45||mode==='rest')lowWarned=false;
  }
  if(landT>0)landT=Math.max(0,landT-dt);
  if(dodgeT>0){dodgeT-=dt;if(dodgeT<=0)dodgeOff=0;}
  /* 偶尔飘落一根羽毛 */
  featherTimer-=dt;
  if(state==='run'&&featherTimer<=0){
    featherTimer=(stamina<35?0.18:0.5)+Math.random()*(stamina<35?0.3:0.9);
    burstFeathers(laneX(playerLane),0.55+jumpY,0.25,1,0.7);
  }

  /* 世界滚动：纹理 + 路侧设施 */
  worldOff+=speed*dt;
  scrollTex.forEach(function(s){s.t.offset.y=(worldOff/s.per)%1;});
  recyclers.forEach(function(r){
    r.obj.position.z+=speed*dt;
    if(r.obj.position.z>26)r.obj.position.z-=r.spacing;
  });

  /* 迎面车辆 */
  for(var c=cars.length-1;c>=0;c--){
    var car=cars[c],prevZ=car.z;
    if(car===restCar){
      car.z+=1.1*dt;   /* 骑在车顶：相对缓慢后退，安全岛限时 */
      car.lane+=(car.targetLane-car.lane)*Math.min(1,dt*0.9);
    }else{
      car.z+=(speed+car.ownSpeed)*dt;
    }
    car.grp.position.z=car.z;
    car.grp.position.x=laneX(car.lane);
    var lat=Math.abs(car.lane-(playerLane+dodgeOff));
    if(state==='run'&&!car.intro&&car!==restCar&&mode!=='rest'&&
       car.z+car.halfLen>-0.3&&car.z-car.halfLen<0.3&&lat<0.42&&jumpY<car.h-0.30){die();return;}
    /* 车逼近时本能小幅躲闪抖动 */
    if(state==='run'&&!flying&&mode!=='rest'&&jumpY<1.6&&dodgeT<=0&&car.z>-15&&car.z<-7&&lat<0.65){
      dodgeOff=(playerLane<=car.lane?-1:1)*0.16;dodgeT=0.32;panic=Math.min(1,panic+0.35);
    }
    if(state==='run'&&!car.closeDone&&prevZ<0&&car.z>=0){
      car.closeDone=true;
      if(lat>=0.42&&lat<1.00&&closeCoolT<=0){
        closeCoolT=2.5;
        closeCount++;mult=Math.min(mult+1,8);dist+=3;
        stamina=Math.min(100,stamina+8);
        popup(pickLine('close'));sndWhoosh();sndScream();
        panic=1;speedBoost=0.9;shake=Math.max(shake,0.14);   /* 惊吓爆发：尖叫+加速乱窜 */
        burstFeathers(laneX(playerLane)+(car.lane>playerLane?0.5:-0.5),0.55,0.4,14,2.6);
      }
    }
    if(car.z>22&&car!==restCar){disposeEntity(car.grp);cars.splice(c,1);}
  }
  /* 路锥（静止障碍，相对速度=鸡速） */
  for(var k=cones.length-1;k>=0;k--){
    var cone=cones[k];cone.z+=speed*dt;cone.grp.position.z=cone.z;
    if(state==='run'&&cone.z>-1.4&&cone.z<0.8&&
       Math.abs(cone.lane-(playerLane+dodgeOff))<0.42&&jumpY<0.42){die();return;}
    if(cone.z>18){disposeEntity(cone.grp);cones.splice(k,1);}
  }
  /* 对向车流 */
  oppTimer-=dt;
  if(oppTimer<=0){spawnOpp();oppTimer=0.9+Math.random()*1.3;}
  for(var o=oppCars.length-1;o>=0;o--){
    var oc=oppCars[o];
    oc.z+=(speed-oc.ownSpeed)*dt;
    oc.grp.position.z=oc.z;
    if(oc.z<-230||oc.z>30){disposeEntity(oc.grp);oppCars.splice(o,1);}
  }

  /* 鸡动画 v3：受惊逃生——全程扑腾、颠簸摇晃、脖子伸缩、尾羽抖动 */
  var cx=laneX(playerLane+dodgeOff);
  var runPh=runTime*(11+speed*0.42);                       /* 快且不规则的步频 */
  var stamF=mode==='rest'?0.12:(mode==='ground'?0.45:(0.35+0.65*stamina/100));
  flapPh+=dt*(flying?58:(30+panic*26))*stamF*(1+Math.sin(runTime*13)*0.18);
  var air=(mode==='fly'||mode==='intro');
  var bob=air?0:Math.abs(Math.sin(runPh))*0.065+Math.sin(flapPh*0.5)*0.018;
  var stumble=landT>0?Math.sin((0.30-landT)/0.30*Math.PI):0;
  chicken.position.set(cx,jumpY+bob,0);
  chicken.rotation.z=(flying?flyDir*-0.38:Math.sin(runPh)*0.13)+stumble*flyDir*0.22+Math.max(-3,Math.min(3,dragVel))*-0.15
    +(dodgeT>0?dodgeOff*-0.9:0);
  chicken.rotation.x=(air?-0.30:Math.sin(runPh*2)*0.06)+stumble*0.30;
  chicken.rotation.y=(flying?flyDir*-0.30:Math.sin(runPh*0.7)*0.10)+Math.max(-3,Math.min(3,dragVel))*-0.07;
  chickenParts.body.rotation.y=Math.sin(runPh)*0.13;
  chickenParts.body.rotation.z=Math.sin(flapPh*0.5)*0.06;
  chickenParts.body.position.y=Math.sin(flapPh)*0.012;
  chickenParts.head.position.y=0.50+Math.sin(runPh+1.1)*0.030;
  chickenParts.head.position.z=-0.24+Math.sin(runPh*0.9)*0.045-(air?0.03:0); /* 脖子前伸后缩 */
  chickenParts.head.rotation.y=Math.sin(runTime*7.3)*0.22+Math.sin(runTime*2.1)*0.18;
  chickenParts.head.rotation.x=Math.sin(runPh*1.4)*0.14-(panic>0.7?0.12:0)
    +(stamina<30&&mode!=='rest'?Math.sin(runTime*16)*0.16+0.18:0);  /* 低体力喘气耷拉头 */
  chickenParts.tail.rotation.x=Math.sin(runPh*2.3)*0.22-(air?0.25:0);
  chickenParts.tail.rotation.z=Math.sin(flapPh*0.8)*0.16;
  chickenParts.legs.forEach(function(L){
    L.pivot.rotation.x=mode==='rest'
      ?0.95                                                      /* 车顶蹲稳 */
      :air
      ?(0.55+Math.sin(flapPh+(L.side>0?0:1.7))*0.35)          /* 空中蹬腿挣扎 */
      :Math.sin(runPh*1.25+(L.side>0?0:Math.PI))*1.18;        /* 地面狂奔 */
    L.pivot.rotation.z=L.side*(air?0.18:0.05);
  });
  chickenParts.wings.forEach(function(wg){
    /* 翅膀全程快速扇动，扑飞/惊吓时大张狂扇 */
    var amp=mode==='rest'?0.07:Math.min(0.75,((flying||dragId!==null)?1.05:(0.52+panic*0.38))*(0.4+0.6*stamina/100));
    var base=mode==='rest'?-0.18:(flying?0.55:(0.30+panic*0.22));
    wg.pivot.rotation.z=wg.side*(base+Math.sin(flapPh)*amp);
    wg.pivot.rotation.y=wg.side*Math.cos(flapPh)*0.28;
  });
  if(state==='dying'){
    chicken.rotation.x=-Math.min(deathTimer*3.2,1.9);
    chicken.rotation.z=Math.sin(Math.min(deathTimer*2.2,Math.PI))*0.7;
    chicken.position.y=Math.max(0,Math.sin(Math.min(deathTimer*2.4,Math.PI))*0.55);
    chickenParts.wings.forEach(function(wg){   /* 撞车后扑翅挣扎 */
      wg.pivot.rotation.z=wg.side*(0.7+Math.sin(runTime*46)*0.9);
    });
  }

  /* 相机：鸡身后低机位，轻微晃动；死亡翻滚 */
  var camX=cx*0.74;
  var camBob=bob*0.55+Math.sin(flapPh*0.5)*0.012;
  camera.position.set(camX,2.05+jumpY*0.52+camBob,5.9);
  camera.lookAt(cx*0.94,0.72+jumpY*0.46,-16);
  camera.rotation.z+=(targetLane-playerLane)*-0.014+Math.sin(runPh)*0.006;
  if(shake>0){
    camera.position.x+=(Math.random()-0.5)*shake*0.35;
    camera.position.y+=(Math.random()-0.5)*shake*0.30;
    camera.rotation.z+=(Math.random()-0.5)*shake*0.10;
  }
  if(state==='dying'){
    var r=Math.min(deathTimer/0.85,1);
    camera.rotation.z+=Math.sin(r*Math.PI)*0.42;
    camera.position.y+=Math.sin(r*Math.PI)*0.8;
  }

  /* HUD 由 drawHud() 读取 dist/best/mult/state 绘制 */
}



  /* ---------- 对外接口（落地页宿主调用） ---------- */
  reset();
  var lastT = 0, running = false, disposed = false;
  var frameSamples = [], frameCount = 0, workMsTotal = 0, lastDrawCalls = null, lastTriangles = null;
  function frame(t) {
    if (!running || disposed) return;
    try { frameInner(t); } catch (e) {
      running = false;
      try { renderer.setAnimationLoop(null); } catch (e2) { /* 忽略 */ }
      if (opts.onError) opts.onError(e);
    }
  }
  function frameInner(t) {
    var rawDt = lastT ? (t - lastT) / 1000 : 0.016;
    var dt = Math.min(rawDt, 0.05);
    lastT = t;
    var t0 = nowMs();
    update(dt);
    hudDirty = true;
    var now = nowMs();
    var animating = flashRed > 0 || hudState.popupOpacity > 0.01 ||
      (state === 'dying' && hudState.deathOpacity < 1) ||
      (hudState.hookOpacity > 0.01 && runTime > 3.2) ||
      (hudState.hintOpacity > 0.01 && (runTime > 5 || tapCount >= 4));
    if (hudDirty && (animating ? now - lastHudDrawAt >= 33 : now - lastHudDrawAt >= 50)) {
      drawHud();
    }
    renderer.clear();
    renderer.render(scene, camera);
    if (renderer.info && renderer.info.render) {
      lastDrawCalls = renderer.info.render.calls;
      lastTriangles = renderer.info.render.triangles;
    }
    renderer.clearDepth();
    renderer.render(overlayScene, overlayCamera);
    var work = nowMs() - t0;
    frameCount++;
    workMsTotal += work;
    if (frameSamples.length < 600) frameSamples.push(rawDt * 1000);
    else frameSamples[frameCount % 600] = rawDt * 1000;
    if (opts.onFirstFrame && frameCount === 1) opts.onFirstFrame();
  }
  return {
    layout: layout,
    start: function () {
      if (disposed || running) return;
      running = true;
      pausedFlag = false;
      lastT = 0;
      renderer.setAnimationLoop(frame);
      ensureAudio();
    },
    pause: function () {
      running = false;
      pausedFlag = true;
      renderer.setAnimationLoop(null);
      if (wind) { try { wind.pause(); } catch (e) { /* 忽略 */ } }
    },
    // 滑动+点击共存：down/move/up 三段，静音命中优先
    pointerDown: function (x, y, id) {
      ensureAudio();
      if (x >= muteRect.x && x <= muteRect.x + muteRect.width &&
          y >= muteRect.y && y <= muteRect.y + muteRect.height) {
        setMuted(!muted);
        return 'mute';
      }
      return pointerDown(x, y, id);
    },
    pointerMove: function (x, y, id) { return pointerMove(x, y, id); },
    pointerUp: function (x, y, id) { return pointerUp(x, y, id); },
    pointerCancel: function (id) { pointerCancel(id); },
    tap: function (x, y) {
      var r = this.pointerDown(x, y, 1);
      if (r === 'mute' || r === 'reset') return r;
      return pointerUp(x, y, 1);
    },
    getPerf: function () {
      var sorted = frameSamples.slice().sort(function (a, b) { return a - b; });
      var p95 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;
      var info = renderer.info || {};
      return {
        frames: frameCount,
        frameIntervalP95Ms: Math.round(p95 * 10) / 10,
        avgWorkMs: frameCount ? Math.round((workMsTotal / frameCount) * 100) / 100 : 0,
        drawCalls: lastDrawCalls,
        triangles: lastTriangles,
        geometries: info.memory ? info.memory.geometries : null,
        textures: info.memory ? info.memory.textures : null,
        viewW: W, viewH: H, bufferW: canvas ? canvas.width : null,
        bufferH: canvas ? canvas.height : null, pixelRatio: Math.min(pixelRatio, 3),
        dist: Math.floor(dist),
        state: state, mode: mode, stamina: Math.round(stamina),
        lane: Math.round(playerLane * 100) / 100, jumpY: Math.round(jumpY * 100) / 100,
        exhausted: exhausted, dragging: dragId !== null, hint: currentHint
      };
    },
    dispose: function () {
      if (disposed) return;
      disposed = true;
      running = false;
      renderer.setAnimationLoop(null);
      allAudio.forEach(function (a) { try { a.stop(); a.destroy(); } catch (e) { /* 忽略 */ } });
      [scene, overlayScene].forEach(function (s) {
        s.traverse(function (o) {
          if (o.geometry) o.geometry.dispose();
          if (o.material) {
            var mats = Array.isArray(o.material) ? o.material : [o.material];
            mats.forEach(function (m) {
              if (m.map) m.map.dispose();
              if (m.emissiveMap && m.emissiveMap !== m.map) m.emissiveMap.dispose();
              m.dispose();
            });
          }
        });
      });
      renderer.dispose();
    }
  };
}

// 卡面 Canvas 2D 试玩展示：伪 3D 宽高速 + 小鸡扑腾自动演示。
// 与落地页同一场景语言（黄昏、鸡侧 4 车道 + 隔离带 + 对向 3 车道、路宽鸡小），
// 卡面不绑 touch/pointer，只做动态演示；进入完整游戏走页面唯一入口按钮。

var LANE_X = [-5.625, -1.875, 1.875, 5.625]; // 鸡侧车道中心（米）
var OPP_X = [-17.9, -14.15, -10.4]; // 对向车道中心（米）
var CAR_COLORS = ['#b8bcc2', '#2e3238', '#7d1f24', '#1f3f6e', '#e8e6e0', '#3d4a55', '#8c9299', '#274e43'];

function shade(hex, f) {
  var n = parseInt(hex.slice(1), 16);
  var r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  var g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  var b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

export function createCardScene(ctx, W, H) {
  var horizon = H * 0.40;
  var cx = W * 0.36;
  var t0 = null;
  var elapsed = 0;
  var scroll = 0;
  var cars = [];
  var oppCars = [];
  var feathers = [];
  var spawnAt = 0;
  var oppAt = 0;
  var popup = null;
  var dist = 0;

  // 米坐标 x、纵深 z（0=鸡身旁，越大越远）→ 屏幕坐标与缩放
  function project(x, z) {
    var s = 14 / (14 + z); // 透视缩放
    // 鸡在 z=0 时 y=H*0.74，远处趋近地平线，近处（z<0）越过画面底部
    var y = horizon + (H * 0.74 - horizon) * Math.pow(s, 0.8);
    var halfRoad = W * 0.72 * s + W * 0.04;
    return {
      x: cx + ((x + 6.4) / 16.5) * halfRoad,
      y: y,
      s: s,
    };
  }

  function quad(p1, p2, p3, p4, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    ctx.fill();
  }

  function roundRectPath(x, y, w, h, r) {
    if (!(w > 0) || !(h > 0)) { ctx.beginPath(); return; }
    var rr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.arcTo(x + w, y, x + w, y + rr, rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
    ctx.lineTo(x + rr, y + h);
    ctx.arcTo(x, y + h, x, y + h - rr, rr);
    ctx.lineTo(x, y + rr);
    ctx.arcTo(x, y, x + rr, y, rr);
    ctx.closePath();
  }

  function drawCar(car) {
    var p = project(car.x, car.z);
    var w = W * 0.30 * p.s * (car.truck ? 1.35 : 1);
    var h = w * (car.truck ? 0.95 : 0.62);
    var x = p.x - w / 2;
    var y = p.y - h;
    if (y > H || w < 2) return;
    // 车灯光池
    if (!car.away) {
      var pool = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, w * 0.9);
      pool.addColorStop(0, 'rgba(255,232,175,0.35)');
      pool.addColorStop(1, 'rgba(255,210,140,0)');
      ctx.fillStyle = pool;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, w * 0.85, h * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // 车身投影
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(p.x + w * 0.05, p.y, w * 0.55, h * 0.10, 0, 0, Math.PI * 2);
    ctx.fill();
    // 车身（夕阳侧光渐变：左亮右暗 + 顶部高光带）
    var bodyGrad = ctx.createLinearGradient(x, y, x + w, y + h);
    bodyGrad.addColorStop(0, shade(car.color, 1.35));
    bodyGrad.addColorStop(0.45, car.color);
    bodyGrad.addColorStop(1, shade(car.color, 0.55));
    ctx.fillStyle = bodyGrad;
    roundRectPath(x, y + h * 0.28, w, h * 0.72, w * 0.10);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,190,130,0.28)';
    roundRectPath(x + w * 0.03, y + h * 0.28, w * 0.94, h * 0.07, w * 0.05);
    ctx.fill();
    // 后视镜
    ctx.fillStyle = shade(car.color, 0.8);
    roundRectPath(x - w * 0.055, y + h * 0.34, w * 0.07, h * 0.10, 2); ctx.fill();
    roundRectPath(x + w * 0.985, y + h * 0.34, w * 0.07, h * 0.10, 2); ctx.fill();
    // 车厢/驾驶室（玻璃渐变 + 斜向反光）
    function glassRect(gx, gy, gw, gh, r) {
      var gg = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
      gg.addColorStop(0, '#5d7d9e');
      gg.addColorStop(0.4, '#2a3c50');
      gg.addColorStop(1, '#16222f');
      ctx.fillStyle = gg;
      roundRectPath(gx, gy, gw, gh, r);
      ctx.fill();
      ctx.save();
      roundRectPath(gx, gy, gw, gh, r);
      ctx.clip();
      ctx.fillStyle = 'rgba(255,205,160,0.35)';
      ctx.beginPath();
      ctx.moveTo(gx + gw * 0.18, gy + gh);
      ctx.lineTo(gx + gw * 0.48, gy);
      ctx.lineTo(gx + gw * 0.66, gy);
      ctx.lineTo(gx + gw * 0.36, gy + gh);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    if (car.truck) {
      var cargoGrad = ctx.createLinearGradient(x, y, x + w, y + h);
      cargoGrad.addColorStop(0, '#efe9dc');
      cargoGrad.addColorStop(1, '#a89f8d');
      ctx.fillStyle = cargoGrad;
      roundRectPath(x + w * 0.04, y, w * 0.92, h * 0.62, w * 0.05);
      ctx.fill();
      glassRect(x + w * 0.10, y + h * 0.30, w * 0.80, h * 0.26, w * 0.04);
    } else {
      glassRect(x + w * 0.13, y, w * 0.74, h * 0.46, w * 0.12);
      // 车顶同色条
      ctx.fillStyle = shade(car.color, 1.15);
      roundRectPath(x + w * 0.20, y - h * 0.015, w * 0.60, h * 0.06, w * 0.04);
      ctx.fill();
    }
    // 格栅 + 镀铬条 + 车牌
    ctx.fillStyle = '#1d1f24';
    roundRectPath(x + w * 0.30, y + h * 0.58, w * 0.40, h * 0.13, 2); ctx.fill();
    ctx.fillStyle = '#d6dae0';
    ctx.fillRect(x + w * 0.30, y + h * 0.58, w * 0.40, Math.max(1, h * 0.025));
    ctx.fillStyle = '#e8edf4';
    roundRectPath(x + w * 0.41, y + h * 0.80, w * 0.18, h * 0.11, 2); ctx.fill();
    ctx.fillStyle = '#1c4f9c';
    ctx.fillRect(x + w * 0.41, y + h * 0.80, w * 0.18, Math.max(1, h * 0.035));
    // 车轮
    ctx.fillStyle = '#141519';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.14, p.y - h * 0.04, w * 0.09, h * 0.13, 0, 0, Math.PI * 2);
    ctx.ellipse(x + w * 0.86, p.y - h * 0.04, w * 0.09, h * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    // 灯
    var lampY = y + h * 0.62;
    [0.16, 0.84].forEach(function (fx) {
      var lx = x + w * fx;
      if (car.away) {
        ctx.fillStyle = '#d81f26';
        roundRectPath(lx - w * 0.09, lampY, w * 0.18, h * 0.09, 2);
        ctx.fill();
      } else {
        var glow = ctx.createRadialGradient(lx, lampY, 0, lx, lampY, w * 0.22);
        glow.addColorStop(0, 'rgba(255,243,207,0.95)');
        glow.addColorStop(1, 'rgba(255,220,150,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx, lampY, w * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff3cf';
        roundRectPath(lx - w * 0.10, lampY - h * 0.045, w * 0.20, h * 0.09, 2);
        ctx.fill();
      }
    });
  }

  function drawChicken(x, y, size, flap, hop, runPh) {
    // size = 鸡身高（px），小鸡约 0.55m，相对宽路面明显小
    var bob = Math.abs(Math.sin(runPh)) * size * 0.06;
    var cy = y - hop - bob;
    ctx.save();
    ctx.translate(x, cy);
    // 影子
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, hop + bob, size * 0.34, size * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    // 腿脚（狂奔）
    ctx.strokeStyle = '#e8862a';
    ctx.lineWidth = Math.max(1.5, size * 0.045);
    [-1, 1].forEach(function (sd) {
      var swing = Math.sin(runPh + (sd > 0 ? 0 : Math.PI)) * size * 0.16;
      ctx.beginPath();
      ctx.moveTo(sd * size * 0.10, -size * 0.22);
      ctx.lineTo(sd * size * 0.10 + swing, -size * 0.02);
      ctx.stroke();
    });
    // 尾羽扇
    ctx.fillStyle = '#e9e0cb';
    for (var i = -3; i <= 3; i++) {
      ctx.save();
      ctx.translate(0, -size * 0.62);
      ctx.rotate(i * 0.24 + Math.sin(runPh * 2) * 0.05);
      ctx.beginPath();
      ctx.ellipse(0, -size * 0.20, size * 0.075, size * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // 翅膀狂扇
    [-1, 1].forEach(function (sd) {
      var ang = sd * (0.55 + Math.sin(flap) * 0.85);
      ctx.save();
      ctx.translate(sd * size * 0.20, -size * 0.58);
      ctx.rotate(ang);
      ctx.fillStyle = '#ddd2ba';
      ctx.beginPath();
      ctx.ellipse(sd * size * 0.20, size * 0.05, size * 0.26, size * 0.11, sd * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
    // 躯干（蛋形，背对镜头）
    var bodyGrad = ctx.createRadialGradient(-size * 0.1, -size * 0.62, size * 0.05, 0, -size * 0.45, size * 0.5);
    bodyGrad.addColorStop(0, '#ffffff');
    bodyGrad.addColorStop(1, '#e3d9c2');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, -size * 0.45, size * 0.30, size * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    // 羽毛弧纹（背部层叠）
    ctx.strokeStyle = 'rgba(176,164,140,0.55)';
    ctx.lineWidth = Math.max(1, size * 0.018);
    for (var fr = 0; fr < 4; fr++) {
      for (var fc = -1; fc <= 1; fc++) {
        ctx.beginPath();
        ctx.ellipse(fc * size * 0.15, -size * (0.66 - fr * 0.14), size * 0.11, size * 0.075, 0, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }
    }
    // 夕阳侧光
    var sideGlow = ctx.createRadialGradient(-size * 0.26, -size * 0.62, 1, -size * 0.1, -size * 0.45, size * 0.45);
    sideGlow.addColorStop(0, 'rgba(255,190,130,0.45)');
    sideGlow.addColorStop(1, 'rgba(255,190,130,0)');
    ctx.fillStyle = sideGlow;
    ctx.beginPath();
    ctx.ellipse(0, -size * 0.45, size * 0.30, size * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    // 头（探出躯干上方，左右张望）
    var headX = Math.sin(runPh * 0.55) * size * 0.08;
    var headY = -size * 0.88 + Math.sin(runPh * 1.3) * size * 0.03;
    ctx.fillStyle = '#f7f2e4';
    ctx.beginPath();
    ctx.ellipse(headX, headY, size * 0.17, size * 0.19, 0, 0, Math.PI * 2);
    ctx.fill();
    // 鸡冠
    ctx.fillStyle = '#c42b2b';
    [-0.07, 0, 0.07].forEach(function (fx, idx) {
      ctx.beginPath();
      ctx.ellipse(headX + fx * size, headY - size * (0.19 + (idx === 1 ? 0.035 : 0)), size * 0.055, size * 0.085, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    // 背对镜头：不画眼睛，头侧夕阳描边
    ctx.strokeStyle = 'rgba(255,190,130,0.7)';
    ctx.lineWidth = Math.max(1, size * 0.02);
    ctx.beginPath();
    ctx.ellipse(headX, headY, size * 0.17, size * 0.19, 0, Math.PI * 0.65, Math.PI * 1.25);
    ctx.stroke();
    ctx.restore();
  }

  cars.push({ lane: 2, x: LANE_X[2], z: 55, speed: 30, truck: false, color: CAR_COLORS[2], closeDone: false });
  cars.push({ lane: 0, x: LANE_X[0], z: 115, speed: 28, truck: true, color: CAR_COLORS[3], closeDone: false });
  oppCars.push({ x: OPP_X[1], z: 35, speed: 11, away: true, truck: false, color: CAR_COLORS[0] });
  function spawnCar(now) {
    var lane = Math.floor(Math.random() * 4);
    cars.push({
      lane: lane,
      x: LANE_X[lane],
      z: 150 + Math.random() * 30,
      speed: 26 + Math.random() * 8,
      truck: Math.random() < 0.16,
      color: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)],
      closeDone: false,
    });
    spawnAt = now + 900 + Math.random() * 1100;
  }

  function draw(now) {
    var dt = t0 === null ? 0.016 : Math.max(0, Math.min((now - t0) / 1000, 0.05));
    t0 = now;
    elapsed += dt;
    var t = elapsed;
    scroll += dt * 26;
    dist += dt * 16;

    // 天空（黄昏）
    var sky = ctx.createLinearGradient(0, 0, 0, horizon * 1.15);
    sky.addColorStop(0, '#2c3a5f');
    sky.addColorStop(0.55, '#9a7290');
    sky.addColorStop(0.85, '#d98a63');
    sky.addColorStop(1, '#f2b073');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, horizon + 2);
    // 落日光晕
    var sun = ctx.createRadialGradient(W * 0.24, horizon * 0.92, 2, W * 0.24, horizon * 0.92, W * 0.42);
    sun.addColorStop(0, 'rgba(255,226,170,0.9)');
    sun.addColorStop(0.35, 'rgba(255,150,80,0.35)');
    sun.addColorStop(1, 'rgba(255,150,80,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, W, horizon + 2);
    // 落日核心
    var sunCore = ctx.createRadialGradient(W * 0.24, horizon * 0.94, 1, W * 0.24, horizon * 0.94, W * 0.10);
    sunCore.addColorStop(0, 'rgba(255,246,215,0.95)');
    sunCore.addColorStop(1, 'rgba(255,190,120,0)');
    ctx.fillStyle = sunCore;
    ctx.beginPath(); ctx.arc(W * 0.24, horizon * 0.94, W * 0.10, 0, Math.PI * 2); ctx.fill();
    // 云层（暖色横云，缓漂）
    for (var ci = 0; ci < 5; ci++) {
      var clx = ((ci * 0.27 + 0.08 + t * 0.004) % 1.25 - 0.12) * W;
      var cly = horizon * (0.30 + ci * 0.13);
      var clw = W * (0.34 + (ci % 3) * 0.10);
      var cloudGrad = ctx.createRadialGradient(clx, cly, 1, clx, cly, clw * 0.5);
      cloudGrad.addColorStop(0, 'rgba(255,205,180,0.34)');
      cloudGrad.addColorStop(1, 'rgba(255,205,180,0)');
      ctx.fillStyle = cloudGrad;
      ctx.beginPath();
      ctx.ellipse(clx, cly, clw * 0.5, horizon * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // 远山（双层剪影）
    ctx.fillStyle = 'rgba(96,92,122,0.65)';
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    for (var mx2 = 0; mx2 <= W; mx2 += W / 24) {
      ctx.lineTo(mx2, horizon - Math.abs(Math.sin(mx2 * 0.009 + 4.2)) * H * 0.085 - H * 0.02);
    }
    ctx.lineTo(W, horizon);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(58,60,88,0.9)';
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    for (var mx = 0; mx <= W; mx += W / 24) {
      ctx.lineTo(mx, horizon - Math.abs(Math.sin(mx * 0.012 + 1.7)) * H * 0.055 - H * 0.012);
    }
    ctx.lineTo(W, horizon);
    ctx.closePath();
    ctx.fill();
    // 草地（黄昏渐变，近暗远暖）
    var grassGrad = ctx.createLinearGradient(0, horizon, 0, H);
    grassGrad.addColorStop(0, '#5a5c40');
    grassGrad.addColorStop(0.35, '#39432f');
    grassGrad.addColorStop(1, '#232b1e');
    ctx.fillStyle = grassGrad;
    ctx.fillRect(0, horizon, W, H - horizon);

    // 路面（宽高速全幅）
    var roadLFar = project(-22.9, 220);
    var roadRFar = project(10.1, 220);
    var roadLNear = project(-22.9, -8);
    var roadRNear = project(10.1, -8);
    var asph = ctx.createLinearGradient(0, horizon, 0, H);
    asph.addColorStop(0, '#4a4d55');
    asph.addColorStop(1, '#2e3036');
    quad(roadLFar, roadRFar, roadRNear, roadLNear, asph);
    // 湿路夕阳反光带（左侧暖光 streak，随滚动微闪）
    var sheenGrad = ctx.createLinearGradient(0, horizon, 0, H);
    sheenGrad.addColorStop(0, 'rgba(255,170,100,0.30)');
    sheenGrad.addColorStop(1, 'rgba(255,160,90,0.05)');
    quad(project(-13, 220), project(-2, 220), project(-2, -8), project(-13, -8), sheenGrad);
    quad(project(-19, 220), project(-14, 220), project(-14, -8), project(-19, -8), 'rgba(255,170,100,0.10)');
    // 沥青骨料反光点（滚动）
    ctx.fillStyle = 'rgba(200,208,222,0.20)';
    for (var sp = 0; sp < 46; sp++) {
      var spz = ((sp * 37.7 + (scroll % 37.7)) % 170) - 4;
      var spx = -20 + ((sp * 53.3) % 29);
      var spp = project(spx, spz);
      var spw = Math.max(0.6, W * 0.006 * spp.s * 4);
      ctx.fillRect(spp.x, spp.y, spw, spw * 0.5);
    }

    // 中央隔离带
    quad(project(-9.0, 220), project(-8.1, 220), project(-8.1, -8), project(-9.0, -8), '#7d7f82');
    // 隔离墩分段 + 防眩板
    for (var mb = 0; mb < 12; mb++) {
      var mbz = ((mb * 18 + (scroll % 18)) % 216) - 6;
      var mbp = project(-8.55, mbz);
      var mbs = Math.min(mbp.s, 1.15);
      var mbw = Math.max(1, W * 0.030 * mbs);
      var mbh = Math.max(1, H * 0.085 * mbs);
      ctx.fillStyle = 'rgba(40,42,48,0.55)';
      ctx.fillRect(mbp.x - mbw / 2, mbp.y - mbh, mbw, mbh);
      ctx.fillStyle = '#274a3a';
      ctx.fillRect(mbp.x - mbw * 0.3, mbp.y - mbh * 1.55, mbw * 0.6, mbh * 0.55);
    }
    // 两侧护栏（横梁 + 立柱 + 红色反光片）
    [10.55, -23.3].forEach(function (gx) {
      var gFar = project(gx, 220), gNear = project(gx, -8);
      [0.42, 0.68].forEach(function (gh) {
        ctx.strokeStyle = 'rgba(168,176,184,0.85)';
        ctx.lineWidth = Math.max(0.8, H * 0.004);
        ctx.beginPath();
        ctx.moveTo(gFar.x, gFar.y - H * 0.16 * gFar.s * gh * 2.2);
        ctx.lineTo(gNear.x, gNear.y - H * 0.16 * gNear.s * gh * 2.2);
        ctx.stroke();
      });
      for (var gp = 0; gp < 10; gp++) {
        var gpz = ((gp * 21 + (scroll % 21)) % 210) - 6;
        var gpp = project(gx, gpz);
        var gph = H * 0.16 * Math.min(gpp.s, 1.15);
        if (gph < 2) continue;
        ctx.strokeStyle = '#3a3f46';
        ctx.lineWidth = Math.max(0.8, W * 0.008 * gpp.s * 3);
        ctx.beginPath(); ctx.moveTo(gpp.x, gpp.y); ctx.lineTo(gpp.x, gpp.y - gph); ctx.stroke();
        ctx.fillStyle = '#ff5a3c';
        ctx.fillRect(gpp.x - 1.5, gpp.y - gph, 3, Math.max(1.5, gph * 0.12));
      }
    });
    // 边缘实线
    quad(project(7.45, 220), project(7.65, 220), project(7.65, -8), project(7.45, -8), 'rgba(242,193,78,0.9)');
    quad(project(-7.65, 220), project(-7.45, 220), project(-7.45, -8), project(-7.65, -8), 'rgba(236,236,226,0.85)');
    quad(project(-20.3, 220), project(-20.1, 220), project(-20.1, -8), project(-20.3, -8), 'rgba(236,236,226,0.8)');

    // 车道虚线滚动（鸡侧 3 条 + 对向 2 条）
    var dashBounds = [-3.75, 0, 3.75, -16.02, -12.28];
    ctx.fillStyle = 'rgba(238,238,228,0.9)';
    dashBounds.forEach(function (bx) {
      for (var k = 0; k < 14; k++) {
        var z = ((k * 15 + (scroll % 15)) % 210) - 4;
        if (z < -2) continue;
        var p1 = project(bx - 0.09, z + 6);
        var p2 = project(bx + 0.09, z + 6);
        var p3 = project(bx + 0.09, z);
        var p4 = project(bx - 0.09, z);
        quad(p1, p2, p3, p4, 'rgba(238,238,228,0.88)');
      }
    });

    // 路灯与松树剪影（两侧循环）
    for (var sIdx = 0; sIdx < 6; sIdx++) {
      var lz = ((sIdx * 42 + (scroll % 42)) % 252) - 6;
      [11.6, -24.4].forEach(function (lx) {
        var base = project(lx, lz);
        var poleH = H * 0.30 * base.s;
        if (poleH < 3) return;
        ctx.strokeStyle = '#262a30';
        ctx.lineWidth = Math.max(1, 3 * base.s);
        ctx.beginPath();
        ctx.moveTo(base.x, base.y);
        ctx.lineTo(base.x, base.y - poleH);
        ctx.lineTo(base.x + (lx > 0 ? -1 : 1) * W * 0.05 * base.s, base.y - poleH);
        ctx.stroke();
        var glow = ctx.createRadialGradient(
          base.x + (lx > 0 ? -1 : 1) * W * 0.05 * base.s, base.y - poleH, 0,
          base.x + (lx > 0 ? -1 : 1) * W * 0.05 * base.s, base.y - poleH, W * 0.06 * base.s + 4);
        glow.addColorStop(0, 'rgba(255,201,138,0.8)');
        glow.addColorStop(1, 'rgba(255,201,138,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(base.x + (lx > 0 ? -1 : 1) * W * 0.05 * base.s, base.y - poleH, W * 0.06 * base.s + 4, 0, Math.PI * 2);
        ctx.fill();
      });
      var tz = ((sIdx * 46 + 20 + (scroll % 46)) % 276) - 6;
      [19, -32].forEach(function (tx) {
        var tp = project(tx, tz);
        var th = H * 0.24 * tp.s;
        if (th < 4) return;
        ctx.fillStyle = '#1e2b20';
        for (var lv = 0; lv < 3; lv++) {
          var tw = th * (0.42 - lv * 0.09);
          var ty = tp.y - th * (0.25 + lv * 0.26);
          ctx.beginPath();
          ctx.moveTo(tp.x - tw / 2, ty);
          ctx.lineTo(tp.x + tw / 2, ty);
          ctx.lineTo(tp.x, ty - th * 0.34);
          ctx.closePath();
          ctx.fill();
        }
      });
    }

    // 龙门架路牌 + HOT WINGS 广告牌（循环接近）
    (function () {
      var gz = 190 - ((scroll * 1.0) % 190);
      if (gz > 14) {
        var gl = project(-8.2, gz), gr2 = project(10.2, gz);
        var legH = H * 0.34 * gl.s * 2.4;
        ctx.strokeStyle = '#2c3138';
        ctx.lineWidth = Math.max(1, W * 0.012 * gl.s * 3);
        [gl, gr2].forEach(function (lp) {
          ctx.beginPath(); ctx.moveTo(lp.x, lp.y); ctx.lineTo(lp.x, lp.y - legH); ctx.stroke();
        });
        ctx.beginPath();
        ctx.moveTo(gl.x, gl.y - legH); ctx.lineTo(gr2.x, gr2.y - legH);
        ctx.stroke();
        var signW = (gr2.x - gl.x) * 0.52;
        var signH = signW * 0.25;
        var signX = (gl.x + gr2.x) / 2 - signW / 2;
        var signY = gl.y - legH + signH * 0.25;
        ctx.fillStyle = '#1d6b45';
        roundRectPath(signX, signY, signW, signH, 3); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.lineWidth = Math.max(0.8, signH * 0.045);
        roundRectPath(signX + 3, signY + 3, signW - 6, signH - 6, 2); ctx.stroke();
      }
      var bz = 260 - ((scroll + 90) % 260);
      if (bz > 20) {
        var bp = project(17.5, bz);
        var poleH2 = H * 0.30 * bp.s * 2.4;
        var bw = W * 0.30 * bp.s * 3.2, bh = bw * 0.625;
        ctx.strokeStyle = '#2c3138';
        ctx.lineWidth = Math.max(1, W * 0.010 * bp.s * 3);
        ctx.beginPath(); ctx.moveTo(bp.x, bp.y); ctx.lineTo(bp.x, bp.y - poleH2); ctx.stroke();
        var bbGrad = ctx.createLinearGradient(bp.x, bp.y - poleH2 - bh, bp.x, bp.y - poleH2);
        bbGrad.addColorStop(0, '#3a2432'); bbGrad.addColorStop(1, '#170f18');
        ctx.fillStyle = bbGrad;
        roundRectPath(bp.x - bw / 2, bp.y - poleH2 - bh, bw, bh, 3); ctx.fill();
        ctx.strokeStyle = '#ff8c42';
        ctx.lineWidth = Math.max(0.8, bw * 0.02);
        roundRectPath(bp.x - bw / 2 + 2, bp.y - poleH2 - bh + 2, bw - 4, bh - 4, 2); ctx.stroke();
      }
    })();

    // 对向车流（同向远去，只见尾灯）
    if (elapsed * 1000 > oppAt) {
      var ol = Math.floor(Math.random() * 3);
      oppCars.push({
        x: OPP_X[ol], z: -2, speed: 10 + Math.random() * 4, away: true,
        truck: Math.random() < 0.14,
        color: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)],
      });
      oppAt = elapsed * 1000 + 1100 + Math.random() * 1300;
    }
    oppCars = oppCars.filter(function (c) { return c.z < 190; });
    oppCars.forEach(function (c) { c.z += c.speed * dt; });
    oppCars.slice().sort(function (a, b) { return b.z - a.z; }).forEach(drawCar);

    // 迎面车流
    if (elapsed * 1000 > spawnAt) spawnCar(elapsed * 1000);
    cars = cars.filter(function (c) { return c.z > -14; });
    cars.forEach(function (c) { c.z -= c.speed * dt; });

    // 小鸡自动演示：周期性扑飞换道（带腾空弧线），躲开迎面车道
    var cycle = (t % 3.6) / 3.6;
    var laneSeq = [1, 2, 1, 0, 1, 3, 2, 1];
    var seg = Math.floor(t / 1.8) % laneSeq.length;
    var segT = (t % 1.8) / 1.8;
    var fromLane = laneSeq[seg];
    var toLane = laneSeq[(seg + 1) % laneSeq.length];
    var flyT = Math.min(Math.max((segT - 0.55) / 0.30, 0), 1);
    var ease = flyT * flyT * (3 - 2 * flyT);
    var chickenLane = fromLane + (toLane - fromLane) * ease;
    var chickenXMeters = -5.625 + chickenLane * 3.75;
    var stamCycle = (t % 7.2) / 7.2;   /* 演示体力：消耗→落车顶回补循环 */
    var demoStam = stamCycle < 0.72 ? 1 - stamCycle / 0.72 * 0.82 : 0.18 + (stamCycle - 0.72) / 0.28 * 0.82;
    var hop = H * (0.045 + demoStam * 0.075) + Math.sin(flyT * Math.PI) * H * 0.045
      + Math.sin(t * (6 + demoStam * 7)) * H * 0.008;   /* 体力越低飞得越低、扑腾越慢 */
    var cp = project(chickenXMeters, 0);
    var chickenSize = H * 0.13;

    // 擦车提示：车经过鸡身旁相邻车道时弹 CLOSE
    cars.forEach(function (c) {
      if (!c.closeDone && c.z < 2 && c.z > -6) {
        c.closeDone = true;
        if (Math.abs(c.lane - chickenLane) >= 0.6 && Math.abs(c.lane - chickenLane) < 1.6) {
          var closeLines = ['好险好险！', 'CLOSE +3 体力+12', '贴贴！差点成鸡排', '心跳加速了！'];
          popup = { text: closeLines[Math.floor(Math.random() * closeLines.length)], at: elapsed * 1000 };
          for (var f = 0; f < 10; f++) {
            feathers.push({
              x: cp.x, y: cp.y - chickenSize * 0.6,
              vx: (Math.random() - 0.5) * W * 0.35,
              vy: -Math.random() * H * 0.22,
              rot: Math.random() * 6.28, life: 0.9,
            });
          }
        }
      }
    });

    // 车与鸡按纵深排序绘制（车在鸡前时遮挡鸡）
    var drawables = cars.map(function (c) {
      return { z: c.z, fn: function () { drawCar(c); } };
    });
    drawables.push({
      z: 0,
      fn: function () {
        drawChicken(cp.x, cp.y, chickenSize, t * 34, hop, t * 13);
      },
    });
    drawables.sort(function (a, b) { return b.z - a.z; }).forEach(function (d) { d.fn(); });

    // 羽毛
    feathers = feathers.filter(function (f) { return f.life > 0; });
    feathers.forEach(function (f) {
      f.life -= dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += H * 0.35 * dt;
      f.rot += dt * 9;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.fillStyle = 'rgba(246,241,228,' + Math.max(0, Math.min(1, f.life)) + ')';
      ctx.beginPath();
      ctx.ellipse(0, 0, W * 0.016, W * 0.008, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
    // 偶尔飘羽
    if (Math.random() < dt * 1.4) {
      feathers.push({
        x: cp.x, y: cp.y - chickenSize * 0.7,
        vx: (Math.random() - 0.5) * W * 0.12, vy: -H * 0.05,
        rot: Math.random() * 6.28, life: 0.8,
      });
    }

    // 暗角（与落地页 HUD 同语言）
    var vig = ctx.createRadialGradient(W / 2, H * 0.46, Math.min(W, H) * 0.42, W / 2, H * 0.46, Math.max(W, H) * 0.74);
    vig.addColorStop(0, 'rgba(8,10,20,0)');
    vig.addColorStop(0.62, 'rgba(8,10,20,0)');
    vig.addColorStop(1, 'rgba(8,10,20,0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    void cycle;
  }

  return { draw: draw };
}

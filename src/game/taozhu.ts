/* eslint-disable */
// @ts-nocheck
// 套住一二 · 落地页完整玩法（直迁 v5：套头判定/远近分数/特殊奖品/规则面板）
// 宿主适配：Canvas 2D 节点、canvas.createImage 加载转存图、InnerAudioContext 播放合成音、vibrateShort。
export function createTaozhu(canvas: any, opts: any) {
const api = opts.api;
const ctx = canvas.getContext('2d');
const W=450,H=800,CX=185; // play center left-of-middle: right side reserved for Douyin UI
const DPR=Math.min(opts.pixelRatio||2,3);
let ratioX=1,ratioY=1,scale=1,ox=0,oy=0,viewW=450,viewH=800;
const OUT='#462722';
let best=0;try{best=+api.getStorageSync('taozhuBest')||0}catch(e){}
let muted=false;
try{muted=api.getStorageSync('taozhuMuted')==='1'}catch{}
function stopSounds(){for(const a of Object.values(audioPool)){try{a.stop()}catch{}}}
const audioPool={};
function playTone(name){if(muted)return;const url=opts.audio&&opts.audio[name];if(!url)return;
 try{let a=audioPool[name];
  if(!a&&typeof api.createInnerAudioContext==='function'){a=api.createInnerAudioContext();a.volume=.42;a.src=url;audioPool[name]=a}
  if(a){try{a.stop()}catch(e){} a.play()}}catch(e){}}
const sThrow=()=>playTone('throw');
const sCatch=()=>playTone('catch');
const sPerfect=()=>playTone('perfect');
const sMiss=()=>playTone('miss');
const sOver=()=>playTone('over');

// rows: far -> near. bottom = shelf surface y, sc = prize scale, spd = base move speed
const IMG={};
for(const k in opts.assets){let im=null;
 try{im=typeof canvas.createImage==='function'?canvas.createImage():null}catch(e){}
 if(!im&&typeof Image!=='undefined')im=new Image();
 if(im){IMG[k]=im;im.onload=()=>{im.__ok=true};im.onerror=()=>{im.__ok=false};
  try{im.src=opts.assets[k]}catch{im.__ok=false}}}
const ROWS=[{bottom:302,sc:.76,spd:52},{bottom:428,sc:.92,spd:40},{bottom:556,sc:1.08,spd:30}];
const TYPES=[ // type, weight
 ['yier',36],['bubu',12],['honey',12],['tea',11],['cake',9],
 ['gold',6],['star',7],['heart',4],['chili',3]];
const POINTS={yier:[30,20,10],bubu:[20,15,10],honey:[25,15,10],
 tea:[25,15,10],cake:[25,15,10],gold:[100,80,60],star:[0,0,0],heart:[0,0,0],chili:[-20,-20,-20]};
const PERFECT_BONUS=[20,10,5];
function pointsFor(type,row){return POINTS[type][row]}
function pickType(){let r=Math.random()*100;for(const t of TYPES){if((r-=t[1])<0)return t[0]}return 'yier'}
let S;
function newGame(){
 S={state:'play',t:0,time:45,score:0,combo:0,bestCombo:0,caught:0,throws:0,
    prizes:[],ring:null,aim:null,parts:[],texts:[],hint:true,overT:0,shake:0,flash:0,started:false,shield:false,showScore:0,help:false};
 for(let r=0;r<3;r++)for(let i=0;i<4;i++)spawnPrize(r,68+i*118,r===0&&i===1?'yier':null);
}
function spawnPrize(row,x,initial){
 const type=initial||pickType();
 const sc=ROWS[row].sc;
 S.prizes.push({row,type,pts:pointsFor(type,row),x:x??(50+Math.random()*280),sc,
   dir:row%2?-1:1,spd:ROWS[row].spd,
   phase:Math.random()*6.28,state:'idle',ct:0,respawn:0,img:variantFor(type)});
}
function variantFor(type){
 if(type==='yier')return 'yier'+(1+((Math.random()*5)|0));
 if(type==='gold')return 'yier2';
 if(type==='bubu')return Math.random()<.5?'bubu1':'bubu2';
 return null}
function prizeW(p){return (p.type==='bubu'?68:62)*p.sc}
function prizeH(p){return (p.type==='bubu'?62:56)*p.sc}
const HEAD_OFF={yier:64,gold:64,bubu:66,honey:58,tea:62,cake:52,star:38,heart:32,chili:48};
function headCY(p){return ROWS[p.row].bottom-(HEAD_OFF[p.type]||56)*p.sc}
function prizeCY(p){return headCY(p)} // ring target = head, not body
// 头部纵向容差小于头心到躯干的距离，吸附不能把身体修正为命中。
function nearestHead(lx,ly){
 let target=null,d=Infinity;
 for(const p of S.prizes){
   if(p.state!=='idle'||p.x<20||p.x>354)continue;
   const dy=(ly-headCY(p))/p.sc;
   if(Math.abs(dy)>24)continue;
   const dist=((lx-p.x)/(40*p.sc))**2+(dy/24)**2;
   if(dist<d){d=dist;target=p}
 }
 return {p:target,d};
}
const FLIGHT=.55;
function speed(p){return p.dir*p.spd*(1+Math.max(0,45-S.time)/45*.55)}
function trajectory(lx,ly,k){
 return {x:262+(lx-262)*k,y:688+(ly-688)*k-Math.sin(k*Math.PI)*(70+Math.abs(688-ly)*.22)}
}
function aimTarget(x,y){
 const near=nearestHead(x,y);
 if(!near.p||near.d>1.3)return {lx:x,ly:y,p:null};
 const p=near.p;
 const lead=p.x+speed(p)*FLIGHT;
 if(lead<20||lead>354)return {lx:x,ly:y,p:null};
 return {lx:lead+(x-p.x)*.55,ly:headCY(p)+(y-headCY(p))*.55,p};
}
function throwRing(x,y){
 if(S.state!=='play'||S.time<=0||S.ring)return false;
 S.hint=false;S.started=true;S.throws++;sThrow();
 const {lx,ly}=aimTarget(x,y);
 S.ring={t:0,dur:FLIGHT,sx:262,sy:688,lx,ly,x:262,y:688,rot:0,landed:0,hit:null};
 return true;
}
function landRing(){
 const r=S.ring;const near=nearestHead(r.lx,r.ly);
 const bestP=near.p,bestD=near.d;
 if(bestP&&bestD<=1){ // caught
   const perfect=bestD<.12;
   bestP.state='caught';bestP.ct=0;r.hit=bestP;
   burst(bestP.x,prizeCY(bestP),perfect?34:22);
   if(bestP.type==='chili'){
     S.score=Math.max(0,S.score-20);S.combo=0;S.shake=.35;
     addText(bestP.x,prizeCY(bestP)-52,'辣椒 -20分','#ff8fa3',26);sMiss();
     try{api.vibrateShort&&api.vibrateShort({type:'medium'})}catch(e){}
   }else if(bestP.type==='star'){
     S.combo++;S.bestCombo=Math.max(S.bestCombo,S.combo);S.caught++;
     S.time+=5;
     addText(bestP.x,prizeCY(bestP)-52,'幸运星 +5秒','#a8e6cf',27);sPerfect();
   }else if(bestP.type==='heart'){
     S.combo++;S.bestCombo=Math.max(S.bestCombo,S.combo);S.caught++;
     S.shield=true;
     addText(bestP.x,prizeCY(bestP)-52,'爱心护连套','#f78fb8',27);sPerfect();
   }else{
     S.combo++;S.bestCombo=Math.max(S.bestCombo,S.combo);S.caught++;
     const mul=1+Math.min(3,((S.combo-1)/3)|0);
     const gain=bestP.pts*mul+(perfect?PERFECT_BONUS[bestP.row]:0);
     S.score+=gain;
     addText(bestP.x,prizeCY(bestP)-52,(bestP.type==='gold'?'金色一二 ':'')+(perfect?'完美 +':'+')+gain,
       bestP.row===0?'#ffd166':'#fff',perfect?30:25);
     if(bestP.type==='gold')S.flash=1;
     if(perfect)sPerfect();else sCatch();
     try{api.vibrateShort&&api.vibrateShort({type:perfect?'medium':'light'})}catch(e){}
   }

 }else{
   const near=bestD<2.6;
   if(S.shield&&S.combo>0){S.shield=false;
     addText(CX,190,'爱心护住连套','#f78fb8',25)}
   else{if(S.combo>=3)addText(CX,190,'连套断啦','#cdbfe8',24);S.combo=0}
   addText(r.lx,r.ly-34,near?'差一点点！':'没套中','#e8def7',21);sMiss();
 }
 r.landed=1;r.t=0;
}
function burst(x,y,n){for(let i=0;i<n;i++){const a=Math.random()*6.28,v=60+Math.random()*180;
 S.parts.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-110,life:1,type:i%3,rot:Math.random()*6})}}
function addText(x,y,str,col,size){S.texts.push({x,y,str,col,size:size||24,t:0})}
function gameOver(){drag=null;S.showScore=S.score;S.state='over';S.overT=0;S.aim=null;sOver();
 if(S.score>best){best=S.score;try{api.setStorageSync('taozhuBest',best)}catch(e){}}}

function rr(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);
 ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}
// round bear团子, origin at bottom-center. bubu drawn 1.1x yier by caller sizes.
// 保留原图，避免宿主没有 naturalWidth 或加载失败时绘制异常。
function drawPhoto(im,height,width,label){
 const w=im?.naturalWidth||im?.width,h=im?.naturalHeight||im?.height;
 if(im?.__ok&&w>0&&h>0){
  const dw=Math.min(width,height*w/h),dh=dw*h/w;
  ctx.drawImage(im,-dw/2,-(height+dh)/2,dw,dh);
  return;
 }
 ctx.save();ctx.fillStyle='#fffaf2';rr(-width*.34,-height*.86,width*.68,height*.62,10);ctx.fill();
 ctx.textAlign='center';ctx.fillStyle=OUT;ctx.font='900 '+Math.round(height*.22)+'px system-ui';
 ctx.fillText(label,0,-height*.48,width*.63);ctx.restore();
}
function heart(x,y,s,col){ctx.save();ctx.translate(x,y);ctx.scale(s,s);ctx.beginPath();
 ctx.moveTo(0,4);ctx.bezierCurveTo(-7,-3,-3,-9,0,-4);ctx.bezierCurveTo(3,-9,7,-3,0,4);
 ctx.fillStyle=col;ctx.fill();ctx.restore()}
function star(x,y,s,col){ctx.save();ctx.translate(x,y);ctx.rotate(.4);ctx.beginPath();
 for(let i=0;i<10;i++){const r=i%2?s*.45:s,a=i*Math.PI/5-Math.PI/2;
  i?ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r):ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r)}
 ctx.closePath();ctx.fillStyle=col;ctx.fill();ctx.restore()}
function drawItem(p){
 const sc=p.sc,bob=Math.sin(S.t*3+p.phase)*2.5;
 ctx.save();ctx.translate(p.x,ROWS[p.row].bottom+bob*.4);
 // pedestal shadow
 ctx.beginPath();ctx.ellipse(0,3,prizeW(p)*.52,7*sc,0,0,6.29);
 ctx.fillStyle='rgba(40,20,50,.28)';ctx.fill();
 ctx.translate(0,bob);
 if(p.type==='yier'||p.type==='gold'||p.type==='bubu'){
   if(p.type==='gold'){ctx.save();ctx.globalAlpha=.55+.3*Math.sin(S.t*6+p.phase);
     ctx.beginPath();ctx.arc(0,-prizeH(p)/2,prizeW(p)*.72,0,6.29);
     ctx.fillStyle='#ffd166';ctx.fill();ctx.restore()}
   ctx.beginPath();ctx.ellipse(0,-2,40*sc,10*sc,0,0,6.29);
   ctx.fillStyle=p.type==='bubu'?'#f7c3c8':'#a8d8ea';ctx.fill();
   ctx.lineWidth=3;ctx.strokeStyle=OUT;ctx.stroke();
   const im=p.img&&IMG[p.img];
   drawPhoto(im,92*sc*(p.type==='bubu'?1.1:1),102*sc,p.type==='bubu'?'布布':p.type==='gold'?'金色一二':'一二');
   if(p.type==='gold')star(38*sc,-92*sc,11*sc,'#ffd166');
 }else if(p.type==='star'){
   ctx.save();ctx.translate(0,-38*sc);ctx.rotate(Math.sin(S.t*3+p.phase)*.12);
   star(0,0,36*sc,'#ffd166');
   ctx.lineWidth=3.5*sc;ctx.strokeStyle=OUT;
   ctx.beginPath();for(let i=0;i<10;i++){const r=i%2?16*sc:36*sc,a=i*Math.PI/5-Math.PI/2;
     i?ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r):ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r)}
   ctx.closePath();ctx.stroke();
   ctx.fillStyle=OUT;
   for(const dx of[-8,8]){ctx.beginPath();ctx.arc(dx*sc,-2*sc,3*sc,0,6.29);ctx.fill()}
   ctx.lineWidth=2.6*sc;ctx.beginPath();ctx.arc(0,4*sc,7*sc,.15*Math.PI,.85*Math.PI);ctx.stroke();
   ctx.restore();
 }else if(p.type==='heart'){
   ctx.save();ctx.translate(0,-26*sc);ctx.scale(4.6*sc,4.6*sc);
   ctx.beginPath();ctx.moveTo(0,4);ctx.bezierCurveTo(-7,-3,-3,-9,0,-4);
   ctx.bezierCurveTo(3,-9,7,-3,0,4);ctx.fillStyle='#f78fb8';ctx.fill();
   ctx.lineWidth=.9;ctx.strokeStyle=OUT;ctx.stroke();ctx.restore();
   ctx.save();ctx.translate(-11*sc,-38*sc);ctx.rotate(-.5);
   ctx.beginPath();ctx.ellipse(0,0,7*sc,4*sc,0,0,6.29);
   ctx.fillStyle='rgba(255,255,255,.75)';ctx.fill();ctx.restore();
   ctx.fillStyle=OUT;
   for(const dx of[-8,8]){ctx.beginPath();ctx.arc(dx*sc,-28*sc,3*sc,0,6.29);ctx.fill()}
 }else if(p.type==='chili'){
   ctx.save();ctx.translate(0,-6*sc);ctx.rotate(Math.sin(S.t*4+p.phase)*.08);
   ctx.beginPath();ctx.moveTo(-6*sc,-58*sc);
   ctx.bezierCurveTo(26*sc,-52*sc,30*sc,-14*sc,6*sc,2*sc);
   ctx.bezierCurveTo(-2*sc,7*sc,-8*sc,2*sc,-4*sc,-6*sc);
   ctx.bezierCurveTo(8*sc,-22*sc,4*sc,-42*sc,-14*sc,-50*sc);
   ctx.closePath();ctx.fillStyle='#e84a4a';ctx.fill();
   ctx.lineWidth=3.5*sc;ctx.strokeStyle=OUT;ctx.stroke();
   ctx.beginPath();ctx.moveTo(-12*sc,-50*sc);ctx.quadraticCurveTo(-4*sc,-66*sc,10*sc,-64*sc);
   ctx.quadraticCurveTo(4*sc,-54*sc,2*sc,-48*sc);ctx.closePath();
   ctx.fillStyle='#4caf7d';ctx.fill();ctx.stroke();
   ctx.save();ctx.translate(12*sc,-34*sc);ctx.rotate(.5);
   ctx.beginPath();ctx.ellipse(0,0,4*sc,13*sc,0,0,6.29);
   ctx.fillStyle='rgba(255,255,255,.55)';ctx.fill();ctx.restore();
   ctx.strokeStyle=OUT;ctx.lineWidth=3*sc;ctx.lineCap='round';
   for(const dx of[-2,12]){ctx.beginPath();
     ctx.moveTo((dx-5)*sc,-40*sc);ctx.lineTo((dx+5)*sc,-34*sc);ctx.stroke()}
   ctx.restore();
 }else if(p.type==='honey'){
   const w=44*sc,h=52*sc;
   rr(-w/2,-h,w,h,10*sc);ctx.fillStyle='#f7b731';ctx.fill();ctx.lineWidth=3.5;ctx.strokeStyle=OUT;ctx.stroke();
   rr(-w/2,-h,w,h*.34,10*sc);ctx.fillStyle='#f9d976';ctx.fill();
   rr(-w*.36,-h-9*sc,w*.72,12*sc,5*sc);ctx.fillStyle='#b5651d';ctx.fill();ctx.stroke();
   ctx.beginPath();ctx.ellipse(0,-h*.42,11*sc,9*sc,0,0,6.29);ctx.fillStyle='#fff7e0';ctx.fill();ctx.stroke();
   ctx.fillStyle=OUT;ctx.font='900 '+(13*sc)+'px system-ui';ctx.textAlign='center';ctx.fillText('蜜',0,-h*.42+5*sc);
 }else if(p.type==='tea'){
   const w=40*sc,h=54*sc;
   ctx.beginPath();ctx.moveTo(-w/2,-h);ctx.lineTo(w/2,-h);ctx.lineTo(w*.34,0);ctx.lineTo(-w*.34,0);ctx.closePath();
   ctx.fillStyle='#f3d9b8';ctx.fill();ctx.lineWidth=3.5;ctx.strokeStyle=OUT;ctx.stroke();
   ctx.fillStyle='#5a3a28';
   for(const[dx,dy]of[[-.22,-.12],[0,-.06],[.22,-.12],[-.11,-.26],[.12,-.26]]){
     ctx.beginPath();ctx.arc(dx*w,dy*h,4.4*sc,0,6.29);ctx.fill()}
   rr(-w*.58,-h-8*sc,w*1.16,11*sc,5*sc);ctx.fillStyle='#f7a8c4';ctx.fill();ctx.stroke();
   ctx.beginPath();ctx.moveTo(w*.14,-h-8*sc);ctx.lineTo(w*.44,-h-26*sc);
   ctx.lineWidth=6*sc;ctx.strokeStyle='#f49ac1';ctx.stroke();
 }else{ // cake
   const w=52*sc,h=36*sc;
   rr(-w/2,-h,w,h,7*sc);ctx.fillStyle='#fff';ctx.fill();ctx.lineWidth=3.5;ctx.strokeStyle=OUT;ctx.stroke();
   rr(-w/2,-h,w,h*.4,7*sc);ctx.fillStyle='#f7a8c4';ctx.fill();
   ctx.beginPath();ctx.arc(0,-h-6*sc,8*sc,0,6.29);ctx.fillStyle='#e84a6f';ctx.fill();ctx.stroke();
   heart(-w*.28,-h*.32,1.1*sc,'#f78fb8');heart(w*.28,-h*.32,1.1*sc,'#f78fb8');
 }
 ctx.restore();
 if(p.x<35||p.x>344)return;
 // price tag pinned to shelf front edge, colour shows row value / special
 const tag=p.type==='star'?'+5秒':p.type==='heart'?'护连套':
   p.type==='chili'?'-20分':p.pts+'分';
 const tagBg=p.type==='gold'?'#ffd166':p.type==='star'?'#a8e6cf':
   p.type==='heart'?'#ffd6e7':p.type==='chili'?'#ffb3b3':
   p.row===0?'#ffe9a8':p.row===1?'#fffaf2':'#e8f6ff';
 const tagW=Math.max(46,tag.length*15+9);
 ctx.save();ctx.translate(p.x,ROWS[p.row].bottom+11);
 rr(-tagW/2,-10,tagW,20,10);ctx.fillStyle=tagBg;ctx.fill();
 ctx.lineWidth=2.5;ctx.strokeStyle=OUT;ctx.stroke();
 ctx.fillStyle=p.type==='chili'?'#8f1d2c':'#462722';
 ctx.font='900 15px system-ui';ctx.textAlign='center';
 ctx.fillText(tag,0,5.5,tagW-6);ctx.restore();
}
function drawHeadRing(p,k){
 const sc=p.sc,cx=p.x,cy=headCY(p)+10*sc;
 const rx=54*sc*(1.3-.3*k),ry=18*sc*(1.3-.3*k);
 ctx.save();ctx.lineCap='round';
 ctx.globalAlpha=.45;ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,Math.PI,6.29);
 ctx.lineWidth=7*sc;ctx.strokeStyle='#ff5d8f';ctx.stroke();
 ctx.globalAlpha=1;ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,0,Math.PI);
 ctx.lineWidth=9*sc;ctx.strokeStyle='#ff5d8f';ctx.stroke();
 ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,Math.PI*.15,Math.PI*.55);
 ctx.strokeStyle='#ffd166';ctx.stroke();
 ctx.restore();
}
function drawRing(x,y,r,rot,alpha){
 ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.globalAlpha=alpha;
 ctx.beginPath();ctx.ellipse(0,0,r,r*.34,0,0,6.29);
 ctx.lineWidth=Math.max(4,r*.16);ctx.strokeStyle='#ff5d8f';ctx.stroke();
 ctx.beginPath();ctx.ellipse(0,0,r,r*.34,0,Math.PI*1.05,Math.PI*1.55);
 ctx.strokeStyle='#ffd166';ctx.stroke();
 ctx.restore();
}

function frame(now){
 const elapsed=lastT===null?0:Math.max(0,Math.min(.25,(now-lastT)/1000));
 lastT=now;
 // 低帧率下也按实际经过的时间倒计时，并以小步推进碰撞。
 for(let left=elapsed;left>0;left-=1/60)update(Math.min(left,1/60));
 draw();
}
function update(dt){
 if(S.help)return;
 S.t+=dt;
 S.showScore+=(S.score-S.showScore)*Math.min(1,dt*9);
 if(Math.abs(S.score-S.showScore)<1)S.showScore=S.score;
 S.shake=Math.max(0,S.shake-dt);
 if(S.state==='play'&&S.started)S.time=Math.max(0,S.time-dt);
 if(S.state==='over')S.overT+=dt;
 for(const p of S.prizes){
   // 被套中和补货中的槽位仍跟随传送带，防止奖品越玩越重叠。
   if(S.state==='play'){
     p.x+=speed(p)*dt;
     if(p.x<-50)p.x+=472;if(p.x>422)p.x-=472;
   }
   if(p.state==='caught'){
     p.ct+=dt;
     if(p.ct>.62){p.state='gone';p.respawn=.75}
   }else if(p.state==='gone'){
     p.respawn-=dt;
     if(p.respawn<=0&&S.state==='play'){ // respawn in place with a fresh type
       const type=pickType();p.type=type;p.pts=pointsFor(type,p.row);p.state='idle';
       // respawn in the same slot: conveyor spacing never collapses
       p.img=variantFor(type);
     }
   }
 }
 if(S.ring){const r=S.ring;r.t+=dt;
   if(!r.landed){const k=Math.min(1,r.t/r.dur);
     Object.assign(r,trajectory(r.lx,r.ly,k));
     r.rot+=dt*5;
     if(k>=1){r.x=r.lx;r.y=r.ly;landRing()}
   }else if(r.t>.62)S.ring=null;
 }
 if(S.state==='play'&&S.time<=0&&(!S.ring||S.ring.landed))gameOver();
 for(const p of S.parts){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=420*dt;p.life-=dt*.85;p.rot+=dt*3}
 S.parts=S.parts.filter(p=>p.life>0);
 for(const t of S.texts){t.t+=dt;t.y-=44*dt}
 S.texts=S.texts.filter(t=>t.t<1.05);
 S.flash=Math.max(0,S.flash-dt*2.2);
}
function draw(){
 if(!ctx)throw new Error('no ctx');
 ctx.setTransform(ratioX,0,0,ratioY,0,0);
 const g=ctx.createLinearGradient(0,0,0,viewH);
 g.addColorStop(0,'#3a2b52');g.addColorStop(.55,'#6a4a7a');g.addColorStop(1,'#a86a8a');
 ctx.fillStyle=g;ctx.fillRect(0,0,viewW,viewH);
 ctx.translate(ox,oy);ctx.scale(scale,scale);
 if(S.shake>0)ctx.translate((Math.random()-.5)*10*S.shake/.35,(Math.random()-.5)*8*S.shake/.35);
 for(let i=0;i<26;i++){const sx=(i*83)%440+5,sy=160+((i*61)%430);
   ctx.save();ctx.globalAlpha=.35+.3*Math.sin(S.t*2+i);star(sx,sy,4.5,'#ffe9a8');ctx.restore()}
 ctx.save();ctx.beginPath();ctx.arc(420,228,20,0,6.29);ctx.fillStyle='#ffedb8';ctx.fill();
 ctx.beginPath();ctx.arc(410,221,17,0,6.29);ctx.fillStyle='#4a3866';ctx.fill();ctx.restore();
 // string lights
 for(let row=0;row<2;row++){const y0=196+row*42;
   ctx.beginPath();ctx.moveTo(-10,y0);
   ctx.quadraticCurveTo(W/2,y0+44,W+10,y0-6);
   ctx.strokeStyle='rgba(255,230,180,.4)';ctx.lineWidth=2;ctx.stroke();
   for(let i=0;i<=10;i++){const k=i/10;
     const x=-10+(W+20)*k,y=(1-k)*(1-k)*y0+2*(1-k)*k*(y0+44)+k*k*(y0-6);
     const cols=['#ffd166','#f78fb8','#a8e6cf','#8ecdf0'];
     ctx.save();ctx.globalAlpha=.75+.25*Math.sin(S.t*4+i*1.7+row);
     ctx.beginPath();ctx.arc(x,y+7,5,0,6.29);ctx.fillStyle=cols[(i+row)%4];ctx.fill();ctx.restore()}}
 // stall awning
 for(let i=0;i<9;i++){ctx.fillStyle=i%2?'#fff3e2':'#f78fb8';
   ctx.beginPath();const x=i*52-8;
   ctx.moveTo(x,148);ctx.lineTo(x+52,148);ctx.lineTo(x+46,180);
   ctx.quadraticCurveTo(x+26,192,x+6,180);ctx.closePath();ctx.fill();
   ctx.lineWidth=2.5;ctx.strokeStyle='rgba(70,39,34,.35)';ctx.stroke()}
 // shelves
 for(const row of ROWS){
   ctx.fillStyle='#8a5a3b';rr(8,row.bottom+4,362,15,6);ctx.fill();
   ctx.fillStyle='#a9744f';rr(8,row.bottom+4,362,6,3);ctx.fill();
   ctx.strokeStyle='rgba(70,39,34,.35)';ctx.lineWidth=1.6;
   for(let i=0;i<5;i++){ctx.beginPath();ctx.moveTo(20+i*74,row.bottom+13);
     ctx.quadraticCurveTo(52+i*74,row.bottom+9,84+i*74,row.bottom+13);ctx.stroke()}
   ctx.fillStyle='rgba(60,35,20,.55)';
   ctx.fillRect(26,row.bottom+19,10,26);ctx.fillRect(332,row.bottom+19,10,26);
 }
 // ground
 ctx.fillStyle='#5c4066';rr(-20,640,W+40,180,26);ctx.fill();
 ctx.fillStyle='#6d4c78';rr(-20,640,W+40,18,9);ctx.fill();
 ctx.save();ctx.beginPath();ctx.rect(4,188,371,395);ctx.clip();
 // prizes far -> near
 for(let r=0;r<3;r++)for(const p of S.prizes)
   if(p.row===r&&p.state!=='gone')drawItem(p);
 // caught ring hugging the prize
 if(S.ring&&S.ring.landed&&S.ring.hit){
   const p=S.ring.hit,k=Math.min(1,S.ring.t*4);
   drawHeadRing(p,k);
 }else if(S.ring&&S.ring.landed){
   const r=S.ring,bounce=Math.abs(Math.sin(r.t*14))*(1-r.t/.62)*10;
   drawRing(r.lx,r.ly-bounce,34,0,Math.max(0,1-r.t/.62));
 }
 ctx.restore();
 // aim trajectory
 if(S.aim&&S.state==='play'&&!S.ring){
   const {lx,ly,p:locked}=aimTarget(S.aim.lx,S.aim.ly);
   ctx.save();ctx.setLineDash?.([2,11]);ctx.lineCap='round';
   ctx.strokeStyle='rgba(255,255,255,.9)';ctx.lineWidth=5;
   ctx.beginPath();ctx.moveTo(262,688);
   for(let i=1;i<=24;i++){const q=trajectory(lx,ly,i/24);ctx.lineTo(q.x,q.y)}
   ctx.stroke();ctx.restore();
   const pulse=1+Math.sin(S.t*8)*.08;
   ctx.save();ctx.translate(lx,ly);ctx.scale(pulse,pulse);
   ctx.beginPath();ctx.ellipse(0,0,42,15,0,0,6.29);
   const zone=ly<365?0:ly<492?1:2;
   ctx.lineWidth=4;ctx.strokeStyle=['#ffd166','#f78fb8','#a8e6cf'][zone];ctx.stroke();ctx.restore();
   ctx.save();ctx.translate(Math.max(76,Math.min(299,lx)),Math.max(209,ly-52));
   rr(-70,-15,140,30,15);ctx.fillStyle=['#ffd166','#ffd6e7','#d8f3e3'][zone];ctx.fill();
   ctx.lineWidth=3;ctx.strokeStyle=OUT;ctx.stroke();
   ctx.fillStyle='#462722';ctx.font='900 17px system-ui';ctx.textAlign='center';

   const NAMES={yier:'一二',bubu:'布布',honey:'蜂蜜',tea:'奶茶',cake:'蛋糕',
     gold:'金色一二',star:'幸运星',heart:'爱心',chili:'辣椒'};
   const label=locked
     ?NAMES[locked.type]+' '+(locked.type==='star'?'+5秒':locked.type==='heart'?'护连套':
       locked.type==='chili'?'-20分':locked.pts+'分')
     :['远排 · 分最高','中排 · 分中等','近排 · 分最低'][zone];
   ctx.fillText(label,0,6,130);ctx.restore();
   if(locked){ // dashed ring locks onto the head
     ctx.save();ctx.setLineDash?.([7,6]);ctx.lineDashOffset=-S.t*30;
     ctx.beginPath();ctx.ellipse(locked.x,headCY(locked)+10*locked.sc,
       54*locked.sc,18*locked.sc,0,0,6.29);
     ctx.lineWidth=3.5;ctx.strokeStyle='#fff';ctx.stroke();ctx.restore()}
 }
 // flying ring
 if(S.ring&&!S.ring.landed){
   const r=S.ring,k=Math.min(1,r.t/r.dur);
   ctx.save();ctx.globalAlpha=.3;ctx.beginPath();
   ctx.ellipse(r.x,r.sy+(r.ly-r.sy)*k+8,30-12*k,9-3*k,0,0,6.29);
   ctx.fillStyle='#2c1c3a';ctx.fill();ctx.restore();
   drawRing(r.x,r.y,46-16*k,r.rot,1);
 }
 // thrower bubu (1.1x of a yier at same plane; here foreground-large)
 const lean=S.aim?Math.max(-.1,Math.min(.1,(S.aim.lx-CX)/1600)):Math.sin(S.t*2)*.015;
 ctx.save();ctx.translate(138,828);ctx.rotate(lean);
 const tim=IMG.bubu1;
 drawPhoto(tim,190,166,'布布');
 ctx.restore();
 ctx.fillStyle='#8a5a3b';rr(330,700,9,74,4);ctx.fill();
 drawRing(334,756,30,.04,.9);drawRing(334,740,30,-.04,.95);
 // idle ring in hand
 if(!S.ring&&S.state==='play')
   drawRing(262,688+Math.sin(S.t*3.4)*5,44,Math.sin(S.t*2)*.12,1);
 // particles
 for(const p of S.parts){ctx.save();ctx.globalAlpha=Math.min(1,p.life);
   if(p.type===0)heart(p.x,p.y,1.6,'#f78fb8');
   else if(p.type===1)star(p.x,p.y,8.5,'#ffd166');
   else{ctx.beginPath();ctx.arc(p.x,p.y,4.5,0,6.29);ctx.fillStyle='#a8e6cf';ctx.fill()}
   ctx.restore()}
 if(S.flash>0){ctx.fillStyle=`rgba(255,215,110,${S.flash*.32})`;ctx.fillRect(-ox/scale,-oy/scale,viewW/scale,viewH/scale)}
 // HUD clay panel: all text on cream, nothing under awning or right rail
 ctx.save();
 ctx.fillStyle='rgba(44,28,58,.35)';rr(20,20,338,118,24);ctx.fill();
 rr(16,14,338,118,24);ctx.fillStyle='#fffaf2';ctx.fill();
 ctx.lineWidth=4;ctx.strokeStyle=OUT;ctx.stroke();
 ctx.textAlign='left';ctx.fillStyle='#462722';
 ctx.font='900 25px system-ui,sans-serif';ctx.fillText('套住一二',36,50);
 ctx.font='900 42px system-ui,sans-serif';ctx.fillText(Math.round(S.showScore),36,96,104);
 const sw=ctx.measureText(String(Math.round(S.showScore))).width;
 ctx.font='800 19px system-ui';ctx.fillText('分',42+Math.min(104,sw),96);
 ctx.font='800 18px system-ui';ctx.fillStyle='#7a4a3a';
 ctx.fillText('最高 '+best,152,49,98);
 ctx.fillText('套中 '+S.caught+' 个',178,92,142);
 // timer row inside panel
 const tw=238,frac=Math.min(1,Math.max(0,S.time/45));
 ctx.fillStyle='#f3e2d3';rr(36,106,tw,14,7);ctx.fill();
 ctx.lineWidth=2.5;ctx.strokeStyle=OUT;rr(36,106,tw,14,7);ctx.stroke();
 ctx.fillStyle=S.time<=5?(Math.sin(S.t*10)>0?'#e84a6f':'#f78fb8'):'#f7b731';
 if(frac>0){rr(38,108,Math.max(10,(tw-4)*frac),10,5);ctx.fill()}
 ctx.fillStyle='#462722';ctx.font='900 20px system-ui';
 ctx.fillText(Math.ceil(S.time)+' 秒',284,120);
 // mute button inside panel, drawn speaker icon (no emoji), 44px target
 ctx.save();ctx.translate(258,26);
 ctx.beginPath();ctx.arc(22,22,20,0,6.29);
 ctx.fillStyle='#e8f6ff';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle=OUT;ctx.stroke();
 ctx.fillStyle='#462722';ctx.font='900 24px system-ui';ctx.textAlign='center';
 ctx.fillText('?',22,31);ctx.restore();
 ctx.save();ctx.translate(304,26);
 ctx.beginPath();ctx.arc(22,22,20,0,6.29);
 ctx.fillStyle=muted?'#f3e2d3':'#ffe3ee';ctx.fill();
 ctx.lineWidth=3;ctx.strokeStyle=OUT;ctx.stroke();
 ctx.fillStyle='#462722';ctx.strokeStyle='#462722';ctx.lineCap='round';
 ctx.beginPath();ctx.moveTo(13,18);ctx.lineTo(19,18);ctx.lineTo(27,11);
 ctx.lineTo(27,33);ctx.lineTo(19,26);ctx.lineTo(13,26);ctx.closePath();ctx.fill();
 if(muted){ctx.lineWidth=3.4;ctx.beginPath();
   ctx.moveTo(31,17);ctx.lineTo(38,27);ctx.moveTo(38,17);ctx.lineTo(31,27);ctx.stroke()}
 else{ctx.lineWidth=3;ctx.beginPath();ctx.arc(28,22,6,-1.1,1.1);ctx.stroke();
   ctx.beginPath();ctx.arc(28,22,10.5,-1.1,1.1);ctx.stroke()}
 ctx.restore();
 ctx.restore();
 if(S.shield&&!S.aim&&S.state==='play'){ctx.save();ctx.translate(306,207);
   rr(-46,-17,92,34,17);ctx.fillStyle='#ffd6e7';ctx.fill();
   ctx.lineWidth=3.5;ctx.strokeStyle=OUT;ctx.stroke();
   heart(-28,1,1.7,'#e84a6f');
   ctx.fillStyle='#462722';ctx.font='900 17px system-ui';ctx.textAlign='center';
   ctx.fillText('护连套',10,6);ctx.restore()}
 if(S.combo>=2&&!S.aim&&S.state==='play'){ // combo pill in the gap below awning, clear of far shelf
   ctx.save();ctx.translate(172,207);
   rr(-72,-17,144,34,17);ctx.fillStyle='#ffd166';ctx.fill();
   ctx.lineWidth=3.5;ctx.strokeStyle=OUT;ctx.stroke();
   star(-48,0,10,'#e84a6f');
   ctx.fillStyle='#462722';ctx.font='900 21px system-ui';ctx.textAlign='center';
   ctx.fillText(S.combo+' 连套',8,7,94);ctx.restore()}
 // floating texts
 for(const t of S.texts){ctx.save();ctx.globalAlpha=Math.min(1,1.6-t.t*1.5);
   ctx.textAlign='center';ctx.font='900 '+t.size+'px system-ui,sans-serif';
   ctx.lineWidth=5;ctx.strokeStyle='rgba(70,39,34,.75)';
   const half=Math.min(162,ctx.measureText(t.str).width/2);
   const x=Math.max(12+half,Math.min(365-half,t.x)),y=Math.max(162,t.y);
   ctx.strokeText(t.str,x,y,324);ctx.fillStyle=t.col;ctx.fillText(t.str,x,y,324);ctx.restore()}
 if(S.hint&&!S.aim&&S.state==='play'){
   ctx.save();ctx.translate(188,607);
   ctx.fillStyle='rgba(44,28,58,.35)';rr(-146,-26,296,60,20);ctx.fill();
   rr(-148,-30,296,60,20);ctx.fillStyle='#fffaf2';ctx.fill();
   ctx.lineWidth=3.5;ctx.strokeStyle=OUT;ctx.stroke();
   ctx.strokeStyle='#e84a6f';ctx.lineWidth=4.5;ctx.lineCap='round';ctx.lineJoin='round';
   const bob=Math.sin(S.t*6)*3;
   for(const dy of[-8,4]){ctx.beginPath();
     ctx.moveTo(-132,dy+6+bob);ctx.lineTo(-122,dy-4+bob);ctx.lineTo(-112,dy+6+bob);ctx.stroke()}
   ctx.textAlign='left';ctx.fillStyle='#462722';
   ctx.font='900 24px system-ui,sans-serif';ctx.fillText('上滑瞄头，松手抛圈',-100,0,232);
   ctx.font='700 16px system-ui';ctx.fillStyle='#7a4a3a';
   ctx.fillText('第一圈开始计时 · 远排分更高',-100,21,232);
   ctx.restore();
 }
 if(S.help){
   ctx.fillStyle='rgba(44,28,58,.55)';ctx.fillRect(-ox/scale,-oy/scale,viewW/scale,viewH/scale);
   ctx.save();ctx.translate(CX,400);
   rr(-158,-216,316,432,28);ctx.fillStyle='#fffaf2';ctx.fill();
   ctx.lineWidth=4.5;ctx.strokeStyle=OUT;ctx.stroke();
   ctx.textAlign='center';ctx.fillStyle='#462722';
   ctx.font='900 30px system-ui';ctx.fillText('分数规则',0,-172);
   ctx.textAlign='left';
   const lines=[['远排','一二30 道具25 布布20'],
     ['中排','一二20 道具15 布布15'],
     ['近排','一二10 道具10 布布10'],
     ['金色一二','远100 中80 近60'],
     ['幸运星','套中加 5 秒'],
     ['爱心','没套中时护住连套'],
     ['辣椒','扣 20 分，连套清零'],
     ['完美正中','远+20 中+10 近+5']];
   lines.forEach((L,i)=>{const y=-124+i*40;
     ctx.fillStyle=i===0?'#835800':i===6?'#c2255c':'#7a4a3a';
     ctx.font='900 19px system-ui';ctx.fillText(L[0],-142,y);
     ctx.fillStyle='#462722';ctx.font='700 16px system-ui';
     ctx.fillText(L[1],-46,y)});
   ctx.textAlign='center';ctx.font='700 15px system-ui';ctx.fillStyle='#7a4a3a';
   ctx.fillText('每连中三次升倍率 · 最高四倍 · 点击继续',0,192,288);
   ctx.restore();
 }
 if(S.state==='over'){
   ctx.fillStyle='rgba(44,28,58,.45)';ctx.fillRect(-ox/scale,-oy/scale,viewW/scale,viewH/scale);
   ctx.save();ctx.translate(CX,352);
   rr(-152,-132,304,272,30);ctx.fillStyle='#fffaf2';ctx.fill();
   ctx.lineWidth=4.5;ctx.strokeStyle=OUT;ctx.stroke();
   ctx.textAlign='center';ctx.fillStyle='#462722';
   ctx.font='900 33px system-ui';ctx.fillText('时间到啦',0,-62);
   ctx.font='900 51px system-ui';ctx.fillText(S.score+' 分',0,-2,268);
   ctx.font='700 20px system-ui';ctx.globalAlpha=.78;
   ctx.fillText('套中 '+S.caught+' 个 · 最高连套 '+S.bestCombo+' 次',0,31,272);
   ctx.fillText('最高分 '+best,0,60,264);ctx.globalAlpha=1;
   for(let i=0;i<3;i++)star(-44+i*44,-112,15,S.score>=(i+1)*150?'#ffd166':'#e5d9c8');
   const p=1+Math.sin(S.t*5)*.04;ctx.save();ctx.translate(0,104);ctx.scale(p,p);
   rr(-104,-27,208,54,27);ctx.fillStyle='#c2255c';ctx.fill();ctx.stroke();
   ctx.fillStyle='#fff';ctx.font='900 25px system-ui';ctx.fillText('再套一次',0,9);ctx.restore();
   ctx.restore();
 }
}
// input: press-drag up to aim, release to throw
let drag=null,running=false,rafHandle=null,lastT=null,disposed=false;
function toGame(x,y){return{x:(x-ox)/scale,y:(y-oy)/scale}}
function aimFromDrag(d){
 const vx=d.cx-d.sx,vy=d.cy-d.sy;
 const lx=Math.max(36,Math.min(344,CX+vx*1.25));
 const power=Math.max(0,Math.min(330,-vy));
 const ly=Math.max(227,Math.min(612,612-power*1.18));
 return{lx,ly,power};
}
function pointerDown(x,y){
 const p=toGame(x,y);
 if(S.state==='over'){
   if(Math.abs(p.x-CX)<=110&&Math.abs(p.y-456)<=33)newGame();
   return
 }
 if(S.help){S.help=false;return}
 if(p.x>252&&p.x<303&&p.y>18&&p.y<78){S.help=true;S.aim=null;drag=null;return}
 if(p.x>=303&&p.x<360&&p.y>18&&p.y<78){
   muted=!muted;if(muted)stopSounds();
   try{api.setStorageSync('taozhuMuted',muted?'1':'0')}catch{}
   return}
 if(S.state==='play'&&S.time>0&&!S.ring)drag={sx:p.x,sy:p.y,cx:p.x,cy:p.y};
}
function pointerMove(x,y){
 if(!drag)return;const p=toGame(x,y);drag.cx=p.x;drag.cy=p.y;
 const a=aimFromDrag(drag);
 S.aim=a.power>34?a:null;
}
function pointerUp(){
 if(!drag)return;
 const a=aimFromDrag(drag);drag=null;S.aim=null;
 if(a.power>34)throwRing(a.lx,a.ly);
}
function schedule(){
 if(typeof canvas.requestAnimationFrame==='function')return canvas.requestAnimationFrame(loop);
 return setTimeout(()=>loop(Date.now()),16);
}
function loop(now){
 if(!running||disposed)return;
 frame(Number.isFinite(now)?now:Date.now());
 rafHandle=schedule();
}
newGame();
return{
 layout(w,h){
   if(!(w>0&&h>0))return;
   if(w!==viewW||h!==viewH){drag=null;S.aim=null}
   viewW=w;viewH=h;
   const bw=Math.round(w*DPR),bh=Math.round(h*DPR);
   try{if(canvas.width!==bw)canvas.width=bw}catch{}
   try{if(canvas.height!==bh)canvas.height=bh}catch{}
   ratioX=(canvas.width||bw)/w;ratioY=(canvas.height||bh)/h;
   scale=Math.min(w/W,h/H);ox=(w-W*scale)/2;oy=(h-H*scale)/2;draw();},
 start(){if(running||disposed)return;running=true;lastT=null;rafHandle=schedule()},
 pause(){running=false;drag=null;S.aim=null;stopSounds();
   if(rafHandle!==null){
    if(typeof canvas.cancelAnimationFrame==='function')canvas.cancelAnimationFrame(rafHandle);
    else clearTimeout(rafHandle);
    rafHandle=null
   }},
 dispose(){disposed=true;this.pause();
   for(const k in audioPool){try{audioPool[k].destroy()}catch(e){}}},
 pointerDown,pointerMove,pointerUp,pointerCancel(){drag=null;S.aim=null},
};
}

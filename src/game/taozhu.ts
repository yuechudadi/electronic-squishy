/* eslint-disable */
// @ts-nocheck
// 套住一二 · 落地页完整玩法（直迁 v5：套头判定/远近分数/特殊奖品/规则面板）
// 宿主适配：Canvas 2D 节点、canvas.createImage 加载转存图、InnerAudioContext 播放合成音、vibrateShort。
export function createTaozhu(canvas: any, opts: any) {
const api = opts.api;
const ctx = canvas.getContext('2d');
const W=450,H=800,CX=185; // play center left-of-middle: right side reserved for Douyin UI
let DPR=Math.min(opts.pixelRatio||2,3),scale=1,ox=0,oy=0,viewW=450,viewH=800;
const OUT='#462722';
let best=0;try{best=+api.getStorageSync('taozhuBest')||0}catch(e){}
let muted=false;
const audioPool={};
function playTone(name){if(muted)return;const url=opts.audio&&opts.audio[name];if(!url)return;
 try{let a=audioPool[name];
  if(!a&&typeof api.createInnerAudioContext==='function'){a=api.createInnerAudioContext();a.src=url;audioPool[name]=a}
  if(a){try{a.stop()}catch(e){} a.play()}}catch(e){}}
function audio(){}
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
 if(im){im.onload=()=>{im.__ok=true};im.src=opts.assets[k];IMG[k]=im}}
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
    prizes:[],ring:null,aim:null,parts:[],texts:[],hint:true,overT:0,shake:0,flash:0,lastSec:46,shield:false,showScore:0,help:false};
 for(let r=0;r<3;r++)for(let i=0;i<3;i++)spawnPrize(r,70+i*115+Math.random()*20);
}
function spawnPrize(row,x){
 const type=pickType();
 const sc=ROWS[row].sc;
 S.prizes.push({row,type,pts:pointsFor(type,row),x:x??(50+Math.random()*280),sc,
   dir:row%2?-1:1,spd:ROWS[row].spd,pop:0,
   expr:(Math.random()*4)|0,phase:Math.random()*6.28,state:'idle',ct:0,respawn:0,img:variantFor(type)});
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
function nearestHead(lx,ly){let bestP=null,bestD=1e9;
 for(const p of S.prizes){if(p.state!=='idle')continue;
   const dx=(lx-p.x)/(42*p.sc),dy=(ly-headCY(p))/(30*p.sc),d=dx*dx+dy*dy;
   if(d<bestD){bestD=d;bestP=p}}
 return{p:bestP,d:bestD}}

function throwRing(lx,ly){
 if(S.state!=='play'||S.ring)return false;
 S.hint=false;S.throws++;audio();sThrow();
 const near=nearestHead(lx,ly);
 if(near.p&&near.d<=1.7){lx+=(near.p.x-lx)*.55;ly+=(headCY(near.p)-ly)*.55}
 S.ring={t:0,dur:.55,sx:262,sy:688,lx,ly,x:262,y:688,rot:0,landed:0,hit:null};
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
     S.time=Math.min(50,S.time+5);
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
     addText(bestP.x,prizeCY(bestP)-52,(perfect?'完美 +':'+')+gain,
       bestP.row===0?'#ffd166':'#fff',perfect?30:25);
     if(bestP.type==='gold'){S.flash=1;addText(bestP.x,prizeCY(bestP)-92,'金色一二！','#ffd166',26)}
     sCatch(S.combo);if(perfect)sPerfect();
     try{api.vibrateShort&&api.vibrateShort({type:perfect?'medium':'light'})}catch(e){}
   }
   if(S.combo>=3)addText(CX,190,'连套 ×'+S.combo+'！','#f78fb8',30);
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
function gameOver(){S.state='over';S.overT=0;S.aim=null;sOver();
 if(S.score>best){best=S.score;try{api.setStorageSync('taozhuBest',best)}catch(e){}}}

function rr(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);
 ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}
// round bear团子, origin at bottom-center. bubu drawn 1.1x yier by caller sizes.
function drawBear(kind,w,h,expr,squash,gold){
 const bubu=kind==='bubu';
 const sy=1-.24*squash,sx=1+.16*squash;
 ctx.save();ctx.scale(sx,sy);ctx.translate(-w/2,0);
 const body=bubu?'#d9ab8c':(gold?'#fff3cf':'#ffffff'),cheek=bubu?'#f0c590':'#f7c3c8';
 const er=Math.min(19,w*.12);
 for(const s of[-1,1]){const ex=w/2+s*w*.36,ey=-h+er*.35;
   ctx.beginPath();ctx.arc(ex,ey,er,0,6.29);
   ctx.fillStyle=bubu?'#c99771':'#462722';ctx.fill();ctx.lineWidth=4;ctx.strokeStyle=OUT;ctx.stroke();
   if(bubu){ctx.beginPath();ctx.arc(ex,ey,er*.55,0,6.29);ctx.fillStyle='#8a5a3b';ctx.fill()}}
 rr(0,-h,w,h,Math.min(48,h*.48));
 ctx.fillStyle=body;ctx.fill();ctx.lineWidth=4.5;ctx.strokeStyle=OUT;ctx.stroke();
 for(const s of[-1,1]){ctx.beginPath();ctx.ellipse(w/2+s*w*.26,-3,Math.min(15,w*.09),6,0,0,6.29);
   ctx.fillStyle=bubu?'#c99771':'#462722';ctx.fill()}
 const cr=Math.min(21,w*.13),cy=-h*.34;
 for(const s of[-1,1]){ctx.beginPath();ctx.arc(w/2+s*w*.33,cy,cr,0,6.29);ctx.fillStyle=cheek;ctx.fill()}
 const ey=-h*.44,exo=Math.min(34,w*.17);
 ctx.strokeStyle=OUT;ctx.fillStyle=OUT;ctx.lineWidth=4;ctx.lineCap='round';
 const eye=(x,closed)=>{if(closed){ctx.beginPath();ctx.arc(x,ey+3,7,3.4,6.0);ctx.stroke()}
   else{ctx.beginPath();ctx.arc(x,ey,5.2,0,6.29);ctx.fill()}};
 if(expr===9||expr===2)eye(w/2-exo,true);else eye(w/2-exo,false);
 if(expr===9)eye(w/2+exo,true);else eye(w/2+exo,false);
 const my=-h*.32,mw=Math.max(6,Math.min(9,w*.075)); // w mouth at cheek line, NO nose
 ctx.lineWidth=3.6;ctx.strokeStyle=OUT;
 for(const s of[-1,1]){ctx.beginPath();ctx.arc(w/2+s*mw/2,my,mw/2,0.1*Math.PI,0.9*Math.PI);ctx.stroke()}
 if(expr===3){ctx.beginPath();ctx.ellipse(w/2,my+8,5,6.5,0,0,6.29);ctx.fillStyle='#f49ac1';ctx.fill();
   ctx.lineWidth=2.6;ctx.strokeStyle=OUT;ctx.stroke()}
 if(!bubu){ // thin black collar band + small black bowtie, both
   const bw=Math.min(11,w*.1);
   ctx.beginPath();ctx.moveTo(w/2-bw*1.5,-9);ctx.quadraticCurveTo(w/2,-3,w/2+bw*1.5,-9);
   ctx.lineWidth=3.4;ctx.strokeStyle='#2b1a16';ctx.stroke();
   ctx.fillStyle='#2b1a16';
   for(const s of[-1,1]){ctx.beginPath();ctx.moveTo(w/2,-7);
     ctx.lineTo(w/2+s*bw,-7-bw*.55);ctx.lineTo(w/2+s*bw,-7+bw*.55);ctx.closePath();ctx.fill()}
   ctx.beginPath();ctx.arc(w/2,-7,Math.max(2,bw*.3),0,6.29);ctx.fill()}
 ctx.restore();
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
 if(p.pop>0){const k=1-p.pop/.32,e=1-Math.pow(1-k,3);ctx.scale(.4+.6*e,.4+.6*e)}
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
   if(im&&im.__ok||im.complete){
     const dh=92*sc*(p.type==='bubu'?1.1:1),dw=dh*im.naturalWidth/im.naturalHeight;
     const sq=p.state==='caught'?Math.sin(p.ct*18)*.12:Math.sin(S.t*4+p.phase)*.02;
     ctx.save();ctx.scale(1+sq*.6,1-sq);ctx.drawImage(im,-dw/2,-dh,dw,dh);ctx.restore();
   }else drawBear(p.type==='bubu'?'bubu':'yier',prizeW(p),prizeH(p),p.expr,0,p.type==='gold');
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
 // price tag pinned to shelf front edge, colour shows row value / special
 const tag=p.type==='star'?'+5秒':p.type==='heart'?'护连套':
   p.type==='chili'?'-20分':p.pts+'分';
 const tagBg=p.type==='gold'?'#ffd166':p.type==='star'?'#a8e6cf':
   p.type==='heart'?'#ffd6e7':p.type==='chili'?'#ffb3b3':
   p.row===0?'#ffe9a8':p.row===1?'#fffaf2':'#e8f6ff';
 const tagW=tag.length>3?62:46;
 ctx.save();ctx.translate(p.x,ROWS[p.row].bottom+11);
 rr(-tagW/2,-10,tagW,20,10);ctx.fillStyle=tagBg;ctx.fill();
 ctx.lineWidth=2.5;ctx.strokeStyle=OUT;ctx.stroke();
 ctx.fillStyle=p.type==='chili'?'#8f1d2c':'#462722';
 ctx.font='900 15px system-ui';ctx.textAlign='center';
 ctx.fillText(tag,0,5.5);ctx.restore();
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

let last=performance.now();
function frame(now){
 let dt=Math.min(.033,(now-last)/1000);last=now;update(dt);draw();}
function update(dt){S.t+=dt;
 if(S.help||S.frozen)return;
 S.showScore+=(S.score-S.showScore)*Math.min(1,dt*9);
 if(Math.abs(S.score-S.showScore)<1)S.showScore=S.score;
 S.shake=Math.max(0,S.shake-dt);
 if(S.state==='play'){
   S.time-=dt;
   const sec=Math.ceil(S.time);
   if(sec!==S.lastSec){S.lastSec=sec;if(sec<=5&&sec>0)tone(990,0,.09,'sine',.10)}
   if(S.time<=0){S.time=0;gameOver()}
 }
 if(S.state==='over')S.overT+=dt;
 const ramp=1+(45-Math.max(0,S.time))/45*.55; // shelves speed up as time runs down
 for(const p of S.prizes){
   if(p.pop>0)p.pop-=dt;
   if(p.state==='idle'&&S.state==='play'){
     p.x+=p.dir*p.spd*ramp*dt;
     if(p.x<-56)p.x=436;if(p.x>436)p.x=-56; // wrap offscreen, spacing preserved
   }else if(p.state==='caught'){
     p.ct+=dt;
     if(p.ct>.62){p.state='gone';p.respawn=.75}
   }else if(p.state==='gone'){
     p.respawn-=dt;
     if(p.respawn<=0&&S.state==='play'){ // respawn in place with a fresh type
       const type=pickType();p.type=type;p.pts=pointsFor(type,p.row);p.state='idle';p.pop=.32;
       // respawn in the same slot: conveyor spacing never collapses
       p.expr=(Math.random()*4)|0;p.img=variantFor(type);
     }
   }
 }
 if(S.ring){const r=S.ring;r.t+=dt;
   if(!r.landed){const k=Math.min(1,r.t/r.dur);
     r.x=r.sx+(r.lx-r.sx)*k;
     r.y=r.sy+(r.ly-r.sy)*k-Math.sin(k*Math.PI)*(70+Math.abs(r.sy-r.ly)*.22);
     r.rot+=dt*5;
     if(k>=1){r.x=r.lx;r.y=r.ly;landRing()}
   }else if(r.t>.62)S.ring=null;
 }
 for(const p of S.parts){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=420*dt;p.life-=dt*.85;p.rot+=dt*3}
 S.parts=S.parts.filter(p=>p.life>0);
 for(const t of S.texts){t.t+=dt;t.y-=44*dt}
 S.texts=S.texts.filter(t=>t.t<1.05);
 S.flash=Math.max(0,S.flash-dt*2.2);
}
function draw(){
 if(!ctx)throw new Error('no ctx');
 ctx.setTransform(DPR,0,0,DPR,0,0);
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
 // aim trajectory
 if(S.aim&&S.state==='play'&&!S.ring){
   const{lx,ly}=S.aim;
   ctx.save();ctx.setLineDash([2,11]);ctx.lineCap='round';
   ctx.strokeStyle='rgba(255,255,255,.9)';ctx.lineWidth=5;
   ctx.beginPath();ctx.moveTo(262,688);
   ctx.quadraticCurveTo((262+lx)/2,Math.min(688,ly)-120,lx,ly);ctx.stroke();ctx.restore();
   const pulse=1+Math.sin(S.t*8)*.08;
   ctx.save();ctx.translate(lx,ly);ctx.scale(pulse,pulse);
   ctx.beginPath();ctx.ellipse(0,0,42,15,0,0,6.29);
   const zone=ly<365?0:ly<492?1:2;
   ctx.lineWidth=4;ctx.strokeStyle=['#ffd166','#f78fb8','#a8e6cf'][zone];ctx.stroke();ctx.restore();
   ctx.save();ctx.translate(lx,ly-40);
   rr(-52,-15,104,30,15);ctx.fillStyle=['#ffd166','#ffd6e7','#d8f3e3'][zone];ctx.fill();
   ctx.lineWidth=3;ctx.strokeStyle=OUT;ctx.stroke();
   ctx.fillStyle='#462722';ctx.font='900 17px system-ui';ctx.textAlign='center';
   const near=nearestHead(lx,ly);
   const NAMES={yier:'一二',bubu:'布布',honey:'蜂蜜',tea:'奶茶',cake:'蛋糕',
     gold:'金色一二',star:'幸运星',heart:'爱心',chili:'辣椒'};
   const label=near.p&&near.d<=1.7
     ?NAMES[near.p.type]+' '+(near.p.type==='star'?'+5秒':near.p.type==='heart'?'护连套':
       near.p.type==='chili'?'-20分':near.p.pts+'分')
     :['远排 · 分最高','中排 · 分中等','近排 · 分最低'][zone];
   ctx.fillText(label,0,6);ctx.restore();
   if(near.p&&near.d<=1.7){ // dashed ring locks onto the head
     ctx.save();ctx.setLineDash([7,6]);ctx.lineDashOffset=-S.t*30;
     ctx.beginPath();ctx.ellipse(near.p.x,headCY(near.p)+10*near.p.sc,
       54*near.p.sc,18*near.p.sc,0,0,6.29);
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
 if(tim&&tim.__ok||tim.complete){
   const dh=196,dw=dh*tim.naturalWidth/tim.naturalHeight;
   ctx.drawImage(tim,-dw/2,-dh+Math.sin(S.t*3)*3,dw,dh);
 }else drawBear('bubu',152,138,0,0);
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
 if(S.flash>0){ctx.fillStyle=`rgba(255,215,110,${S.flash*.32})`;ctx.fillRect(0,0,W,H)}
 // HUD clay panel: all text on cream, nothing under awning or right rail
 ctx.save();
 ctx.fillStyle='rgba(44,28,58,.35)';rr(20,20,338,118,24);ctx.fill();
 rr(16,14,338,118,24);ctx.fillStyle='#fffaf2';ctx.fill();
 ctx.lineWidth=4;ctx.strokeStyle=OUT;ctx.stroke();
 ctx.textAlign='left';ctx.fillStyle='#462722';
 ctx.font='900 25px system-ui,sans-serif';ctx.fillText('套住一二',36,50);
 ctx.font='900 42px system-ui,sans-serif';ctx.fillText(Math.round(S.showScore),36,96);
 const sw=ctx.measureText(String(Math.round(S.showScore))).width;
 ctx.font='800 19px system-ui';ctx.fillText('分',42+sw,96);
 ctx.font='800 18px system-ui';ctx.fillStyle='#7a4a3a';
 ctx.fillText('最高分 '+best,182,50);
 ctx.fillText('已套中 '+S.caught+' 个',182,80);
 // timer row inside panel
 const tw=238,frac=Math.max(0,S.time/45);
 ctx.fillStyle='#f3e2d3';rr(36,106,tw,14,7);ctx.fill();
 ctx.lineWidth=2.5;ctx.strokeStyle=OUT;rr(36,106,tw,14,7);ctx.stroke();
 ctx.fillStyle=S.time<=5?(Math.sin(S.t*10)>0?'#e84a6f':'#f78fb8'):'#f7b731';
 if(frac>0){rr(38,108,(tw-4)*frac,10,5);ctx.fill()}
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
 if(S.shield){ctx.save();ctx.translate(306,214);
   rr(-46,-17,92,34,17);ctx.fillStyle='#ffd6e7';ctx.fill();
   ctx.lineWidth=3.5;ctx.strokeStyle=OUT;ctx.stroke();
   heart(-28,1,1.7,'#e84a6f');
   ctx.fillStyle='#462722';ctx.font='900 17px system-ui';ctx.textAlign='center';
   ctx.fillText('护连套',10,6);ctx.restore()}
 if(S.combo>=2){ // combo pill in the gap below awning, clear of far shelf
   ctx.save();ctx.translate(CX,214);
   rr(-72,-17,144,34,17);ctx.fillStyle='#ffd166';ctx.fill();
   ctx.lineWidth=3.5;ctx.strokeStyle=OUT;ctx.stroke();
   star(-48,0,10,'#e84a6f');
   ctx.fillStyle='#462722';ctx.font='900 21px system-ui';ctx.textAlign='center';
   ctx.fillText('连套 ×'+S.combo,8,7);ctx.restore()}
 // floating texts
 for(const t of S.texts){ctx.save();ctx.globalAlpha=Math.min(1,1.6-t.t*1.5);
   ctx.textAlign='center';ctx.font='900 '+t.size+'px system-ui,sans-serif';
   ctx.lineWidth=5;ctx.strokeStyle='rgba(70,39,34,.75)';
   ctx.strokeText(t.str,t.x,t.y);ctx.fillStyle=t.col;ctx.fillText(t.str,t.x,t.y);ctx.restore()}
 if(S.hint&&S.state==='play'){
   ctx.save();ctx.translate(215,606);
   ctx.fillStyle='rgba(44,28,58,.35)';rr(-146,-26,296,60,20);ctx.fill();
   rr(-148,-30,296,60,20);ctx.fillStyle='#fffaf2';ctx.fill();
   ctx.lineWidth=3.5;ctx.strokeStyle=OUT;ctx.stroke();
   ctx.strokeStyle='#e84a6f';ctx.lineWidth=4.5;ctx.lineCap='round';ctx.lineJoin='round';
   const bob=Math.sin(S.t*6)*3;
   for(const dy of[-8,4]){ctx.beginPath();
     ctx.moveTo(-132,dy+6+bob);ctx.lineTo(-122,dy-4+bob);ctx.lineTo(-112,dy+6+bob);ctx.stroke()}
   ctx.textAlign='left';ctx.fillStyle='#462722';
   ctx.font='900 24px system-ui,sans-serif';ctx.fillText('按住上滑，套住一二的头！',-100,0);
   ctx.font='700 16px system-ui';ctx.fillStyle='#7a4a3a';
   ctx.fillText('套头才算 · 越远分越高',-100,21);
   ctx.restore();
 }
 if(S.help){
   ctx.fillStyle='rgba(44,28,58,.55)';ctx.fillRect(0,0,W,H);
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
     ctx.fillStyle=i===0?'#b8860b':i===6?'#c2255c':'#7a4a3a';
     ctx.font='900 19px system-ui';ctx.fillText(L[0],-142,y);
     ctx.fillStyle='#462722';ctx.font='700 16px system-ui';
     ctx.fillText(L[1],-46,y)});
   ctx.textAlign='center';ctx.font='700 15px system-ui';ctx.fillStyle='#7a4a3a';
   ctx.fillText('套头才算 · 连套最高×4 · 点任意处继续',0,192);
   ctx.restore();
 }
 if(S.state==='over'){
   ctx.fillStyle='rgba(44,28,58,.45)';ctx.fillRect(0,0,W,H);
   ctx.save();ctx.translate(CX,352);
   rr(-152,-132,304,272,30);ctx.fillStyle='#fffaf2';ctx.fill();
   ctx.lineWidth=4.5;ctx.strokeStyle=OUT;ctx.stroke();
   ctx.textAlign='center';ctx.fillStyle='#462722';
   ctx.font='900 33px system-ui';ctx.fillText('时间到啦～',0,-80);
   ctx.font='900 64px system-ui';ctx.fillText(S.score+' 分',0,-6);
   ctx.font='700 20px system-ui';ctx.globalAlpha=.78;
   ctx.fillText('套中 '+S.caught+' 个 · 最高连套 ×'+S.bestCombo,0,34);
   ctx.fillText('最高分 '+best,0,64);ctx.globalAlpha=1;
   for(let i=0;i<3;i++)star(-44+i*44,-112,15,S.score>=(i+1)*150?'#ffd166':'#e5d9c8');
   const p=1+Math.sin(S.t*5)*.04;ctx.save();ctx.translate(0,104);ctx.scale(p,p);
   rr(-104,-27,208,54,27);ctx.fillStyle='#c2255c';ctx.fill();ctx.stroke();
   ctx.fillStyle='#fff';ctx.font='900 25px system-ui';ctx.fillText('再套一次',0,9);ctx.restore();
   ctx.restore();
 }
}
// input: press-drag up to aim, release to throw
let drag=null,running=false,rafHandle=null,lastT=0,disposed=false;
function toGame(x,y){return{x:(x-ox)/scale,y:(y-oy)/scale}}
function aimFromDrag(d){
 const vx=d.cx-d.sx,vy=d.cy-d.sy;
 const lx=Math.max(36,Math.min(344,CX+vx*1.25));
 const power=Math.max(0,Math.min(330,-vy));
 const ly=Math.max(252,Math.min(612,612-power*1.18));
 return{lx,ly,power};
}
function pointerDown(x,y){
 const p=toGame(x,y);
 if(S.help){S.help=false;return}
 if(p.x>252&&p.x<306&&p.y>18&&p.y<78){S.help=true;S.aim=null;drag=null;return}
 if(p.x>300&&p.x<360&&p.y>18&&p.y<78){muted=!muted;return}
 if(S.state==='over'){if(S.overT>.5)newGame();return}
 if(S.state==='play'&&!S.ring)drag={sx:p.x,sy:p.y,cx:p.x,cy:p.y};
}
function pointerMove(x,y){
 if(!drag)return;const p=toGame(x,y);drag.cx=p.x;drag.cy=p.y;
 const a=aimFromDrag(drag);
 S.aim=a.power>24?a:null;
}
function pointerUp(){
 if(!drag)return;
 const a=aimFromDrag(drag);drag=null;S.aim=null;
 if(a.power>34)throwRing(a.lx,a.ly);
}
function loop(now){
 if(!running||disposed)return;
 frame(now||Date.now());
 if(typeof canvas.requestAnimationFrame==='function')rafHandle=canvas.requestAnimationFrame(loop);
 else rafHandle=requestAnimationFrame(loop);
}
newGame();
return{
 layout(w,h){viewW=w;viewH=h;canvas.width=Math.round(w*DPR);canvas.height=Math.round(h*DPR);
   scale=Math.min(w/W,h/H);ox=(w-W*scale)/2;oy=(h-H*scale)/2;draw();},
 start(){if(running||disposed)return;running=true;lastT=Date.now();
   if(typeof canvas.requestAnimationFrame==='function')rafHandle=canvas.requestAnimationFrame(loop);
   else rafHandle=requestAnimationFrame(loop);},
 pause(){running=false;
   try{if(typeof canvas.cancelAnimationFrame==='function')canvas.cancelAnimationFrame(rafHandle);
   else cancelAnimationFrame(rafHandle)}catch(e){}},
 dispose(){disposed=true;this.pause();
   for(const k in audioPool){try{audioPool[k].destroy()}catch(e){}}},
 pointerDown,pointerMove,pointerUp,pointerCancel(){drag=null;S.aim=null},
};
}

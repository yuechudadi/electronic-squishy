/* eslint-disable */
// @ts-nocheck
// 布布一二消消乐 v9 直迁：与本地试玩版同一份游戏代码（五关步数制/原图图块/每关底部贴图/夸奖词/粒子）。
// 宿主适配仅限：Canvas 节点、转存图地址、合成音 wav、存储与震动 API、坐标换算。
export function createXiaoxiaole(canvas: any, opts: any) {
const api = opts.api;
const ctx = canvas.getContext('2d');
const W=450,H=800,COLS=6,ROWS=7,CELL=58,BX=16,BY=142;
const DPR=Math.min(opts.pixelRatio||2,3);
let ratioX=1,ratioY=1,scale=1,ox=0,oy=0,viewW=450,viewH=800;
const IMG={};
for(const k in opts.assets){let im=null;
 try{im=typeof canvas.createImage==='function'?canvas.createImage():null}catch(e){}
 if(!im&&typeof Image!=='undefined')im=new Image();
 if(im){const meta=opts.assets[k];im.__w=meta.w;im.__h=meta.h;
  im.onload=()=>{im.__ok=true};im.onerror=()=>{im.__ok=false};im.src=meta.url;IMG[k]=im}}
// types: 0生日一二 1生日布布 2比耶一二 3冰淇淋一二 4委屈布布 5吐舌一二 6金色一二(特殊) 7星星灯笼(障碍)
// 原图: pic4_0276 / pic2_0161 / pic1_0549 / pic1_0631 / pic_25 / pic_15(闭眼吐舌,txt已精读)
const GOLD=6,BLOCK=7;
const NAMES=['生日一二','生日布布','比耶一二','冰淇淋一二','委屈布布','吐舌一二','金色一二'];
const TILE_IMG=['yierB','bubuB','yier2','yier3','bubu2','yier1','yier2'];
const TILE_CROP=[[0,1],[0,1],[.16,.84],[.08,.88],[.06,.88],[.1,.86],[.16,.84]];
const LEVELS=[
 {name:'草地派对',types:[0,1,2,4],steps:20,target:420,collect:0,chars:['c1y','c1b'],collectType:0,decor:'grass',
  bg:['#8fd8ff','#c9f6d8','#b8f09a','#8fe36b'],accent:'#4fc94f',dark:'#174d2a',sub:'#2e6b45',
  pill:'#177245',trayA:'rgba(255,255,255,.42)',trayB:'rgba(190,242,170,.42)',
  tileBg:['#ff9eb5','#4db8f0','#3fe0a0','#c39bff','#ffd93d','#ff9033','#ffd93d'],
  tileEdge:['#e56b8c','#2f9fd0','#1fb57e','#9a6fe0','#e0aa00','#e56a3c','#e0aa00'],
  card:['#aee9ff','#8fe36b'],cardText:'#174d2a'},
 {name:'海边假期',types:[0,1,2,3,4],steps:22,target:700,collect:0,chars:['c2y','c2b'],collectType:0,decor:'beach',
  bg:['#7fdcff','#b8f1ff','#fdf3d0','#ffe3a3'],accent:'#1fb6d6',dark:'#0b4a63',sub:'#1c6b85',
  pill:'#0e7ea6',trayA:'rgba(255,255,255,.5)',trayB:'rgba(170,230,250,.45)',
  tileBg:['#ff9eb5','#38c6f4','#2fe0b0','#b18cff','#ffd93d','#ff9033','#ffd93d'],
  tileEdge:['#e56b8c','#1899c9','#12b586','#8a5fe0','#e0aa00','#e56a3c','#e0aa00'],
  card:['#8fe3ff','#ffe3a3'],cardText:'#0b4a63'},
 {name:'樱花小镇',types:[0,1,2,3,4],steps:24,target:900,collect:15,chars:['c3y','c3b'],collectType:0,decor:'sakura',
  bg:['#ffe3f0','#fff0f5','#fff7ec','#ffe9d6'],accent:'#ff8fab',dark:'#6b2440',sub:'#96506e',
  pill:'#c2185b',trayA:'rgba(255,255,255,.55)',trayB:'rgba(255,205,224,.5)',
  tileBg:['#ff8fab','#5ec8f2','#4fe3b0','#c39bff','#ffcf4d','#ff9e6b','#ffd93d'],
  tileEdge:['#e05c84','#2f9fd0','#1fb57e','#9a6fe0','#e0a400','#e56a3c','#e0aa00'],
  card:['#ffd6e7','#fff3e0'],cardText:'#6b2440'},
 {name:'秋日枫林',types:[0,1,2,3,4,5],steps:26,target:1200,collect:18,chars:['c4y','c4b'],collectType:0,decor:'autumn',
  bg:['#ffe9b8','#ffd9a0','#ffc98a','#ffb26b'],accent:'#f08c2e',dark:'#6b3a10',sub:'#96551f',
  pill:'#a85508',trayA:'rgba(255,255,255,.5)',trayB:'rgba(255,214,160,.5)',
  tileBg:['#ff91bd','#4db8f0','#7ed957','#c39bff','#ffd93d','#ff912b','#ffd93d'],
  tileEdge:['#e56a4c','#2f9fd0','#4da832','#9a6fe0','#e0aa00','#d64f2e','#e0aa00'],
  card:['#ffd9a0','#ffb26b'],cardText:'#6b3a10'},
 {name:'星空夜市',types:[0,1,2,3,4,5],steps:28,target:1500,collect:22,chars:['c5y','c5b'],collectType:0,decor:'night',
  bg:['#3a4a9e','#5a5fc0','#7a6fd0','#4a5aa8'],accent:'#ffd93d',dark:'#232a5e',sub:'#4a5296',
  pill:'#3a44a0',trayA:'rgba(255,255,255,.34)',trayB:'rgba(180,190,255,.3)',
  tileBg:['#ff9eb5','#4dc9f0','#3fe0a0','#c39bff','#ffd93d','#ff9033','#ffd93d'],
  tileEdge:['#e56b8c','#2f9fd0','#1fb57e','#9a6fe0','#e0aa00','#e56a3c','#e0aa00'],
  card:['#4a5aa8','#6558c8'],cardText:'#ffffff',blockers:[[1,1],[1,4],[5,1],[5,4]]}
];
let progress={unlocked:1,stars:[0,0,0,0,0]};
try{const p=JSON.parse(api.getStorageSync('match3Levels')||'null');
 if(Array.isArray(p?.stars))progress={
  unlocked:Math.min(5,Math.max(1,Number(p.unlocked)|0)),
  stars:LEVELS.map((_,i)=>Math.min(3,Math.max(0,Number(p.stars[i])|0)))}}catch(e){}
function saveProgress(){try{api.setStorageSync('match3Levels',JSON.stringify(progress))}catch(e){}}
let muted=false;
try{muted=api.getStorageSync('xiaoxiaoleMuted')==='1'}catch{}
function stopSounds(){for(const a of Object.values(audioPool)){try{a.stop()}catch{}}}
const audioPool={};
function playTone(name){if(muted)return;const url=opts.audio&&opts.audio[name];if(!url)return;
 try{let a=audioPool[name];
  if(!a&&typeof api.createInnerAudioContext==='function'){a=api.createInnerAudioContext();a.volume=.45;a.src=url;audioPool[name]=a}
  if(a){try{a.stop()}catch(e){}a.play()}}catch(e){}}
function audio(){}
const sSwap=()=>playTone('swap');
const sBad=()=>playTone('bad');
const sClear=c=>playTone('clear'+Math.min(3,Math.max(1,c)));
const sSpecial=()=>playTone('special');
const sOver=()=>playTone('over');
const sWin=()=>playTone('win');
const PRAISE_CUTE=['一二宝太厉害啦','布哥哥都看呆了','小宝的手速绝了','常想一二，这波稳了','熊熊村第一消消乐手','布布一二双向奔赴','一二的眼睛都变成星星啦','布哥哥直呼内行','二妞看了都想亲一口','一二宝的运气爆棚啦'];
const PRAISE_MEME=['拿捏了','遥遥领先','直接封神','含金量还在上升','这也太哇塞了','开挂了吧','天选之熊','松弛感拉满','包过的','稳了稳了','尊嘟假嘟，这么强'];
let lastPraise='',praiseFlip=false;
function pickPraise(){praiseFlip=!praiseFlip;
 const pool=praiseFlip?PRAISE_CUTE:PRAISE_MEME;let p;
 do{p=pool[(Math.random()*pool.length)|0]}while(p===lastPraise);
 lastPraise=p;return p}

let S,idSeq=1;
function L(){return LEVELS[S.level]}
function randType(){const ts=L().types;return ts[(Math.random()*ts.length)|0]}
function pickRefill(below){if(below>=0&&below<GOLD&&Math.random()<.25)return below;return randType()}
function makeTile(type,r,c){return{id:idSeq++,type,special:null,r,c,cx:c,cy:r,scale:1,alpha:1,clearing:false,shake:0}}
function typesGrid(){return S.grid.map(row=>row.map(t=>t?t.type:-1))}
function findMatches(g){
 const groups=[];
 for(let r=0;r<ROWS;r++){let c=0;while(c<COLS){const t=g[r][c];let n=1;
   while(c+n<COLS&&g[r][c+n]===t&&t>=0&&t<GOLD)n++;
   if(t>=0&&t<GOLD&&n>=3)groups.push({type:t,cells:Array.from({length:n},(_,i)=>[r,c+i])});
   c+=Math.max(1,n)}}
 for(let c=0;c<COLS;c++){let r=0;while(r<ROWS){const t=g[r][c];let n=1;
   while(r+n<ROWS&&g[r+n][c]===t&&t>=0&&t<GOLD)n++;
   if(t>=0&&t<GOLD&&n>=3)groups.push({type:t,cells:Array.from({length:n},(_,i)=>[r+i,c])});
   r+=Math.max(1,n)}}
 return groups}
function findMove(g){
 for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){
  if(g[r][c]===BLOCK)continue;
  if(g[r][c]===GOLD){for(const[dr,dc]of[[0,1],[1,0],[0,-1],[-1,0]]){
    const r2=r+dr,c2=c+dc;
    if(r2>=0&&r2<ROWS&&c2>=0&&c2<COLS&&g[r2][c2]!==BLOCK&&g[r2][c2]>=0)
     return[[r,c],[r2,c2]]}continue}
  for(const[dr,dc]of[[0,1],[1,0]]){const r2=r+dr,c2=c+dc;
   if(r2>=ROWS||c2>=COLS||g[r2][c2]===BLOCK)continue;
   [g[r][c],g[r2][c2]]=[g[r2][c2],g[r][c]];
   const ok=findMatches(g).length>0;
   [g[r][c],g[r2][c2]]=[g[r2][c2],g[r][c]];
   if(ok)return[[r,c],[r2,c2]]}}
 return null}
function genBoard(blockers=L().blockers){
 let g,guardAll=0;
 do{g=Array.from({length:ROWS},()=>Array.from({length:COLS},randType));
  if(blockers)for(const[r,c]of blockers)g[r][c]=BLOCK;
  let m=findMatches(g),guard=0;
  while(m.length&&guard++<200){for(const gr of m)for(const[r,c]of gr.cells)
    if(g[r][c]!==BLOCK)g[r][c]=randType();
   m=findMatches(g)}
 }while((findMatches(g).length||!findMove(g))&&guardAll++<100);
 return g}
function startLevel(i){
 S={screen:'play',level:i,t:0,steps:LEVELS[i].steps,score:0,showScore:0,combo:0,
  bestCombo:0,cleared:0,collected:0,grid:[],phase:'idle',phaseT:0,sel:null,
  lastSwap:null,chain:0,parts:[],texts:[],hint:true,help:false,frozen:false,
  overT:0,idleT:0,hintMove:null,flash:0,win:false,stars:0,buttons:[],shake:0,charJump:0,goalCelebrated:false,winPraise:''};
 const g=genBoard();
 S.grid=g.map((row,r)=>row.map((t,c)=>makeTile(t,r,c)));
}
function toMenu(){const lv=S?S.level:0;
 S={screen:'menu',level:lv,t:0,steps:0,score:0,showScore:0,bestCombo:0,cleared:0,
  collected:0,grid:[],phase:'idle',phaseT:0,sel:null,lastSwap:null,chain:0,parts:[],
  texts:[],hint:false,help:false,frozen:false,overT:0,idleT:0,hintMove:null,
  flash:0,win:false,stars:0,buttons:[],shake:0,charJump:0,goalCelebrated:false,winPraise:''}}
function settled(){for(const row of S.grid)for(const t of row)
 if(t&&(Math.abs(t.cx-t.c)>.02||Math.abs(t.cy-t.r)>.02))return false;return true}
function swapCells(a,b){
 const t1=S.grid[a[0]][a[1]],t2=S.grid[b[0]][b[1]];
 S.grid[a[0]][a[1]]=t2;S.grid[b[0]][b[1]]=t1;
 if(t1){t1.r=b[0];t1.c=b[1]}if(t2){t2.r=a[0];t2.c=a[1]}
 return[t1,t2]}
function trySwap(a,b){
 if(S.screen!=='play'||S.phase!=='idle'||S.help)return false;
 if(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])!==1)return false;
 const t1=S.grid[a[0]][a[1]],t2=S.grid[b[0]][b[1]];
 if(!t1||!t2||t1.type===BLOCK||t2.type===BLOCK){
  pointerCancel();notice('在灯笼旁边消除就能打掉它');return false}
 audio();sSwap();S.noticeUntil=0;S.hint=false;S.idleT=0;S.hintMove=null;S.sel=null;
 swapCells(a,b);S.lastSwap=[b,a];S.phase='swap';S.phaseT=0;
 return true}
function resolveAfterSwap(){
 const[a,b]=S.lastSwap;
 const t1=S.grid[a[0]][a[1]],t2=S.grid[b[0]][b[1]];
 const gold=t1&&t1.type===GOLD?t1:(t2&&t2.type===GOLD?t2:null);
 if(gold){const other=gold===t1?t2:t1;
  const clear=new Set([gold]);
  for(const row of S.grid)for(const t of row)if(t&&t.type!==BLOCK&&(other.type===GOLD||t.type===other.type))clear.add(t);
  S.steps--;S.chain=1;startClear(clear,[]);S.flash=1;sSpecial();
  addText(191,BY+190,other.type===GOLD?'双金清屏！':'同色全消！','#ffb703',30);return}
 const groups=findMatches(typesGrid());
 if(!groups.length){swapCells(a,b);S.phase='revert';S.phaseT=0;sBad();notice('没有连成线，这次不扣步');
  if(t1)t1.shake=.3;if(t2)t2.shake=.3;return}
 S.steps--;S.chain=1;startClearFromGroups(groups)}
function startClearFromGroups(groups){
 const clear=new Set(),creates=[];
 for(const gr of groups){
  let createCell=null;
  if(gr.cells.length>=4){
   createCell=gr.cells.find(([r,c])=>S.lastSwap&&
     ((r===S.lastSwap[0][0]&&c===S.lastSwap[0][1])||(r===S.lastSwap[1][0]&&c===S.lastSwap[1][1])))
     ||gr.cells[(gr.cells.length/2)|0];
   creates.push({cell:createCell,kind:gr.cells.length>=5?'gold':'heart',type:gr.type})}
  for(const[r,c]of gr.cells){
   if(createCell&&r===createCell[0]&&c===createCell[1])continue;
   const t=S.grid[r][c];if(t)clear.add(t)}}
 startClear(clear,creates)}
function startClear(clear,creates){
 const queue=[...clear];
 while(queue.length){const t=queue.pop();
  if(t.special==='heart'){t.special=null;
   for(let c=0;c<COLS;c++){const u=S.grid[t.r][c];
    if(u&&u.type!==BLOCK&&!clear.has(u)){clear.add(u);queue.push(u)}}
   addText(BX+COLS*CELL/2,BY+t.r*CELL+CELL/2,'爱心清一行！','#ff6b9d',24);sSpecial()}}
 // adjacent lantern blockers break
 const broken=new Set();
 for(const t of clear)for(const[dr,dc]of[[0,1],[0,-1],[1,0],[-1,0]]){
  const r=t.r+dr,c=t.c+dc;
  if(r<0||r>=ROWS||c<0||c>=COLS)continue;
  const u=S.grid[r][c];
  if(u&&u.type===BLOCK&&!broken.has(u)){broken.add(u);
   addText(BX+c*CELL+CELL/2,BY+r*CELL+8,'灯笼打掉啦！','#ffd93d',21)}}
 for(const u of broken)clear.add(u);
 for(const cr of creates){const[r,c]=cr.cell;const t=S.grid[r][c];
  if(t&&!clear.has(t)){if(cr.kind==='gold'){t.type=GOLD;t.special=null;
     addText(BX+c*CELL+CELL/2,BY+r*CELL,'金色一二！','#ffb703',24)}
    else{t.special='heart';addText(BX+c*CELL+CELL/2,BY+r*CELL,'爱心图块！','#ff6b9d',22)}
   t.scale=1.25;sSpecial();burst(BX+c*CELL+CELL/2,BY+r*CELL+CELL/2,23);
}}
 let gainTiles=0;
 for(const t of clear){if(t.type===BLOCK)continue;gainTiles++;
  if(L().collect&&t.type===L().collectType)S.collected++}
 const mult=Math.min(S.chain,8);
 const gain=gainTiles*15*mult;
 S.score+=gain;S.cleared+=gainTiles;
 S.bestCombo=Math.max(S.bestCombo,S.chain);
 if(gainTiles)addText(191,BY+170,(S.chain>1?'连锁 ×'+mult+'  ':'')+'+'+gain,
   S.chain>1?'#ffb703':'#ffffff',S.chain>1?32:27);
 if(S.chain>=2||gainTiles>=6)
  addText(191,BY+128,pickPraise(),'#ff5d8f',Math.min(40,26+S.chain*4));
 if(gainTiles>=6){S.shake=.18;S.flash=.65}
 if(gainTiles){S.charJump=1;
  burst(105,690,S.chain>=3?14:6);burst(285,690,S.chain>=3?14:6)}
 for(const t of clear){t.clearing=true;burst(BX+t.c*CELL+CELL/2,BY+t.r*CELL+CELL/2,13)}
 sClear(S.chain);
 try{api.vibrateShort&&api.vibrateShort({type:gainTiles>=6?'medium':'light'})}catch(e){}
 S.phase='clear';S.phaseT=0}
function applyGravity(){
 for(let c=0;c<COLS;c++){
  let segBottom=ROWS-1;
  for(let r=ROWS-1;r>=-1;r--){
   const isBlock=r>=0&&S.grid[r][c]&&S.grid[r][c].type===BLOCK&&!S.grid[r][c].clearing;
   if(r===-1||isBlock){
    const segTop=r+1;let write=segBottom;
    for(let rr=segBottom;rr>=segTop;rr--){const t=S.grid[rr][c];
     if(t&&!t.clearing){S.grid[write][c]=t;t.r=write;t.c=c;write--}}
    for(let rr=write;rr>=segTop;rr--){const below=rr+1<ROWS&&S.grid[rr+1][c]?S.grid[rr+1][c].type:-1;
     const t=makeTile(pickRefill(below),rr,c);
     t.cy=rr-(write-segTop+1);t.cx=c;S.grid[rr][c]=t}
    segBottom=r-1}}}
 S.phase='fall';S.phaseT=0}
function afterFall(){
 const groups=findMatches(typesGrid());
 if(groups.length){S.chain++;S.lastSwap=null;startClearFromGroups(groups);return}
 S.chain=0;S.phase='idle';S.idleT=0;
 if(S.steps<=0){gameOver();return}
 if(goalMet()&&!S.goalCelebrated){S.goalCelebrated=true;
  addText(191,BY+205,'目标达成，继续冲三星！','#ffb703',30);
  burst(191,BY+225,23);S.flash=1;sSpecial()}
 if(!findMove(typesGrid())){shuffleBoard();
  addText(191,BY+190,'没步啦，洗牌！','#1f9d4d',27)}}
function shuffleBoard(){
 const tiles=S.grid.flat().filter(t=>t.type!==BLOCK);
 let guard=0;
 do{const types=tiles.map(t=>t.type);
  for(let i=types.length-1;i>0;i--){const j=(Math.random()*(i+1))|0;
   [types[i],types[j]]=[types[j],types[i]]}
  tiles.forEach((t,i)=>{t.type=types[i];if(t.type===GOLD)t.type=randType()});
  guard++;
 }while((findMatches(typesGrid()).length||!findMove(typesGrid()))&&guard<300);
 if(guard>=300&&(findMatches(typesGrid()).length||!findMove(typesGrid()))){
  const fresh=genBoard(S.grid.flat().filter(t=>t.type===BLOCK).map(t=>[t.r,t.c]));
  for(const t of tiles){t.type=fresh[t.r][t.c]}
 }
 for(const t of tiles){t.scale=.6}}
function burst(x,y,n){n=Math.min(n,150-S.parts.length);for(let i=0;i<n;i++){const a=Math.random()*6.28,v=50+Math.random()*150;
 S.parts.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-80,life:1,type:i%3,rot:Math.random()*6})}}
function addText(x,y,str,col,size){S.texts.push({x,y,str,col,size:size||24,t:0})}
function goalMet(){const lv=L();
 return S.score>=lv.target&&(!lv.collect||S.collected>=lv.collect)}
function gameOver(){if(S.screen==='over')return;S.screen='over';S.overT=0;
 const lv=L();
 S.win=goalMet();
 S.stars=S.win?(S.score>=lv.target*2?3:S.score>=lv.target*1.5?2:1):0;
 S.winPraise=S.win?pickPraise():'再试一次吧';
 if(S.win){sWin();
  for(let i=0;i<81;i++)S.parts.push({x:20+Math.random()*340,y:-10-Math.random()*160,
   vx:(Math.random()-.5)*90,vy:60+Math.random()*130,life:1.6+Math.random(),
   type:i%3,rot:Math.random()*6});
  progress.stars[S.level]=Math.max(progress.stars[S.level],S.stars);
  progress.unlocked=Math.max(progress.unlocked,Math.min(5,S.level+2));
  saveProgress()}else sOver()}
function update(dt){S.t+=dt;
 if(S.help||S.frozen)return;
 S.showScore+=(S.score-S.showScore)*Math.min(1,dt*9);
 if(Math.abs(S.score-S.showScore)<1)S.showScore=S.score;
 S.flash=Math.max(0,S.flash-dt*1.6);S.shake=Math.max(0,(S.shake||0)-dt);
 S.charJump=Math.max(0,(S.charJump||0)-dt*2.2);
 for(const p of S.parts){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=420*dt;p.life-=dt*1.4;p.rot+=dt*6}
 S.parts=S.parts.filter(p=>p.life>0);
 for(const t of S.texts){t.t+=dt;t.y-=34*dt}
 S.texts=S.texts.filter(t=>t.t<1.1);
 if(S.screen!=='play'){S.overT+=dt;return}
 const sp=14*dt;
 for(const row of S.grid)for(const t of row){if(!t)continue;
  t.cx+=Math.max(-sp,Math.min(sp,t.c-t.cx));
  t.cy+=Math.max(-sp,Math.min(sp,t.r-t.cy));
  t.scale+=(1-t.scale)*Math.min(1,dt*10);
  t.shake=Math.max(0,t.shake-dt)}
 S.phaseT+=dt;
 if(S.phase==='swap'&&settled())resolveAfterSwap();
 else if(S.phase==='revert'&&settled()){S.phase='idle';S.idleT=0}
 else if(S.phase==='clear'){const k=Math.min(1,S.phaseT/.3);
  for(const row of S.grid)for(const t of row)if(t&&t.clearing){
   t.scale=1+Math.sin(k*Math.PI)*.4-k*.95;t.alpha=1-k*k}
  if(k>=1)applyGravity()}
 else if(S.phase==='fall'&&settled())afterFall();
 else if(S.phase==='idle'){S.idleT+=dt;
  if(S.idleT>2.5&&!S.hintMove&&!S.sel)S.hintMove=findMove(typesGrid())}
}

function rr(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);
 ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}
function star(x,y,r,col){ctx.save();ctx.translate(x,y);ctx.beginPath();
 for(let i=0;i<10;i++){const rad=i%2?r*.45:r,a=i*Math.PI/5-Math.PI/2;
  i?ctx.lineTo(Math.cos(a)*rad,Math.sin(a)*rad):ctx.moveTo(Math.cos(a)*rad,Math.sin(a)*rad)}
 ctx.closePath();ctx.fillStyle=col;ctx.fill();ctx.restore()}
function heart(x,y,s,col){ctx.save();ctx.translate(x,y);ctx.scale(s,s);ctx.beginPath();
 ctx.moveTo(0,4);ctx.bezierCurveTo(-7,-3,-3,-9,0,-4);ctx.bezierCurveTo(3,-9,7,-3,0,4);
 ctx.fillStyle=col;ctx.fill();ctx.restore()}
function drawIcon(type,cx,cy,s){
 ctx.save();ctx.translate(cx,cy);ctx.lineJoin='round';ctx.lineCap='round';
 const im=IMG[TILE_IMG[type]];
 if(type===GOLD){ctx.beginPath();ctx.arc(0,0,s*.47,0,6.29);
  ctx.fillStyle='rgba(255,209,102,.9)';ctx.fill();
  star(s*.36,-s*.36,s*.18,'#fff3cf')}
 if(im&&im.__ok){
  const[fx,fs]=TILE_CROP[type];
  const sw=Math.min(im.__w*fs,im.__h),sx=im.__w*fx;
  ctx.drawImage(im,sx,0,sw,sw,-s*.5,-s*.52,s,s)}
 else{
  // 图片加载中或失效时，仍能按字形和颜色区分所有棋子。
  ctx.font='900 '+Math.round(s*.59)+'px system-ui';ctx.textAlign='center';
  ctx.fillStyle='#29304b';ctx.fillText(['一','布','耶','冰','泪','甜','金'][type],0,s*.16)}
 ctx.restore()}
function drawLantern(x,y,sc,alpha){
 ctx.save();ctx.translate(x,y);ctx.scale(sc,sc);ctx.globalAlpha=alpha;
 rr(-26,-21,52,52,14);ctx.fillStyle='#2c3578';ctx.fill();
 rr(-26,-26,52,52,14);ctx.fillStyle='#454fa8';ctx.fill();
 ctx.lineWidth=1.5;ctx.strokeStyle='rgba(255,255,255,.5)';ctx.stroke();
 ctx.beginPath();ctx.ellipse(0,1,15,18,0,0,6.29);
 ctx.fillStyle='#ffd93d';ctx.fill();
 ctx.lineWidth=2;ctx.strokeStyle='#e0aa00';ctx.stroke();
 for(const dx of[-8,0,8]){ctx.beginPath();
  ctx.ellipse(dx*.55,1,Math.abs(dx)*.55+2,18,0,0,6.29);
  ctx.strokeStyle='rgba(224,120,0,.65)';ctx.lineWidth=1.6;ctx.stroke()}
 rr(-7,-23,14,6,3);ctx.fillStyle='#ff8fab';ctx.fill();
 rr(-7,18,14,6,3);ctx.fillStyle='#ff8fab';ctx.fill();
 star(0,1,7,'#fff3cf');
 ctx.restore()}
function drawTile(t){
 const lv=L();
 const x=BX+t.cx*CELL+CELL/2,y=BY+t.cy*CELL+CELL/2;
 if(t.type===BLOCK){drawLantern(x,y,t.scale,t.alpha);return}
 const shx=t.shake>0?Math.sin(S.t*60)*4*t.shake/.3:0;
 const sel=S.sel&&S.sel[0]===t.r&&S.sel[1]===t.c&&S.phase==='idle';
 const sc=t.scale*(sel?1.1+Math.sin(S.t*8)*.03:1);
 ctx.save();ctx.translate(x+shx,y);ctx.scale(sc,sc);ctx.globalAlpha=t.alpha;
 rr(-26,-21,52,52,14);ctx.fillStyle=lv.tileEdge[t.type];ctx.fill();
 rr(-26,-26,52,52,14);ctx.fillStyle='#fffef7';ctx.fill();
 ctx.lineWidth=1.5;ctx.strokeStyle='rgba(90,120,90,.4)';ctx.stroke();
 rr(-23,-23,46,46,12);ctx.fillStyle=lv.tileBg[t.type];ctx.fill();
 ctx.save();rr(-23,-23,46,46,12);ctx.clip();
 ctx.beginPath();ctx.ellipse(0,-17,22,10,0,0,6.29);
 ctx.fillStyle='rgba(255,255,255,.28)';ctx.fill();
 drawIcon(t.type,0,1,35);
 ctx.restore();
 if(t.type===GOLD){
  rr(-24,-24,48,48,12);ctx.strokeStyle='#805000';ctx.lineWidth=3;ctx.stroke();
  star(16,-16,10,'#fff8c2')}
 if(sel){rr(-30,-30,60,60,17);ctx.lineWidth=5;ctx.strokeStyle='#fff';ctx.stroke();
  rr(-30,-30,60,60,17);ctx.lineWidth=3.5;ctx.strokeStyle='#ffb703';ctx.stroke()}
 ctx.restore();
 if(t.special==='heart'){heart(x+19,y-19,1.6,'#ff5d8f');
  ctx.save();ctx.strokeStyle='#fff';ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(x+19,y-20,8,0,6.29);ctx.stroke();ctx.restore()}
}
function cloud(x,y,s,a){ctx.save();ctx.translate(x,y);ctx.scale(s,s);
 ctx.fillStyle='rgba(255,255,255,'+(a||.92)+')';
 for(const[cx,cy,r]of[[0,0,20],[20,3,15],[-20,4,14],[6,-8,15]]){
  ctx.beginPath();ctx.arc(cx,cy,r,0,6.29);ctx.fill()}
 ctx.restore()}
function tuft(x,y,s,col){ctx.save();ctx.translate(x,y);ctx.scale(s,s);
 ctx.strokeStyle=col;ctx.lineWidth=2.2;ctx.lineCap='round';
 for(const dx of[-7,0,7]){ctx.beginPath();ctx.moveTo(dx,0);
  ctx.quadraticCurveTo(dx*1.4,-8,dx*1.9,-13);ctx.stroke()}
 ctx.restore()}
function flower(x,y,fc){ctx.fillStyle=fc;
 for(let k=0;k<5;k++){const a=k/5*6.29;
  ctx.beginPath();ctx.arc(x+Math.cos(a)*4,y+Math.sin(a)*4,3.4,0,6.29);ctx.fill()}
 ctx.beginPath();ctx.arc(x,y,2.6,0,6.29);ctx.fillStyle='#ffb703';ctx.fill()}
function petal(x,y,s,rot,col){ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.scale(s,s);
 ctx.beginPath();ctx.moveTo(0,-7);ctx.bezierCurveTo(6,-4,6,4,0,7);
 ctx.bezierCurveTo(-6,4,-6,-4,0,-7);ctx.fillStyle=col;ctx.fill();ctx.restore()}
function leafShape(x,y,s,rot,col){ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.scale(s,s);
 ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(3,-3);ctx.lineTo(9,-5);ctx.lineTo(5,1);
 ctx.lineTo(9,5);ctx.lineTo(2,5);ctx.lineTo(0,10);ctx.lineTo(-2,5);ctx.lineTo(-9,5);
 ctx.lineTo(-5,1);ctx.lineTo(-9,-5);ctx.lineTo(-3,-3);ctx.closePath();
 ctx.fillStyle=col;ctx.fill();ctx.restore()}
function drawBg(lv){
 const g=ctx.createLinearGradient(0,0,0,H);
 g.addColorStop(0,lv.bg[0]);g.addColorStop(.38,lv.bg[1]);
 g.addColorStop(.72,lv.bg[2]);g.addColorStop(1,lv.bg[3]);
 ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 const d=lv.decor,t=S.t;
 if(d==='grass'){
  cloud(52,34,1);cloud(398,58,.8);cloud(330,120,.55);
  for(const[tx,ty]of[[24,150],[404,180],[18,330],[412,360],[30,520],[408,540],[388,660],[36,640]])
   tuft(tx,ty,1,'rgba(46,140,60,.55)');
  ctx.beginPath();ctx.ellipse(70,830,300,150,0,0,6.29);ctx.fillStyle='#7ed957';ctx.fill();
  ctx.beginPath();ctx.ellipse(400,845,290,150,0,0,6.29);ctx.fillStyle='#5ecb4f';ctx.fill();
  for(const[fx,fy,fc]of[[52,724,'#ff8fab'],[150,756,'#fff'],[300,742,'#ffd93d'],
   [388,720,'#ff8fab'],[210,776,'#fff'],[96,782,'#ffd93d']])flower(fx,fy,fc);
  tuft(120,716,.9,'rgba(23,110,45,.6)');tuft(340,706,.9,'rgba(23,110,45,.6)');
 }else if(d==='beach'){
  ctx.beginPath();ctx.arc(396,52,26,0,6.29);ctx.fillStyle='#ffd93d';ctx.fill();
  ctx.beginPath();ctx.arc(396,52,34,0,6.29);ctx.fillStyle='rgba(255,217,61,.3)';ctx.fill();
  cloud(60,40,1);cloud(300,96,.6);
  for(let i=0;i<3;i++){ctx.beginPath();
   ctx.strokeStyle='rgba(255,255,255,.75)';ctx.lineWidth=3;ctx.lineCap='round';
   for(let x=0;x<=W;x+=18){const y=668+i*22+Math.sin(x/36+t*1.4+i)*4;
    x===0?ctx.moveTo(x,y):ctx.lineTo(x,y)}ctx.stroke()}
  ctx.beginPath();ctx.ellipse(90,852,320,140,0,0,6.29);ctx.fillStyle='#ffe3a3';ctx.fill();
  ctx.beginPath();ctx.ellipse(410,862,300,140,0,0,6.29);ctx.fillStyle='#ffd98a';ctx.fill();
  for(const[sx,sy]of[[60,742],[330,760],[210,782],[392,724]]){
   ctx.beginPath();ctx.arc(sx,sy,9,Math.PI,0);ctx.fillStyle='#ffb3c8';ctx.fill();
   ctx.strokeStyle='#e56b8c';ctx.lineWidth=1.6;
   for(const a of[-.7,-.25,.25,.7]){ctx.beginPath();ctx.moveTo(sx,sy);
    ctx.lineTo(sx+Math.sin(a)*9,sy-Math.cos(a)*9);ctx.stroke()}}
  star(150,736,8,'#ff9e6b');star(272,724,7,'#ff9e6b');
 }else if(d==='sakura'){
  cloud(70,44,.9,.75);cloud(380,70,.7,.7);
  ctx.strokeStyle='#8a5a44';ctx.lineWidth=9;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(-6,96);ctx.quadraticCurveTo(70,60,140,74);ctx.stroke();
  ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(456,84);
  ctx.quadraticCurveTo(386,52,322,66);ctx.stroke();
  for(const[bx,by,br]of[[36,66,26],[88,52,22],[132,72,18],[356,58,20],[408,48,24],[442,72,17]]){
   ctx.beginPath();ctx.arc(bx,by,br,0,6.29);ctx.fillStyle='rgba(255,183,208,.9)';ctx.fill();
   ctx.beginPath();ctx.arc(bx-br*.3,by-br*.3,br*.55,0,6.29);
   ctx.fillStyle='rgba(255,214,231,.95)';ctx.fill()}
  for(let i=0;i<16;i++){const px=(i*97+((t*22*(1+i%3*.3))%(W+60)))%(W+40)-20;
   const py=((i*137+t*(26+i%4*7))%(H+40))-20;
   petal(px,py,.8+(i%3)*.25,t*1.2+i,'rgba(255,158,181,.75)')}
  ctx.beginPath();ctx.ellipse(80,845,310,145,0,0,6.29);ctx.fillStyle='#ffd6e7';ctx.fill();
  ctx.beginPath();ctx.ellipse(405,858,295,145,0,0,6.29);ctx.fillStyle='#ffc4da';ctx.fill();
  for(const[fx,fy]of[[70,748],[180,776],[320,752],[396,782]])flower(fx,fy,'#fff');
 }else if(d==='autumn'){
  cloud(64,42,.9,.8);cloud(386,64,.7,.75);
  ctx.strokeStyle='#7a4a26';ctx.lineWidth=10;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(18,800);ctx.quadraticCurveTo(26,700,14,620);ctx.stroke();
  ctx.beginPath();ctx.moveTo(432,800);ctx.quadraticCurveTo(424,706,438,626);ctx.stroke();
  for(const[bx,by,br,bc]of[[20,600,34,'#f08c2e'],[52,626,26,'#ffb26b'],[430,606,34,'#e56a3c'],
   [400,632,26,'#ffd93d']]){ctx.beginPath();ctx.arc(bx,by,br,0,6.29);
   ctx.fillStyle=bc;ctx.globalAlpha=.9;ctx.fill();ctx.globalAlpha=1}
  for(let i=0;i<14;i++){const px=(i*113+Math.sin(t*1.3+i)*24+W)%W;
   const py=((i*149+t*(30+i%4*8))%(H+40))-20;
   leafShape(px,py,.75+(i%3)*.22,t*1.6+i,i%2?'rgba(240,140,46,.8)':'rgba(229,106,60,.8)')}
  ctx.beginPath();ctx.ellipse(80,850,315,148,0,0,6.29);ctx.fillStyle='#ffb26b';ctx.fill();
  ctx.beginPath();ctx.ellipse(405,862,298,148,0,0,6.29);ctx.fillStyle='#f59a4e';ctx.fill();
  leafShape(120,756,1,.6,'#e56a3c');leafShape(300,744,.9,2.1,'#f08c2e');
  leafShape(214,784,.8,1.2,'#ffd93d');
 }else if(d==='night'){
  for(let i=0;i<60;i++){const sx=(i*173)%W,sy=(i*211)%620;
   const tw=.45+.55*Math.abs(Math.sin(t*1.6+i*1.7));
   star(sx,sy,i%5===0?4.4:2.6,'rgba(255,243,207,'+tw+')')}
  ctx.beginPath();ctx.arc(394,56,24,0,6.29);ctx.fillStyle='#fff3cf';ctx.fill();
  ctx.beginPath();ctx.arc(384,48,21,0,6.29);ctx.fillStyle=lv.bg[0];ctx.fill();
  for(let sIdx=0;sIdx<2;sIdx++){const y0=sIdx?108:14;
   ctx.beginPath();ctx.strokeStyle='rgba(255,243,207,.55)';ctx.lineWidth=2;
   for(let x=0;x<=W;x+=15){const y=y0+Math.sin(x/W*Math.PI)*26;
    x===0?ctx.moveTo(x,y):ctx.lineTo(x,y)}ctx.stroke();
   for(let i=0;i<7;i++){const x=34+i*64,y=y0+Math.sin(x/W*Math.PI)*26;
    const cols=['#ff8fab','#ffd93d','#3fe0a0','#4dc9f0'];
    ctx.beginPath();ctx.ellipse(x,y+11,7,9,0,0,6.29);
    ctx.fillStyle=cols[(i+sIdx)%4];ctx.fill();
    ctx.beginPath();ctx.ellipse(x,y+11,12,14,0,0,6.29);
    ctx.fillStyle='rgba(255,217,61,.16)';ctx.fill()}}
  ctx.beginPath();ctx.ellipse(80,852,315,150,0,0,6.29);ctx.fillStyle='#3a44a0';ctx.fill();
  ctx.beginPath();ctx.ellipse(405,864,298,150,0,0,6.29);ctx.fillStyle='#2c3578';ctx.fill();
 }
 if(S.flash>0){ctx.fillStyle='rgba(255,217,61,'+(S.flash*.3)+')';ctx.fillRect(0,0,W,H)}
}
function drawChars(){
 const lv=S.screen==='menu'?LEVELS[0]:L();
 const jump=S.charJump>0?Math.sin(S.charJump*Math.PI)*16:0;
 const squash=S.charJump>0?1+Math.sin(S.charJump*Math.PI)*.07:1;
 const drawOne=(key,cx,h)=>{
  const im=IMG[key];if(!im||!im.__ok)return;
  let dh=h*squash,dw=dh*im.__w/im.__h;
  if(dw>172){dw=172;dh=dw*im.__h/im.__w}
  ctx.drawImage(im,cx-dw/2,796-dh-jump,dw,dh)};
 drawOne(lv.chars[0],102,112);
 drawOne(lv.chars[1],288,123);
}
function jellyBtn(x,y,w,h,label,fill,edge,action,fs){
 ctx.save();ctx.translate(x,y);
 rr(0,5,w,h,h/2);ctx.fillStyle=edge;ctx.fill();
 rr(0,0,w,h,h/2);ctx.fillStyle=fill;ctx.fill();
 ctx.beginPath();ctx.ellipse(w/2,9,w*.36,6,0,0,6.29);
 ctx.fillStyle='rgba(255,255,255,.25)';ctx.fill();
 ctx.fillStyle='#fff';ctx.font='900 '+(fs||20)+'px system-ui';
 ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillText(label,w/2,h/2+1);ctx.restore();ctx.textBaseline='alphabetic';
 S.buttons.push({x,y,w,h,action});
}
function drawMuteHelp(lv){
 ctx.save();ctx.translate(258,20);
 ctx.beginPath();ctx.arc(22,25,21,0,6.29);ctx.fillStyle=lv.tileEdge[1];ctx.fill();
 ctx.beginPath();ctx.arc(22,22,21,0,6.29);ctx.fillStyle='#ffffff';ctx.fill();
 ctx.lineWidth=3;ctx.strokeStyle=lv.tileBg[1];ctx.stroke();
 ctx.fillStyle=lv.dark;ctx.font='900 24px system-ui';ctx.textAlign='center';
 ctx.fillText('?',22,31);ctx.restore();
 ctx.save();ctx.translate(304,20);
 ctx.beginPath();ctx.arc(22,25,21,0,6.29);ctx.fillStyle=lv.tileEdge[2];ctx.fill();
 ctx.beginPath();ctx.arc(22,22,21,0,6.29);
 ctx.fillStyle=muted?'#e8f3e4':'#ffffff';ctx.fill();
 ctx.lineWidth=3;ctx.strokeStyle=lv.tileBg[2];ctx.stroke();
 ctx.fillStyle=lv.dark;ctx.strokeStyle=lv.dark;ctx.lineCap='round';
 ctx.beginPath();ctx.moveTo(13,18);ctx.lineTo(19,18);ctx.lineTo(27,11);
 ctx.lineTo(27,33);ctx.lineTo(19,26);ctx.lineTo(13,26);ctx.closePath();ctx.fill();
 if(muted){ctx.lineWidth=3.4;ctx.beginPath();
  ctx.moveTo(31,17);ctx.lineTo(38,27);ctx.moveTo(38,17);ctx.lineTo(31,27);ctx.stroke()}
 else{ctx.lineWidth=3;ctx.beginPath();ctx.arc(28,22,6,-1.1,1.1);ctx.stroke();
  ctx.beginPath();ctx.arc(28,22,10.5,-1.1,1.1);ctx.stroke()}
 ctx.restore();
}
function drawHUD(lv){
 ctx.save();
 ctx.fillStyle='rgba(0,0,0,.16)';rr(18,24,338,104,24);ctx.fill();
 rr(16,18,338,104,24);ctx.fillStyle='#ffffff';ctx.fill();
 ctx.lineWidth=3;ctx.strokeStyle=lv.accent;ctx.stroke();
 ctx.textAlign='left';ctx.fillStyle=lv.dark;
 ctx.font='900 20px system-ui';
 ctx.fillText('第'+(S.level+1)+'关 · '+lv.name,34,50);
 ctx.font='900 30px system-ui';ctx.fillText(String(Math.round(S.showScore)),34,86,99);
 const scoreWidth=Math.min(99,ctx.measureText(String(Math.round(S.showScore))).width);
 ctx.font='800 16px system-ui';ctx.fillStyle=lv.sub;
 ctx.fillText('/ '+lv.target,42+scoreWidth,85,61);
 const pw=164,pf=Math.min(1,S.score/lv.target);
 ctx.fillStyle='#e6eee7';rr(34,98,pw,12,6);ctx.fill();
 if(pf>0){const filled=Math.max(8,(pw-4)*pf);rr(36,100,filled,8,4);ctx.fillStyle=pf>=1?'#ffad18':lv.accent;ctx.fill()}
 star(34+pw,104,8,pf>=1?'#ffad18':'#abbfb5');
 ctx.textAlign='right';ctx.font='800 17px system-ui';ctx.fillStyle=lv.sub;
 if(lv.collect){
  rr(217,64,26,26,7);ctx.fillStyle=lv.tileBg[lv.collectType];ctx.fill();
  drawIcon(lv.collectType,231,77,25);ctx.fillStyle=lv.dark;ctx.textAlign='right';
  ctx.fillText(Math.min(S.collected,lv.collect)+' / '+lv.collect+(S.collected>=lv.collect?' ✓':''),338,86,88)}
 else ctx.fillText('已消 '+S.cleared+' 个',338,86,124);
 ctx.fillStyle=S.steps<=5?'#d92b2b':lv.dark;ctx.font='900 22px system-ui';
 ctx.fillText('剩余 '+S.steps+' 步',338,112);
 ctx.textAlign='left';
 ctx.restore();
 drawMuteHelp(lv);
}
function drawBoard(lv){
 ctx.save();
 ctx.fillStyle='rgba(0,0,0,.16)';
 rr(BX-8,BY-2,COLS*CELL+16,ROWS*CELL+16,26);ctx.fill();
 rr(BX-12,BY-8,COLS*CELL+16,ROWS*CELL+16,26);
 ctx.fillStyle='rgba(255,255,255,.62)';ctx.fill();
 ctx.lineWidth=3;ctx.strokeStyle='rgba(255,255,255,.9)';ctx.stroke();
 for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){
  rr(BX+c*CELL+3,BY+r*CELL+3,CELL-6,CELL-6,15);
  ctx.fillStyle=(r+c)%2?lv.trayA:lv.trayB;ctx.fill()}
 ctx.restore();
 ctx.save();rr(BX-8,BY-7,COLS*CELL+16,ROWS*CELL+15,18);ctx.clip();
 for(const row of S.grid)for(const t of row)if(t)drawTile(t);
 ctx.restore();
 if(S.hintMove&&S.phase==='idle'&&S.screen==='play'){
  const pulse=.6+.4*Math.sin(S.t*7);
  for(const[r,c]of S.hintMove){ctx.save();ctx.globalAlpha=pulse;
   rr(BX+c*CELL+1,BY+r*CELL+1,CELL-2,CELL-2,17);ctx.lineWidth=4;ctx.strokeStyle='#ffb703';
   ctx.stroke();ctx.restore()}}
 for(const p of S.parts){ctx.save();ctx.globalAlpha=Math.max(0,p.life);
  ctx.translate(p.x,p.y);ctx.rotate(p.rot);
  if(p.type===0)heart(0,0,1.9,'#ff8fab');
  else if(p.type===1)star(0,0,11,'#ffd93d');
  else{ctx.beginPath();ctx.ellipse(0,0,7,3.6,.7,0,6.29);
   ctx.fillStyle='#4fc94f';ctx.fill();
   ctx.strokeStyle='#2e8c3c';ctx.lineWidth=1.4;
   ctx.beginPath();ctx.moveTo(-5,3);ctx.lineTo(5,-3);ctx.stroke()}
  ctx.restore()}
 ctx.textAlign='center';
 for(const t of S.texts){ctx.save();ctx.globalAlpha=Math.max(0,1-t.t/1.05);
  const pop=1+.405*Math.exp(-t.t*7)*Math.cos(t.t*16);
  ctx.font='900 '+Math.round(t.size*pop)+'px system-ui';ctx.lineWidth=6;
  ctx.strokeStyle='rgba(35,42,94,.88)';
  const half=Math.min(168,ctx.measureText(t.str).width/2);
  const tx=Math.max(15+half,Math.min(365-half,t.x)),ty=Math.max(167,t.y);
  ctx.strokeText(t.str,tx,ty,336);ctx.fillStyle=t.col;ctx.fillText(t.str,tx,ty,336);
  ctx.restore()}
}
function drawPlay(){
 const lv=L();S.buttons=[];
 ctx.save();
 if(S.shake>0)ctx.translate((Math.random()-.5)*9*S.shake/.315,(Math.random()-.5)*7.2*S.shake/.315);
 drawBg(lv);drawHUD(lv);drawBoard(lv);
 ctx.save();ctx.translate(191,584);
 ctx.fillStyle='rgba(0,0,0,.16)';rr(-160,-18,320,44,22);ctx.fill();
 rr(-160,-22,320,44,22);ctx.fillStyle='#ffffff';ctx.fill();
 ctx.lineWidth=3;ctx.strokeStyle=lv.accent;ctx.stroke();
 ctx.fillStyle=lv.dark;ctx.font='900 19px system-ui';ctx.textAlign='center';
 ctx.fillText(S.noticeUntil>S.t?S.notice:S.hint?(opts.tapOnly?'点选两块交换，三个连成线就消':'滑动交换，三个连成线就消'):
  S.chain>1?'连锁 ×'+S.chain+' 进行中！':
  goalMet()?'目标达成！剩余 '+S.steps+' 步继续冲三星':
  lv.collect?'收集生日一二 '+Math.min(S.collected,lv.collect)+'/'+lv.collect+' · 目标 '+lv.target+' 分':
  '目标 '+lv.target+' 分 · 继续消！',0,7,298);
 ctx.restore();
 jellyBtn(51,618,120,42,'选关',lv.pill,lv.dark,'menu',19);
 jellyBtn(211,618,120,42,'重玩',lv.pill,lv.dark,'restart',19);
 drawChars();
 ctx.restore();
 if(S.flash>0){ctx.save();ctx.globalAlpha=S.flash;
  ctx.lineWidth=10;ctx.strokeStyle='#ffd93d';ctx.strokeRect(5,5,W-10,H-10);ctx.restore()}
 if(S.help)drawHelp(lv);
 if(S.screen==='over')drawOver(lv);
}
function drawHelp(lv){
 ctx.fillStyle='rgba(20,30,60,.45)';ctx.fillRect(0,0,W,H);
 ctx.save();ctx.translate(191,400);
 rr(-168,-238,336,476,28);ctx.fillStyle='#ffffff';ctx.fill();
 ctx.lineWidth=3.5;ctx.strokeStyle=lv.accent;ctx.stroke();
 ctx.textAlign='center';ctx.fillStyle=lv.dark;
 ctx.font='900 30px system-ui';ctx.fillText('玩法规则',0,-192);
 ctx.textAlign='left';ctx.font='700 17px system-ui';
 const lines=['第'+(S.level+1)+'关 '+lv.name+'：'+lv.types.length+' 种布布一二图块',
  '三个以上连成线就会消除',
  '连锁倍率越消越高，最高 ×8',
  '四连生成爱心图块，消除清一整行',
  '五连生成金色一二',
  '金色一二与任意图块交换清同类',
  lv.steps+' 步内达到 '+lv.target+' 分',
  '有效交换扣 1 步，无效交换不扣步',
  '步数用完结算，分数越高星星越多',
  lv.collect?'还要收集生日一二 '+lv.collect+' 个':'超目标 1.5 倍得 2 星，2 倍得 3 星',
  lv.blockers?'星星灯笼不能交换，旁边消除可打掉':'没步可走时自动洗牌'];
 lines.forEach((Ln,i)=>{ctx.fillStyle=i%2?lv.sub:lv.dark;
  ctx.fillText(Ln,-146,-156+i*34)});
 ctx.textAlign='center';ctx.font='700 17px system-ui';ctx.fillStyle=lv.sub;
 ctx.fillText('点任意处继续',0,208);
 ctx.restore();
}
function drawOver(lv){
 ctx.fillStyle='rgba(20,30,60,.45)';ctx.fillRect(0,0,W,H);
 ctx.save();ctx.translate(191,396);
 rr(-162,-212,324,424,28);ctx.fillStyle='#ffffff';ctx.fill();
 ctx.lineWidth=3.5;ctx.strokeStyle=lv.accent;ctx.stroke();
 ctx.textAlign='center';
 if(S.win){for(let i=0;i<3;i++){
   const pop=Math.max(0,Math.min(1,(S.overT-i*.28)*3.2));
   const r=24*(0.4+0.6*pop)*(1+Math.sin(Math.min(1,pop)*Math.PI)*.25);
   star(-56+i*56,-152,r,i<S.stars?'#ffd93d':'#dce8d8')}}
 else star(0,-152,24,'#dce8d8');
 ctx.fillStyle=lv.dark;ctx.font='900 34px system-ui';
 ctx.fillText(S.win?'过关啦！':'差一点点',0,-96);
 ctx.font='900 54px system-ui';ctx.fillText(S.score,0,-36);
 ctx.font='800 19px system-ui';ctx.fillStyle=lv.sub;
 if(S.win)ctx.fillText('目标 '+lv.target+' 分 · 步数用完结算',0,2);
 else{const need=[];
  if(S.score<lv.target)need.push('还差 '+(lv.target-S.score)+' 分');
  if(lv.collect&&S.collected<lv.collect)
   need.push('生日一二还差 '+(lv.collect-S.collected)+' 个');
  ctx.fillText(need.join(' · '),0,2,294)}
 ctx.fillText('共消 '+S.cleared+' 个 · 最高连锁 ×'+Math.max(1,S.bestCombo)+(lv.collect?' · 收集 '+S.collected+' 个':''),0,34,294);
 ctx.font='900 21px system-ui';ctx.fillStyle='#ff5d8f';
 ctx.fillText(S.winPraise||'',0,68);
 ctx.restore();
 S.buttons=[];
 if(S.win&&S.level<4)jellyBtn(86,486,210,54,'下一关',lv.pill,lv.dark,'next',24);
 jellyBtn(86,S.win&&S.level<4?556:500,100,48,S.win?'重玩':'重试',lv.pill,lv.dark,'restart',20);
 jellyBtn(196,S.win&&S.level<4?556:500,100,48,'选关',lv.pill,lv.dark,'menu',20);
}
function drawMenu(){
 const lv=LEVELS[0];S.buttons=[];
 drawBg(lv);
 ctx.textAlign='center';ctx.fillStyle='#174d2a';
 ctx.font='900 40px system-ui';
 ctx.save();ctx.lineWidth=8;ctx.strokeStyle='rgba(255,255,255,.9)';
 ctx.strokeText('布布一二消消乐',191,74);ctx.fillText('布布一二消消乐',191,74);ctx.restore();
 ctx.font='800 18px system-ui';ctx.fillStyle='#2e6b45';
 ctx.fillText('五关大冒险 · 点一关开始',191,104);
 for(let i=0;i<5;i++){const L5=LEVELS[i],y=124+i*100,x=31,w=320,h=88;
  const locked=i+1>progress.unlocked;
  ctx.save();
  ctx.fillStyle='rgba(0,0,0,.16)';rr(x,y+5,w,h,22);ctx.fill();
  const g=ctx.createLinearGradient(x,y,x+w,y+h);
  g.addColorStop(0,L5.card[0]);g.addColorStop(1,L5.card[1]);
  rr(x,y,w,h,22);ctx.fillStyle=locked?'#d8dee2':g;ctx.fill();
  ctx.lineWidth=3;ctx.strokeStyle='rgba(255,255,255,.95)';ctx.stroke();
  ctx.beginPath();ctx.arc(x+42,y+h/2,27,0,6.29);
  ctx.fillStyle=locked?'#b9c4ca':'#ffffff';ctx.fill();
  ctx.fillStyle=locked?'#4d5a61':L5.dark;
  ctx.font='900 30px system-ui';ctx.textAlign='center';
  ctx.fillText(String(i+1),x+42,y+h/2+11);
  ctx.textAlign='left';
  ctx.fillStyle=locked?'#4d5a61':L5.cardText;
  ctx.font='900 24px system-ui';ctx.fillText(L5.name,x+84,y+36);
  ctx.font='800 15px system-ui';
  ctx.fillText(L5.types.length+'种 · '+L5.steps+'步 · '+L5.target+'分'+
   (L5.collect?' · 收集'+L5.collect:''),x+84,y+64);
  if(locked){ctx.save();ctx.translate(x+w-38,y+32);
   ctx.strokeStyle='#4d5a61';ctx.lineWidth=5;
   ctx.beginPath();ctx.arc(0,-6,11,Math.PI,0);ctx.stroke();
   rr(-14,-6,28,24,6);ctx.fillStyle='#93a5ad';ctx.fill();
   ctx.beginPath();ctx.arc(0,5,4.4,0,6.29);ctx.fillStyle='#fff';ctx.fill();
   ctx.restore()}
  else for(let sIdx=0;sIdx<3;sIdx++)
   star(x+w-78+sIdx*30,y+30,12,sIdx<progress.stars[i]?'#ffd93d':'rgba(255,255,255,.75)');
  ctx.restore();
  S.buttons.push({x,y,w,h,action:locked?'locked':'level'+i});
 }
 drawChars();
 if(S.noticeUntil>S.t){ctx.fillStyle=lv.dark;ctx.font='800 19px system-ui';ctx.textAlign='center';ctx.fillText(S.notice,191,653)}
}
function drawScene(){
 if(S.screen==='menu')drawMenu();else drawPlay();
}

let drag=null;
function toGame(x,y){return{x:(x-ox)/scale,y:(y-oy)/scale}}
function cellAt(p){const c=Math.floor((p.x-BX)/CELL),r=Math.floor((p.y-BY)/CELL);
 if(r<0||r>=ROWS||c<0||c>=COLS)return null;return[r,c]}
function hitButton(p){for(const b of S.buttons)
 if(p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h)return b.action;return null}
function notice(text){S.notice=text;S.noticeUntil=S.t+1.5}
function doAction(a){
 if(a==='locked'){notice('先通过第 '+progress.unlocked+' 关吧');return}
 audio();
 if(a.startsWith('level'))startLevel(+a.slice(5));
 else if(a==='menu')toMenu();
 else if(a==='restart')startLevel(S.level);
 else if(a==='next')startLevel(Math.min(4,S.level+1));
}
function pointerDown(x,y){
 const p=toGame(x,y);
 if(S.help){S.help=false;return}
 if(S.screen==='play'){
  if(p.x>252&&p.x<303&&p.y>14&&p.y<66){S.help=true;S.sel=null;drag=null;return}
  if(p.x>=303&&p.x<360&&p.y>14&&p.y<66){muted=!muted;if(muted)stopSounds();
   try{api.setStorageSync('xiaoxiaoleMuted',muted?'1':'0')}catch{}
   return}}
 const act=hitButton(p);
 if(act){doAction(act);drag=null;return}
 if(S.screen!=='play')return;
 audio();
 const cell=cellAt(p);
 if(!cell){pointerCancel();return}
 if(S.phase==='idle'){
  S.hintMove=null;S.idleT=0;S.noticeUntil=0;
  if(S.sel&&S.sel[0]===cell[0]&&S.sel[1]===cell[1]){
   S.sel=null;drag={cell,sx:p.x,sy:p.y,done:false};return}
  if(S.grid[cell[0]][cell[1]].type===BLOCK){pointerCancel();notice('在灯笼旁边消除就能打掉它');return}
  if(S.sel&&Math.abs(S.sel[0]-cell[0])+Math.abs(S.sel[1]-cell[1])===1){
   trySwap(S.sel,cell);drag=null;return}
  S.sel=cell;drag={cell,sx:p.x,sy:p.y,done:false};
 }
}
function pointerMove(x,y){
 if(!drag||drag.done||opts.tapOnly)return;const p=toGame(x,y);
 const dx=p.x-drag.sx,dy=p.y-drag.sy;
 if(Math.max(Math.abs(dx),Math.abs(dy))<18)return;
 const dir=Math.abs(dx)>Math.abs(dy)?[0,dx>0?1:-1]:[dy>0?1:-1,0];
 const target=[drag.cell[0]+dir[0],drag.cell[1]+dir[1]];
 drag.done=true;
 if(target[0]>=0&&target[0]<ROWS&&target[1]>=0&&target[1]<COLS)
  trySwap(drag.cell,target);
}
function pointerUp(){drag=null}
function pointerCancel(){drag=null;S.sel=null;S.hintMove=null;S.idleT=0}

function draw(){
 ctx.setTransform(ratioX,0,0,ratioY,0,0);
 const lv=S.screen==='menu'?LEVELS[0]:L();
 const backdrop=ctx.createLinearGradient(0,oy,0,oy+H*scale);
 backdrop.addColorStop(0,lv.bg[0]);backdrop.addColorStop(.38,lv.bg[1]);
 backdrop.addColorStop(.72,lv.bg[2]);backdrop.addColorStop(1,lv.bg[3]);
 ctx.fillStyle=backdrop;ctx.fillRect(0,0,viewW,viewH);
 ctx.translate(ox,oy);ctx.scale(scale,scale);
 drawScene();
}
let running=false,rafId=null,lastT=0;
function schedule(cb){
 if(typeof canvas.requestAnimationFrame==='function')
  return canvas.requestAnimationFrame(cb);
 return setTimeout(()=>cb(Date.now()),16);
}
function cancel(id){
 if(id===null)return;
 if(typeof canvas.cancelAnimationFrame==='function')canvas.cancelAnimationFrame(id);
 else clearTimeout(id);
}
function frame(now){
 if(!running)return;
 const dt=Math.min(.033,lastT?(now-lastT)/1000:.016);lastT=now;
 update(dt);draw();
 rafId=schedule(frame);
}
toMenu();
return {
 layout(w,h){
  if(!(w>0&&h>0))return;
  if(viewW!==w||viewH!==h)pointerCancel();
  viewW=w;viewH=h;
  // 卡面无右侧工具栏，单独居中。触点与绘制共用这一套缩放。
  const width=opts.tapOnly?382:W;
  scale=Math.min(w/width,h/H);ox=(w-width*scale)/2;oy=(h-H*scale)/2;
  const bw=Math.round(w*DPR),bh=Math.round(h*DPR);
  try{if(canvas.width!==bw)canvas.width=bw}catch{}
  try{if(canvas.height!==bh)canvas.height=bh}catch{}
  // 宿主可能只接受某一个方向的尺寸修改，按实际缓冲分别映射。
  ratioX=(canvas.width||bw)/w;ratioY=(canvas.height||bh)/h;
  draw();},
 start(){if(running)return;running=true;lastT=0;rafId=schedule(frame)},
 pause(){pointerCancel();stopSounds();running=false;cancel(rafId);rafId=null},
 dispose(){running=false;cancel(rafId);rafId=null;
  for(const k in audioPool){try{audioPool[k].destroy&&audioPool[k].destroy()}catch(e){}}},
 pointerDown,pointerMove,pointerUp,pointerCancel,
 debugState(){return{screen:S.screen,level:S.level,score:S.score,steps:S.steps,
  phase:S.phase,selected:S.sel,help:S.help,win:S.win,collected:S.collected,cleared:S.cleared,buttons:S.buttons.map(b=>b.action),
  grid:S.grid.length?typesGrid():[]}},
 debugSwap(a,b){return trySwap(a,b)},
 debugStartLevel(i){startLevel(i)},
 debugTick(n){for(let i=0;i<(n||60);i++)update(1/60);draw()},
 debugFindMove(){return S.grid.length?findMove(typesGrid()):null},
};
}

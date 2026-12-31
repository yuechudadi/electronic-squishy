import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { localPoint, measureCanvas } from '../src/game/huabu.ts'

// Inject test access in memory, without exposing mutable state in the shipped game.
const source = readFileSync(new URL('../src/game/taozhu.ts',import.meta.url),'utf8')
  .replace(/return\{\s*layout\(w,h\)/,'return{get state(){return S},newGame,headCY,update,draw,throwRing,aimTarget,layout(w,h)')
const {createTaozhu}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'))
let matrix,callback,scoreSaved=0
const storage=new Map()
const api={getStorageSync:k=>storage.get(k),setStorageSync(k,v){storage.set(k,v);if(k==='taozhuBest')scoreSaved++}}
const ctx=new Proxy({
  createLinearGradient:()=>({addColorStop(){}}),measureText:s=>({width:s.length*20}),
  setTransform(...m){matrix=m}
},{get:(a,k)=>a[k]??(()=>{})})
const canvas={get width(){return 300},get height(){return 150},getContext:()=>ctx,
  requestAnimationFrame(fn){callback=fn;return 1},cancelAnimationFrame(){callback=null}}
const {rect}=measureCanvas({width:900,height:1600,left:20,top:120,node:canvas},
  {getSystemInfoSync:()=>({windowWidth:450,pixelRatio:2})})
for(const t of [{x:45,y:100},{clientX:55,clientY:160},{pageX:55,pageY:160}])
  assert.deepEqual(localPoint(t,rect),{x:45,y:100})
const g=createTaozhu(canvas,{api,pixelRatio:3,assets:{}})
g.layout(450,800)
assert.deepEqual(matrix,[300/450,0,0,150/800,0,0])
const tick=n=>{for(let i=0;i<n;i++)g.update(1/60);g.draw()}
const setup=(row,type='yier')=>{
  g.newGame()
  const p=g.state.prizes[row*4+1]
  Object.assign(p,{type,x:185,pts:[30,20,10][row]})
  g.state.prizes=[p]
  return p
}
for(const row of [0,1,2]){
  for(const type of ['yier','gold','bubu']){
    let p=setup(row,type)
    g.throwRing(p.x,g.headCY(p)+36*p.sc)
    tick(36)
    assert.equal(g.state.caught,0,'body')
    p=setup(row,type)
    g.state.time=2
    const lock=g.aimTarget(p.x,g.headCY(p))
    assert.equal(lock.p,p)
    g.throwRing(p.x,g.headCY(p))
    tick(36)
    assert.equal(g.state.ring.hit,p)
    assert.equal(g.state.score,p.pts+[20,10,5][row])
  }
}
let p=setup(0)
tick(300)
assert.equal(g.state.time,45)
p.x=185
g.state.time=.2
g.throwRing(p.x,g.headCY(p))
tick(18)
assert.equal(g.state.state,'play')
tick(20)
assert.equal(g.state.state,'over')
assert.equal(storage.get('taozhuBest'),50)
tick(120)
assert.equal(scoreSaved,1)
p=setup(1,'star')
g.state.time=.1
g.throwRing(p.x,g.headCY(p))
tick(36)
assert.ok(g.state.time>4.8&&g.state.state==='play')
p=setup(2,'heart')
g.throwRing(p.x,g.headCY(p))
tick(80)
assert.ok(g.state.shield)
g.throwRing(50,570)
tick(80)
assert.equal(g.state.combo,1)
assert.equal(g.state.shield,false)
p=setup(0,'chili')
g.state.score=12
g.state.combo=3
g.throwRing(p.x,g.headCY(p))
tick(36)
assert.equal(g.state.score,0)
assert.equal(g.state.combo,0)
g.newGame()
g.state.started=true
g.pointerDown(280,48)
tick(120)
assert.equal(g.state.time,45)
g.pointerDown(185,400)
g.pointerDown(326,48)
assert.equal(storage.get('taozhuMuted'),'1')
g.pointerDown(160,640)
g.pointerMove(160,420)
g.pause()
g.pointerUp()
assert.equal(g.state.throws,0)
g.start()
for(let i=0;i<920;i++)callback(i*50)
assert.equal(g.state.state,'over')
g.pointerDown(185,456)
assert.equal(g.state.state,'play')
g.dispose()
assert.equal(callback,null)
console.log('OK: 3 rows, head/body, special prizes, last throw, high score, pause, restart, 20fps, fixed buffer')

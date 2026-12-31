import assert from 'node:assert/strict'
import { createXiaoxiaole } from '../src/game/xiaoxiaole.ts'
import { localPoint, measureCanvas } from '../src/game/huabu.ts'

let seed = 20261231
Math.random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296)
const data = new Map()
const api = {
  getStorageSync: key => data.get(key),
  setStorageSync: (key, value) => data.set(key, value),
}
let transform
const ctx = new Proxy({
  createLinearGradient: () => ({ addColorStop() {} }),
  measureText: str => ({width: str.length * 18}),
  setTransform(...args) { transform = args },
}, { get: (obj, k) => obj[k] ?? (()=>{}) })
const canvas = { getContext: () => ctx, get width(){return 300}, get height(){return 150} }
const {rect} = measureCanvas({width:900,height:1600,top:120,left:24,node:canvas},
  {getSystemInfoSync:()=>({pixelRatio:2,windowWidth:450})})
for (const point of [{clientX:57,clientY:231},{pageX:57,pageY:231},{x:45,y:171},{detail:{x:57,y:231}}]){
  assert.deepEqual(localPoint(point,rect),{x:45,y:171})
}
const make = () => {
  const game = createXiaoxiaole(canvas,{api,assets:{},pixelRatio:3})
  game.layout(450,800)
  assert.deepEqual(transform,[300/450,0,0,150/800,0,0])
  return game
}
const g = make()
const state = g.debugState
g.debugStartLevel(0)
g.pointerDown(45,171)
g.pointerCancel()
g.pointerMove(103,171)
assert.equal(state().selected,null)
assert.equal(state().phase,'idle')
g.pointerDown(326,42)
assert.equal(data.get('xiaoxiaoleMuted'),'1')
let testedRevert=false
for(let r=0;r<7&&!testedRevert;r++){
  for(let c=0;c<5;c++){
    const before=state()
    if(before.grid[r][c]!==before.grid[r][c+1])continue
    g.debugSwap([r,c],[r,c+1])
    g.debugTick(120)
    assert.equal(state().steps,before.steps)
    assert.deepEqual(state().grid,before.grid)
    testedRevert=true
    break
  }
}
assert.ok(testedRevert)
let moves=0
for(let i=0;i<5;i++){
  g.debugStartLevel(i)
  if(i===4){
    g.pointerDown(103,229)
    assert.equal(state().selected,null)
    assert.equal(state().steps,28)
  }
  for(let steps=20+2*i;steps>0;steps--){
    assert.equal(state().screen,'play')
    assert.equal(state().steps,steps)
    const before=state().score
    const move=g.debugFindMove()
    assert.ok(move)
    const xy=([r,c])=>[45+c*58,171+r*58]
    g.pointerDown(...xy(move[0]))
    g.pointerUp()
    g.pointerDown(...xy(move[1]))
    g.pointerUp()
    g.debugTick(1200)
    assert.equal(state().steps,steps-1)
    assert.ok(state().score>before)
    moves++
  }
  assert.equal(state().screen,'over')
  console.log(i+1,state().score,state().collected,state().win)
  if(i===0){
    assert.ok(state().win)
    const saved=JSON.parse(data.get('match3Levels'))
    assert.equal(saved.unlocked,2)
    const again=make()
    again.pointerDown(151,270)
    assert.equal(again.debugState().level,1)
    again.dispose()
  }
}
g.dispose()
console.log('OK',moves)

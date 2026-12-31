import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
import ts from 'typescript'

// Exercise the actual card handlers with a fake host clock. No platform API calls.
const input=readFileSync(new URL('../opencard/src/pages/index/index.tsx',import.meta.url),'utf8')
const {outputText}=ts.transpileModule(input,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
const tasks=new Map(), values=[]
let move,dispose,route
const react={
  useEffect(fn){dispose=fn()},
  useRef(current){return {current}},
  useState(value){
    const key=values.push(value)-1
    return [value,next=>{values[key]=typeof next==='function'?next(values[key]):next}]
  }
}
const host={
  exports:{},
  require(name){
    if(name==='react')return react
    return {useCardTaro:fn=>fn({}),navigateToMiniProgram:(_,options)=>{route=options.path}}
  },
  React:{createElement:(kind,props,...children)=>({kind,props,children})},
  setInterval(fn){move=fn},clearInterval(){move=null},
  setTimeout(fn,ms){tasks.set(fn,ms);return fn},clearTimeout:fn=>tasks.delete(fn)
}
function advance(ms){
  const list=Array.from(tasks).filter(([,delay])=>delay===ms)
  assert.equal(list.length,1)
  const fn=list[0][0]
  tasks.delete(fn)
  fn()
}
runInNewContext(outputText,host)
const [body,footer]=host.exports.default().children
const tap=body.props.onClick
tap();tap()
assert.equal(values[1],'flying')
for(let i=0;i<10;i++)move()
advance(520)
assert.equal(values[1],'caught')
assert.equal(values[2],30)
const held=values[0]
move();tap()
assert.equal(values[0],held)
assert.equal(tasks.size,1)
advance(550)
for(let i=0;i<10;i++)move()
tap()
for(let i=0;i<10;i++)move()
advance(520)
assert.equal(values[1],'miss')
assert.equal(values[2],30)
footer.children[0].props.onClick()
assert.equal(route,'pages/index/index')
dispose()
assert.equal(tasks.size,0)
assert.equal(move,null)
console.log('OK: card hit, miss, double tap, hold, navigation request, cleanup')

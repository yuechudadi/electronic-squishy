from pathlib import Path
import json, subprocess, os
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = root / '.tmp'
out.mkdir(exist_ok=True)

def source(name):
    return subprocess.check_output(['node','--input-type=module','-e',
        "import {stripTypeScriptTypes as strip} from 'node:module';import fs from 'node:fs';console.log(strip(fs.readFileSync(process.argv[1],'utf8')))",str(root/'src/game'/name)]).decode().replace('\r','').replace('export function','function')

# Test access is injected into the browser copy only.
code = source('huabu.ts') + source('taozhu.ts').replace('return{\n layout(w,h)', 'return{get state(){return S},draw,update,headCY,\n layout(w,h)')
assets = json.loads((root/'src/game/assets.json').read_text('utf8'))['images']
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=os.getenv('LIULANQI','chrome'))
    for w,h,d in [(390,760,3),(320,500,1),(430,867,2),(375,600,2)]:
        page=browser.new_page(viewport={'width':w+20,'height':h+90},has_touch=True)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_content(f'<style>body{{margin:0}}canvas{{position:absolute;left:10px;top:70px;width:{w}px;height:{h}px;touch-action:none}}</style><canvas></canvas>')
        page.add_script_tag(content=code)
        page.evaluate("""([w,h,d,assets])=>{
          let seed=123
          Math.random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)
          const c=document.querySelector('canvas'), rect=c.getBoundingClientRect()
          const api={getSystemInfoSync:()=>({windowWidth:w,pixelRatio:d})}
          const a=measureCanvas({node:c,width:w*d,height:h*d,left:10*d,top:70*d},api)
          if(a.rect.top!==70||a.rect.width!==w||c.width!==w*d)throw Error('measure')
          window.g=createTaozhu(c,{api,pixelRatio:d,assets})
          g.layout(w,h)
          window.tick=n=>{for(let i=0;i<n;i++)g.update(1/60);g.draw()}
          for(const [name,method] of Object.entries({touchstart:'pointerDown',touchmove:'pointerMove',touchend:'pointerUp',touchcancel:'pointerCancel'})){
            c.addEventListener(name,e=>{
              const p=localPoint(e,rect)
              if(name==='touchend'&&p)g.pointerMove(p.x,p.y)
              g[method](p?.x,p?.y)
              g.draw()
            })
          }
        }""",[w,h,d,assets if w!=375 else {}])
        scale=min(w/450,h/800)
        def pos(x,y):return (10+(w-450*scale)/2+x*scale,70+(h-800*scale)/2+y*scale)
        def tap(x,y):page.touchscreen.tap(*pos(x,y))
        def shot(name):
            page.evaluate('g.draw()')
            page.locator('canvas').screenshot(path=out/f'{name}{w}.png')
        client=page.context.new_cdp_session(page)
        def touch(name,x=0,y=0):
            points=[] if name in ['End','Cancel'] else [dict(zip(('x','y'),pos(x,y)))]
            client.send('Input.dispatchTouchEvent',dict(type='touch'+name,touchPoints=points))
        page.wait_for_timeout(1000)
        shot('kaishi')
        tap(280,48)
        assert page.evaluate('g.state.help')
        shot('guize')
        tap(185,410)
        assert not page.evaluate('g.state.help')
        tap(326,48)
        touch('Start',185,700)
        touch('Move',185,396)
        touch('Cancel')
        assert page.evaluate('!g.state.ring&&!g.state.aim')
        touch('Start',185,700)
        touch('Move',185,396)
        shot('miaozhun')
        touch('End')
        page.evaluate('tick(36)')
        assert page.evaluate('g.state.score===50 && g.state.throws===1'),page.evaluate('g.state.score')
        shot('taozhong')
        page.evaluate('tick(2800)')
        assert page.evaluate('g.state.state==="over"')
        shot('jiesuan')
        tap(280,48)
        assert page.evaluate('g.state.state==="over"&&!g.state.help')
        tap(185,456)
        assert page.evaluate('g.state.state==="play"&&g.state.time===45&&g.state.score===0')
        assert not errors,errors
        print(w,'OK')
        page.close()
    browser.close()

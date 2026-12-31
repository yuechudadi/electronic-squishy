from pathlib import Path
import json, subprocess, os
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
def source(name):
    f = root / 'src/game' / name
    assert f.read_bytes() == (root/'opencard/src/game'/name).read_bytes()
    if name.endswith('.json'):
        return json.loads(f.read_text('utf8'))
    return subprocess.check_output(['node','--input-type=module','-e',
        "import {stripTypeScriptTypes as strip} from 'node:module'; import fs from 'node:fs';console.log(strip(fs.readFileSync(process.argv[1],'utf8')))",str(f)]).decode().replace('export function','function')

code = source('huabu.ts') + source('xiaoxiaole.ts')
assets = source('assets.json')['images']
out = root/'.tmp'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=os.getenv('LIULANQI','chrome'))
    for w,h,d,card in [(320,568,1,False),(390,760,3,False),(430,862,2,False),(310,485,2,True)]:
        page = browser.new_page(viewport={'width':w+24,'height':h+92},has_touch=True)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_content(f'<style>body{{margin:0}}canvas{{position:absolute;left:12px;top:70px;width:{w}px;height:{h}px;touch-action:none}}</style><canvas></canvas>')
        page.add_script_tag(content=code)
        page.evaluate("""([w,h,d,card,images])=>{
          const canvas=document.querySelector('canvas')
          const rect=canvas.getBoundingClientRect()
          const api={getSystemInfoSync:()=>({windowWidth:w,pixelRatio:d})}
          const a=measureCanvas({node:canvas,width:w*d,height:h*d,left:12*d,top:70*d},api)
          if(a.rect.top!==70||a.rect.width!==w||canvas.width!==w*d)throw Error('measure')
          const g=window.g=createXiaoxiaole(canvas,{api,assets:images,pixelRatio:d,tapOnly:card})
          g.layout(w,h)
          if(canvas.height!==h*d)throw Error('height')
          const t=localPoint({touches:[{x:42,y:71}]},rect)
          if(t.x!==42||t.y!==71)throw Error('local')
          for(const [name,method] of Object.entries(card?{click:'pointerDown'}:{touchstart:'pointerDown',touchmove:'pointerMove',touchend:'pointerUp',touchcancel:'pointerCancel'})){
            canvas.addEventListener(name,e=>{
              const p=localPoint(e,rect)
              g[method](p?.x,p?.y)
              if(card)g.pointerUp()
              g.debugTick(1)
            })
          }
        }""",[w,h,d,card,assets])
        width=382 if card else 450
        scale=min(w/width,h/800)
        def pos(x,y):return (12+(w-width*scale)/2+x*scale,70+(h-800*scale)/2+y*scale)
        def cell(r,c):return pos(45+58*c,171+58*r)
        def tap(x,y):page.touchscreen.tap(*pos(x,y))
        def state():return page.evaluate('g.debugState()')

        page.wait_for_timeout(600)
        page.evaluate('g.debugTick(1)')
        page.locator('canvas').screenshot(path=out/f'caidan{w}.png')
        tap(170,275)
        assert state()['screen']=='menu'
        tap(170,168)
        assert state()['screen']=='play'
        tap(280,48)
        assert state()['help']
        tap(190,300)
        assert not state()['help']
        for r in range(7):
            for c in range(6):
                page.touchscreen.tap(*cell(r,c))
                assert state()['selected']==[r,c],(w,r,c,state())
                page.touchscreen.tap(*cell(r,c))
                assert state()['selected']==None
        a,b=page.evaluate('g.debugFindMove()')
        if card:
            for spot in [a,b]:page.touchscreen.tap(*cell(*spot))
        else:
            client=page.context.new_cdp_session(page)
            for event,spot in [('touchStart',a),('touchMove',b),('touchEnd',None)]:
                points=[] if spot is None else [dict(zip(('x','y'),cell(*spot)))]
                client.send('Input.dispatchTouchEvent',dict(type=event,touchPoints=points))
        page.evaluate('g.debugTick(600)')
        assert state()['steps']==19 and state()['score']>0,state()
        page.locator('canvas').screenshot(path=out/f'youxi{w}.png')
        tap(270,637)
        assert state()['steps']==20
        tap(110,637)
        assert state()['screen']=='menu'
        page.evaluate('g.debugStartLevel(4);g.debugTick(1)')
        page.locator('canvas').screenshot(path=out/f'xingkong{w}.png')
        if w==390:
            page.evaluate('''() => {
              for(let i=0;i<27;i++){
                g.debugSwap(...g.debugFindMove())
                g.debugTick(1200)
              }
            }''')
            assert state()['steps']==1
            page.locator('canvas').screenshot(path=out/'gaofen.png')
            page.evaluate('g.debugSwap(...g.debugFindMove());g.debugTick(1200)')
            assert state()['screen']=='over'
            page.locator('canvas').screenshot(path=out/'jiesuan.png')
        if w==320:
            page.evaluate('''() => {
              const c=document.querySelector('canvas')
              const offline=createXiaoxiaole(c,{api:{},assets:{},pixelRatio:1})
              offline.layout(320,568)
              offline.debugStartLevel(3)
              offline.debugTick(1)
            }''')
            page.locator('canvas').screenshot(path=out/'lixian.png')
        assert not errors,errors
        print(w,'card' if card else 'game','OK',flush=True)
        page.close()
    browser.close()

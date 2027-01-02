"""Check the two shopping street setups without a model or live input."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, base64

root = Path(__file__).resolve().parents[1]
out = root / 'captures'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    p = b.new_page(viewport={'width':540,'height':960})
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('console',lambda m: errors.append(m.text[:500]) if m.type=='error' or 'light bake is out of date' in m.text else None)
    p.on('request',lambda r: errors.append(r.url[:120]) if r.url.startswith('http') else None)
    p.goto((root/'MorningStudio.html').as_uri()+'?test')
    p.wait_for_function('window.walk !== undefined')
    def select(scene):
        p.select_option('#locationPick',scene)
        p.wait_for_function("id=>document.querySelector('#locationPick').value===id",arg=scene)
        p.evaluate("walk(0)")
        print(scene,p.evaluate("sceneStats()"),errors)
    def shot(name):
        p.evaluate("walk(0)")
        p.evaluate("walk(0)")
        data=p.evaluate("document.querySelector('body>canvas').toDataURL().split(',')[1]")
        (out/('market-'+name+'.png')).write_bytes(base64.b64decode(data))
    select('3')
    assert p.locator('#story option').count()==6
    assert '年末の朝' in p.locator('#tag').text_content()
    assert p.input_value('#azimuth')=='23' and p.input_value('#altitude')=='27'
    shot('morning')
    before=p.evaluate('walk(0)')
    p.keyboard.down('w')
    after=p.evaluate('walk(0.2)')
    p.keyboard.up('w')
    assert after[2]<before[2]
    # Walk well beyond the foreground and turn towards the shop windows.
    p.keyboard.down('w')
    p.evaluate('for(let i=0;i<8;i++)walk(1)')
    p.keyboard.up('w')
    shot('lane')
    p.keyboard.down('ArrowRight')
    p.evaluate('walk(.42)')
    p.keyboard.up('ArrowRight')
    shot('shops')
    p.evaluate('view(0,0)')
    p.keyboard.down('w')
    p.evaluate('for(let i=0;i<16;i++)walk(1)')
    p.keyboard.up('w')
    shot('end')
    n=p.evaluate('sceneStats().triangles')
    for i in [1,2]:
        p.evaluate(f'view({i},0)')
        shot(str(i))
    select('4')
    assert '日常' in p.locator('#tag').text_content()
    shot('daily')
    assert p.evaluate('sceneStats().triangles')<n
    select('2')
    select('0')
    select('3')
    assert p.evaluate('sceneStats().triangles')==n
    # Check both approaches to projecting signs, including the roof-mounted ones.
    p.set_viewport_size({'width':1080,'height':608})
    p.evaluate('walk(0)')
    def detail(name,eye,target,fov=48):
        p.evaluate(f'testShot({eye},{target},{fov})')
        data=p.evaluate("document.querySelector('body>canvas').toDataURL().split(',')[1]")
        (out/('market-'+name+'.png')).write_bytes(base64.b64decode(data))
    detail('fishsign',[0,1.7,-11],[2.5,3.2,-16])
    detail('west',[1,1.8,-3],[-2.6,3,-11])
    detail('bakery',[1,2,-15],[-2.6,3,-21])
    detail('back',[0,2,-26],[2.6,3,-18])
    detail('orange',[-1.32,1.22,1.52],[-2.18,1.015,1.48],32)
    detail('apple',[-1.45,1.24,.06],[-2.18,1.015,-.51],32)
    detail('bags',[-2.07,1.25,1.12],[-2.8,.94,1.195],27)
    detail('mikan',[-1.81,1.17,1.33],[-2.39,.92,1.25],29)
    detail('ringo',[-1.76,1.19,-.9],[-2.39,.94,-1],31)
    detail('side',[-1.66,.945,.44],[-2.41,.914,.48],23)
    detail('stall',[-.32,1.39,1.83],[-2.18,1.015,.46],42)
    for name,side,z in [('fish',1,-16.16),('bread',-1,-19.21)]:
        detail(name,[side*1.94,1.59,z+.29],[side*3,.88,z],34)
    assert not errors,errors
    b.close()

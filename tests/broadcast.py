"""Broadcast graphics without other FX, including seek, undo and project reload."""
from pathlib import Path
import os,json
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    p=browser.new_page(viewport=dict(width=1440,height=900),offline=True)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((Path(__file__).resolve().parents[1]/'MorningStudio.html').as_uri())
    p.wait_for_selector('#timelineOpen',timeout=90000)
    p.click('#timelineOpen')
    c=lambda name:p.click('#tl'+name)
    c('FxTab');c('Broadcast summary');c('BroadcastOn')
    def field(k,s):
        selector='#tlBoard_'+k
        p.fill(selector,str(s));p.press(selector,'Enter')
    field('title','朝の話題');field('one','ひとつ目')
    field('first',15)
    field('logoCredit','ロゴデザイン：テスト')
    def row(t):
        r=p.locator('#tlLane').bounding_box()
        p.mouse.click(r['x']+16+(r['width']-32)*t/60,r['y']+24)
        p.wait_for_timeout(250)
        return p.locator('#tlOverlay').evaluate("""el=>{
            const g=el.getContext('2d')
            return [.75,.95].map(x=>g.getImageData(el.width*x,el.width*281/1920,1,1).data[3])
        }""")
    p.select_option('#tlAspect','wide')
    assert row(14)==[0,0]
    assert row(16)==[255,255]
    assert row(14)==[0,0]
    c('BroadcastOn')
    p.locator('#tlOverlay').wait_for(state='hidden',timeout=4000)
    c('Undo')
    assert p.is_checked('#tlBroadcastOn')
    with p.expect_download() as dl:c('ProjectCopy')
    data=dl.value.path().read_bytes()
    assert json.loads(data)['timeline']['broadcast']['one']=='ひとつ目'
    c('New')
    assert not p.is_checked('#tlBroadcastOn')
    p.set_input_files('#tlFile',dict(name='show.morning.json',mimeType='application/json',buffer=data))
    p.wait_for_function("document.querySelector('#tlBroadcastOn').checked")
    assert row(16)==[255,255]
    assert p.input_value('#tlBoard_logoCredit')=='ロゴデザイン：テスト'
    assert not errors,errors
    browser.close()
    print('PASS broadcast')

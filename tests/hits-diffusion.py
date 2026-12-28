"""Offline manual camera effects and 3D-only diffusion on the personal build."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os,json
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    p=browser.new_page(viewport=dict(width=1440,height=900),offline=True)
    p.set_default_timeout(15000)
    errors=[]
    p.on('pageerror',lambda e:(errors.append(str(e)),print(str(e)[:200])))
    p.on('console',lambda m:errors.append(m.text[:400]) if m.type=='error' else None)
    p.goto((Path(__file__).resolve().parents[1]/'Emo-MorningStudio.html').as_uri())
    p.wait_for_selector('#story',timeout=90000)
    p.wait_for_function("!document.querySelector('#load').disabled")
    def click(name):p.click('#tl'+name)
    def saved():
        with p.expect_download() as d:click('ProjectCopy')
        return json.loads(d.value.path().read_bytes())['timeline']
    def shot(name):
        p.wait_for_timeout(300)
        return p.locator('body > canvas').screenshot(path='private/hit-'+name+'.png' if os.getenv('BOARD_PREVIEWS') else None)
    p.click('#timelineOpen')
    p.select_option('#tlAspect','wide')
    click('Add')
    original=saved()
    click('Hits summary')
    baseline=shot('base')
    for effect in ['in','out','drop','shake']:
        p.click('#tlHitButtons [data-effect="'+effect+'"]')
        assert shot(effect)!=baseline
    assert saved()['keys']==original['keys']
    expect(p.locator('#tlKeys .hit')).to_have_count(1)
    p.select_option('#tlHitLength','650')
    p.locator('#tlHitPower').press('ArrowRight')
    box=p.locator('#tlKeys .hit').bounding_box()
    p.mouse.move(box['x']+4,box['y']+4);p.mouse.down()
    p.mouse.move(box['x']+70,box['y']+4,steps=4);p.mouse.up()
    hit=saved()['cameraHits'][0]
    assert hit['startMs']>0 and hit['endMs']-hit['startMs']==650 and hit['strength']==66,hit
    click('HitRemove')
    assert not saved()['cameraHits']
    click('Undo')
    assert saved()['cameraHits']==[hit]
    click('Home')
    click('ColorTab')
    off=shot('off')
    for label in ['薄め','やわらか','夢色']:
        p.locator('#tlMistPresets').get_by_text(label,exact=True).click()
        assert shot(label)!=off
    result=saved()
    assert result['grade']['diffusion']==78
    click('Undo')
    assert saved()['grade']['diffusion']==48
    p.set_input_files('#tlFile',dict(name='effects.morning.json',mimeType='application/json',buffer=json.dumps({'timeline':result}).encode()))
    expect(p.locator('#tlGradediffusion')).to_have_value('78')
    assert saved()['cameraHits']==[hit]
    assert not errors,errors
    print('PASS 4 hits, drag, delete, undo, grade presets and reload')
    browser.close()

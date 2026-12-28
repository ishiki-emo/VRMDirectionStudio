"""Offline handheld controls and persistence with no live inputs."""
import os,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    p=browser.new_page(viewport=dict(width=1440,height=900),offline=True)
    errors=[]
    p.on('pageerror',lambda e:(errors.append(str(e)),print(str(e)[:160])))
    p.goto((Path(__file__).resolve().parents[1]/'Emo-MorningStudio.html').as_uri())
    p.wait_for_selector('#story',timeout=90000)
    p.wait_for_function("!document.querySelector('#load').disabled")
    p.click('#timelineOpen')
    def saved():
        with p.expect_download() as d:p.click('#tlProjectCopy')
        return json.loads(d.value.path().read_bytes())['timeline']
    p.click('#tlAdd')
    original=saved()
    p.click('#tlHandheld summary')
    assert not p.is_checked('#tlHandheldOn')
    p.click('#tlPlay')
    p.select_option('#tlHandheldStyle','active')
    expect(p.locator('#tlHandheldOn')).to_be_checked()
    expect(p.locator('#tlShakestrengthValue')).to_have_text('85%')
    p.locator('#tlShakefine').press('ArrowLeft')
    assert p.inner_text('#tlPlay')!='▶'
    p.click('#tlPlay')
    current=saved()
    assert current['keys']==original['keys']
    assert current['handheld']==dict(strength=85,fine=64,speed=135,enabled=True)
    p.click('#tlUndo')
    expect(p.locator('#tlShakefineValue')).to_have_text('65%')
    p.uncheck('#tlHandheldOn')
    p.set_input_files('#tlFile',dict(name='handheld.morning.json',mimeType='application/json',buffer=json.dumps({'timeline':current}).encode()))
    expect(p.locator('#tlHandheldOn')).to_be_checked()
    expect(p.locator('#tlShakefineValue')).to_have_text('64%')
    p.click('#tlHome')
    p.select_option('#tlKeyShake','off')
    assert saved()['keys'][0]['shake']==0
    p.select_option('#tlKeyShake','on')
    p.locator('#tlKeyStrength').press('ArrowLeft')
    p.click('#tlAdd')
    assert saved()['keys'][0]['shake']==84
    p.click('#tlSpot summary')
    p.click('#tlSpotInsert')
    result=saved()
    assert any(k.get('spot')=='whipOut' for k in result['keys'])
    assert all(k['shake']==84 for k in result['keys'])
    p.click('#tlUndo')
    assert len(saved()['keys'])==1
    p.click('#tlNext')
    p.click('#tlAdd')
    assert 'shake' not in saved()['keys'][1]
    assert not errors,errors
    browser.close()
    print('PASS handheld controls, playback, saved keys, undo and reload')

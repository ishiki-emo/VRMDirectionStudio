"""Local UI exercise. HIT_DEMO optionally exports a labeled reel using the personal HTML."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os,json,subprocess
catalog=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {hitGroups} from './camera-hits.js';console.log(JSON.stringify(hitGroups))"]))
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    p=browser.new_page(viewport=dict(width=1440,height=940),offline=True)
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
    p.click('#timelineOpen')
    p.select_option('#tlAspect','wide')
    click('Add')
    data=saved()
    click('Hits summary')
    clips=[];captions=[];at=0
    for group,items in catalog.items():
        p.select_option('#tlHitGroup',group)
        for effect,info in items.items():
            p.click('#tlHitButtons [data-effect="'+effect+'"]')
            expect(p.locator('#tlHitLength')).to_have_value(str(info[1]))
            if len(info)>3:
                p.check('#tlHitReverse')
                assert p.is_checked('#tlHitReverse')
            if group=='基本':continue
            start=at+300
            clips.append(dict(type=effect,startMs=start,endMs=start+info[1],strength=70))
            end=start+info[1]+250
            captions.append(dict(startMs=at,endMs=end-50,text=f'{len(clips):02}  {info[0]}'))
            at=end
    click('HitReplay')
    p.wait_for_function("document.querySelector('#tlPlay').textContent==='▶'")
    expect(p.locator('#tlHitRemove')).to_be_enabled()
    edited=saved()
    assert edited['cameraHits'][0]['reverse'] and edited['keys']==data['keys']
    assert not errors,errors
    print('PASS buttons, duration, reverse, replay and keys')
    p.select_option('#tlHitGroup','ズーム')
    p.click('#tlHitButtons [data-effect="double"]')
    clips_aim=[];labels=[]
    for i,name in enumerate(['bust','close','left','right','eyes','comic']):
        p.select_option('#tlAimPreset',name)
        expect(p.locator('#tlAimPeak')).to_have_text('開始に戻る')
        item=saved()['cameraHits'][0]
        assert item['type']=='double' and 'aim' in item
        clips_aim.append(dict(item,startMs=i*2100+300,endMs=i*2100+1850))
        labels.append(dict(startMs=i*2100,endMs=i*2100+2050,text=p.locator('#tlAimPreset option:checked').inner_text()))
    p.locator('#tlAimx').press('ArrowRight')
    assert saved()['cameraHits'][0]['aim']['x']==42
    click('Undo')
    expect(p.locator('#tlAimPreset')).to_have_value('comic')
    click('Redo')
    expect(p.locator('#tlAimPreset')).to_have_value('custom')
    click('HitReplay')
    p.wait_for_function("document.querySelector('#tlPlay').textContent==='▶'")
    expect(p.locator('#tlAimPreset')).to_have_value('custom')
    p.select_option('#tlAimPreset','')
    assert 'aim' not in saved()['cameraHits'][0]
    assert not errors,errors
    print('PASS landing presets, slider, replay and reset')
    if os.getenv('HIT_DEMO')=='aim':
        clips,captions,at=clips_aim,labels,12600
    if os.getenv('HIT_DEMO'):
        data['keys'][0].update(pos=[0,-.115,1.52],rot=[0,0,0,1],fov=30)
        data.update(cameraHits=clips,subtitles=captions,stop=round(at*.03))
        p.set_input_files('#tlFile',dict(name='fx.morning.json',mimeType='application/json',buffer=json.dumps({'timeline':data}).encode()))
        expect(p.locator('#tlStatus')).to_have_text('プロジェクトを開きました')
        click('Export')
        p.select_option('#tlResolution','1280')
        p.uncheck('#tlDirect')
        click('Encode')
        p.wait_for_function("!document.querySelector('#tlEncode').disabled",timeout=480000)
        print(p.inner_text('#tlExportStatus'))
        with p.expect_download() as d:click('Download')
        d.value.save_as('private/camera-aim.mp4' if os.getenv('HIT_DEMO')=='aim' else 'private/camera-hits-demo.mp4')
        assert not errors,errors
        print('PASS demo export',data['stop'])
    browser.close()

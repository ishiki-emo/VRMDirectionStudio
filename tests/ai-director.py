"""Exercise the launcher UI using synthetic subtitles and intercepted CLI responses."""
import json, os, subprocess
from playwright.sync_api import sync_playwright,expect
studio=subprocess.Popen(['node','studio.mjs','--no-open'],stdout=subprocess.PIPE)
try:
    url=studio.stdout.readline().decode().split()[-1]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
        p=browser.new_page(viewport={'width':1440,'height':900})
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        requests=[]
        def route(r):
            payload=r.request.post_data_json
            requests.append(payload)
            rows=[dict(cue=1,shot='left',word='おはよう',tone='pink',enter='rise'),
                  dict(cue=2,shot='punch',word='テスト',tone='red',enter='pop')]
            if payload['note']=='invalid':rows[0]['shot']='invalid'
            for i,row in enumerate(rows):
                if payload['se']:row['se']=['-2','-3'][i]
                if payload['fx']:row['fx']=['note','shock'][i]
                if payload['se'] or payload['fx']:row['beat']=['start','middle'][i]
            reply={'rows':rows}
            if payload.get('spots') and payload['note']=='瞬間演出':
                assert payload.get('skill')=='morning-director'
                rows[1]['beat']='spot'
                reply['spots']=[dict(cue=2,offsetMs=500,durationMs=600,move='whipOut'),dict(cue=2,offsetMs=1500,durationMs=400,move='cutLeft')]
            if payload['board']:reply['board']=dict(title='今日のテスト',startCue=1,headlines=[dict(cue=2,text='楽しく試そう')],outCue=0)
            r.fulfill(json=reply)
        p.route('**/director',route)
        p.goto(url)
        p.wait_for_selector('#story',timeout=90000)
        p.click('#timelineOpen')
        p.click('#tlAdd')
        data='1\n00:00:00,000 --> 00:00:02,000\nおはようございます\n\n2\n00:00:02,000 --> 00:00:05,000\nテストです\n'
        p.set_input_files('#tlSrt',dict(name='sample.srt',mimeType='text/plain',buffer=data.encode()))
        expect(p.locator('#tlSrtBtn')).to_contain_text('2件')
        def saved():
            with p.expect_download() as d:p.click('#tlProjectCopy')
            return json.loads(d.value.path().read_bytes())['timeline']
        initial=saved()
        p.click('#tlDirector')
        # The per-line framing remains available when continuous shots are off.
        p.locator('#tlDirFlow').evaluate('el=>{el.checked=false;el.onchange()}')
        p.fill('#tlDirNote','invalid')
        p.click('#tlDirGenerate')
        expect(p.locator('#tlDirStatus')).to_contain_text('不正')
        expect(p.locator('#tlDirApply')).to_be_disabled()
        p.fill('#tlDirNote','ツッコミ')
        p.select_option('#tlDirStyle','comic')
        p.click('#tlDirGenerate')
        expect(p.locator('#tlDirApply')).to_be_enabled()
        expect(p.locator('#tlDirList div')).to_have_count(8)
        p.click('#tlDirApply')
        result=saved()
        assert result['keys'][0]==initial['keys'][0]
        assert result['keys'][1]['director'] and result['keys'][1]['at']==60
        assert result['subtitles'][1]['emphasis'][0]['motion']=='bounce'
        assert result['subtitles'][0]['fx']['enter']=='rise'
        assert [s['asset'] for s in result['sounds']]==[-2,-3]
        assert result['sounds'][1]['start']==3.5
        assert [v['type'] for v in result['overlays']]==['note','shock']
        assert result['broadcast']['enabled'] and result['broadcast']['one']=='楽しく試そう' and result['broadcast']['first']==2
        p.keyboard.press('Control+z')
        reset=saved()
        assert reset['keys']==initial['keys'] and reset['subtitles']==initial['subtitles']
        for k in ['sounds','overlays','broadcast']:assert reset.get(k)==initial.get(k)
        p.click('#tlDirector')
        for el in ['SE','FX','Board']:p.uncheck('#tlDir'+el)
        p.select_option('#tlDirEngine','claude')
        p.uncheck('#tlDirCamera')
        p.click('#tlDirGenerate')
        p.click('#tlDirApply')
        assert saved()['keys']==initial['keys']
        assert requests[-1]['engine']=='claude' and set(requests[-1])=={'engine','style','note','cues','camera','captions','se','fx','board','lenses','library','skill'},requests[-1].keys()
        p.set_input_files('#tlFile',dict(name='directed.morning.json',mimeType='application/json',buffer=json.dumps({'timeline':result}).encode()))
        expect(p.locator('#tlStatus')).to_have_text('プロジェクトを開きました')
        restored=saved()
        for k in ['sounds','overlays','broadcast']:assert restored[k]==result[k]
        p.click('#tlDirector')
        p.uncheck('#tlDirCaptions')
        for el in ['SE','FX','Board']:p.check('#tlDir'+el)
        p.click('#tlDirGenerate')
        p.click('#tlDirApply')
        rerun=saved()
        for k in ['sounds','overlays','keys','subtitles']:assert rerun[k]==result[k]
        p.click('#tlDirector')
        p.check('#tlDirCamera')
        p.check('#tlDirSkill')
        p.fill('#tlDirNote','瞬間演出')
        p.select_option('#tlDirModel','@custom')
        p.fill('#tlDirModelId','--invalid')
        p.click('#tlDirGenerate')
        expect(p.locator('#tlDirStatus')).to_contain_text('モデルID')
        p.fill('#tlDirModelId','opus')
        p.click('#tlDirGenerate')
        expect(p.locator('#tlDirList')).to_contain_text('高速引き')
        assert requests[-1]['model']=='opus'
        p.click('#tlDirApply')
        spotted=saved()
        assert [k['spot'] for k in spotted['keys'] if 'spot' in k]==['whipOut','cutLeft']
        peak=next(k['at'] for k in spotted['keys'] if k.get('spot')=='whipOut')
        assert abs(spotted['sounds'][1]['start']-peak/spotted['fps'])<.001
        assert spotted['overlays'][1]['startMs']==round(1000*peak/spotted['fps'])
        assert spotted['keys'][0]==initial['keys'][0]
        p.keyboard.press('Control+z')
        assert saved()['keys']==rerun['keys']
        # Continuous shots, with and without protecting the existing keys.
        flow=[dict(cue=1,offsetMs=0,angle='front',size='close',move='push',look=True),dict(cue=2,offsetMs=0,angle='farLeft',size='wide',move='pull',look=False)]
        def flowing(r):
            body=r.request.post_data_json
            assert body['flow'] and 'youtube' not in body and 'replace' not in body
            r.fulfill(json=dict(rows=[],cuts=flow,spots=[]))
        if initial['actor']:
            p.unroute('**/director');p.route('**/director',flowing)
            p.click('#tlDirector')
            for el in ['SE','FX','Board','Captions']:p.uncheck('#tlDir'+el)
            p.check('#tlDirFlow');p.check('#tlDirReplace')
            expect(p.locator('#tlDirYouTube')).to_be_disabled()
            p.click('#tlDirGenerate')
            expect(p.locator('#tlDirList')).to_contain_text('じわっと寄る')
            p.click('#tlDirApply')
            keys=saved()['keys']
            assert [k['mode'] for k in keys]==['linear','cut','ease','ease'] and all(k['flow'] for k in keys)
            assert keys[2]['at']==60 and keys[1]['at']==59 and keys[0]['pos']!=keys[1]['pos']
            p.keyboard.press('Control+z')
            assert saved()['keys']==rerun['keys']
            print('PASS continuous shots in the UI, rebuild and one undo')
        assert not errors,errors
        print('PASS director UI, protected keys, captions, one undo, malformed plan')
        browser.close()
finally:
    studio.terminate()
    studio.wait()

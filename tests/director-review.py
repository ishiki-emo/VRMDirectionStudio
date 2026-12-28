"""Local render, synthetic speech text, mock vision response. No AI traffic."""
import json, os, subprocess,base64
from playwright.sync_api import sync_playwright,expect
studio=subprocess.Popen(['node','studio.mjs','--no-open'],stdout=subprocess.PIPE)
try:
    url=studio.stdout.readline().decode().split()[-1]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
        p=browser.new_page(viewport={'width':1440,'height':960})
        errors=[];sent=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        def route(r):
            q=r.request.post_data_json
            if r.request.url.endswith('/review'):
                if not sent:
                    assert q.pop('skill')=='morning-director'
                    assert q.pop('model')=='test-vision'
                assert set(q)=={'engine','jpeg','count'}
                assert base64.b64decode(q['jpeg']).startswith(b'\xff\xd8')
                sent.append(q['count'])
                reviews=[dict(id=i+1,issue='ok',reason='良好',dx=0,dy=0,pull=0) for i in range(q['count'])]
                reviews[0].update(issue='text',reason='右上のテーマと顔が近い',dx=-10,dy=2,pull=13)
                r.fulfill(json={'reviews':reviews})
            else:
                r.fulfill(json={'rows':[dict(cue=1,shot='base',word='',tone='gold',enter='none'),dict(cue=2,shot='close',word='',tone='gold',enter='none')],
                     'board':dict(title='今日のテーマ',startCue=1,headlines=[dict(cue=2,text='小見出し')],outCue=0)})
        p.route('**/director**',route)
        p.goto(url)
        p.wait_for_selector('#story',timeout=90000)
        p.set_default_timeout(12000)
        p.click('#timelineOpen')
        p.select_option('#tlAspect','wide')
        data='1\n00:00:00,000 --> 00:00:03,000\nおはようございます\n\n2\n00:00:03,000 --> 00:00:06,000\nテストです\n'
        p.set_input_files('#tlSrt',dict(name='sample.srt',mimeType='text/plain',buffer=data.encode()))
        expect(p.locator('#tlSrtBtn')).to_contain_text('2件')
        def saved():
            with p.expect_download() as d:p.click('#tlProjectCopy')
            return json.loads(d.value.path().read_bytes())['timeline']
        def render():
            p.click('#tlDirPreview')
            p.wait_for_function("!document.querySelector('#tlDirPreview').disabled")
            print('preview',p.inner_text('#tlDirReviewStatus'),errors)
            assert p.locator('#tlDirImages canvas').count()>0
        original=saved()
        p.click('#tlDirector')
        p.check('#tlDirSkill')
        p.uncheck('#tlDirSE');p.uncheck('#tlDirFX')
        p.locator('#tlDirFlow').evaluate('el=>{el.checked=false;el.onchange()}')
        p.click('#tlDirGenerate')
        expect(p.locator('#tlDirApply')).to_be_enabled()
        render()
        assert not sent
        p.select_option('#tlDirModel','@custom')
        p.fill('#tlDirModelId','test-vision')
        assert p.locator('#tlDirImages canvas').first.evaluate("el=>el.width===720&&el.height===405&&el.toDataURL().length>10000")
        p.click('#tlDirEvaluate')
        p.wait_for_function("!document.querySelector('#tlDirPreview').disabled")
        print('result',p.inner_text('#tlDirReviewStatus'),p.inner_text('#tlDirImages')[:160],errors)
        assert sent[0]>=2
        expect(p.locator('#tlDirImages .corrected canvas')).to_have_count(2)
        p.click('#tlDirApply')
        updated=saved()
        assert updated['broadcast']['title']=='今日のテーマ' and len(updated['keys'])>2
        p.keyboard.press('Control+z')
        restored=saved()
        assert original==restored
        p.select_option('#tlAspect','portrait')
        p.click('#tlAdd')
        base=saved()
        p.click('#tlDirector')
        p.uncheck('#tlDirSkill')
        p.select_option('#tlDirModel','')
        p.select_option('#tlDirScope','current')
        render()
        assert p.locator('#tlDirImages canvas').first.evaluate("el=>el.width===405&&el.height===720")
        p.click('#tlDirEvaluate')
        expect(p.locator('#tlDirReviewStatus')).to_contain_text('修正候補 0')
        expect(p.locator('#tlDirApply')).to_be_disabled()
        p.click('#tlDirClose')
        assert saved()==base
        assert not errors,errors
        print('PASS image review, portrait, landscape, pending broadcast, manual key, undo')
        browser.close()
finally:
    studio.terminate()
    studio.wait()

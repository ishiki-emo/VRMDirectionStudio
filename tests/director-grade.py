"""AI color comparison on real rendered frames with intercepted network requests."""
import json,os,subprocess,base64
from playwright.sync_api import sync_playwright,expect
actor_only=os.getenv('ACTOR_ONLY')
studio=subprocess.Popen(['node','studio.mjs','--no-open'],stdout=subprocess.PIPE)
try:
    url=studio.stdout.readline().decode().split()[-1]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
        p=browser.new_page(viewport={'width':1440,'height':960})
        errors=[];sent=[]
        p.on('pageerror',lambda e:(errors.append(str(e)),print(str(e)[:150])))
        def route(r):
            q=r.request.post_data_json
            sent.append(q)
            changes=([dict(field='actorFill',delta=56),dict(field='actorPaint',delta=42)] if actor_only
                     else [dict(field='exposure',delta=.35),dict(field='sat',delta=-7)])
            if actor_only:changes.append(dict(field='gain',delta=-15))
            r.fulfill(json=dict(reason='色の確認',changes=changes,rimTint='#fff1e0' if actor_only else ''))
        p.route('**/director/color',route)
        p.goto(url)
        p.wait_for_selector('#story',timeout=90000)
        p.click('#timelineOpen')
        def saved():
            with p.expect_download() as d:p.click('#tlProjectCopy')
            return json.loads(d.value.path().read_bytes())['timeline']
        original=saved()
        p.click('#tlDirector')
        p.locator('#tlDirFlow').evaluate('el=>{el.checked=false;el.onchange()}')
        p.select_option('#tlDirEngine','claude')
        p.select_option('#tlDirModel','@custom')
        p.fill('#tlDirModelId','sonnet')
        p.check('#tlDirSkill')
        p.select_option('#tlDirScope','current')
        p.click('#tlDirGrade summary')
        p.fill('#tlDirGradeNote','朝の光')
        p.click('#tlDirGradeBuild')
        expect(p.locator('#tlDirGradeSend')).to_be_enabled(timeout=30000)
        assert not sent
        p.click('#tlDirGradeSend')
        expect(p.locator('#tlDirGradeUse')).to_be_visible(timeout=30000)
        q=sent[0]
        assert q['engine']=='claude' and q['model']=='sonnet'
        assert q['note']=='朝の光' and q['skill']=='morning-director' and q['count']==1
        assert 'lut' not in q['values'] and 'cues' not in q and base64.b64decode(q['jpeg']).startswith(b'\xff\xd8')
        expect(p.locator('#tlDirApply')).to_be_disabled()
        images=p.locator('#tlDirGradeImages canvas')
        assert images.count()==4
        assert images.nth(0).evaluate('e=>e.toDataURL()')!=images.nth(2).evaluate('e=>e.toDataURL()')
        assert images.nth(1).evaluate('e=>e.toDataURL()')!=images.nth(3).evaluate('e=>e.toDataURL()')
        p.check('#tlDirGradeUse')
        p.click('#tlDirApply')
        modified=saved()
        if actor_only:
            assert modified['grade']['actorFill']==56 and modified['grade']['actorPaint']==42
            assert q['light']['tint']==original['lighting']['tint']
            assert modified['lighting']==dict(original['lighting'],tint='#fff1e0',gain=max(0,original['lighting']['gain']-15))
            assert p.input_value('#tint')=='#fff1e0'
            assert modified['grade']['sat']==100 and modified['grade']['exposure']==0
        else:
            assert modified['grade']['sat']==93 and modified['grade']['exposure']==.35
        assert modified['keys']==original['keys']
        p.click('#tlUndo')
        assert saved()==original
        assert not errors,errors
        browser.close()
        print('PASS local preview, explicit send, before/after scopes, opt-in grade and undo')
finally:
    studio.terminate()
    studio.wait()

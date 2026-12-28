"""Personal launcher, synthetic right-hand shot. Render locally without AI requests."""
import json,os,subprocess
from playwright.sync_api import sync_playwright,expect
studio=subprocess.Popen(['node','studio.mjs','--no-open'],stdout=subprocess.PIPE)
try:
    url=studio.stdout.readline().decode().split()[-1]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
        p=browser.new_page(viewport={'width':1440,'height':960})
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(url)
        p.wait_for_selector('#story',timeout=90000)
        p.click('#timelineOpen')
        p.select_option('#tlAspect','wide')
        def saved():
            with p.expect_download() as d:p.click('#tlProjectCopy')
            return json.loads(d.value.path().read_bytes())['timeline']
        p.click('#tlFxTab')
        p.click('#tlBroadcast summary')
        p.check('#tlBroadcastOn')
        data=saved()
        assert data['actor']
        data['broadcast'].update(title='今日のテーマ',one='ひとつ目',two='ふたつ目',three='みっつ目',first=1,second=2,third=3,start=0)
        data['keys']=[dict(data['base'],pos=[-.28,0,1.1],rot=[0,0,0,1],fov=30,at=0,mode='ease')]
        data['start']=150
        p.set_input_files('#tlFile',dict(name='board.morning.json',mimeType='application/json',buffer=json.dumps({'timeline':data}).encode()))
        expect(p.locator('#tlStatus')).to_have_text('プロジェクトを開きました',timeout=30000)
        def preview(label):
            p.click('#tlDirector')
            p.locator('#tlDirFlow').evaluate('el=>{el.checked=false;el.onchange()}')
            p.select_option('#tlDirScope','current')
            p.click('#tlDirPreview')
            p.wait_for_function("!document.querySelector('#tlDirPreview').disabled")
            img=p.locator('#tlDirImages canvas').first
            if os.getenv('BOARD_PREVIEWS'):img.screenshot(path='private/board-test-'+label+'.png')
            pixels=img.evaluate("el=>el.toDataURL()")
            p.click('#tlDirClose')
            return pixels
        expect(p.locator('#tlAvoidBoard')).to_be_checked()
        after=preview('on')
        p.uncheck('#tlAvoidBoard')
        before=preview('off')
        assert before!=after
        result=saved()
        assert result['keys']==data['keys'] and result['avoidBoard']==False
        p.keyboard.press('Control+z')
        expect(p.locator('#tlAvoidBoard')).to_be_checked()
        assert not errors,errors
        print('PASS board framing preview, key preservation and undo')
        browser.close()
finally:
    studio.terminate()
    studio.wait()

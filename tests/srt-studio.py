"""Opt-in local integration. Pass an existing project containing audio and reference cues."""
import os, sys, json, subprocess, re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

file=Path(sys.argv[1]).resolve()
ref=json.loads(file.read_text(encoding='utf8'))['timeline']['subtitles']
studio=subprocess.Popen(['node','studio.mjs','--no-open','--stage','lobby-astra'],stdout=subprocess.PIPE)
try:
    url=studio.stdout.readline().decode().split()[-1]
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
        p=b.new_page(viewport={'width':1440,'height':900})
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url.split('?')[0]) else r.abort())
        p.add_init_script("window.showSaveFilePicker=async()=> (await navigator.storage.getDirectory()).getFileHandle('test.srt',{create:true})")
        p.goto(url)
        p.wait_for_selector('#tlLook',timeout=90000)
        p.set_input_files('#tlFile',file)
        expect(p.locator('#tlStatus')).to_have_text('プロジェクトを開きました',timeout=25000)
        p.click('#tlSrtMake')
        if '--agent' in sys.argv:
            p.click('#tlAgentText')
            expect(p.locator('#tlSrtReport')).to_contain_text('台本を読み込みました')
        else:
            p.fill('#tlScript','\n\n'.join(c['text'] for c in ref))
        script=p.input_value('#tlScript')
        expected=re.split(r'\n(?:[ \t　]*\n)+',script.strip())
        assert len(expected)==len(ref)
        p.click('#tlGenerate')
        p.wait_for_function("!document.querySelector('#tlSrtInput').inert",timeout=90000)
        print(p.inner_text('#tlSrtReport'))
        rows=p.locator('#tlSrtRows section')
        assert rows.count()==len(ref),errors
        assert [row.input_value() for row in p.locator('#tlSrtRows textarea').all()]==expected
        drift=[round(float(x.input_value())*1000)-r['startMs'] for x,r in zip(p.locator('#tlSrtRows input').all(),ref)]
        print('start delta ms',drift)
        assert max(map(abs,drift))<550
        rows.first.locator('button').click()
        p.fill('#tlLead','330')
        p.locator('#tlLead').blur()
        p.fill('#tlSrtRows section:first-child textarea','修正🎮\nテスト')
        p.click('#tlDraftSrt')
        expect(p.locator('#tlSrtReport')).to_contain_text('保存しました')
        read="async()=>await (await (await showSaveFilePicker()).getFile()).text()"
        data=p.evaluate(read)
        assert '修正🎮\nテスト' in data and data.count(' --> ')==len(ref)
        p.on('dialog',lambda d:d.accept())
        p.click('#tlApplySrt')
        expect(p.locator('#tlStatus')).to_contain_text('反映しました')
        p.click('#tlSrtOut')
        expect(p.locator('#tlStatus')).to_contain_text('保存しました')
        assert p.evaluate(read)==data
        p.keyboard.press('Control+z')
        p.click('#tlSrtOut')
        expect(p.locator('#tlStatus')).to_contain_text('保存しました')
        assert '修正🎮' not in p.evaluate(read)
        assert not errors,errors
        print('PASS subtitle studio')
        b.close()
finally:
    studio.terminate()
    studio.wait()
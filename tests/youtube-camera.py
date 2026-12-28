"""Local personal VRM, intercepted director replies, no AI traffic."""
import os,json,subprocess,base64
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
proc=subprocess.Popen(['node','studio.mjs','--no-open'],stdout=subprocess.PIPE)
try:
    url=proc.stdout.readline().decode().split()[-1]
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
        p=b.new_page(viewport={'width':1440,'height':960})
        errors=[]
        p.on('pageerror',lambda e:(errors.append(str(e)),print(str(e)[:160])))
        shots=['close','left','reaction','wide','right','punch','push','base']
        def route(r):
            q=r.request.post_data_json
            assert q['youtube'] and q['camera']
            assert len(q['cues'][0]['layout'])==5
            r.fulfill(json={'rows':[dict(cue=i+1,shot=s,word='',tone='gold',enter='none') for i,s in enumerate(shots)],
                'spots':[dict(cue=1,move='bounce',offsetMs=100,durationMs=400),dict(cue=4,move='double',offsetMs=500,durationMs=550)]})
        p.route('**/director',route)
        p.goto(url)
        p.wait_for_selector('#story',timeout=90000)
        p.click('#timelineOpen')
        p.select_option('#tlAspect','wide')
        def save():
            with p.expect_download() as d:p.click('#tlProjectCopy')
            return json.loads(d.value.path().read_bytes())['timeline']
        p.click('#tlFxTab')
        p.click('#tlBroadcast summary')
        p.check('#tlBroadcastOn')
        data=save()
        data['broadcast'].update(title='朝のおはなし',one='ひとつ目',two='ふたつ目',three='みっつ目',first=1,second=2,third=3,start=0)
        data.update(stop=480,subtitles=[dict(startMs=i*2000,endMs=i*2000+1980,text='今日はどんな日？\nちょっと意外な話です') for i in range(len(shots))])
        p.set_input_files('#tlFile',dict(name='camera.morning.json',mimeType='application/json',buffer=json.dumps({'timeline':data}).encode()))
        expect(p.locator('#tlStatus')).to_have_text('プロジェクトを開きました',timeout=30000)
        p.click('#tlDirector')
        p.locator('#tlDirFlow').evaluate('el=>{el.checked=false;el.onchange()}')
        p.check('#tlDirYouTube')
        for name in ['Board','SE','FX','Captions']:p.uncheck('#tlDir'+name)
        p.click('#tlDirGenerate')
        expect(p.locator('#tlDirList')).to_contain_text('表情の大アップ')
        expect(p.locator('#tlDirList')).to_contain_text('見出しを読む間')
        expect(p.locator('#tlDirList')).to_contain_text('二段寄り ・ 目線')
        p.click('#tlDirPreview')
        p.wait_for_function("!document.querySelector('#tlDirPreview').disabled")
        imgs=p.locator('#tlDirImages canvas')
        assert imgs.count()>=8
        if os.getenv('BOARD_PREVIEWS'):
            raw=imgs.evaluate_all("""images=>{const c=document.createElement('canvas'); c.width=1200;c.height=225
            const used=new Set()
            for(const el of images){
              const time=Number(el.closest('section').querySelector('b').textContent.split('秒')[0].trim().split(/\s+/).pop())
              const shot=[0,1,3].indexOf(Math.floor(time/2))
              if(shot<0||shot===2&&time<6.5)continue
              if(used.has(shot)||shot>=6)continue
              used.add(shot)
              c.getContext('2d').drawImage(el,shot%3*400,Math.floor(shot/3)*225,400,225)
            }
            return c.toDataURL().split(',')[1]}""")
            Path('private/youtube-camera-test.png').write_bytes(base64.b64decode(raw))
        p.click('#tlDirApply')
        result=save()
        assert len(result['cameraHits'])==1 and result['cameraHits'][0]['aim']['x']<45
        assert len(result['keys'])>len(shots)
        assert result['subtitles']==data['subtitles']
        p.click('#tlUndo')
        undone=save()
        assert undone['keys']==data['keys'] and not undone.get('cameraHits')
        assert not errors
        print('PASS YouTube camera selection, preview, apply, undo')
        b.close()
finally:
    proc.terminate()
    proc.wait()

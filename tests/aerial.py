"""Use the local VRM to check retained subject color over a grayscale scene."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import base64,json,os,subprocess
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    p=browser.new_page(viewport=dict(width=1600,height=980),offline=True)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text[:600]) if m.type=='error' else None)
    p.goto((Path.cwd()/'Emo-MorningStudio.html').as_uri())
    p.wait_for_selector('#story',timeout=90000)
    def click(name):p.click('#tl'+name)
    def value(name,v):
        p.locator('#tlGrade'+name).evaluate("""(i,v)=>{i.value=v;i.dispatchEvent(new Event('input'));i.dispatchEvent(new Event('change'))}""",v)
    def save():
        with p.expect_download() as d:click('ProjectCopy')
        return json.loads(d.value.path().read_bytes())['timeline']
    def load(data):
        p.set_input_files('#tlFile',dict(name='aerial.morning.json',mimeType='application/json',buffer=json.dumps({'timeline':data}).encode()))
        expect(p.locator('#tlStatus')).to_have_text('プロジェクトを開きました')
    p.click('#timelineOpen')
    p.select_option('#tlAspect','wide')
    click('Add')
    data=save()
    data['keys'][0].update(pos=[0,-.10,1.35],rot=[0,0,0,1],fov=30)
    data['stop']=12
    load(data)
    click('ColorTab')
    p.locator('#tlActorPresets button').nth(1).click()
    def snap(i,label):
        p.wait_for_timeout(350)
        assert not errors,errors
        return p.evaluate("""async ([i,label])=>{
          await new Promise(requestAnimationFrame)
          if(!i){window.sheet=document.createElement('canvas');sheet.width=1024;sheet.height=576}
          const g=sheet.getContext('2d'),x=i%2*512,y=Math.floor(i/2)*288
          g.drawImage(document.querySelector('body>canvas'),x,y,512,288)
          function color(a,b,w,h){
            const p=g.getImageData(x+a,y+b,w,h).data
            let sum=0
            for(let k=0;k<p.length;k+=4)sum+=Math.max(p[k],p[k+1],p[k+2])-Math.min(p[k],p[k+1],p[k+2])
            return sum/(w*h)
          }
          g.fillStyle='#15202ddd';g.fillRect(x+10,y+247,146,31)
          g.fillStyle='white';g.font='bold 16px "Yu Gothic"';g.fillText(label,x+23,y+269)
          return [color(225,14,60,87),color(20,20,130,200),color(370,20,120,200)]
        }""",[i,label])
    off=snap(0,'OFF')
    p.locator('#tlAerialPresets button').nth(1).click()
    coast=snap(1,'海岸')
    p.locator('#tlAerialPresets button').nth(3).click()
    focus=snap(2,'人物強調')
    value('backgroundSat',0)
    mono=snap(3,'背景彩度 0%')
    print(off,coast,focus,mono)
    if os.getenv('AERIAL_SHEET'):
        Path('private/aerial.png').write_bytes(base64.b64decode(p.evaluate("sheet.toDataURL().split(',')[1]")))
    assert off[1]>coast[1]>focus[1]>mono[1] and max(mono[1:])<2
    assert abs(mono[0]-off[0])<4 and mono[0]>20
    click('Undo')
    expect(p.locator('#tlGradebackgroundSat')).to_have_value('66')
    click('Redo')
    click('Compare')
    split=snap(0,'')
    assert split[1]>10 and split[2]<2
    click('ColorTab')
    data=save()
    load(data)
    assert save()['grade']==data['grade']
    click('Export')
    p.select_option('#tlResolution','1280')
    p.uncheck('#tlDirect')
    click('Encode')
    p.wait_for_function("!document.querySelector('#tlEncode').disabled",timeout=180000)
    with p.expect_download() as d:click('Download')
    def check(path,photo=False):
        pix=subprocess.check_output(['ffmpeg','-v','error','-i',str(path),'-frames:v','1','-vf','scale=160:90','-f','rawvideo','-pix_fmt','rgb24','-'])
        def chroma(x,y=13):
            a=3*(160*y+x)
            return max(pix[a:a+3])-min(pix[a:a+3])
        subject=chroma(105,12) if photo else chroma(80)
        assert chroma(20)<8 and subject>20,(chroma(20),subject)
    check(d.value.path())
    click('Dismiss')
    click('ColorTab')
    click('ToPhoto')
    click('Close')
    if not p.is_visible('#photo'):p.click('#toggle')
    with p.expect_download(timeout=120000) as png:p.click('#photo')
    check(png.value.path(),True)
    assert not errors,errors
    print('PASS background saturation, subject mask, split, undo, reload, MP4 and PNG')
    browser.close()

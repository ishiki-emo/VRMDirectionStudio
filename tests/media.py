"""Check alpha, timing, both asset lanes, project reopening and encoded MP4."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,subprocess,tempfile,json,base64

with tempfile.TemporaryDirectory() as temp,sync_playwright() as pw:
    tmp=Path(temp)
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    p=b.new_page(viewport=dict(width=1440,height=900),offline=True)
    errors=[]
    p.on('pageerror',lambda e:(errors.append(str(e)),print(e)))
    p.goto((Path(__file__).resolve().parents[1]/'Emo-MorningStudio.html').as_uri())
    p.wait_for_selector('#story',timeout=90000)
    p.set_default_timeout(10000)
    c=lambda name:p.click('#'+name)
    def upload(path):
        p.set_input_files('#tlMediaFile',path)
        p.wait_for_function("!document.querySelector('#timeline').inert")
        print(p.inner_text('#tlStatus'))
        assert '追加しました' in p.inner_text('#tlStatus')
    def change(name,value):
        p.locator('#'+name).evaluate("""(el,v)=>{el.value=v;el.dispatchEvent(new Event('change'))}""",value)
    def save():
        with p.expect_download() as dl:c('tlProjectCopy')
        return dl.value.path().read_bytes()
    def pixels():
        p.wait_for_timeout(320)
        return p.locator('#tlOverlay').evaluate("""el=>{
            const c=el.getContext('2d')
            return [.45,.5,.55].map(x=>Array.from(c.getImageData(el.width*x,el.height*.5,1,1).data))
        }""")
    logo=p.evaluate("""()=>{
      const el=document.createElement('canvas');el.width=690;el.height=180
      const g=el.getContext('2d');g.fillStyle='#ffbb35'
      g.beginPath();g.arc(82,94,57,0,Math.PI*2);g.fill()
      g.strokeStyle='#0d494f';g.lineWidth=14;g.lineJoin='round'
      g.font='900 78px sans-serif';g.fillStyle='white'
      g.strokeText('朝の番組',151,119);g.fillText('朝の番組',151,119)
      return el.toDataURL().split(',')[1]
    }""")
    (tmp/'Sample.png').write_bytes(base64.b64decode(logo))
    for ext,codec in [('webp','libwebp_anim'),('webm','libvpx-vp9')]:
        subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i',
            'color=c=black@0:s=200x100:r=4:d=1,format=rgba,drawbox=x=0:y=0:w=80:h=100:color=lime:t=fill:replace=1:enable=lt(t\\,0.5),drawbox=x=120:y=0:w=80:h=100:color=magenta:t=fill:replace=1:enable=gte(t\\,0.5),format=yuva420p',
            '-c:v',codec,str(tmp/('Alpha.'+ext))],check=True)
    c('timelineOpen')
    p.select_option('#tlAspect','wide')
    change('tlLength',1)
    c('tlFxTab')
    upload(tmp/'Sample.png')
    c('tlLogoLeft');c('tlMediaEnd')
    assert p.input_value('#tlFxLane')=='3'
    assert p.input_value('#tlFxEnd')=='1'
    if os.getenv('MEDIA_CAPTURE'):p.screenshot(path='captures/MediaPanel.png')
    c('tlHome');c('tlMediaAdd')
    assert p.input_value('#tlFxLane')=='4'
    data=json.loads(save())['timeline']
    assert len(data['assets'])==1 and len(data['overlays'])==2
    c('tlUndo')
    assert p.locator('#tlFxRail button').count()==1
    for ext in ['webp','webm']:
        c('tlHome');upload(tmp/('Alpha.'+ext))
        assert p.input_value('#tlFxLane')=='4'
        print(ext,pixels())
        assert pixels()[0][1]>215 and pixels()[1][3]==0
        c('tlLast')
        for _ in range(6):c('tlPrev')
        print(ext,pixels())
        assert pixels()[2][0]>210 and pixels()[1][3]==0
        if ext=='webp':
            c('tlFxDelete')
            c('tlMediaRemove')
    c('tlHome')
    data=save()
    c('tlNew')
    p.set_input_files('#tlFile',dict(name='test.morning.json',mimeType='application/json',buffer=data))
    p.wait_for_function("document.querySelectorAll('#tlFxRail button').length===2")
    assert pixels()[0][1]>215
    c('tlExport')
    p.select_option('#tlResolution','1280')
    p.uncheck('#tlDirect')
    c('tlEncode')
    p.wait_for_function("!document.querySelector('#tlEncode').disabled",timeout=90000)
    print(p.inner_text('#tlExportStatus'))
    with p.expect_download() as dl:c('tlDownload')
    path=dl.value.path()
    for t in ['0.2','0.8']:
        data=subprocess.check_output(['ffmpeg','-v','error','-ss',t,'-i',str(path),'-frames:v','1','-vf','scale=160:90','-f','rawvideo','-pix_fmt','rgb24','-'])
        row=[list(data[3*(45*160+x):3*(45*160+x+1)]) for x in [72,80,88]]
        print(t,row)
        assert row[0][1]>210 if t=='0.2' else row[2][0]>210 and row[2][2]>210
        assert sum(row[1])>80
    assert not errors
    print('PASS media')
    b.close()

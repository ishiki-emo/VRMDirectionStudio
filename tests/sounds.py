"""Offline SE/BGM UI, project round trip and cropped AAC mix. No microphone."""
from pathlib import Path
import io,json,math,os,struct,subprocess,wave
from playwright.sync_api import sync_playwright

def tone(name,hz,seconds):
    f=io.BytesIO()
    with wave.open(f,'wb') as w:
        w.setparams((1,2,48000,0,'NONE',''))
        w.writeframes(b''.join(struct.pack('<h',round(9000*math.sin(i*hz*math.tau/48000))) for i in range(round(seconds*48000))))
    return dict(name=name+'.wav',mimeType='audio/wav',buffer=f.getvalue())

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    p=b.new_page(viewport=dict(width=1440,height=900),offline=True)
    p.set_default_timeout(30000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    origin='http://127.0.0.1:31723/'
    p.route(origin,lambda r:r.fulfill(path=Path(__file__).resolve().parents[1]/'Emo-MorningStudio.html',content_type='text/html; charset=utf-8'))
    p.goto(origin)
    p.wait_for_selector('#story')
    p.click('#timelineOpen')
    def c(id):p.click('#tl'+id)
    def seek(t):
        r=p.locator('#tlLane').bounding_box()
        p.mouse.click(r['x']+16+(r['width']-32)*t,r['y']+25)
    def count(n):p.wait_for_function("n=>document.querySelectorAll('#tlMixRail button').length===n",arg=n)
    p.set_input_files('#tlAudio',tone('voice',400,2))
    p.wait_for_function("document.querySelector('#tlName').textContent==='voice.wav'")
    c('MixTab')
    p.set_input_files('#tlMixFilebgm',tone('bed',700,.2))
    count(1)
    assert p.is_checked('#tlMixLoop') and p.input_value('#tlMix_volume')=='20'
    seek(.5)
    p.set_input_files('#tlMixFilese',tone('pop',1200,.3))
    count(2)
    assert p.input_value('#tlMix_start')=='1'
    c('MixCopy');count(3)
    c('MixRemove');count(2)
    c('Undo');count(3)
    c('Redo');count(2)
    r=p.locator('#tlMixRail [data-track=se]').bounding_box()
    x,y=r['x']+r['width']/2,r['y']+10
    p.mouse.move(x,y);p.mouse.down();p.mouse.move(x-80,y,steps=6);p.mouse.up()
    assert float(p.input_value('#tlMix_start'))<.95
    p.fill('#tlMix_start','1');p.press('#tlMix_start','Enter')
    c('MixPlay');p.wait_for_timeout(550)
    c('MixDone');seek(.25);c('In');seek(.75);c('Out')
    with p.expect_download() as d:c('ProjectCopy')
    data=d.value.path().read_bytes()
    project=json.loads(data)['timeline']
    assert len(project['soundAssets'])==2 and len(project['sounds'])==2
    assert project['sounds'][1]['start']==1
    c('New');count(0)
    p.set_input_files('#tlFile',dict(name='mix.morning.json',mimeType='application/json',buffer=data))
    p.wait_for_function("!document.querySelector('#timeline').inert")
    print(p.inner_text('#tlStatus'),errors,project['sounds'])
    assert '開きました' in p.inner_text('#tlStatus')
    count(2)
    c('Export');p.select_option('#tlResolution','1280');p.uncheck('#tlDirect')
    c('Encode')
    p.wait_for_function("!document.querySelector('#tlEncode').disabled",timeout=120000)
    with p.expect_download() as d:c('Download')
    # Measure one channel directly. Stereo downmix boosts identical channels by 3 dB.
    pcm=subprocess.check_output(['ffmpeg','-loglevel','error','-i',d.value.path(),'-af','pan=mono|c0=c0','-ar','48000','-f','f32le','-'])
    samples=memoryview(pcm).cast('f')
    def level(t,hz):
        a=samples[round(t*48000):round(t*48000)+2400]
        return abs(sum(v*math.sin(i*math.tau*hz/48000) for i,v in enumerate(a)))/1200
    print([[round(level(t,hz),3) for hz in (400,700,1200)] for t in (.1,.6,.9)])
    assert level(.1,400)>.2 and level(.6,400)>.2
    assert level(.1,700)>.04 and .02<level(.9,700)<.04
    assert level(.1,1200)<.005 and level(.6,1200)>.15 and level(.9,1200)<.005
    assert not errors,errors
    b.close()
    print('PASS voice + looping BGM + SE')

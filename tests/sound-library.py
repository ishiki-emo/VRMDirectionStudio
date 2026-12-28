"""Built-in recorded SE in the personal page, absent from the public page. No microphone."""
from pathlib import Path
import io,json,os,struct,subprocess,wave
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
f=io.BytesIO()
with wave.open(f,'wb') as w:
    w.setparams((1,2,48000,0,'NONE',''));w.writeframes(struct.pack('<h',0)*48000*4)
voice=dict(name='silence.wav',mimeType='audio/wav',buffer=f.getvalue())
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    errors=[]
    def studio(name):
        p=b.new_page(viewport=dict(width=1440,height=900),offline=True)
        p.set_default_timeout(40000)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto((root/name).as_uri());p.wait_for_selector('#timelineOpen');p.wait_for_function("!document.querySelector('#load').disabled");p.click('#timelineOpen')
        return p
    p=studio('Emo-MorningStudio.html')
    p.set_input_files('#tlAudio',voice)
    p.wait_for_function("document.querySelector('#tlName').textContent==='silence.wav'")
    p.click('#tlMixTab')
    ids=p.eval_on_selector_all('#tlMixPreset option','a=>a.map(o=>o.value)')
    assert ids==[str(-i) for i in range(1,22)],ids
    for n,i in enumerate(ids,1):
        p.select_option('#tlMixPreset',i);p.click('#tlMixStar')
        p.wait_for_function("n=>document.querySelectorAll('#tlMixRail button').length===n",arg=n)
        print(p.inner_text('#tlMixInfo'))
    for _ in ids:p.click('#tlMixRemove')
    for i,start in (('-15','1'),('-16','2')):
        p.select_option('#tlMixPreset',i);p.click('#tlMixStar')
        p.fill('#tlMix_start',start);p.press('#tlMix_start','Enter')
    p.click('#tlMixPlay');p.wait_for_timeout(400)
    p.click('#tlMixDone')
    with p.expect_download() as d:p.click('#tlProjectCopy')
    data=d.value.path().read_bytes();project=json.loads(data)['timeline']
    assert [c['asset'] for c in project['sounds']]==[-15,-16] and not project.get('soundAssets')
    p.click('#tlNew')
    p.set_input_files('#tlFile',dict(name='se.morning.json',mimeType='application/json',buffer=data))
    p.wait_for_function("document.querySelector('#tlStatus').textContent.includes('開きました')")
    p.click('#tlExport');p.select_option('#tlResolution','1280');p.uncheck('#tlDirect');p.click('#tlEncode')
    p.wait_for_function("!document.querySelector('#tlEncode').disabled",timeout=90000)
    with p.expect_download() as d:p.click('#tlDownload')
    pcm=subprocess.check_output(['ffmpeg','-loglevel','error','-i',d.value.path(),'-ac','1','-ar','48000','-f','f32le','-'])
    s=memoryview(pcm).cast('f')
    peak=lambda a,z:max(map(abs,s[round(a*48000):round(z*48000)]))
    onset=next(i for i in range(48000//2,len(s)) if abs(s[i])>.03)/48000
    print('onset',round(onset,3),[round(peak(*r),3) for r in ((.1,.9),(1,1.3),(2,2.4))])
    assert .97<onset<1.06 and peak(.1,.9)<.01 and peak(1,1.3)>.1 and peak(2,2.4)>.1
    p.close()
    q=studio('MorningStudio.html')
    q.click('#tlMixTab')
    assert q.locator('#tlMixPreset option').count()==6
    project['actor']=False;project.pop('lips',None)
    old=json.loads(data);old['timeline']=project
    q.set_input_files('#tlFile',dict(name='se.morning.json',mimeType='application/json',buffer=json.dumps(old).encode()))
    q.wait_for_function("document.querySelector('#tlStatus').textContent.includes('ピコッ')")
    print(q.inner_text('#tlStatus'))
    assert not errors,errors
    b.close()
print('PASS recorded sound library')

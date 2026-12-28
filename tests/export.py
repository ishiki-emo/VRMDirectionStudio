"""Exercise real offline MP4 encoding with synthetic audio and no input devices."""
from pathlib import Path
import io,json,math,os,struct,subprocess,tempfile,wave
from playwright.sync_api import sync_playwright

def probe(path):
    streams=json.loads(subprocess.check_output(['ffprobe','-v','error','-count_frames','-show_streams','-of','json',path]))['streams']
    print([(s['codec_name'],s.get('nb_read_frames'),s['duration']) for s in streams])
    return streams

audio=io.BytesIO()
with wave.open(audio,'wb') as w:
    w.setparams((2,2,48000,0,'NONE',''))
    for i in range(96000):
        x=int(13000*math.sin(i*math.pi/48)) if 36000<=i<60000 else 0
        w.writeframesraw(struct.pack('<hh',x,x))

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    p=b.new_page(viewport=dict(width=1440,height=900),offline=True)
    p.set_default_timeout(90000)
    errors=[]
    p.on('pageerror',lambda e:(print(e),errors.append(str(e))))
    html=Path(__file__).resolve().parents[1]/'Emo-MorningStudio.html'
    origin='http://127.0.0.1:31723/'
    p.on('request',lambda r:errors.append(r.url[:80]) if r.url.startswith('http') and r.url!=origin else None)
    p.route(origin,lambda route:route.fulfill(path=html,content_type='text/html; charset=utf-8'))
    p.goto(origin)
    p.wait_for_selector('#story')
    c=lambda name:p.click('#'+name)
    def seek(t):
        r=p.locator('#tlLane').bounding_box()
        p.mouse.click(r['x']+16+(r['width']-32)*t,r['y']+28)
    def encode(name,direct=False):
        path=Path(tmp)/name
        if os.getenv('EXPORT_CAPTURE'):path=Path('captures')/name
        if direct:
            p.check('#tlDirect')
            p.evaluate("""async()=>{const root=await navigator.storage.getDirectory()
            window.showSaveFilePicker=()=>root.getFileHandle('offline.mp4',{create:true})}""")
            c('tlEncode')
        else:
            p.uncheck('#tlDirect')
            c('tlEncode')
        p.wait_for_function("!document.querySelector('#tlEncode').disabled",timeout=480000)
        status=p.inner_text('#tlExportStatus')
        print(status)
        assert '書き出しました' in status or '保存しました' in status,status
        if direct:
            p.evaluate("""async()=>{const file=await (await showSaveFilePicker()).getFile()
            const a=document.querySelector('#tlDownload')
            a.href=URL.createObjectURL(file);a.download='offline.mp4';a.hidden=false}""")
        with p.expect_download() as d:c('tlDownload')
        d.value.save_as(path)
        c('tlDismiss')
        return path
    c('timelineOpen')
    p.select_option('#tlAspect','wide')
    p.set_input_files('#tlAudio',dict(name='tone.wav',mimeType='audio/wav',buffer=audio.getvalue()))
    p.wait_for_function("document.querySelector('#tlName').textContent==='tone.wav'")
    # Static camera, no motion take or captions. Only the sea should move in this crop.
    seek(.25);c('tlIn');seek(.75);c('tlOut')
    def sea():
        return p.evaluate("""()=>{
          const c=document.querySelector('body > canvas'),tmp=document.createElement('canvas')
          tmp.width=160;tmp.height=40
          const ctx=tmp.getContext('2d')
          ctx.drawImage(c,0,c.height*.53,c.width*.30,c.height*.10,0,0,160,40)
          return Array.from(ctx.getImageData(0,0,160,40).data).filter((_,i)=>i%4===1)
        }""")
    p.wait_for_timeout(300)
    frozen=sea()
    def static_water():
        # Metering can change exposure uniformly even on a paused frame.
        pixels=sea()
        d=[a-b for a,b in zip(pixels,frozen)]
        mean=sum(d)/len(d)
        drift=sum(abs(x-mean) for x in d)/len(d)
        print('preview drift',round(drift,3))
        assert drift<1.5
    c('tlPlay')
    p.wait_for_function("document.querySelector('#tlPlay').textContent==='▶'")
    static_water()
    # A bright marker in the DOM viewfinder must never appear in the exported video.
    p.select_option('#tlGrid','safe')
    p.locator('#tlFinder').evaluate("el=>el.style.background='#00ff00'")
    assert p.is_visible('#tlLensData') and p.is_visible('#tlGridLines')
    c('tlExport')
    waves=encode('sea-test.mp4')
    corner=subprocess.check_output(['ffmpeg','-loglevel','error','-i',waves,'-frames:v','1','-vf','crop=224:54:0:0,scale=1:1','-pix_fmt','rgb24','-f','rawvideo','-'])
    assert len(corner)==3 and max(corner[0],corner[2])>30,corner
    p.locator('#tlFinder').evaluate("el=>el.style.background=''")
    p.wait_for_timeout(150)
    static_water()
    crop=subprocess.check_output(['ffmpeg','-loglevel','error','-i',waves,'-vf','crop=576:108:0:572','-f','rawvideo','-pix_fmt','gray','-'])
    area=576*108
    assert len(crop)==30*area
    delta=sum(abs(a-b) for a,b in zip(crop[:area],crop[-area:]))/area
    print('sea change',round(delta,2))
    assert delta>2
    c('tlReset');c('tlHome')
    p.set_input_files('#tlSrt',dict(name='test.srt',mimeType='text/plain',buffer='1\n00:00:00,500 --> 00:00:01,000\n朝の番組！\n字幕と音声のテスト'.encode()))
    p.wait_for_selector('#tlSrtClear')
    c('mcTab')
    p.get_by_text('動作確認',exact=True).click()
    c('mcDemo')
    p.wait_for_timeout(550)
    c('mcFront')
    c('mcRecord')
    p.wait_for_function("!document.querySelector('#timeline').hasAttribute('data-recording')")
    assert p.input_value('#mcTake')=='1'
    c('mcCameraTab')
    c('tlShort');c('tlShortRange');c('tlShortRange')
    for i,v in enumerate([.2,.8,1,1.6]):
        p.locator('#tlShortRows input').nth(i).evaluate("(el,v)=>{el.value=v;el.dispatchEvent(new Event('change'))}",v)
    p.locator('#tlShortRows .pair').nth(1).get_by_text('↑').click()
    c('tlShortBuild')
    p.wait_for_selector('#tlSwap',timeout=5000)
    with p.expect_download() as vertical:c('tlProjectCopy')
    import base64
    saved_short=json.loads(vertical.value.path().read_bytes())
    short=saved_short['timeline']
    with wave.open(io.BytesIO(base64.b64decode(saved_short['audio']['data']))) as w:
        assert w.getnframes()==round(w.getframerate()*1.2)
        for t,signal in [(.1,True),(.4,False),(.8,False),(1.17,True)]:
            w.setpos(round(t*w.getframerate()))
            assert any(w.readframes(300))==signal
    assert short['length']==1.2*short['fps'] and short['aspect']=='portrait'
    assert len(short['takes'])==2 and abs(short['takes'][1]['frames'][0][0]-.6)<.001
    assert short['subtitles'][0]['startMs']==900
    c('tlSwap')
    assert p.input_value('#mcTake')=='1' and p.input_value('#tlAspect')=='wide'
    p.click('#tlInk summary')
    p.select_option('#inkStyle','pen')
    p.click('#tlInk summary')
    p.click('#tlCel summary')
    p.click('[data-shade="flat"]')
    assert p.input_value('#deepDim')=='0'
    p.click('[data-shade="double"]')
    p.click('[data-halo="anime"]')
    p.click('[data-eye="anime"]')
    assert p.get_attribute('#eyeSwitch','aria-pressed')=='true'
    assert p.get_attribute('#haloSwitch','aria-pressed')=='true'
    assert float(p.input_value('#deepDim'))>0
    p.click('#tlCel summary')
    p.click('#tlSweep summary')
    p.click('[data-sweep="anime"]')
    assert p.get_attribute('#sweepSwitch','aria-pressed')=='true'
    p.click('#tlSweep summary')
    c('tlFxTab');seek(.3);p.click('[data-effect="lensFlash"]')
    assert p.is_hidden('#tlFxAnchor') and p.is_checked('#tlFlashBlink')
    assert p.input_value('#tlFlashHold')=='42'
    p.locator('#tlFlashHold').evaluate("el=>{el.value=55;el.dispatchEvent(new Event('input'))}")
    p.uncheck('#tlFlashBlink')
    c('tlFxDone')
    seek(.25);c('tlIn');p.select_option('#tlAperture','1.4');c('tlAdd')
    seek(.75);c('tlOut')
    p.select_option('#tlAperture','4')
    p.fill('#tlFocus','9');p.press('#tlFocus','Enter')
    p.fill('#tlFov','21');p.press('#tlFov','Enter');c('tlAdd')
    seek(.5)
    before=p.inner_text('#tlTime')
    c('tlStyleTab')
    assert p.text_content('#tlCaption')=='字幕のサンプル'
    p.select_option('#tlFont','Meiryo')
    p.select_option('#tlWeight','700')
    def style(name,value):
        p.locator('#tl'+name).evaluate("""(el,v)=>{
          el.value=v;el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'))
        }""",value)
    style('Fill','#00ff77')
    style('Edge','#411644')
    style('Size',120)
    style('Stroke',25)
    p.click('#tlStyle [data-y="6"]')
    c('tlHome')
    p.click('#tlEmphasis summary')
    p.locator('#tlWords').evaluate("e=>{e.focus();e.setSelectionRange(0,6)}")
    style('WordColor','#ffdd00')
    style('WordSize',140)
    c('tlWordApply')
    standard=p.locator('#tlCaption').evaluate('c=>c.toDataURL()')
    p.click('#tlMarks button')
    p.select_option('#tlWordFont','07鉄瓶ゴシック')
    c('tlWordFontOnly')
    custom=p.locator('#tlCaption').evaluate('c=>c.toDataURL()')
    assert custom!=standard
    p.click('#tlMarks button')
    p.select_option('#tlMotion','bounce')
    c('tlMotionOnly')
    p.click('#tlEffects summary')
    p.select_option('#tlEnter','rise')
    p.select_option('#tlExit','fade')
    p.click('#tlEffects summary')
    p.click('#tlEmphasis summary')
    box=p.locator('#tlCaption').bounding_box()
    x=box['x']+box['width']/2
    y=box['y']+box['height']/2
    p.mouse.move(x,y);p.mouse.down();p.mouse.move(x-115,y+45,steps=6);p.mouse.up()
    assert int(p.input_value('#tlX'))<50 and int(p.input_value('#tlY'))>6
    c('tlUndo')
    assert p.input_value('#tlX')=='50' and p.input_value('#tlY')=='6'
    c('tlRedo')
    assert int(p.input_value('#tlX'))<50
    if os.getenv('EXPORT_CAPTURE'):p.screenshot(path='captures/SubtitleStyle.png')
    with p.expect_download() as saved:c('tlProjectCopy')
    data=saved.value.path().read_bytes()
    styleData=json.loads(data)['timeline']['subtitleStyle']
    flash=json.loads(data)['timeline']['overlays'][0]
    assert flash['type']=='lensFlash' and flash['hold']==55 and flash['closeEyes'] is False
    mark=json.loads(data)['timeline']['subtitles'][0]['emphasis'][0]
    assert mark['font']=='07鉄瓶ゴシック' and mark['size']==140 and mark['color']=='#ffdd00'
    assert styleData['font']=='Meiryo' and styleData['stroke']==25
    assert mark['motion']=='bounce' and styleData['fx']['enter']=='rise'
    c('tlStyleReset')
    assert p.input_value('#tlSize')=='100'
    p.set_input_files('#tlFile',dict(name='style.morning.json',mimeType='application/json',buffer=data))
    p.wait_for_function("document.querySelector('#tlSize').value==='120'")
    c('tlStyleTab')
    assert p.input_value('#tlFill')=='#00ff77'
    seek(.5)
    c('tlExport')
    print(p.inner_text('#tlSpec'))
    if os.getenv('EXPORT_CAPTURE'):p.screenshot(path='captures/ExportDialog.png')
    path=encode('offline-test.mp4')
    assert before==p.inner_text('#tlTime')
    v,a=probe(path)
    assert (v['width'],v['height'],v['nb_read_frames'],v['codec_name'])==(1920,1080,'30','h264')
    assert a['codec_name']=='aac' and a['channels']==2
    for t in ('.2','.8'):
        pixels=subprocess.check_output(['ffmpeg','-v','error','-ss','0'+t,'-i',path,'-frames:v','1','-vf','scale=480:270','-f','rawvideo','-pix_fmt','rgb24','-'])
        green=[i for i,(r,g,bv) in enumerate(struct.iter_unpack('BBB',pixels)) if g>150 and g>r+65 and g>bv+35]
        if t=='.2':
            assert len(green)>100 and max(green)//480<135 and sum(i%480 for i in green)/len(green)<235
        else:assert not green
        yellow=sum(1 for r,g,bv in struct.iter_unpack('BBB',pixels) if r>180 and g>155 and bv<60)
        assert yellow>60 if t=='.2' else yellow<10
    pcm=subprocess.check_output(['ffmpeg','-loglevel','error','-i',path,'-f','s16le','-ar','48000','-ac','1','-'])
    beats=[i/48000 for i,(x,) in enumerate(struct.iter_unpack('<h',pcm)) if abs(x)>3000]
    print('tone',beats[0],beats[-1])
    assert abs(beats[0]-.25)<.05 and abs(beats[-1]-.75)<.05
    p.select_option('#tlAspect','portrait')
    p.select_option('#tlFPS','24 fps')
    c('tlExport')
    p.select_option('#tlResolution','1280')
    p.uncheck('#tlWithAudio');p.uncheck('#tlBurn')
    silent=probe(encode('portrait-test.mp4',True))
    assert len(silent)==1 and (silent[0]['width'],silent[0]['height'],silent[0]['nb_read_frames'])==(720,1280,'24')
    c('tlExport')
    p.uncheck('#tlDirect')
    c('tlEncode')
    p.wait_for_selector('#tlProgress')
    c('tlDismiss')
    p.wait_for_function("!document.querySelector('#tlEncode').disabled")
    assert '中止' in p.inner_text('#tlExportStatus')
    c('tlDismiss')
    assert p.locator('.key').count()==2 and not errors,errors
    if os.getenv('EXPORT_LONG'):
        seconds=int(os.environ['EXPORT_LONG'])
        fps=30 if seconds>10 else 60
        p.select_option('#tlFPS',str(fps)+' fps')
        p.select_option('#tlAspect','wide')
        mono=io.BytesIO()
        with wave.open(mono,'wb') as wav:
            wav.setparams((1,2,44100,0,'NONE',''))
            pulse=b''.join(struct.pack('<h',int(9000*math.sin(i*.14))) for i in range(4410))
            wav.writeframes((pulse+bytes(39690*2))*seconds)
        p.set_input_files('#tlAudio',dict(name='long.wav',mimeType='audio/wav',buffer=mono.getvalue()))
        p.wait_for_function("document.querySelector('#tlName').textContent==='long.wav'")
        c('tlExport')
        p.select_option('#tlResolution','1920')
        longfile=encode('long-test.mp4',True)
        print('size',longfile.stat().st_size)
        video,track=probe(longfile)
        assert int(video['nb_read_frames'])==seconds*fps and track['channels']==1 and abs(float(track['duration'])-seconds)<.05
        tail=subprocess.check_output(['ffmpeg','-loglevel','error','-ss',str(seconds-1.5),'-i',longfile,'-f','s16le','-ar','48000','-ac','1','-'])
        onset=next(i/48000 for i,(x,) in enumerate(struct.iter_unpack('<h',tail)) if abs(x)>2500)
        print('last pulse',seconds-1.5+onset)
        assert abs(onset-.5)<.04
        assert not errors,errors
    b.close()
    print('PASS MP4')

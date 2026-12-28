"""Exercise grade controls, scopes, LUT, project, preset, split-safe MP4 and PNG."""
from pathlib import Path
import os,json,subprocess,tempfile
from playwright.sync_api import sync_playwright

with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    p=b.new_page(viewport=dict(width=1440,height=900),offline=True)
    p.set_default_timeout(25000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text[:600]) if m.type=='error' else None)
    html=Path(__file__).resolve().parents[1]/'Emo-MorningStudio.html'
    p.goto(html.as_uri())
    p.wait_for_selector('#story',timeout=90000)
    c=lambda name:p.click('#'+name)
    def shot(name):
        if os.getenv('COLOR_CAPTURE'):p.screenshot(path='captures/'+name+'.png')
    def value(name,v):
        p.locator('#'+name).evaluate("""(i,v)=>{i.value=v;i.dispatchEvent(new Event('input'));i.dispatchEvent(new Event('change'))}""",v)
    def download(button):
        with p.expect_download(timeout=120000) as d:c(button)
        return d.value.path()
    def pixel(x):
        p.wait_for_timeout(260)
        return p.evaluate("""x=>{const c=document.createElement('canvas'),ctx=c.getContext('2d')
          ctx.drawImage(document.querySelector('body>canvas'),0,0,100,100)
          return Array.from(ctx.getImageData(x,55,1,1).data)}""",x)
    c('timelineOpen')
    p.select_option('#tlAspect','wide')
    c('tlColorTab')
    p.wait_for_timeout(550)
    print('neutral',pixel(20),errors)
    shot('ColorPanel')
    assert not errors
    assert p.is_visible('#tlGrade') and not p.is_visible('#tlLane')
    for name in ['Lift','Gamma','Gain','Offset']:
        rect=p.locator('#tlWheel'+name).bounding_box()
        x=rect['x']+rect['width']/2;y=rect['y']+rect['height']/2
        p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+12,y+7,steps=4);p.mouse.up()
    value('tlGradetemp',-55)
    value('tlGradeexposure',.32)
    value('tlGradediffusion',48)
    c('tlCompare')
    value('tlSplit',46)
    samples=[]
    for mode in ['rgb','hist','wave','vector']:
        p.select_option('#tlScopeType',mode)
        p.wait_for_timeout(300)
        samples.append(p.locator('#tlScope').evaluate('e=>e.toDataURL()'))
        shot('Color-'+mode)
    assert len(set(samples))==4
    print('scopes OK')
    look=download('tlLookSave').read_bytes()
    assert all(json.loads(look)['grade'][n][0]>0 for n in ['Lift','Gamma','Gain','Offset'])
    c('tlNeutral')
    assert p.input_value('#tlGradeexposure')=='0'
    c('tlUndo')
    assert p.input_value('#tlGradeexposure')=='0.32'
    c('tlRedo')
    p.set_input_files('#tlLookFile',dict(name='test.look.json',mimeType='application/json',buffer=look))
    p.wait_for_function("document.querySelector('#tlGradeexposure').value==='0.32'")
    def cube(raw):
        p.set_input_files('#tlCubeFile',dict(name='Test.cube',mimeType='text/plain',buffer=raw.encode()))
    cube('LUT_3D_SIZE 2\n0 0 0')
    p.wait_for_function("document.querySelector('#tlStatus').textContent.includes('不正')")
    cube('TITLE "green"\nLUT_3D_SIZE 2\n'+'0 1 0\n'*8)
    p.wait_for_function("document.querySelector('#tlCubeName').textContent.includes('Test.cube')")
    print('LUT',pixel(20),errors)
    green=[0,255,0,255]
    assert pixel(20)==green
    c('tlBypass')
    assert pixel(20)!=green
    c('tlCompare')
    assert pixel(20)!=green and pixel(80)==green
    proj=download('tlProjectCopy').read_bytes()
    c('tlCubeOff')
    assert pixel(80)!=green
    p.set_input_files('#tlFile',dict(name='look.morning.json',mimeType='application/json',buffer=proj))
    p.wait_for_function("document.querySelector('#tlCubeName').textContent.includes('Test.cube')")
    assert pixel(20)!=green and pixel(80)==green
    value('tlScrub',12)
    p.keyboard.press('o')
    c('tlExport')
    p.select_option('#tlResolution','1280')
    p.uncheck('#tlDirect')
    c('tlEncode')
    p.wait_for_function("!document.querySelector('#tlEncode').disabled",timeout=120000)
    mp4=download('tlDownload')
    c('tlDismiss')
    def colors(path):
        data=subprocess.check_output(['ffmpeg','-v','error','-i',str(path),'-frames:v','1','-vf','scale=160:90','-f','rawvideo','-pix_fmt','rgb24','-'])
        assert len(data)==160*90*3 and all(abs(v-[0,255,0][i%3])<8 for i,v in enumerate(data)),data[:12]
    colors(mp4)
    print('MP4 OK')
    assert pixel(20)!=green and pixel(80)==green
    c('tlToPhoto');c('tlClose')
    assert pixel(20)==green
    if not p.is_visible('#photo'):c('toggle')
    colors(download('photo'))
    c('quality');c('photoReset');c('qualityOK')
    assert pixel(20)!=green
    assert not errors,errors
    print('PASS grade, scopes, MP4 and PNG')
    b.close()

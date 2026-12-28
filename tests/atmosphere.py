"""Local four-corner preview and optional orbit export. No network or input devices."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import base64,json,math,os,subprocess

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
        p.locator('#tl'+name).evaluate("""(i,v)=>{i.value=v;i.dispatchEvent(new Event('input'));i.dispatchEvent(new Event('change'))}""",v)
    def save():
        with p.expect_download() as d:click('ProjectCopy')
        return json.loads(d.value.path().read_bytes())['timeline']
    def load(data):
        p.set_input_files('#tlFile',dict(name='air.morning.json',mimeType='application/json',buffer=json.dumps({'timeline':data}).encode()))
        expect(p.locator('#tlStatus')).to_have_text('プロジェクトを開きました')
    def shot():
        p.wait_for_timeout(250)
        assert not errors,errors
        return p.evaluate("""async()=>{await new Promise(requestAnimationFrame)
        const c=document.createElement('canvas'),g=c.getContext('2d')
        c.width=480;c.height=270
        g.drawImage(document.querySelector('body>canvas'),0,0,480,270)
        return c.toDataURL()}""")
    p.click('#timelineOpen')
    p.select_option('#tlAspect','wide')
    click('Add')
    data=save()
    data['keys'][0].update(pos=[0,-.11,1.35],rot=[0,0,0,1],fov=30)
    load(data)
    click('ColorTab')
    p.locator('#tlActorPresets button').nth(1).click()
    shots=[shot()]
    for name in ['朝霞','桜色','夏空','夕映え','月夜']:
        p.select_option('#tlAirChoice',name)
        shots.append(shot())
    if os.getenv('AIR_DEMO'):
        sheet=p.evaluate("""async data=>{
         const c=document.createElement('canvas'),g=c.getContext('2d')
         c.width=960;c.height=810
         for(const [i,url] of data.entries()){
          const im=new Image();im.src=url;await im.decode()
          const x=i%2*480,y=Math.floor(i/2)*270
          g.drawImage(im,x,y)
          g.fillStyle='#15202ddd';g.fillRect(x+10,y+229,94,31)
          g.fillStyle='white';g.font='bold 16px "Yu Gothic"'
          g.fillText(['OFF','朝霞','桜色','夏空','夕映え','月夜'][i],x+25,y+251)
         }
         return c.toDataURL().split(',')[1]}""",shots)
        Path('private/air-looks.png').write_bytes(base64.b64decode(sheet))
    click('AirFixed')
    for i,v in enumerate(['#ff0000','#00ff00','#0000ff','#ffffff']):value('AirColor'+str(i),v)
    value('GradeairStrength',100)
    p.wait_for_timeout(250)
    corners=p.evaluate("""async()=>{await new Promise(requestAnimationFrame)
      const c=document.createElement('canvas'),g=c.getContext('2d')
      c.width=c.height=100;g.drawImage(document.querySelector('body>canvas'),0,0,100,100)
      return [[1,1],[98,1],[1,98],[98,98]].map(([x,y])=>Array.from(g.getImageData(x,y,1,1).data))}""")
    print(corners)
    assert all(corners[i][i]>245 for i in range(3)) and min(corners[3])>242
    click('Harmony')
    click('Undo')
    expect(p.locator('#tlAirColor3')).to_have_value('#ffffff')
    click('AirOff')
    expect(p.locator('#tlGradeairStrength')).to_have_value('0')
    click('AirOff')
    expect(p.locator('#tlGradeairStrength')).to_have_value('100')
    p.select_option('#tlAirChoice','朝霞')
    for name,v in [('Strength',42),('Follow',95),('Tone',50),('Center',65)]:value('Gradeair'+name,v)
    click('ColorTab')
    data=save()
    assert len(data['grade']['airPalette'])==4
    key=data['keys'][0]
    data['keys']=[]
    for at,angle in [(0,-37),(100,32),(190,-18)]:
        a=math.radians(angle)
        data['keys'].append(dict(key,at=at,mode='ease',pos=[1.35*math.sin(a),-.11,1.35*math.cos(a)],rot=[0,math.sin(a/2),0,math.cos(a/2)]))
    data['stop']=195
    load(data)
    assert save()['grade']==data['grade']
    if os.getenv('AIR_DEMO'):
        click('Export')
        p.select_option('#tlResolution','1280')
        p.uncheck('#tlDirect')
        click('Encode')
        p.wait_for_function("!document.querySelector('#tlEncode').disabled",timeout=180000)
        with p.expect_download() as d:click('Download')
        d.value.save_as('private/air-orbit.mp4')
        click('Dismiss')
    click('ColorTab')
    click('AirFixed')
    for i,v in enumerate(['#ff0000','#00ff00','#0000ff','#ffffff']):value('AirColor'+str(i),v)
    value('GradeairStrength',100)
    click('Compare')
    click('ToPhoto')
    click('Close')
    if not p.is_visible('#photo'):p.click('#toggle')
    with p.expect_download(timeout=120000) as png:p.click('#photo')
    rgb=subprocess.check_output(['ffmpeg','-v','error','-i',str(png.value.path()),'-vf','scale=100:100','-f','rawvideo','-pix_fmt','rgb24','-'])
    assert min(rgb[0],rgb[298],rgb[-298],*rgb[-3:])>240
    assert not errors,errors
    print('PASS palettes, color pickers, corner order, undo, toggle and reload')
    browser.close()

"""Offline GI comparison. GI_DEMO keeps the local proof renders."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os,json,math,base64
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    p=b.new_page(viewport=dict(width=1600,height=980),offline=True)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text[:1400]) if m.type=='error' else None)
    p.goto((Path.cwd()/'Emo-MorningStudio.html').as_uri())
    p.wait_for_selector('#story',timeout=90000)
    def click(name):p.click('#tl'+name)
    def save():
        with p.expect_download() as d:click('ProjectCopy')
        return json.loads(d.value.path().read_bytes())['timeline']
    def load(data):
        p.set_input_files('#tlFile',dict(name='gi.morning.json',mimeType='application/json',buffer=json.dumps({'timeline':data}).encode()))
        expect(p.locator('#tlStatus')).to_have_text('プロジェクトを開きました')
    def check():
        p.wait_for_timeout(400)
        assert not errors,errors[:1]
    def preset(i):p.locator('#tlGiPresets button').nth(i).click()
    p.click('#timelineOpen')
    p.select_option('#tlAspect','wide')
    click('Add')
    data=save()
    key=data['keys'][0]
    data['keys']=[]
    for at,angle in [(0,0),(40,-24),(105,28),(145,0)]:
        a=math.radians(angle)
        data['keys'].append(dict(key,at=at,mode='ease',fov=30,pos=[1.06*math.sin(a),-.071,1.06*math.cos(a)],rot=[0,math.sin(a/2),0,math.cos(a/2)]))
    data['stop']=150 if os.getenv('GI_DEMO') else 8
    load(data)
    click('ColorTab')
    check()
    for i,label in enumerate(['GI OFF','従来','朝アニメ','環境色']):
        preset(i)
        check()
        p.evaluate("""async ([i,label])=>{
          await new Promise(requestAnimationFrame)
          if(!i){window.sheet=document.createElement('canvas');sheet.width=1024;sheet.height=576}
          const g=sheet.getContext('2d'),x=i%2*512,y=Math.floor(i/2)*288
          g.drawImage(document.querySelector('body>canvas'),x,y,512,288)
          g.fillStyle='#15202ddd';g.fillRect(x+10,y+247,104,31)
          g.fillStyle='white';g.font='bold 16px "Yu Gothic"';g.fillText(label,x+23,y+269)
        }""",[i,label])
    if os.getenv('GI_DEMO'):
        Path('private/gi-looks.png').write_bytes(base64.b64decode(p.evaluate("sheet.toDataURL().split(',')[1]")))
    click('GiRefresh')
    check()
    click('Undo')
    expect(p.locator('#tlGradegiWorld')).to_have_value('65')
    def sample():
        check()
        return p.evaluate("""async()=>{
         await new Promise(requestAnimationFrame)
         const c=document.createElement('canvas'),g=c.getContext('2d')
         c.width=160;c.height=90;g.drawImage(document.querySelector('body>canvas'),0,0,160,90)
         return Array.from(g.getImageData(75,65,10,15).data)
        }""")
    around=sample()
    p.locator('#tlGradegiWorld').press('Home')
    flat=sample()
    delta=sum(abs(x-y) for x,y in zip(around,flat))/450
    assert delta>1,delta
    print('Probe difference',round(delta,2))
    click('Undo')
    expect(p.locator('#tlGradegiWorld')).to_have_value('65')
    click('GiHQ')
    click('Compare')
    check()
    click('Bypass')
    check()
    click('ColorTab')
    data=save()
    assert data['grade']['giHQ']==1 and data['grade']['giPaint']==56
    load(data)
    assert save()['grade']==data['grade']
    def export(name):
        click('Export')
        p.select_option('#tlResolution','1280')
        p.uncheck('#tlDirect')
        click('Encode')
        p.wait_for_function("!document.querySelector('#tlEncode').disabled",timeout=180000)
        check()
        with p.expect_download() as d:click('Download')
        if os.getenv('GI_DEMO'):d.value.save_as('private/gi-'+name+'.mp4')
        click('Dismiss')
    export('anime')
    if os.getenv('GI_DEMO'):
        click('ColorTab')
        preset(1)
        click('GiHQ')
        click('ColorTab')
        export('standard')
    click('ColorTab')
    preset(2)
    p.check('#tlGiHQ')
    click('ToPhoto')
    click('Close')
    if not p.is_visible('#photo'):p.click('#toggle')
    with p.expect_download(timeout=120000) as png:p.click('#photo')
    assert png.value.path().stat().st_size>10000
    check()
    print('PASS GI presets, probe refresh, undo, reload, HQ MP4 and PNG')
    b.close()

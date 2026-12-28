"""Offline comparison of character-only color on the private avatar."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import base64,json,os

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    p=b.new_page(viewport=dict(width=1600,height=980),offline=True)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text[:750]) if m.type=='error' else None)
    p.goto((Path.cwd()/'Emo-MorningStudio.html').as_uri())
    p.wait_for_selector('#story',timeout=90000)
    def click(name):p.click('#tl'+name)
    def save():
        with p.expect_download() as d:click('ProjectCopy')
        return json.loads(d.value.path().read_bytes())['timeline']
    p.click('#timelineOpen')
    p.select_option('#tlAspect','wide')
    click('Add')
    data=save()
    data['keys'][0].update(pos=[0,-.055,.96],rot=[0,0,0,1],fov=30)
    def load(data):
        p.set_input_files('#tlFile',dict(name='actor.morning.json',mimeType='application/json',buffer=json.dumps({'timeline':data}).encode()))
        expect(p.locator('#tlStatus')).to_have_text('プロジェクトを開きました')
    load(data)
    click('ColorTab')
    def shot():
        p.wait_for_timeout(350)
        assert not errors,errors
        return p.evaluate("""async()=>{await new Promise(requestAnimationFrame)
        const c=document.createElement('canvas'),g=c.getContext('2d')
        c.width=480;c.height=270
        g.drawImage(document.querySelector('body>canvas'),0,0,480,270)
        return c.toDataURL()}""")
    shots=[shot()]
    for index in [1,2,3]:
        p.locator('#tlActorPresets button').nth(index).click()
        shots.append(shot())
    if os.getenv('ACTOR_SHEET'):
        image=p.evaluate("""async data=>{
         const c=document.createElement('canvas'),g=c.getContext('2d')
         c.width=960;c.height=540
         for(const [i,url] of data.entries()){
          const im=new Image();im.src=url;await im.decode()
          const x=i%2*480,y=Math.floor(i/2)*270
          g.drawImage(im,x,y)
          g.fillStyle='#15202ddd';g.fillRect(x+10,y+229,104,31)
          g.fillStyle='white';g.font='bold 16px "Yu Gothic"'
          g.fillText(['補正前','朝アニメ','淡彩','くっきり'][i],x+25,y+251)
         }
         return c.toDataURL().split(',')[1]}""",shots)
        Path('private/actor-grade.png').write_bytes(base64.b64decode(image))
    click('Undo')
    expect(p.locator('#tlGradeactorFill')).to_have_value('71')
    click('Compare')
    shot()
    click('Bypass')
    shot()
    click('ColorTab')
    data=save()
    assert data['grade']['actorFill']==71 and data['grade']['exposure']==0
    load(data)
    click('ColorTab')
    expect(p.locator('#tlGradeactorFill')).to_have_value('71')
    p.locator('#tlActorPresets button').first.click()
    expect(p.locator('#tlGradeactorFill')).to_have_value('0')
    assert not errors,errors
    print('PASS actor looks, split, bypass, undo and reload')
    b.close()

"""Offline, temporary Chrome profile. Do not change the user's material library."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import json,os
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
 p=b.new_page(viewport=dict(width=1440,height=900),offline=True)
 p.set_default_timeout(12000)
 errors=[]
 p.on('pageerror',lambda e:(errors.append(str(e)),print(e)))
 def click(id):p.click('#'+id)
 def save():
  with p.expect_download() as d:click('tlProjectCopy')
  return json.loads(d.value.path().read_bytes())
 def shot(name):
  if os.getenv('LIGHT_SHOTS'):p.locator('#tlLighting').screenshot(path='private/light-'+name+'.png')
 p.goto(Path('Emo-MorningStudio.html').resolve().as_uri())
 p.wait_for_selector('#story')
 click('timelineOpen')
 click('tlAdd')
 click('tlLightTab')
 original=save()['timeline']
 p.click('[data-sun=high]')
 p.click('[data-look=film]')
 p.fill('#modelEV','-0.5')
 click('lightSwitch')
 p.locator('#tlLighting').evaluate('e=>e.scrollTop=0')
 shot('sun')
 edited=save()
 light=edited['timeline']['lighting']
 print(light)
 assert light['altitude']==64 and light['gain']==134 and not light['rim'] and light['modelEV']==-.5
 assert edited['timeline']['keys']==original['keys']
 click('tlUndo')
 assert p.get_attribute('#lightSwitch','aria-pressed')=='true'
 click('tlRedo')
 assert p.get_attribute('#lightSwitch','aria-pressed')=='false'
 p.click('[data-sun=side]')
 edited['timeline']['stop']=12
 p.set_input_files('#tlFile',dict(name='light.morning.json',mimeType='application/json',buffer=json.dumps(edited).encode()))
 expect(p.locator('#tlStatus')).to_have_text('プロジェクトを開きました')
 assert p.input_value('#altitude')=='64' and p.input_value('#gain')=='134'
 click('tlMatTab')
 shot('materials')
 labels=p.locator('#matSelect option').all_text_contents()
 i=next(i for i,n in enumerate(labels) if 'Grass' in n and '輪郭' not in n)
 p.select_option('#matSelect',index=i)
 p.select_option('#matShader','glass')
 p.fill('#edit-ior','1.62')
 p.wait_for_function("document.querySelector('#matSaved').innerText.includes('自動保存しました')")
 shot('mat')
 assert p.locator('#tlLightHead').bounding_box()['y']<=p.locator('#tlLighting').bounding_box()['y']+2
 click('tlExport')
 p.select_option('#tlResolution','1280')
 p.uncheck('#tlDirect')
 click('tlEncode')
 p.wait_for_function("!document.querySelector('#tlEncode').disabled",timeout=90000)
 with p.expect_download() as d:click('tlDownload')
 assert d.value.path().stat().st_size>1000
 click('tlDismiss')
 click('tlSunTab')
 assert p.is_visible('#azimuth')
 click('tlMixTab')
 expect(p.locator('#tlMixPanel')).to_be_visible()
 click('tlLightTab')
 expect(p.locator('#tlLighting')).to_be_visible()
 click('tlFxTab')
 expect(p.locator('#tlFxPanel')).to_be_visible()
 click('tlLightTab')
 click('tlColorTab')
 expect(p.locator('#tlGrade')).to_be_visible()
 click('tlLightTab')
 expect(p.locator('#tlLighting')).to_be_visible()
 click('tlLightDone')
 expect(p.locator('#tlCameraPanel')).to_be_visible()
 click('tlClose')
 assert p.locator('#panel #sunControls').count()==1 and p.locator('#panel #materialControls').count()==1
 click('toggle');click('showMat')
 assert p.input_value('#matShader')=='glass' and abs(float(p.input_value('#edit-ior'))-1.62)<.001
 click('showSun')
 assert p.input_value('#altitude')=='64'
 p.goto(Path('MorningStudio.html').resolve().as_uri())
 click('timelineOpen');click('tlLightTab')
 assert not p.is_visible('#tlMatTab') and p.is_visible('#azimuth')
 p.click('[data-sun=high]')
 assert save()['timeline']['lighting']['altitude']==64
 assert not errors,errors
 print('PASS timeline sun, EV, rim, shader editing, undo, project and photo restore, no-VRM mode')
 b.close()

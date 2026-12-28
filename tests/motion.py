from playwright.sync_api import sync_playwright
from pathlib import Path
import io,wave,math,struct,json,os
audio=io.BytesIO()
with wave.open(audio,'wb') as w:
 w.setparams((1,2,16000,0,'NONE',''))
 w.writeframes(b''.join(struct.pack('<h',int(14000*math.sin(i*.1)*math.sin(i*.0005))) for i in range(48000)))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
 p=b.new_page(viewport={'width':1366,'height':768},offline=True)
 p.set_default_timeout(30000)
 errors=[]
 p.on('pageerror',lambda e: (errors.append(e),print(str(e)[:300])))
 p.on('request',lambda r:errors.append(r.url[:80]) if r.url.startswith('http') else None)
 p.goto((Path(__file__).resolve().parents[1]/'Emo-MorningStudio.html').as_uri())
 p.wait_for_selector('#story')
 c=lambda id:p.locator('#'+id).click()
 key=p.keyboard.press
 value=lambda id:p.locator('#'+id).input_value()
 count=lambda:p.locator('.key').count()
 time=lambda:p.inner_text('#tlTime')
 c('timelineOpen')
 p.set_input_files('#tlAudio',{'name':'sample.wav','mimeType':'audio/wav','buffer':audio.getvalue()})
 p.wait_for_function("document.querySelector('#tlName').textContent==='sample.wav'")

 def save():
  with p.expect_download() as dl:c('tlProjectCopy')
  return dl.value.path().read_bytes()
 def seek(t):
  r=p.locator('#tlLane').bounding_box()
  p.mouse.click(r['x']+16+(r['width']-32)*t,r['y']+28)
 def record():
  c('mcRecord')
  p.wait_for_function("!document.querySelector('#timeline').hasAttribute('data-recording')")
  print(p.inner_text('#mcLog'))
 c('mcTab')
 p.get_by_text('動作確認',exact=True).click()
 assert value('mcSmooth')=='50'
 c('mcDemo')
 p.locator('#mcSmooth').press('ArrowRight')
 assert p.inner_text('#mcSmoothLevel')=='55%'
 p.wait_for_timeout(600)
 c('mcCal')
 c('mcFront')
 p.get_by_text('表情マッピング',exact=True).click()
 p.locator('#mcMap select').nth(2).select_option('ou')
 record()
 assert value('mcTake')=='1'
 seek(.3);key('i');seek(.7);key('o')
 c('mcLive')
 record()
 assert value('mcTake')=='2'
 data=save()
 t=json.loads(data)['timeline']
 assert t['tracking']['map'][2]['name']=='ou' and 'neutral' in t['tracking']
 assert len(t['takes'])==2
 a,b2=t['takes']
 print(len(a['frames']),len(b2['frames']),b2['frames'][0][0],b2['frames'][-1][0])
 assert b2['parent']==1 and b2['frames'][0][0]==.9 and b2['frames'][-1][0]==2.1
 assert len(set(r[18] for r in a['frames']))>3
 assert max(r[165+a['names'].index('ou')] for r in a['frames'])>.2
 assert all(r[165+a['names'].index('aa')]==0 for r in a['frames'])
 c('tlNew')
 p.set_input_files('#tlFile',{'name':'saved.json','mimeType':'application/json','buffer':data})
 p.wait_for_function("document.querySelector('#mcTake').value==='2'")
 c('mcTab')
 assert value('mcSmooth')=='55' and p.inner_text('#mcSmoothLevel')=='55%'
 assert p.locator('#mcMap select').nth(2).input_value()=='ou'
 c('tlPlay')
 p.wait_for_timeout(550)

 key('Space')
 c('mcDelete')
 assert value('mcTake')=='1'
 key('Control+z')
 assert value('mcTake')=='2'
 c('tlClose')
 assert not errors,errors
 b.close()
 print('PASS')

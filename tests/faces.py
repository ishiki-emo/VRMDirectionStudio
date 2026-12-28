"""Mock camera and MediaPipe output. Never use a physical camera."""
from playwright.sync_api import sync_playwright
import json, os, subprocess
server=subprocess.Popen(['node','studio.mjs','--no-open'],stdout=subprocess.PIPE,encoding='utf8')
try:
 url=server.stdout.readline().split()[-1]
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--mute-audio'])
  p=b.new_page(viewport={'width':1440,'height':900})
  errors=[]
  p.on('pageerror',lambda e:(errors.append(e),print(str(e)[:200])))
  p.add_init_script("""window.mock={}
  const realWorker=window.Worker
  window.Worker=class{
   constructor(url,opts){if(!String(url).endsWith('/worker.js'))return new realWorker(url,opts)}
   terminate(){}
   postMessage(m){
    m.bitmap?.close()
    const face={matrix:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],landmarks:[],blendshapes:window.mock}
    queueMicrotask(()=>this.onmessage({data:m.type==='init'?{type:'ready'}:{type:'result',time:m.time,result:{face}}}))
   }
  }""")
  p.goto(url)
  p.wait_for_selector('#story',timeout=60000)
  c=lambda name:p.click('#'+name)
  c('timelineOpen');c('mcTab')
  c('mcCam')
  p.wait_for_function("document.querySelector('#mcCamState').textContent.includes('顔 ✓')")
  assert not p.is_checked('#mcAutoCenter') and p.is_disabled('#mcCenterTime')
  c('mcAutoCenter')
  p.select_option('#mcCenterTime','2')
  c('mcCal')
  assert '正面付近' in p.inner_text('#mcCenterHint')
  p.click('#mcFaceBox summary')
  rows=p.locator('#mcFaceRows .pair')
  samples=[{},dict(mouthSmileLeft=.8,mouthSmileRight=.8),dict(browDownLeft=.8,browDownRight=.9),
    dict(mouthFrownLeft=.7,mouthFrownRight=.7,browInnerUp=.4),dict(eyeWideLeft=.9,eyeWideRight=.85,browInnerUp=.8)]
  def setface(x):p.evaluate("x=>window.mock=x",x)
  for i,x in enumerate(samples):
   setface(x)
   row=rows.nth(i)
   assert row.locator('button').first.is_enabled(),row.inner_text()
   row.locator('button').first.click()
   row.get_by_text('再登録',exact=True).wait_for(timeout=5000)
  for i,name in enumerate(['普段','Joy','Angry','Sad','Surprise']):
   setface(samples[i])
   p.wait_for_function("s=>document.querySelector('#mcFaceStatus').textContent.includes(s)",arg=name,timeout=5000)
  assert p.input_value('#mcFull_happy')=='0'
  p.locator('#mcFull_surprised').evaluate("(s)=>{s.value=70;s.dispatchEvent(new Event('input'))}")
  def surprise(scale):
   setface({k:v*scale for k,v in samples[4].items()})
   p.wait_for_timeout(650)
   return p.inner_text('#mcFaceStatus')
  assert '出力 100%' in surprise(.72)
  assert '出力 100%' in surprise(.69)
  assert '出力 100%' not in surprise(.61)
  setface(dict(eyeBlinkLeft=.9,eyeBlinkRight=.25))
  p.wait_for_timeout(500)
  c('mcRecord')
  p.wait_for_selector('#timeline:not([data-countdown])')
  p.wait_for_timeout(500)
  surprise(.72)
  p.wait_for_timeout(750)
  c('mcRecord')
  with p.expect_download() as d:c('tlProjectCopy')
  data=d.value.path().read_bytes()
  t=json.loads(data)['timeline']
  assert len(t['tracking']['faces'])==5
  take=t['takes'][0]
  def channel(name):return [r[165+take['names'].index(name)] for r in take['frames']]
  assert channel('blinkLeft')==channel('blinkRight') and max(channel('blinkLeft'))>.4
  assert max(channel('surprised'))==1 and max(channel('sad'))==0
  c('tlNew')
  p.set_input_files('#tlFile',dict(name='saved.json',mimeType='application/json',buffer=data))
  p.wait_for_function("document.querySelector('#mcTake').value==='1'")
  assert p.is_checked('#mcAutoCenter') and p.input_value('#mcCenterTime')=='2'
  assert p.input_value('#mcFull_surprised')=='70'
  assert p.locator('#mcFaceRows button').all_text_contents().count('再登録')==5
  assert not errors,errors
  b.close()
  print('PASS expressions, synced blink, take, project reload')
finally:
 server.terminate();server.wait()

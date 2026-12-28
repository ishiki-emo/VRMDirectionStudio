import os,subprocess,json,time
from playwright.sync_api import sync_playwright
server=subprocess.Popen(['node','studio.mjs','--no-open'],stdout=subprocess.PIPE,encoding='utf8')
try:
 url=server.stdout.readline().split()[-1]
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--mute-audio'])
  p=b.new_page(viewport={'width':1440,'height':900})
  p.set_default_timeout(18000)
  errors=[]
  p.on('pageerror',lambda e:(errors.append(e),print(str(e)[:200])))
  p.on('request',lambda r:errors.append(r.url[:80]) if r.url.startswith('http') and not r.url.startswith(url) else None)
  p.on('console',lambda m:print(m.type,m.text[:150]) if m.type in ['error','warning'] else None)
  p.add_init_script("""const openCamera=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia=async o=>{if(o.audio!==false) throw Error('unexpected microphone');return window.camStream=await openCamera(o)}""")
  # Simulate hidden names before permission, then an Ultraleap listed first.
  p.add_init_script("""const md=navigator.mediaDevices, list=md.enumerateDevices.bind(md), start=md.getUserMedia.bind(md)
    md.enumerateDevices=async()=>{
      if(!window.revealed)return [{kind:'videoinput',deviceId:'',label:''}]
      const cam=(await list()).find(d=>d.kind==='videoinput')
      window.fakeID=cam.deviceId
      return [{kind:'videoinput',label:'Ultraleap',deviceId:'leap'},
              {kind:'videoinput',label:'HD webcam-CMS-V43BK',deviceId:cam.deviceId}]
    }
    md.getUserMedia=async o=>{
      if(o.video===true){window.revealed=true;return start(o)}
      if(!window.fakeID||o.video.deviceId?.exact!==window.fakeID)throw Error('wrong input')
      if(!window.retried){window.retried=true;throw new DOMException('busy','NotReadableError')}
      return start(o)
    }""")
  p.goto(url)
  p.wait_for_selector('#story')
  c=lambda id:p.locator('#'+id).click()
  c('timelineOpen');c('mcTab')
  p.wait_for_function("document.querySelector('#mcScan').dataset.permission==='yes'")
  assert not p.evaluate('!!window.camStream')
  c('mcScan')
  p.wait_for_function("document.querySelector('#mcDevice').options.length===2 && !document.querySelector('#mcDevice').disabled")
  assert p.evaluate("camStream.getTracks().every(t=>t.readyState==='ended')")
  assert p.locator('#mcDevice option:checked').inner_text()=='HD webcam-CMS-V43BK'
  c('mcCam')
  p.wait_for_function("document.querySelector('#mcCamState').textContent.includes('他のアプリ')")
  assert p.locator('#mcDevice').is_enabled()
  assert p.locator('#mcDevice option:checked').inner_text()=='HD webcam-CMS-V43BK'
  c('mcCam')
  p.wait_for_function("document.querySelector('#mcCamState').textContent.includes('fps')||document.querySelector('#mcLog').textContent.includes('開始できません')")
  p.wait_for_function("/認識 [1-9][0-9]* fps/.test(document.querySelector('#mcCamState').textContent)")
  print(p.inner_text('#mcCamState'),p.inner_text('#mcLog'))
  assert p.evaluate('!!window.camStream')

  p.evaluate("window.previous=window.camStream")
  channels=[]
  p.route_web_socket('**/leap',lambda ws: channels.append(ws))
  c('mcLeap')
  for _ in range(20):
   if channels:break
   p.wait_for_timeout(100)
  assert channels
  p.wait_for_function("previous.getTracks().every(t=>t.readyState==='ended') && camStream!==previous")
  p.wait_for_function("/320×240.*認識 [1-9][0-9]* fps/.test(document.querySelector('#mcCamState').textContent)")
  assert p.evaluate("camStream.getVideoTracks()[0].getSettings().frameRate<=15")
  print('combined',p.inner_text('#mcCamState'))
  hand=dict(id=1,side='right',confidence=1,grab=0,pinch=0,
    palm=dict(position=[120,150,-180],normal=[0,-1,0],direction=[0,0,-1]),
    arm=dict(elbow=[200,100,50],wrist=[145,150,-135]))
  def feed(i):
   hand['fingers']=[[[120+f*10,150-(j*j)*i*.25,-155-22*j] for j in range(5)] for f in range(5)]
   channels[0].send(json.dumps(dict(type='frame',hands=[hand])))
   p.wait_for_timeout(45)
  for i in range(6):feed(i)
  c('mcFront')
  c('mcRecord')
  p.wait_for_selector('#timeline:not([data-countdown])')
  for i in range(36):feed(i%16)
  print(p.inner_text('#mcLeapState'),p.inner_text('#mcRates'))
  assert int(p.inner_text('#mcRates').split()[1])>3
  # The old one-second timeout relaxed the entire arm during these gaps.
  p.wait_for_timeout(450)
  channels[0].send(json.dumps(dict(type='frame',hands=[])))
  p.wait_for_timeout(1450)
  assert '右 保持' in p.inner_text('#mcLeapState') and '左 待機' in p.inner_text('#mcLeapState')
  channels[0].send(json.dumps(dict(type='status',service=True,device=False)))
  p.wait_for_timeout(450)
  for i in range(8):feed(i)
  p.keyboard.press('Space')
  c('mcLive')
  p.get_by_text('腕・手指の調整',exact=True).click()
  p.select_option('#mcLost','drop')
  p.fill('#mcDelay','0.4')
  p.locator('#mcDelay').blur()
  for i in range(8):feed(i)
  assert '右 追従' in p.inner_text('#mcLeapState')
  p.wait_for_timeout(850)
  assert '右 待機' in p.inner_text('#mcLeapState')
  # Mirror remains available, and changing it releases the previous side at once.
  p.select_option('#mcLost','hold')
  for i in range(8):feed(i)
  assert '左 待機 / 右 追従' in p.inner_text('#mcLeapState')
  p.locator('#mcSameHand').uncheck()
  for i in range(8):feed(i)
  assert '左 追従 / 右 待機' in p.inner_text('#mcLeapState')
  p.locator('#mcSameHand').check()
  for i in range(8):feed(i)
  assert '左 待機 / 右 追従' in p.inner_text('#mcLeapState')
  p.select_option('#mcLost','drop')
  assert p.locator('#mcMirror').is_checked()
  c('mcOff')
  assert p.evaluate("camStream.getTracks().every(t=>t.readyState==='ended')")
  with p.expect_download() as dl:c('tlProjectCopy')
  timeline=json.loads(dl.value.path().read_bytes())['timeline']
  assert timeline['tracking']['Lost']=='drop' and timeline['tracking']['Delay']=='0.4'
  assert timeline['tracking']['SameHand'] is True
  take=timeline['takes'][0]
  assert len(take['frames'])>4
  assert any(abs(take['frames'][0][i]-take['frames'][-1][i])>.01 for i in range(105,165))
  # Compare the right upper arm, forearm, wrist and fingers.
  frames=take['frames']
  def arm(f):return f[25:29]+f[97:165]
  import math
  hold=[arm(f) for f in frames if frames[-1][0]-2.2<f[0]<frames[-1][0]-.6]
  assert len(hold)>4
  delta=max(math.dist(hold[0],pose) for pose in hold)
  print('pose change while missing',delta)
  assert delta<.05
  assert math.dist(hold[-1],arm(frames[-1]))>.05
  print("mock hand frames",len(take['frames']))
  # Starting Leap first should request the compact mode on the very first camera open.
  c('mcLeap')
  c('mcCam')
  p.wait_for_function("/320×240.*認識 [1-9][0-9]* fps/.test(document.querySelector('#mcCamState').textContent)")
  print('Leap first',p.inner_text('#mcCamState'))
  assert p.evaluate("camStream.getVideoTracks()[0].getSettings().frameRate<=15")
  c('mcOff')
  assert p.evaluate("camStream.getTracks().every(t=>t.readyState==='ended')")
  assert not errors,errors
  b.close()
  print('PASS')
finally:
 server.terminate();server.wait()

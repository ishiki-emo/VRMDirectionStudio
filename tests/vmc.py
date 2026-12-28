# 模擬の VMC 送信で、姿勢・表情・収録・再生・保存を確かめる。実機やマイクは使わない
import os,subprocess,json,socket,struct,math,threading,time,random
from playwright.sync_api import sync_playwright
PORT=random.randint(42000,52000)
def s(t):
 b=t.encode()+b'\0';return b+b'\0'*(-len(b)%4)
def msg(a,*v):return s(a)+s(','+''.join('s' if isinstance(x,str) else 'f' for x in v))+b''.join(s(x) if isinstance(x,str) else struct.pack('>f',x) for x in v)
def bundle(*m):return s('#bundle')+b'\0'*8+b''.join(struct.pack('>i',len(x))+x for x in m)
def rot(axis,deg):
 a=math.radians(deg)/2;return [math.sin(a)*(axis==i) for i in range(3)]+[math.cos(a)]
pose=dict(head=0,arm=-70,knee=0,hip=0,x=0,joy=0,a=0);running=True
def sender():
 u=socket.socket(socket.AF_INET,socket.SOCK_DGRAM)
 while running:
  B=lambda n,q,p=(0,0,0):msg('/VMC/Ext/Bone/Pos',n,*map(float,p),*q)
  u.sendto(bundle(B('Hips',rot(1,pose['hip']),(pose['x'],1,0)),B('Head',rot(1,pose['head'])),B('RightUpperArm',rot(2,pose['arm'])),B('LeftShoulder',rot(2,8)),B('LeftLowerLeg',rot(0,pose['knee']))),('127.0.0.1',PORT))
  u.sendto(bundle(msg('/VMC/Ext/Blend/Val','Joy',float(pose['joy'])),msg('/VMC/Ext/Blend/Val','A',float(pose['a'])),msg('/VMC/Ext/Blend/Apply')),('127.0.0.1',PORT))
  time.sleep(1/60)
server=subprocess.Popen(['node','studio.mjs','--no-open'],stdout=subprocess.PIPE,encoding='utf8')
try:
 url=server.stdout.readline().split()[-1]
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
  p=b.new_page(viewport={'width':1440,'height':900});p.set_default_timeout(18000)
  errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(url);p.wait_for_selector('#story');c=lambda i:p.locator('#'+i).click()
  c('timelineOpen');c('mcTab')
  p.fill('#mcVmcPort',str(PORT));p.locator('#mcVmcPort').blur();c('mcVmc')
  p.wait_for_function("/送信待ち/.test(document.querySelector('#mcVmcState').textContent)")
  assert p.locator('#mcRecord').is_disabled()
  threading.Thread(target=sender,daemon=True).start()
  p.wait_for_function("/受信 [1-9]/.test(document.querySelector('#mcVmcState').textContent)")
  p.locator('#mcVmcLegs').check();p.wait_for_timeout(600);print(p.inner_text('#mcVmcState'))
  if os.getenv('VMC_OUT'):p.screenshot(path=os.environ['VMC_OUT']+'-a.png')
  pose.update(head=35,arm=-20,knee=40,joy=1);p.wait_for_timeout(700)
  if os.getenv('VMC_OUT'):p.screenshot(path=os.environ['VMC_OUT']+'-b.png')
  # 向きを変えた送信元を正面として登録
  pose.update(hip=60,x=.4);p.wait_for_timeout(400);c('mcCal');p.wait_for_timeout(500);assert '正面' in p.inner_text('#mcLog')
  p.wait_for_function("!document.querySelector('#mcRecord').disabled");c('mcRecord')
  p.wait_for_selector('#timeline:not([data-countdown])')
  for i in range(16):pose.update(head=35*math.cos(i/3),a=i%2,x=.4+i*.01);time.sleep(.1)
  c('mcRecord');p.wait_for_function("/記録しました/.test(document.querySelector('#mcLog').textContent)")
  c('mcOff');assert p.inner_text('#mcVmcState')==''
  # 停止でポートが空く
  t=socket.socket(socket.AF_INET,socket.SOCK_DGRAM);time.sleep(.2);t.bind(('127.0.0.1',PORT));t.close()
  with p.expect_download() as dl:c('tlProjectCopy')
  path=dl.value.path();data=json.loads(path.read_bytes());take=data['timeline']['takes'][0]
  assert 'leftLowerLeg' in take['extra'] and 'leftShoulder' in take['extra']
  f=take['frames'];tail=len(take['extra'])*4+3;print('frames',len(f),'extra',len(take['extra']))
  at=len(f[0])-tail+4*take['extra'].index('leftLowerLeg');assert abs(abs(f[-1][at])-math.sin(math.radians(20)))<.02,f[-1][at:at+4]
  # 腰は正面登録後なので回転が打ち消され、移動だけが残る
  assert abs(f[0][4])>.999;assert .05<math.dist(f[-1][-3:],[0,0,0])<.25,f[-1][-3:]
  joy=take['frames'][-1][1+(7+34)*4+take['names'].index('happy')];assert joy>.99,joy
  heads=[x[1+4*4+1] for x in f];assert max(heads)-min(heads)>.4
  assert data['timeline']['tracking']['VmcPort']==str(PORT) and 'VmcLan' not in data['timeline']['tracking']
  # 保存したファイルを開き直して再生
  p.set_input_files('#tlFile',files=[dict(name='vmc.json',mimeType='application/json',buffer=path.read_bytes())]);p.wait_for_timeout(1200)
  assert p.locator('#mcTake').input_value()=='1',p.inner_text('#timeline')[-300:]
  c('tlHome');p.wait_for_timeout(300);c('tlPlay');p.wait_for_timeout(500)
  if os.getenv('VMC_OUT'):p.screenshot(path=os.environ['VMC_OUT']+'-c.png')
  # 使用中のポートは理由を出して止まる
  t=socket.socket(socket.AF_INET,socket.SOCK_DGRAM);t.setsockopt(socket.SOL_SOCKET,getattr(socket,'SO_EXCLUSIVEADDRUSE',socket.SO_REUSEADDR),1);t.bind(('127.0.0.1',PORT))
  running=False;c('mcTab');c('mcVmc')
  p.wait_for_function("/使用中/.test(document.querySelector('#mcVmcState').textContent)");assert p.inner_text('#mcVmc')=='VMC 受信 ON';t.close()
  assert not errors,errors
  b.close();print('PASS')
finally:
 running=False;server.terminate();server.wait()

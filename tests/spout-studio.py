# 画面の映像が Spout に届き、停止で名前が消えることを確かめる（Windows）
import os,subprocess,json,struct,tempfile,base64,sys
from playwright.sync_api import sync_playwright
if os.name!='nt':print('SKIP');sys.exit(0)
server=subprocess.Popen(['node','studio.mjs','--no-open'],stdout=subprocess.PIPE,encoding='utf8')
tmp=tempfile.mktemp(suffix='.bgra')
def names():return json.loads(subprocess.check_output(['node','tests/spout.mjs','--list'],encoding='utf8'))
def grab(name):
 subprocess.check_call(['node','tests/spout.mjs',name,tmp]);d=open(tmp,'rb').read();os.remove(tmp)
 w,h=struct.unpack('<II',d[:8]);return w,h,d[8:]
def text(p):return p.inner_text('#spoutStatus')
try:
 url=server.stdout.readline().split()[-1]
 before=names()
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
  p=b.new_page(viewport={'width':1440,'height':900});p.set_default_timeout(20000)
  errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(url);p.wait_for_selector('#spoutOpen');p.wait_for_timeout(1500)
  def start(size,rate):
   p.select_option('#spoutSize',size);p.select_option('#spoutRate',rate);p.click('#spoutToggle')
   p.wait_for_function("/コマ\\/秒/.test(document.querySelector('#spoutStatus').textContent)")
   p.wait_for_timeout(3200)
  p.click('#spoutOpen');start('1920','30')
  print('撮影画面 1920/30',text(p))
  added=[n for n in names() if n not in before];assert len(added)==1,added
  w,h,data=grab(added[0]);assert (w,h)==(1920,1200),(w,h)
  # 画面のキャンバスと見比べる。動く場面なので小さく縮めて差を取る
  shot=p.evaluate("""()=>{const c=document.querySelector('body>canvas'),k=document.createElement('canvas');k.width=48;k.height=30;const g=k.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(c,0,0,48,30);return [...g.getImageData(0,0,48,30).data]}""")
  diff=0
  for y in range(30):
   for x in range(48):
    for c in range(3):
     total=sum(data[(((y*40+dy)*w)+x*40+dx)*4+2-c] for dy in (5,20,35) for dx in (5,20,35))/9
     diff+=abs(total-shot[(y*48+x)*4+c])
  diff/=30*48*3;print('画面との平均差',round(diff,1));assert diff<14
  assert min(data[3::4001*4])==255
  p.click('#spoutToggle');p.wait_for_timeout(400);assert names()==before
  start('1280','60');print('撮影画面 1280/60',text(p));p.click('#spoutClose')
  # タイムライン：テロップの有無が映像に反映される
  p.click('#timelineOpen');p.click('#tlFxTab');p.click('#tlBroadcast summary');p.click('#tlBroadcastOn')
  p.fill('#tlBoard_title','朝の話題');p.press('#tlBoard_title','Enter')
  r=p.locator('#tlLane').bounding_box();p.mouse.click(r['x']+16+(r['width']-32)*14/60,r['y']+24)
  assert '●' in p.inner_text('#tlSpout');p.wait_for_timeout(900)
  on=grab(added[0]);p.click('#tlSpout');p.locator('#spoutText').uncheck();p.wait_for_timeout(600);off=grab(added[0])
  assert on[:2]==off[:2]
  changed=sum(abs(on[2][i]-off[2][i])>60 for i in range(0,len(on[2]),4*37));print('テロップの差',changed);assert changed>200
  open(os.environ['SPOUT_OUT'],'wb').write(struct.pack('<II',*on[:2])+on[2]) if os.getenv('SPOUT_OUT') else None
  print('タイムライン',text(p))
  if os.getenv('SPOUT_OUT'):p.screenshot(path=os.environ['SPOUT_OUT']+'.png')
  # ページを閉じても名前を残さない
  p.close();b.close()
 import time;time.sleep(.6)
 assert names()==before;assert not errors,errors
 print('PASS')
finally:
 server.terminate();server.wait()

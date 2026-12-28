from playwright.sync_api import sync_playwright
from pathlib import Path
import math,json,os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
 p=b.new_page(viewport={'width':1366,'height':768},offline=True)
 p.set_default_timeout(60000)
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

 def drag(dx,dy,button='left',alt=False):
  r=p.locator('body > canvas').bounding_box()
  x=r['x']+r['width']/2;y=r['y']+r['height']/2
  p.mouse.move(x,y)
  if alt:p.keyboard.down('Alt')
  p.mouse.down(button=button)
  p.mouse.move(x+dx,y+dy,steps=5)
  p.mouse.up(button=button)
  if alt:p.keyboard.up('Alt')
 def save():
  with p.expect_download() as dl:c('tlProjectCopy')
  return json.loads(dl.value.path().read_text())['timeline']['keys']
 def mode(name):p.locator('[data-mode='+name+']').click()
 def put():
  key('k');key('ArrowRight')
 put()
 mode('orbit');drag(130,55);put()
 p.wait_for_timeout(200)

 mode('pan');drag(33,-20);put()
 mode('roll');drag(22,0);put()
 drag(-60,0,alt=True);put()
 drag(10,20,'right');put()
 drag(30,40,'middle');put()
 drag(0,-35,'right',True);put()
 key('f');put()
 keys=save()
 assert len(keys)==9
 def d(a,b,field='pos'):return math.dist(keys[a][field],keys[b][field])
 def radius(i):return math.hypot(*keys[i]['pos'])
 print([round(radius(i),4) for i in range(9)])
 assert abs(radius(0)-radius(1))<1e-6 and d(0,1)>.1
 assert d(1,2)<1e-6 and d(1,2,'rot')>.01
 assert d(2,3)<1e-6 and d(2,3,'rot')>.01
 assert abs(radius(3)-radius(4))<1e-6 and d(3,4)>.1
 assert d(4,5)<1e-6 and d(4,5,'rot')>.01
 assert d(5,6)>.01 and d(5,6,'rot')<1e-6
 assert radius(7)<radius(6)
 assert d(7,8)<1e-6 and d(7,8,'rot')>.001
 c('tlNew')
 key('k');c('tlLast')
 mode('orbit');drag(-180,-50);key('k')
 lane=p.locator('#tlLane').bounding_box()
 p.mouse.click(lane['x']+lane['width']/2,lane['y']+24)
 key('k')
 keys=save()
 assert len(keys)==3 and keys[1]['at']==900
 assert abs(radius(1)-radius(0))<1e-6
 assert d(0,1)>.1 and abs(d(0,1)-d(1,2))<1e-6
 c('tlClose')
 assert not errors,errors
 b.close()
 print('PASS')

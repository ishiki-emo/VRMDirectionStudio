"""New shows start in 16:9 at any window size, saved shows keep their ratio."""
from playwright.sync_api import sync_playwright
import json,os
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
 p=b.new_page(viewport=dict(width=1700,height=800));p.set_default_timeout(20000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:d.accept())
 url='http://127.0.0.1:31000/';p.route('**/*',lambda r:r.fulfill(path='Emo-MorningStudio.html',content_type='text/html') if r.request.url==url else r.abort())
 p.goto(url);p.wait_for_selector('#story');p.click('#timelineOpen');p.wait_for_timeout(500)
 def ratio():
  r=p.locator('body > canvas').bounding_box();return r['width']/r['height']
 def save():
  with p.expect_download() as d:p.click('#tlProjectCopy')
  return json.loads(d.value.path().read_bytes())
 def spec():
  p.click('#tlExport');t=p.inner_text('#tlSpec');p.click('#tlDismiss');return t
 doc=save();assert doc['timeline']['aspect']=='wide' and p.input_value('#tlAspect')=='wide'
 assert abs(ratio()-16/9)<.01,ratio()
 t=spec();assert '1920 × 1080' in t and '16:9 ではない' not in t,t
 doc['timeline']['aspect']='screen'
 p.set_input_files('#tlFile',dict(name='old.morning.json',mimeType='application/json',buffer=json.dumps(doc).encode()))
 p.wait_for_function("document.querySelector('#tlStatus').textContent.includes('開きました')")
 assert save()['timeline']['aspect']=='screen' and abs(ratio()-16/9)>.02
 assert '16:9 ではない' in spec()
 p.click('#tlNew');p.wait_for_timeout(500)
 assert save()['timeline']['aspect']=='wide' and abs(ratio()-16/9)<.01
 assert not errors,errors
 print('PASS new shows 16:9, saved ratio kept, export warning');b.close()

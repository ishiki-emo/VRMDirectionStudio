"""Check mouth lines and the VRM outline mask. Needs Emo-MorningStudio.html with a VRoid face."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os

with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
 p=b.new_page(viewport=dict(width=1440,height=960),offline=True)
 p.set_default_timeout(20000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda m:errors.append(m.text[:500]) if m.type=='error' else None)
 def panel():
  p.goto((Path(__file__).resolve().parents[1]/'Emo-MorningStudio.html').as_uri())
  p.wait_for_selector('#story');p.click('#toggle');p.click('#showInk')
 def saved():p.wait_for_function("document.querySelector('#matSaved').textContent.includes('自動保存しました')")
 def put(k,v):
  p.locator('#ink-'+k).evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'))}",v);saved()
 def value(k):return float(p.input_value('#ink-'+k))
 def item(word):return next(v for v,t in p.locator('#inkTarget option').evaluate_all('a=>a.map(o=>[o.value,o.text])') if word in t and v.startswith('m'))
 panel()
 p.select_option('#inkStyle','anime');saved()
 assert value('mouth')==1 and value('mask')==1
 assert p.is_visible('#ink-mouth') and p.is_visible('#ink-mask')
 put('mouth','0');put('mask','.4');p.wait_for_timeout(300)
 p.select_option('#inkStyle','soft');saved();assert value('mouth')==0
 # A knit has neither lips nor a width mask.
 p.select_option('#inkTarget',item('AD_Knit'));p.select_option('#inkStyle','pen');saved()
 assert not p.is_visible('#ink-mouth') and not p.is_visible('#ink-mask')
 p.select_option('#inkTarget',item('Face_00_SKIN'));p.select_option('#inkStyle','pen');saved()
 assert p.is_visible('#ink-mouth') and p.is_visible('#ink-mask')
 # A converted shader keeps the mask of the source material.
 key=p.input_value('#inkTarget')
 p.click('#showMat');p.select_option('#matSelect',key[1:]);p.select_option('#matShader','standard');saved()
 p.click('#matInk');assert p.is_visible('#ink-mask');p.wait_for_timeout(300)
 panel();assert value('mouth')==0 and value('mask')==.4
 # Looks saved by earlier versions do not change until the user asks.
 n=p.evaluate("""()=>{let n=0;for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);let v;try{v=JSON.parse(localStorage[k])}catch{continue}
  const ink=v?.changes?.find?.(e=>e?.[0]==='ink');if(!ink)continue
  delete ink[1].mask;delete ink[1].mouth;localStorage[k]=JSON.stringify(v);n++}return n}""")
 assert n==1,n
 panel();assert value('mouth')==1 and value('mask')==0
 assert not errors,errors[:2]
 print('PASS mouth lines, width mask, shader switch, persistence and older looks')
 b.close()

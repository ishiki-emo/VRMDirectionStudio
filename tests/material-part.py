"""Check manual part selection in an offline browser. Needs Emo-MorningStudio.html."""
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
  p.wait_for_selector('#story');p.click('#toggle');p.click('#showMat')
 def mat(word):
  p.select_option('#matSelect',next(v for v,t in p.locator('#matSelect option').evaluate_all('a=>a.map(o=>[o.value,o.text])') if word in t and '輪郭' not in t))
 def saved():p.wait_for_function("document.querySelector('#matSaved').textContent.includes('自動保存しました')")
 def part(v):p.select_option('#matPart',v);saved()
 def rim():return float(p.input_value('#edit-studioRim'))
 def group(word):return p.locator('#inkTarget option').evaluate_all("(a,w)=>a.find(o=>o.text.includes(w)).parentElement.label",word)
 panel()
 mat('Hair_');assert p.input_value('#matPart')=='' and rim()==1
 assert '髪' in p.locator('#matPart option').first.text_content()
 mat('AD_Denim');assert group('AD_Denim')=='衣装ほか'
 part('hair');assert rim()==.2 and group('AD_Denim')=='髪'
 p.locator('#edit-studioRim').evaluate("e=>{e.value='.35';e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'))}");saved()
 p.select_option('#matShader','standard');saved();assert rim()==.2 and p.input_value('#matPart')=='hair'
 p.select_option('#matShader','original');saved();assert rim()==.35
 p.wait_for_timeout(300);panel()
 mat('AD_Denim');assert p.input_value('#matPart')=='hair' and rim()==.35 and group('AD_Denim')=='髪'
 for v in ('face','cloth','hair'):part(v);p.wait_for_timeout(150)
 assert rim()==.2
 p.click('#resetMat');saved();assert p.input_value('#matPart')=='' and rim()==1 and group('AD_Denim')=='衣装ほか'
 part('face');p.click('#resetAllMat');saved();assert p.input_value('#matPart')==''
 assert not errors,errors[:2]
 print('PASS part selection, rim share, shader switch, persistence and reset')
 b.close()

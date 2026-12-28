"""Exercise independent line styles in a temporary offline browser profile."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os

with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
 p=b.new_page(viewport=dict(width=1440,height=960),offline=True)
 p.set_default_timeout(12000)
 errors=[]
 p.on('pageerror',lambda e:(print(e),errors.append(str(e))))
 p.on('console',lambda m:errors.append(m.text[:500]) if m.type=='error' else None)
 p.goto(Path('Emo-MorningStudio.html').resolve().as_uri())
 def click(id):p.click('#'+id)
 def choose(id,value):p.select_option('#'+id,value)
 def select(value):choose('inkTarget',value)
 def style(value):choose('inkStyle',value)
 def saved():expect(p.locator('#matSaved')).to_contain_text('自動保存しました')
 def openInk():
  p.wait_for_selector('#story')
  click('toggle');click('showInk')
 def image(name):
  p.wait_for_timeout(300)
  if os.getenv('INK_SHOTS'):p.screenshot(path='private/ink-'+name+'.jpg',quality=92)
 openInk()
 options=p.locator('#inkTarget option').evaluate_all('a=>a.map(o=>[o.value,o.text])')
 print(options)
 def item(word):return next(k for k,v in options if word in v)
 hair=item('Hair_');knit=item('AD_Knit');body=item('M_Body')
 style('off')
 image('off')
 select('hair');style('pen');p.fill('#ink-width','3.9')
 p.fill('#ink-pigment','#ae1745')
 image('hair')
 select('body');style('anime')
 select(body);style('off')
 select('cloth');style('soft')
 select(knit);style('anime')
 p.fill('#ink-width','1.25')
 saved()
 select('');assert p.input_value('#inkStyle')=='off'
 select(hair);assert p.input_value('#inkStyle')=='inherit'
 assert '髪から継承' in p.inner_text('#inkInfo')
 style('original')
 click('inkReset')
 select('hair');assert p.input_value('#ink-pigment')=='#ae1745'
 p.hover('#inkCompare');p.mouse.down();p.mouse.up()
 image('multi')
 p.reload();openInk()
 select('hair');assert p.input_value('#ink-width')=='3.9'
 select(body);assert p.input_value('#inkStyle')=='off'
 click('inkReset');assert '体・肌から継承' in p.inner_text('#inkInfo')
 click('showMat')
 choose('matSelect',knit[1:]);choose('matShader','standard');saved()
 click('matInk')
 assert p.input_value('#inkTarget')==knit and p.is_visible('#ink-width')
 select('hair')
 click('timelineOpen')
 click('tlLightTab');click('tlMatTab');click('matInk')
 assert p.input_value('#inkTarget')==knit and p.input_value('#ink-width')=='1.25'
 p.fill('#ink-folds','0.21');saved()
 image('timeline')
 click('tlClose')
 if not p.is_visible('#panel'):click('toggle')
 click('showInk')
 assert p.input_value('#ink-folds')=='0.21'
 p.once('dialog',lambda d:d.accept())
 click('inkClear');style('original');saved()
 assert not errors,errors[:2]
 print('PASS per-material and group ink, inheritance, persistence, shader, timeline and reset')
 b.close()

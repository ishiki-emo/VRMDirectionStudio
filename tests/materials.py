"""Check shader rendering and per-VRM memory in an isolated browser and library."""
from pathlib import Path
import json, os, shutil, subprocess, tempfile
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
 lib=Path(tmp)
 shutil.copytree(root/'private/studio-library/links',lib/'links')
 original=Path(json.loads((lib/'links/knit.json').read_text(encoding='utf8'))['file'])
 env=dict(os.environ,MORNING_STUDIO_LIBRARY=tmp)
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
 p=b.new_page(viewport={'width':1440,'height':900})
 p.set_default_timeout(60000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda m:errors.append(m.text[:450]) if m.type=='error' else None)
 def mat(name):
  labels=p.locator('#matSelect option').all_text_contents()
  i=next(i for i,n in enumerate(labels) if name in n and '輪郭' not in n)
  p.select_option('#matSelect',index=i)
 def edit(key,value):
  p.locator('#edit-'+key).evaluate("""(el,v)=>{el.value=v;el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'))}""",value)
  saved()
 def saved():
  p.wait_for_function("document.querySelector('#matSaved').innerText.includes('自動保存しました')")
 def shader(name):
  p.select_option('#matShader',name)
  saved()
  p.wait_for_timeout(270)
 def panel():
  p.wait_for_selector('#toggle')
  p.click('#toggle');p.click('#showMat')
  mat('Grass')
 for i in range(2):
  cmd=['node','studio.mjs','--no-open']
  if i:cmd+=['--stage','office']
  server=subprocess.Popen(cmd,cwd=root,env=env,stdout=subprocess.PIPE)
  try:
   p.goto(server.stdout.readline().decode().split()[-1])
   if i:p.click('#tlClose')
   panel()
   if not i:
    p.click('#showShade')
    assert p.get_attribute('#sweepSwitch','aria-pressed')=='false'
    p.click('[data-sweep="anime"]');saved()
    p.locator('#sweepAngle').evaluate("e=>{e.value='24';e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'))}")
    saved()
    p.click('#sweepSwitch');saved()
    assert p.get_attribute('#sweepSwitch','aria-pressed')=='false'
    p.click('#sweepSwitch');saved()
    p.click('#showMat')
    edit('opacity','.16')
    shader('glass')
    edit('ior','1.62')
    edit('thickness','.0037')
    for name in ('toon','standard','physical','unlit','original'):shader(name)
    assert p.input_value('#edit-opacity')=='0.16'
    shader('glass')
    assert p.input_value('#edit-ior')=='1.62'
    mat('AD_Knit')
    shader('standard')
    edit('metalness','.32')
    shader('toon')
    edit('shadeColorFactor','#76bbae')
    p.click('#showInk')
    p.select_option('#inkStyle','pen')
    for field,amount in [('locks','1.43'),('folds','1.16')]:
     p.locator('#ink-'+field).evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'))}",amount)
     saved()
    p.locator('#ink-width').evaluate("e=>{e.value='2.93';e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'))}")
    saved()
    p.hover('#inkCompare');p.mouse.down()
    assert p.get_attribute('#inkCompare','aria-pressed')=='true'
    p.mouse.up()
    p.wait_for_selector('#inkCompare[aria-pressed=false]')
    p.click('#showShade')
    p.click('[data-shade="double"]')
    assert p.get_attribute('#haloSwitch','aria-pressed')=='false'
    p.click('[data-halo="anime"]');saved()
    assert p.get_attribute('#eyeSwitch','aria-pressed')=='false'
    p.click('[data-eye="star"]');saved()
    p.locator('#eyeTravel').evaluate("e=>{e.value='82';e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'))}")
    saved()
    p.click('#eyeSwitch');saved()
    assert p.get_attribute('#eyeSwitch','aria-pressed')=='false'
    p.click('#eyeSwitch');saved()
    p.locator('#haloWidth').evaluate("e=>{e.value='7';e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'))}")
    saved()
    p.click('#haloSwitch');saved()
    assert p.get_attribute('#haloSwitch','aria-pressed')=='false'
    p.click('#haloSwitch');saved()
    p.click('#shadeSwitch')
    assert p.get_attribute('#shadeSwitch','aria-pressed')=='false'
    p.click('#shadeSwitch')
    with p.expect_download() as d:p.click('#photo')
    assert d.value.path().read_bytes()[:4]==b'\x89PNG'
    assert len(list((lib/'materials').glob('*.json')))==1
   else:
    assert p.input_value('#matShader')=='glass'
    assert p.input_value('#edit-thickness')=='0.0037'
    assert p.get_attribute('#sweepSwitch','aria-pressed')=='true' and p.input_value('#sweepAngle')=='24'
    assert p.input_value('#inkStyle')=='pen' and p.input_value('#ink-width')=='2.93'
    assert p.input_value('#ink-locks')=='1.43' and p.input_value('#ink-folds')=='1.16'
    assert p.get_attribute('#haloSwitch','aria-pressed')=='true' and p.input_value('#haloWidth')=='7'
    assert p.get_attribute('#eyeSwitch','aria-pressed')=='true' and p.input_value('#eyeTravel')=='82'
    mat('Iris')
    for name in ('standard','unlit','toon','original'):shader(name)
    mat('Hair')
    for name in ('standard','unlit','toon','original'):shader(name)
    mat('AD_Knit')
    assert p.input_value('#matShader')=='toon'
    assert p.input_value('#edit-shadeColorFactor')=='#76bbae'
    shader('standard')
    assert p.input_value('#edit-metalness')=='0.32'
    shader('unlit')
    shader('physical')
    p.click('#resetMat');saved()
    mat('Grass')
    assert p.input_value('#matShader')=='glass'
    p.click('#resetAllMat');saved()
    assert p.input_value('#inkStyle')=='original'
    assert p.get_attribute('#sweepSwitch','aria-pressed')=='false'
    assert p.get_attribute('#eyeSwitch','aria-pressed')=='false'
    assert p.get_attribute('#haloSwitch','aria-pressed')=='false'
    assert p.input_value('#matShader')=='original'
    assert json.loads(next((lib/'materials').glob('*.json')).read_text())['changes']==[]
  finally:
   server.terminate();server.wait()
 print('PASS launcher shader restore and reset')
 p.goto((root/'Emo-MorningStudio.html').as_uri())
 panel()
 assert p.input_value('#matShader')=='original'
 shader('glass');edit('ior','1.44')
 p.reload();panel()
 assert p.input_value('#edit-ior')=='1.44'
 # Different GLB content with the same filename must not inherit the saved state.
 other=lib/original.name
 data=original.read_bytes()
 end=20+int.from_bytes(data[12:16],'little')
 changed=data[:end].replace(b'"Grass"',b'"Glass"')+data[end:]
 assert changed!=data
 other.write_bytes(changed)
 p.set_input_files('#vrmFile',other)
 p.wait_for_function("document.querySelector('#matSelect').textContent.includes('Glass')")
 p.click('#showMat')
 mat('Glass')
 assert p.input_value('#matShader')=='original'
 p.set_input_files('#vrmFile',original)
 p.wait_for_function("document.querySelector('#matSelect').textContent.includes('Grass')")
 p.click('#showMat')
 mat('Grass')
 assert p.input_value('#edit-ior')=='1.44'
 b.close()
 assert not errors,errors[:3]
 print('PASS standalone reload and same-name isolation')

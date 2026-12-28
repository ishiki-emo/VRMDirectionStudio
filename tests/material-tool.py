"""AI material edits through MCP, with an isolated session and material library."""
from pathlib import Path
import json, os, shutil, subprocess, tempfile
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
 lib=Path(tmp)/'library';lib.mkdir()
 if (root/'private/studio-library/links').exists():
  shutil.copytree(root/'private/studio-library/links',lib/'links')
 env=dict(os.environ,TEMP=tmp,TMP=tmp,TMPDIR=tmp,MORNING_STUDIO_LIBRARY=str(lib))
 studio=subprocess.Popen(['node','studio.mjs','--no-open'],cwd=root,env=env,stdout=subprocess.PIPE)
 mcp=subprocess.Popen(['node','studio-mcp.mjs'],cwd=root,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE)
 try:
  url=studio.stdout.readline().decode().split()[-1]
  def call(tool,fail=False,**args):
   mcp.stdin.write((json.dumps(dict(jsonrpc='2.0',id=1,method='tools/call',params=dict(name='studio_'+tool,arguments=args)))+'\n').encode())
   mcp.stdin.flush()
   r=json.loads(mcp.stdout.readline())['result']
   assert bool(r.get('isError'))==fail,str(r)[:300]
   return r['content'][0]['text'] if fail else r['content'][1]['data'] if tool=='scopes' else json.loads(r['content'][0]['text'])
  b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
  p=b.new_page(viewport=dict(width=1440,height=900))
  p.set_default_timeout(60000)
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  def enter():
   p.wait_for_selector('#story',timeout=90000)
   p.click('#timelineOpen');p.click('#tlAI');p.wait_for_selector('#tlAI.primary')
  def saved():
   p.wait_for_function("document.querySelector('#matSaved').textContent.includes('自動保存しました')")
   return json.loads(next((lib/'materials').glob('*.json')).read_text(encoding='utf8'))['changes']
  p.goto(url);enter()
  base=call('material')
  assert base['undoSteps']==0 and base['materials']
  knit=next(m for m in base['materials'] if 'shadeColorFactor' in m['fields'] and 'AD_Knit' in m['name'])
  key=dict(material=knit['material'],name=knit['name'])
  hair=next(m for m in base['materials'] if 'Hair' in m['name'] and '輪郭' not in m['name'])
  before=call('scopes')
  def one(state,m,f):return state['materials'][m['material']]['fields'][f]

  # Every bad batch is rejected before anything changes.
  good=dict(key,values=dict(shadeColorFactor='#3050c0'))
  for bad in (dict(key,name='other',values=dict(color='#ffffff')),dict(material=9999,name='x',values=dict(color='#ffffff')),
   dict(material=hair['material'],name=hair['name'],values=dict(shadingToonyFactor=7)),
   dict(material=hair['material'],name=hair['name'],values=dict(transmission=.5))):
   if bad['material']==key['material']:call('material',True,edits=[bad])
   else:call('material',True,edits=[good,bad])
  call('material',True,edits=[dict(key,values=dict(shadeColorFactor='blue'))])
  call('material',True,edits=[dict(key,values=dict(unknown=1))])
  call('material',True,undo=True)
  assert call('material')==base

  state=call('material',edits=[dict(key,values=dict(shadeColorFactor='#3050c0',color='#80a0ff')),dict(material=hair['material'],name=hair['name'],values=dict(studioRim=.3))])
  assert one(state,knit,'shadeColorFactor')['value']=='#3050c0' and one(state,hair,'studioRim')['value']==.3 and state['undoSteps']==1
  assert call('scopes')!=before
  assert [c[0] for c in saved() if isinstance(c[0],int)]
  assert p.locator('#undoAiMat').evaluate('e=>!e.hidden')
  # Undo restores every value and leaves nothing behind in the saved file.
  assert call('material',undo=True)==base
  assert not [c for c in saved() if isinstance(c[0],int)]
  print('PASS edit, reject, undo')

  # A field changed by hand after the AI edit is kept.
  call('material',edits=[dict(key,values=dict(shadeColorFactor='#3050c0',shadingToonyFactor=.5))])
  p.click('#tlLightTab');p.click('#tlMatTab')
  p.select_option('#matSelect',index=knit['material'])
  assert p.input_value('#edit-shadeColorFactor')=='#3050c0'
  p.locator('#edit-shadeColorFactor').evaluate("e=>{e.value='#c04030';e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'))}")
  p.click('#undoAiMat')
  state=call('material')
  assert one(state,knit,'shadeColorFactor')['value']=='#c04030'
  assert one(state,knit,'shadingToonyFactor')==one(base,knit,'shadingToonyFactor')
  # A manual reset clears the AI history.
  call('material',edits=[good])
  p.click('#resetMat')
  assert call('material')==base
  # Saved edits come back after a reload.
  call('material',edits=[good]);saved()
  p.reload();enter()
  assert one(call('material'),knit,'shadeColorFactor')['value']=='#3050c0'
  assert not errors,errors
  print('PASS manual changes, reset, reload')
 finally:
  mcp.terminate();studio.terminate();mcp.wait();studio.wait()

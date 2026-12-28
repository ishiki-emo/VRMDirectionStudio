"""Local Lobby.glb integration test. Requires a registered lobby and knit."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,json,subprocess,tempfile

root=Path(__file__).resolve().parents[1]
glb=json.loads((root/'private/studio-library/glbs/lobby.json').read_text(encoding='utf8'))['file']
with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
 spec=Path(tmp)/'job.json'
 spec.write_text(json.dumps({'stage':'lobby-astra','timeOfDay':'evening','name':'Lobby'}),encoding='utf8')
 proc=subprocess.Popen(['node','studio.mjs','--no-open','--job',str(spec)],cwd=root,stdout=subprocess.PIPE)
 try:
  url=proc.stdout.readline().decode().split()[-1]
  b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
  p=b.new_page(viewport={'width':1440,'height':900})
  p.set_default_timeout(90000)
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('console',lambda m:errors.append(m.text[:400]) if m.type=='error' or 'ライトマップを読めません' in m.text else None)
  requests=[]
  p.on('request',lambda r:requests.append(r.url) if r.url.startswith('http') else None)
  p.goto(url)
  p.wait_for_selector('#tlLook')
  assert p.input_value('#locationPick')=='lobby-astra'
  def save():
   with p.expect_download() as d:p.click('#tlProjectCopy')
   return d.value.path().read_bytes()
  def shot(id):
   p.wait_for_timeout(550)
   p.locator('body > canvas').screenshot(path=str(root/'captures'/('Lobby'+id+'.png')))
  assert p.input_value('#tlTimeOfDay')=='evening'
  for period in ['day','morning']:
   p.select_option('#tlTimeOfDay',period)
   assert p.input_value('#lobbyTime')==period
  shot('Astra')
  p.select_option('#tlTimeOfDay','night')
  p.click('#tlUndo')
  assert p.input_value('#tlTimeOfDay')=='morning'
  p.click('#tlRedo')
  assert p.input_value('#tlTimeOfDay')=='night'
  p.keyboard.press('k')
  astra=save()
  p.click('#tlLook')
  assert p.input_value('#locationPick')=='lobby'
  assert not p.is_visible('#tlTimeOfDay')
  shot('Original')
  original=save()
  a,o=[json.loads(data)['timeline'] for data in [astra,original]]
  assert a['scene']=='lobby-astra' and o['scene']=='lobby'
  assert a['keys']==o['keys'] and len(a['keys'])==1 and a['base']==o['base']
  assert a['timeOfDay']=='night'
  p.click('#tlLook')
  assert p.input_value('#tlTimeOfDay')=='night'
  p.select_option('#tlTimeOfDay','day')
  p.click('#tlLook')
  p.set_input_files('#tlFile',dict(name='astra.json',mimeType='application/json',buffer=astra))
  p.wait_for_function("document.querySelector('#locationPick').value==='lobby-astra'")
  assert p.input_value('#tlTimeOfDay')=='night'
  assert len([r for r in requests if '/library/glbs/' in r])==1
  assert all(r.startswith('http://127.0.0.1:') for r in requests)
  p.locator('#tlLength').evaluate("el=>{el.value='1';el.dispatchEvent(new Event('change'))}")
  p.click('#tlExport')
  p.select_option('#tlResolution','1280')
  p.uncheck('#tlDirect')
  with p.expect_download(timeout=180000) as dl:p.click('#tlEncode')
  assert dl.value.suggested_filename=='Lobby.mp4'
  result=subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=nb_frames','-of','json',dl.value.path()])
  assert json.loads(result)['streams'][0]['nb_frames']=='30'
  p.click('#tlDismiss');p.click('#tlClose')
  assert p.input_value('#lobbyTime')=='night'
  p.select_option('#lobbyTime','day')
  p.click('#timelineOpen')
  assert p.input_value('#tlTimeOfDay')=='day'
  p.click('#tlClose')
  p.click('#programOpen')
  p.select_option('#programStage','lobby-astra')
  p.select_option('#programTime','evening')
  p.click('#programStart')
  p.wait_for_selector('#tlTimeOfDay')
  assert p.input_value('#tlTimeOfDay')=='evening'
  p.click('#tlClose')
  p.select_option('#locationPick','1')
  assert not p.is_visible('#lobbyTime')
  p.wait_for_timeout(400)
  p.select_option('#locationPick','0')
  p.wait_for_timeout(500)
  p.goto((root/'MorningStudio.html').as_uri())
  p.wait_for_selector('#locationPick')
  p.set_input_files('#stageFile',glb)
  p.wait_for_function("document.querySelector('#locationPick').value==='local'")
  p.select_option('#locationPick','local-astra')
  assert p.input_value('#lobbyTime')=='morning'
  p.select_option('#lobbyTime','night')
  p.wait_for_timeout(600)
  assert not errors,errors[:2]
  print('PASS Lobby: A/B, saved keys, project restore, MP4, office/coast and offline file')
  b.close()
 finally:
  proc.terminate();proc.wait()

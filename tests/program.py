"""Exercise job import and library registration in a disposable local library."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, math, os, shutil, struct, subprocess, tempfile, wave

root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
 d=Path(tmp)
 lib=d/'library'
 source=root/'private/studio-library'
 for kind in ('links','templates'):
  if (source/kind).exists():shutil.copytree(source/kind,lib/kind)
 env=dict(os.environ,MORNING_STUDIO_LIBRARY=str(lib))
 def launch(*args):
  return subprocess.Popen(['node',str(root/'studio.mjs'),*args],env=env,cwd=d,stdout=subprocess.PIPE)
 job=d/'素材 1'
 job.mkdir()
 with wave.open(str(job/'音声 1.wav'),'wb') as w:
  w.setparams((1,2,16000,0,'NONE',''))
  w.writeframes(b''.join(struct.pack('<h',int(14000*math.sin(i*.1))) for i in range(32000)))
 (job/'字幕.srt').write_text('1\n00:00:00,100 --> 00:00:01,800\nテスト\n字幕\n',encoding='utf8')
 (job/'job.json').write_text(json.dumps(dict(audio='音声 1.wav',subtitles='字幕.srt',name='番組 1',stage='office')),encoding='utf-8-sig')
 args=['--job','素材 1/job.json','--stage','katsuura']
 check=json.loads(launch(*args,'--check').communicate()[0])
 assert check['stage']=='katsuura' and check['audio']=='音声 1.wav'
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
 errors=[]
 def page(*flags):
  proc=launch(*flags,'--no-open')
  url=proc.stdout.readline().decode().split()[-1]
  p=b.new_page(viewport={'width':1366,'height':768})
  p.on('pageerror',lambda e: (print(e),errors.append(e)))
  p.add_init_script("window.used=false;navigator.mediaDevices.getUserMedia=()=>{window.used=true;throw Error('unexpected device')}")
  p.goto(url)
  p.wait_for_function("document.body.hasAttribute('data-edit')||document.querySelector('#programStatus').innerText.includes('できません')",timeout=60000)
  print(p.text_content('#tlStatus'),p.text_content('#programStatus'))
  assert p.locator('body[data-edit]').count()
  return proc,p
 def save():
  with p.expect_download() as dl:p.click('#tlProjectCopy')
  assert not p.evaluate('window.used')
  return dl.value.suggested_filename,json.loads(dl.value.path().read_text(encoding='utf8'))['timeline']
 proc,p=page(*args)
 try:
  assert p.is_visible('#mcPanel')
  name,t=save()
  assert name=='番組 1.morning.json' and t['length']==t['fps']*2
  assert t['lips']['data'] and t['subtitles'][0]['startMs']==100 and not t['keys']
  assert t['program']['vrm']=='knit' and t['scene']=='0'
  p.keyboard.press('k')
  p.click('#mcCameraTab')
  p.click('#tlCel summary')
  p.click('[data-shade="double"]')
  p.locator('#deepDim').evaluate("el=>{el.value='71';el.dispatchEvent(new Event('input'))}")
  assert p.is_visible('#deepColor')
  p.click('#tlFxTab')
  import base64
  logo=p.evaluate("""()=>{const c=document.createElement('canvas'); c.getContext('2d').fillRect(0,0,25,25);return c.toDataURL().split(',')[1]}""")
  p.set_input_files('#tlMediaFile',dict(name='logo.png',mimeType='image/png',buffer=base64.b64decode(logo)))
  p.wait_for_function("!document.querySelector('#timeline').inert")
  p.click('#tlLogoLeft');p.click('#tlMediaEnd')
  for kind,id in [('stages','夕方'),('profiles','knit'),('templates','朝番組')]:
   p.click('#tlRegisterOpen')
   p.wait_for_selector('#regSave:enabled')
   p.select_option('#regKind',kind)
   if kind!='profiles':p.fill('#regId',id)
   p.click('#regSave')
   p.wait_for_selector('#tlRegister',state='hidden')
   assert (lib/kind/(id+'.json')).exists()
  template=json.loads((lib/'templates/朝番組.json').read_text(encoding='utf8'))
  assert template['stage']=='夕方' and not set(template['settings']).intersection(['subtitles','keys','takes','audio'])
  assert len(template['settings']['logos'])==1
  p.click('#tlClose')
  p.click('#toggle')
  p.click('#showShade')
  p.click('[data-shade="gentle"]')
  assert not p.is_visible('#deepColor')
  p.click('#close')
  p.click('#programOpen')
  p.select_option('#programTemplate','朝番組')
  assert p.input_value('#programStage')=='夕方'
  p.fill('#programName','準備')
  p.set_input_files('#programSrt',job/'字幕.srt')
  p.select_option('#programPanel','captions')
  p.click('#programStart')
  p.wait_for_selector('#program',state='hidden')
  name,t=save()
  assert name=='準備.morning.json' and not t.get('lips') and t['subtitles'] and not t['keys']
  assert p.input_value('#celMode')=='1' and p.input_value('#deepDim')=='71'
  assert p.get_attribute('#shadeSwitch','aria-pressed')=='true'
  assert t['assets'][0]['name']=='logo.png' and t['overlays'][0]['endMs']==1800
  link=lib/'links/knit.json'
  if link.exists():
   p.click('#tlClose')
   p.click('#programOpen')
   p.click('#program summary')
   p.fill('#costumeId','別衣装')
   p.set_input_files('#costumeFile',json.loads(link.read_text(encoding='utf8'))['file'])
   p.click('#costumeAdd')
   p.wait_for_function("document.querySelector('#programVrm').value==='別衣装'")
   p.select_option('#programStage','office')
   p.click('#programStart')
   p.wait_for_selector('#program',state='hidden')
   _,t=save()
   assert t['program']['vrm']=='別衣装' and t['scene']=='1'
 finally:
  p.close();proc.terminate();proc.wait()
 proc,p=page('--template','朝番組','--audio','素材 1/音声 1.wav','--no-lip-sync')
 try:
  name,t=save()
  assert name=='音声 1.morning.json' and not t.get('lips') and not t.get('subtitles')
  assert t['program']['stage']=='夕方' and t['base']==template['settings']['base']
 finally:
  b.close();proc.terminate();proc.wait()
 assert not errors
 print('program OK')

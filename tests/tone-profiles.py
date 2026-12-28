"""Offline, real WebGL switching and backwards-compatible project / look import."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import json,os,subprocess
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
 p=b.new_page(viewport=dict(width=1440,height=900),offline=True)
 p.set_default_timeout(16000)
 errors=[]
 def record(e):
  print(str(e)[:800]);errors.append(str(e))
 p.on('pageerror',record)
 p.on('console',lambda m:record(m.text) if m.type=='error' else None)
 p.goto(Path('Emo-MorningStudio.html').resolve().as_uri())
 p.wait_for_selector('#story',timeout=60000)
 def click(id):p.click('#'+id)
 def download(id):
  with p.expect_download() as d:click(id)
  return json.loads(d.value.path().read_bytes())
 def load(id,data):p.set_input_files('#'+id,dict(name='test.json',mimeType='application/json',buffer=json.dumps(data).encode()))
 click('quality')
 assert p.input_value('#photoTone')=='neutral'
 p.select_option('#photoTone','agx')
 click('qualityOK')
 click('timelineOpen')
 p.select_option('#tlAspect','wide')
 click('tlColorTab')
 assert p.input_value('#tlTone')=='agx'
 p.wait_for_timeout(450)
 samples=[]
 for name in ('reinhard','cineon','linear','agx','aces','neutral'):
  p.select_option('#tlTone',name)
  p.wait_for_timeout(300)
  canvas=p.locator('body > canvas')
  sample=canvas.evaluate("""el=>{const tmp=document.createElement('canvas');tmp.width=24;tmp.height=14;
   const g=tmp.getContext('2d');g.drawImage(el,0,0,24,14);const d=g.getImageData(0,0,24,14).data;
   return [0,1,2].map(i=>Math.round(d.filter((v,j)=>j%4===i).reduce((a,b)=>a+b,0)/336))}""")
  print(name,sample);samples.append(tuple(sample))
  if os.getenv('TONE_SHOTS'):canvas.screenshot(path='private/tone-'+name+'.jpg',quality=95)
 assert not errors and len(set(samples))==6 and min(map(sum,samples))>30
 click('tlUndo');expect(p.locator('#tlTone')).to_have_value('aces')
 click('tlRedo');expect(p.locator('#tlTone')).to_have_value('neutral')
 look=download('tlLookSave')
 doc=download('tlProjectCopy')
 assert look['grade']['toneMapping']==doc['timeline']['grade']['toneMapping']=='neutral'
 p.select_option('#tlTone','linear')
 load('tlFile',doc)
 expect(p.locator('#tlTone')).to_have_value('neutral')
 del doc['timeline']['grade']['toneMapping']
 load('tlFile',doc)
 expect(p.locator('#tlTone')).to_have_value('aces')
 load('tlLookFile',look)
 expect(p.locator('#tlTone')).to_have_value('neutral')
 click('tlNeutral')
 assert p.input_value('#tlTone')=='neutral'
 click('tlCompare')
 if os.getenv('TONE_SHOTS'):p.screenshot(path='private/tone-comparison.jpg',quality=90)
 # Both halves must be rendered with the chosen tone curve even in split mode.
 p.fill('#tlScrub','6')
 p.keyboard.press('o')
 click('tlExport')
 p.select_option('#tlResolution','1280')
 p.uncheck('#tlDirect')
 click('tlEncode')
 p.wait_for_function("!document.querySelector('#tlEncode').disabled",timeout=90000)
 with p.expect_download() as d:click('tlDownload')
 pixels=subprocess.check_output(['ffmpeg','-v','error','-i',str(d.value.path()),'-frames:v','1','-vf','scale=24:14','-f','rawvideo','-pix_fmt','rgb24','-'])
 assert len(pixels)==24*14*3
 rgb=[round(sum(pixels[i::3])/336) for i in range(3)]
 print('MP4',rgb)
 assert all(abs(x-y)<8 for x,y in zip(samples[-1],rgb))
 click('tlDismiss')
 click('tlToPhoto');click('tlClose')
 assert p.input_value('#photoTone')=='neutral'
 assert not errors
 print('PASS 6 profiles, photo, timeline, undo, look and legacy project')
 b.close()

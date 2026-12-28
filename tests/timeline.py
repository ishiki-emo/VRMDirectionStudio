from playwright.sync_api import sync_playwright
from pathlib import Path
import io,wave,math,struct,json,os
audio=io.BytesIO()
with wave.open(audio,'wb') as w:
 w.setparams((1,2,16000,0,'NONE',''))
 w.writeframes(b''.join(struct.pack('<h',int(14000*math.sin(i*.1)*math.sin(i*.0005))) for i in range(160000)))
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
 p.select_option('#tlAspect','wide')
 p.fill('#tlFocal','35');key('Enter')
 assert float(value('tlFov'))==32.3 and '水平 54.4°' in p.inner_text('#tlLensAngles')
 c('tlLensInfo');assert not p.is_visible('#tlLensData')
 c('tlLensInfo');key('g');assert value('tlGrid')=='thirds'
 for mode,lines in [('center',1),('quarters',3),('safe',2)]:
  p.select_option('#tlGrid',mode)
  assert p.locator('#tlGridLines .vertical').count()==lines
  box=p.locator('body > canvas').bounding_box()
  assert abs(p.locator('#tlGridLines .vertical').first.bounding_box()['height']-box['height'])<1
  assert abs(p.locator('#tlGridLines .horizontal').first.bounding_box()['width']-box['width'])<1
 key('g');assert not p.is_visible('#tlGridLines')
 key('g');assert value('tlGrid')=='safe'
 p.select_option('#tlAspect','portrait')
 assert float(value('tlFocal'))==62.2
 p.click('#tlPrimes button[value="50"]')
 assert float(value('tlFov'))==39.6
 p.select_option('#tlAspect','screen')
 p.set_input_files('#tlAudio',{'name':'sample.wav','mimeType':'audio/wav','buffer':audio.getvalue()})
 p.wait_for_function("document.querySelector('#tlName').textContent==='sample.wav'")
 p.select_option('#tlAperture','1.4')
 assert value('tlFStop')=='1.4'
 assert p.get_attribute('#tlAutoFocus','aria-pressed')=='true'
 c('tlPickFocus');key('Escape')
 assert p.get_attribute('#tlPickFocus','aria-pressed')=='false'
 c('tlPickFocus');p.locator('body > canvas').click()
 assert p.get_attribute('#tlAutoFocus','aria-pressed')=='false'
 c('tlAutoFocus')
 key('k')
 c('tlLast')
 p.select_option('#tlPreset','1')
 p.fill('#tlFStop','8');key('Enter')
 p.fill('#tlFocus','7.25');key('Enter')
 key('k')
 assert count()==2,count()
 assert p.get_attribute('#tlEyeContact','aria-pressed')=='false'
 c('tlHome');c('tlEyeContact')
 assert p.get_attribute('#tlEyeContact','aria-pressed')=='true'
 c('tlUndo');assert p.get_attribute('#tlEyeContact','aria-pressed')=='false'
 c('tlRedo');c('tlLast')
 assert p.get_attribute('#tlEyeContact','aria-pressed')=='false'
 p.evaluate(r"""()=>{
   const dt=new DataTransfer()
   dt.items.add(new File(['1\n00:00:00,150 --> 00:00:03,000\n音声といっしょに\n二行字幕の表示を確認します。\n\n2\n00:00:03,000 --> 00:00:07,500\n切り替え'], 'demo.SRT'))
   document.querySelector('#tlPreview').dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:dt}))
 }""")
 p.wait_for_selector('#tlSrtClear')
 assert count()==2 and not p.is_visible('#tlCaption')
 c('tlHome')
 c('tlPlay')
 p.wait_for_selector('#tlCaption')
 assert p.text_content('#tlCaption').startswith('音声といっしょに\n')
 p.wait_for_timeout(900)
 key('Space')
 print('paused',time(),value('tlFov'))
 halfHeight=min(12,18/(1366/768))
 assert abs(float(value('tlFocal'))-halfHeight/math.tan(math.radians(float(value('tlFov'))/2)))<.16
 assert p.inner_text('#tlLensMM')==value('tlFocal')+' mm'
 assert '00:00:00'<time()<'00:10:00'
 key('i')
 lane=p.locator('#tlLane').bounding_box()
 def seek(t):
  p.mouse.click(lane['x']+16+(lane['width']-32)*t,lane['y']+25)
 seek(.85);key('o')
 assert p.get_attribute('#tlEyeContact','aria-pressed')=='true'
 assert not p.is_visible('#tlCaption')
 seek(.45)
 assert 1.4<float(value('tlFStop'))<8
 assert 0.11<float(value('tlFocus'))<7.25
 assert p.text_content('#tlCaption')=='切り替え'
 p.select_option('#tlPreset','3')
 key('k')
 p.select_option('#tlCurve','cut')
 assert count()==3

 key('Control+c');seek(.65);key('Control+v');assert count()==4
 key('Control+z');assert count()==3
 seek(.45)
 def drag(locator,dx):
  rect=p.locator(locator).bounding_box()
  x=rect['x']+rect['width']/2;y=rect['y']+rect['height']/2
  p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+dx,y,steps=5);p.mouse.up()
 drag('.key.selected',100)
 print('moved',time())
 assert time()>'00:05:00'
 key('Delete');assert count()==2
 key('Control+z');assert count()==3
 c('tlPlus');c('tlFit')
 key('Home');start=time();key('ArrowRight');assert time()!=start
 key('ArrowLeft');assert time()==start
 p.select_option('#tlFPS','24 fps')
 p.select_option('#tlAspect','portrait')
 box=p.locator('body > canvas').bounding_box()
 caption=p.locator('#tlCaption').bounding_box()
 assert caption and box['x']<=caption['x'] and caption['x']+caption['width']<=box['x']+box['width']
 with p.expect_download() as dl:c('tlProjectCopy')
 data=json.loads(dl.value.path().read_text())
 print(data['timeline']['start'],data['timeline']['stop'])
 assert data['timeline']['keys'][1]['mode']=='cut'
 first,_,last=data['timeline']['keys']
 assert first['eyeContact'] and not last['eyeContact']
 assert first['fStop']==1.4 and not first['manualFocus']
 assert last['fStop']==8 and last['manualFocus'] and last['focus']==7.25
 assert data['timeline']['subtitles'][0]['startMs']==150
 c('tlNew');assert count()==0
 p.set_input_files('#tlFile',{'name':'saved.json','mimeType':'application/json','buffer':dl.value.path().read_bytes()})
 p.wait_for_function("document.querySelectorAll('.key').length===3")
 assert value('tlFPS')=='24 fps' and value('tlAspect')=='portrait'
 p.locator('.key').last.click()
 assert value('tlFocus')=='7.25' and value('tlFStop')=='8.0'
 p.locator('.key').first.click()
 assert p.get_attribute('#tlAutoFocus','aria-pressed')=='true'
 p.set_viewport_size({'width':960,'height':540})
 p.wait_for_timeout(300)

 c('tlHome');c('tlPlay')
 p.wait_for_function("document.querySelector('#tlPlay').textContent==='▶'")
 assert time()==p.inner_text('#tlTo')
 c('tlClose')
 p.select_option('#locationPick','1')
 c('timelineOpen')
 assert count()==0
 p.select_option('#tlPreset','2')
 key('k')
 assert value('tlFov')=='36'
 c('tlClose')
 p.select_option('#locationPick','0')
 c('timelineOpen')
 assert count()==3
 c('tlClose')
 assert not errors,errors
 b.close()
 print('PASS')

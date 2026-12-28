"""Local browser test. No external requests, real CLI calls or personal footage."""
from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import os,json,io,wave,base64
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
 p=b.new_page(viewport=dict(width=1400,height=920))
 p.set_default_timeout(20000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 url='http://127.0.0.1:31000/'+'a'*36+'/'
 calls=[]
 fail=True
 def route(r):
  if r.request.url==url:
   return r.fulfill(path='Emo-MorningStudio.html',content_type='text/html')
  if not r.request.url.startswith(url+'director'):return r.abort()
  path=r.request.url[len(url):]
  a=r.request.post_data_json
  calls.append(path)
  if path=='director/short':
   ideas=[('あと5分だけ？','共感','二度寝のあるあるから、時計を見た瞬間の驚きへ。',[1,2,3]),
          ('時計を見たら？','問いかけ','問いから始めて、次のひとことで経過時間を明かします。',[2,3]),
          ('朝の大失敗','数字の落差','5分のつもりが30分。対照的な数字を続けて見せます。',[1,3])]
   return r.fulfill(json={'ideas':[dict(hook=h,angle=a,reason=s,order=o,style='comic') for h,a,s,o in ideas]})
  if path=='director':
   assert a['portrait'] and not a['camera'] and 'youtube' not in a and 'spots' not in a and a['cues'][0]['text'].startswith('時計')
   return r.fulfill(json={'rows':[dict(cue=1,shot='keep',word='',tone='gold',enter='none',se='-2',fx='sparkle',beat='middle')]})
  assert path=='director/review' and a['jpeg'].startswith('/9j/') and 1<=a['count']<=12
  if fail:return r.fulfill(json={'error':'模擬エラー'})
  r.fulfill(json={'reviews':[dict(id=i+1,issue='balance' if not i else 'ok',dx=-5 if not i else 0,dy=0,pull=0,reason='左へ') for i in range(a['count'])]})
 p.route('**/*',route)
 p.goto(url)
 p.wait_for_selector('#story')
 def click(name):p.click('#tl'+name)
 def save(full=False):
  with p.expect_download() as d:click('ProjectCopy')
  result=json.loads(d.value.path().read_bytes())
  return result if full else result['timeline']
 p.click('#timelineOpen')
 data=save()
 data['subtitles']=[dict(text=t,startMs=i*2000,endMs=(i+1)*2000) for i,t in enumerate(['あと5分だけ','時計を見たら','なんと30分後！'])]
 data['stop']=data['length']=180
 audio=io.BytesIO()
 with wave.open(audio,'wb') as out:
  out.setparams((1,2,48000,0,'NONE',''))
  out.writeframes(b'\0\0'*96000+b'\x00\x10'*192000)
 source={'timeline':data,'audio':dict(name='test.wav',data=base64.b64encode(audio.getvalue()).decode())}
 p.set_input_files('#tlFile',dict(name='test.morning.json',mimeType='application/json',buffer=json.dumps(source).encode()))
 expect(p.locator('#tlStatus')).to_have_text('プロジェクトを開きました')
 p.click('#mcTab')
 p.get_by_text('動作確認',exact=True).click()
 p.click('#mcDemo')
 p.wait_for_timeout(550)
 p.click('#mcFront')
 p.click('#mcRecord')
 p.wait_for_function("!document.querySelector('#timeline').hasAttribute('data-recording')")
 assert p.input_value('#mcTake')=='1'
 p.click('#mcCameraTab')
 master=save()
 click('Short')
 click('ShortSuggest')
 buttons=p.locator('#tlShortIdeas button')
 expect(buttons).to_have_count(3)
 if os.getenv('SHORT_DEMO'):p.locator('#tlShortBox').screenshot(path='private/short-ideas.jpg')
 buttons.nth(1).click()
 p.wait_for_function("!document.querySelector('#tlShortIdeas').inert")
 print(p.locator('#tlShortProgress').inner_text(),errors)
 expect(p.locator('#tlShortProgress')).to_contain_text('模擬エラー')
 fail=False
 buttons.nth(1).click()
 p.wait_for_function("!document.querySelector('#tlShortIdeas').inert")
 print(p.locator('#tlStatus').inner_text(),p.locator('#tlShortProgress').inner_text(),errors)
 expect(p.locator('#tlSwap')).to_be_visible()
 assert '構図修正 1 件' in p.locator('#tlStatus').inner_text()
 doc=save(True)
 q=doc['timeline']
 with wave.open(io.BytesIO(base64.b64decode(doc['audio']['data']))) as wav:
  assert wav.getnframes()==4*wav.getframerate()
  wav.setpos(4800)
  assert wav.readframes(1).strip(b'\0')
 assert q['take'] and q['takes'][0]['frames'][0][0]==0
 assert q['aspect']=='portrait' and q['length']==120 and q['broadcast']['title']=='時計を見たら？'
 assert all(k['flow'] and k['eyeContact'] for k in q['keys']) and q['keys'][0]['mode']=='ease' and q['keys'][-1]['mode']=='cut'
 assert q['sounds'] and q['overlays'] and q['keys'] and q['subtitles'][0]['text'].startswith('時計')
 click('Swap')
 assert save()==master and not errors and calls==['director/short']+['director','director/review']*2
 click('Short')
 click('ShortSuggest')
 expect(buttons).to_have_count(3)
 p.once('dialog',lambda d:d.dismiss())
 buttons.first.click()
 click('ShortCancel')
 click('Swap')
 assert save()==q and calls[-1]=='director/short'
 print('PASS three choices, failure, retry, selected cut, FX, sound, review and master')
 b.close()

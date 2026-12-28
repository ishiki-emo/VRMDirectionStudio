# 演技収録の秒読みを、模擬演技で確かめる。VRM は環境変数 VRM_PATH で渡す（実機やマイクは使わない）
import os,json,time
from pathlib import Path
from playwright.sync_api import sync_playwright
html=Path(__file__).resolve().parents[1]/'MorningStudio.html'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
 p=b.new_page(viewport={'width':1366,'height':768},offline=True);p.set_default_timeout(30000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(html.as_uri())
 p.set_input_files('#vrmFile',os.environ['VRM_PATH']);p.get_by_text(Path(os.environ['VRM_PATH']).name,exact=True).wait_for()
 c=lambda i:p.locator('#'+i).click()
 c('timelineOpen');p.wait_for_selector('#mcTab',state='visible');c('mcTab')
 p.get_by_text('動作確認',exact=True).click();c('mcDemo');p.wait_for_selector('#mcRecord:enabled')
 frame=lambda:p.inner_text('#tlTime')
 def takes():
  with p.expect_download() as d:c('tlProjectCopy')
  return json.loads(d.value.path().read_bytes())['timeline'].get('takes',[])
 # 秒読み中の取り消し（Space、Esc、ボタン）。テイクは増えず、続けてやり直せる
 for cancel in (lambda:p.keyboard.press('Space'),lambda:p.keyboard.press('Escape'),lambda:c('mcRecord')):
  c('mcRecord');p.wait_for_selector('#mcCount',state='visible')
  p.wait_for_timeout(300);cancel();p.wait_for_selector('#mcCount',state='hidden')
  assert '取り消しました' in p.inner_text('#mcLog') and p.inner_text('#mcRecord')=='● IN から収録'
  assert p.is_visible('#timeline') and p.is_enabled('#mcRecord')
 p.wait_for_timeout(3300);assert not p.locator('#timeline[data-recording]').count()
 assert not takes();print('取り消し3通り: テイク0件')
 # 3→2→1 のあとに始まり、秒読み中は時間が進まない
 p.evaluate("""()=>{const t=document.querySelector('#timeline'),n=document.querySelector('#mcCount');window.seen=[]
  new MutationObserver(()=>{if(!n.hidden&&n.textContent!==seen.at(-1)?.[0])seen.push([n.textContent,performance.now()]);if(n.hidden&&seen.length&&!window.began)window.began=performance.now()}).observe(t,{subtree:true,childList:true,attributes:true})}""")
 before=frame();c('mcRecord');p.wait_for_function("document.querySelector('#mcCount').textContent==='2'")
 assert frame()==before,(before,frame())
 if os.getenv('SHOT'):p.screenshot(path=os.environ['SHOT']+'-count.png')
 p.wait_for_selector('#mcCount',state='hidden')
 seen,began=p.evaluate('[seen,began]');wait=(began-seen[0][1])/1000
 print('表示',[x[0] for x in seen],'開始まで %.2f 秒'%wait)
 assert [x[0] for x in seen]==['3','2','1'] and 2.9<wait<3.5
 p.wait_for_timeout(900);assert '収録中' in p.inner_text('#mcLog') and frame()!=before
 if os.getenv('SHOT'):p.screenshot(path=os.environ['SHOT']+'-recording.png')
 p.keyboard.press('Space');p.wait_for_selector('#timeline:not([data-recording])')
 assert '記録しました' in p.inner_text('#mcLog')
 t=takes();assert len(t)==1 and set(t[0])=={'id','parent','names','frames'},t and t[0].keys()
 f=t[0]['frames'];print('収録',len(f),'コマ',f[0][0],'〜',f[-1][0],'秒')
 assert f[0][0]==0 and .5<f[-1][0]<2.5
 assert not errors,errors
 b.close();print('PASS')

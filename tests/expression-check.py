"""表情チェック: 表示だけを差し替え、テイク・再生・書き出しへ残らないことを確認する。本人用 HTML が必要。実マイク・カメラは使わない。"""
import os,sys
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
names=['happy','aa','ih']
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH',r'C:\Program Files\Google\Chrome\Application\chrome.exe'),args=['--enable-gpu','--mute-audio'])
    p=b.new_page(viewport=dict(width=1440,height=900),offline=True);p.set_default_timeout(30000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:errors.append(r.url[:80]) if r.url.startswith('http') else None)
    p.goto((root/'Emo-MorningStudio.html').as_uri()+'?test');p.wait_for_selector('#story')
    if len(sys.argv)>1:
        p.set_input_files('#vrmFile',sys.argv[1]);p.wait_for_timeout(6000)
    tick=lambda:p.evaluate("()=>{walk(.016);return lipWeights()}")
    setv=lambda n,v:p.locator(f'#faceCheckRows input[data-expression="{n}"]').evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))}",v)
    tick();p.locator('#timelineOpen').click();p.locator('#lipTab').click()
    assert max(tick())<.01
    p.locator('#faceCheck summary').click()
    listed=p.locator('#faceCheckRows input').evaluate_all("e=>e.map(x=>x.dataset.expression)")
    print(len(listed),listed)
    assert all(n in listed for n in names) and not any(n.startswith('look') for n in listed)
    assert p.locator('#faceCheckReset').is_disabled()
    # 組み合わせて表示し、リセットで戻る
    setv('aa',80);setv('happy',50);setv('ih',30);w=tick();print('組み合わせ',w)
    assert abs(w[0]-.8)<1e-3 and abs(w[1]-.3)<1e-3
    if os.getenv('CHECK_SHOT'):p.screenshot(path=os.environ['CHECK_SHOT'])
    setv('aa',0);assert tick()[0]<.01
    p.locator('#faceCheckReset').click();assert max(tick())<.01 and p.locator('#faceCheckReset').is_disabled()
    # ほかのタブ、欄を閉じる
    setv('aa',80);assert tick()[0]>.7
    p.locator('#mcCameraTab').click();assert tick()[0]<.01
    p.locator('#lipTab').click();assert tick()[0]>.7
    p.locator('#faceCheck summary').click();p.wait_for_timeout(100);assert tick()[0]<.01
    p.locator('#faceCheck summary').click();p.wait_for_timeout(100);assert tick()[0]<.01
    # 再生中は元の表情。止めると確認に戻る
    setv('aa',80);assert tick()[0]>.7
    p.locator('#tlPlay').click();assert tick()[0]<.01
    p.locator('#tlPlay').click();assert tick()[0]>.7
    # 音声の口パクより優先し、保存データには入らない
    source=(Path(__file__).parent/'lips.py').read_text(encoding='utf8').split('with sync_playwright')[0];ns={};exec(source,ns)
    p.locator('#faceCheckReset').click()
    p.set_input_files('#tlAudio',dict(name='あ.wav',mimeType='audio/wav',buffer=ns['vowels']()));p.wait_for_selector('#lipEdit')
    p.wait_for_function("!document.querySelector('#timeline').inert")
    if not p.locator('#lipPanel').is_visible():p.locator('#lipTab').click()
    def seek(t):
        lane=p.locator('#tlLane').bounding_box();p.mouse.click(lane['x']+16+(lane['width']-32)*t/3,lane['y']+26);return tick()
    before=seek(.3);assert before[0]>.35
    def project():
        with p.expect_download() as dl:p.locator('#tlProjectCopy').click()
        return dl.value.path().read_bytes()
    saved=project();setv('ih',100);w=tick();assert w[1]>.99 and w[0]<.01
    assert project()==saved
    p.locator('#faceCheckReset').click();after=tick();assert max(abs(x-y) for x,y in zip(before,after))<1e-6
    # 静止画の書き出し中は、画像にする瞬間も元の表情
    p.evaluate("()=>{window.shots=[];for(const [c,k] of [[HTMLCanvasElement.prototype,'toBlob'],[OffscreenCanvas.prototype,'convertToBlob']]){const f=c[k];c[k]=function(...a){shots.push(lipWeights());return f.apply(this,a)}}}")
    setv('ih',100);assert tick()[1]>.99
    p.locator('#tlStill').click();p.wait_for_function("shots.length&&!document.querySelector('#timeline').inert")
    shots=p.evaluate('shots');print('書き出し時',shots);assert all(s[1]<.01 for s in shots)
    p.locator('#faceCheckReset').click()
    # タイムラインを閉じても残らない
    setv('aa',80);tick();p.locator('#tlClose').click();assert tick()[0]<.01
    assert not errors,errors
    b.close()
print('ok')

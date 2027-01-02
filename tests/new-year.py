"""こたつの部屋のお正月飾り。切替、取り消し、保存と復元、MP4、他の背景で隠れること。
登録済みの emoroom と本人用 HTML が必要。確認画像は captures/ に置く。"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,json,subprocess
ROOT=Path(__file__).resolve().parents[1]
glb=json.loads((ROOT/'private/studio-library/glbs/emoroom.json').read_text(encoding='utf8'))['file']
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    p=b.new_page(viewport={'width':1280,'height':800},offline=True);p.set_default_timeout(90000)
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((ROOT/'Emo-MorningStudio.html').as_uri());p.wait_for_selector('#story')
    assert not p.is_visible('#roomDecor')
    p.set_input_files('#stageFile',glb)
    p.wait_for_function("document.querySelector('#locationPick').value==='local'")
    assert p.input_value('#roomDecor')=='none' and not p.locator('#roomDecor').evaluate('e=>e.hidden')
    p.click('#timelineOpen');p.wait_for_selector('#tlDecor')
    def save():
        with p.expect_download() as d:p.click('#tlProjectCopy')
        return d.value.path().read_bytes()
    def load(data):
        p.set_input_files('#tlFile',dict(name='p.json',mimeType='application/json',buffer=data))
        p.wait_for_timeout(900)
    plain=save();assert 'decor' not in json.loads(plain)['timeline']
    p.select_option('#tlDecor','newyear');assert p.input_value('#roomDecor')=='newyear'
    p.click('#tlUndo');assert p.input_value('#roomDecor')=='none'
    p.click('#tlRedo');assert p.input_value('#roomDecor')=='newyear'
    festive=save();assert json.loads(festive)['timeline']['decor']=='newyear'
    load(plain);assert p.input_value('#roomDecor')=='none'
    load(festive);assert p.input_value('#roomDecor')=='newyear' and p.input_value('#tlDecor')=='newyear'
    p.locator('#tlLength').evaluate("el=>{el.value='1';el.dispatchEvent(new Event('change'))}")
    p.click('#tlExport');p.select_option('#tlResolution','1280');p.uncheck('#tlDirect')
    with p.expect_download(timeout=180000) as dl:p.click('#tlEncode')
    subprocess.run(['ffmpeg','-v','error','-y','-ss','0.5','-i',str(dl.value.path()),'-frames:v','1',str(ROOT/'captures/NewYear-export.jpg')],check=True)
    p.click('#tlDismiss');p.click('#tlClose')
    p.select_option('#locationPick','1');p.wait_for_timeout(600)
    assert not p.is_visible('#roomDecor')
    assert not errors,errors
    b.close()
print('new-year ok')

"""The same project has the same brightness, whatever was on screen before Timeline opened."""
from pathlib import Path
import os,subprocess
from playwright.sync_api import sync_playwright

url=(Path(__file__).resolve().parents[1]/'MorningStudio.html').as_uri()
def luma(png):
    raw=subprocess.check_output(['ffmpeg','-loglevel','error','-i','-','-vf','crop=iw/2:ih/2,scale=64:36','-pix_fmt','gray','-f','rawvideo','-'],input=png)
    return sum(raw)/len(raw)/2.55
data=None;levels=[];errors=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    for turn in (0,1,2):
        p=b.new_page(viewport=dict(width=1280,height=800),offline=True)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(url);p.wait_for_selector('#timelineOpen');p.wait_for_timeout(1000)
        if turn:
            p.keyboard.down('ArrowLeft');p.wait_for_timeout(turn*1000);p.keyboard.up('ArrowLeft')
        p.wait_for_timeout(2500);p.click('#timelineOpen')
        if data is None:
            with p.expect_download() as d:p.click('#tlProjectCopy')
            data=d.value.path().read_bytes()
        p.set_input_files('#tlFile',dict(name='a.morning.json',mimeType='application/json',buffer=data))
        p.wait_for_function("document.querySelector('#tlStatus').textContent.includes('開きました')")
        p.wait_for_timeout(800)
        levels.append(round(luma(p.screenshot(clip=p.locator('#tlPreview').bounding_box())),2))
        p.close()
    b.close()
print(levels)
assert not errors,errors
assert max(levels)-min(levels)<1.5,levels
print('PASS timeline exposure')

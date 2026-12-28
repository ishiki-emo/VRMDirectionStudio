"""Copy a 4K still without captions or overlays, then keep the edit untouched."""
from pathlib import Path
import base64,os,re
from playwright.sync_api import sync_playwright

out=os.getenv('STILL_CAPTURE')
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    ctx=b.new_context(viewport=dict(width=1440,height=900),permissions=['clipboard-read','clipboard-write'])
    p=ctx.new_page();p.set_default_timeout(40000)
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    html=Path(__file__).resolve().parents[1]/'Emo-MorningStudio.html'
    origin='http://127.0.0.1:31724/'
    p.route(origin,lambda r:r.fulfill(path=html,content_type='text/html; charset=utf-8'))
    # Keep the real desktop clipboard out of the test.
    p.add_init_script("""navigator.clipboard.write=async items=>{
      if(window.refuse)throw Error('denied')
      const blob=await items[0].getType('image/png'),bitmap=await createImageBitmap(blob)
      const c=new OffscreenCanvas(480,270),g=c.getContext('2d');g.drawImage(bitmap,0,0,480,270)
      const r=new FileReader();await new Promise(done=>{r.onload=done;r.readAsDataURL(blob)})
      window.copied={size:[bitmap.width,bitmap.height],data:r.result,small:Array.from(g.getImageData(0,0,480,270).data)}}""")
    p.goto(origin);p.wait_for_selector('#story');p.wait_for_timeout(2500);p.click('#timelineOpen')
    def srt(text):
        p.set_input_files('#tlSrt',{'name':'a.srt','mimeType':'text/plain','buffer':('1\n00:00:00,000 --> 00:00:04,000\n'+text+'\n').encode()});p.wait_for_timeout(900)
    def copy(key=False):
        p.evaluate('window.copied=null')
        p.keyboard.press('Control+Shift+C') if key else p.click('#tlStill')
        p.wait_for_function("window.copied&&!document.querySelector('#timeline').inert")
        assert 'コピーしました' in p.inner_text('#tlStatus')
        return p.evaluate('window.copied')
    p.select_option('#tlAspect','wide');p.wait_for_timeout(400)
    before=copy();assert before['size']==[3840,2160],before['size']
    srt('字幕は写らない\nテスト字幕');after=copy(True)
    share=sum(abs(x-y)>60 for x,y in zip(before['small'],after['small']))/len(before['small']);print('字幕の有無による差',round(share,4));assert share<.004
    assert max(before['small'][::4])-min(before['small'][::4])>100,'blank image'
    size=p.evaluate("[document.querySelector('#c')?.width??document.querySelector('canvas').width]")[0];assert size<3840
    p.select_option('#tlAspect','portrait');p.wait_for_timeout(400)
    tall=copy();assert tall['size']==[2160,3840],tall['size']
    p.evaluate('window.refuse=true')
    with p.expect_download() as d:p.click('#tlStill')
    assert re.fullmatch(r'3D-[\d-]+\.png',d.value.suggested_filename),d.value.suggested_filename
    if out:
        for name,item in (('wide',after),('tall',tall)):Path(out,f'still_{name}.png').write_bytes(base64.b64decode(item['data'].split(',')[1]))
        p.screenshot(path=out+'/still_ui.png')
    assert not errors,errors
    b.close()
print('PASS 4K still, no captions, portrait, shortcut and download fallback')

"""Offline synthetic Japanese vowel test, no user audio or input devices."""
import math,struct,io,wave,json,os
from pathlib import Path
from playwright.sync_api import sync_playwright

def vowels():
    rate=44100
    buf=io.BytesIO()
    with wave.open(buf,'wb') as wav:
        wav.setparams((2,2,rate,0,'NONE',''))
        for f1,f2 in [(780,1250),(290,2300),(330,1350),(480,1900),(480,850)]:
            partials=[]
            for f in range(170,4700,170):
                amp=.12*(math.exp(-((f-f1*1.1)/105)**2)+.5*math.exp(-((f-f2*1.1)/150)**2)+.2*math.exp(-((f-3300)/170)**2))
                partials.append((2*math.pi*f/rate,amp))
            wav.writeframes(bytes(rate//10*4))
            for i in range(int(.4*rate)):
                v=int(32767*sum(a*math.sin(w*i) for w,a in partials))
                wav.writeframesraw(struct.pack('<hh',v,v))
            wav.writeframes(bytes(rate//10*4))
    return buf.getvalue()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    p=b.new_page(viewport=dict(width=1440,height=900),offline=True)
    errors=[]
    p.on('pageerror',lambda e:(print(e),errors.append(str(e))))
    p.on('request',lambda r:errors.append(r.url[:80]) if r.url.startswith('http') else None)
    p.goto((Path(__file__).resolve().parents[1]/'Emo-MorningStudio.html').as_uri()+'?test')
    p.wait_for_selector('#story')
    click=lambda id:p.locator('#'+id).click()
    tick=lambda:p.evaluate("()=>{walk(.016);return lipWeights()}")
    tick()
    click('timelineOpen')
    click('lipTab')
    p.locator('#lipRouting summary').click()
    assert p.input_value('#lipMesh')==''
    face=next(o.get_attribute('value') for o in p.locator('#lipMesh option').all() if 'Face (merged)' in o.text_content())
    p.select_option('#lipMesh',face)
    assert [p.input_value('#lipKey-'+name) for name in ('aa','ih','ou','ee','oh')]==['39','40','41','42','43']
    p.select_option('#lipKey-aa','41')
    button=p.locator('#lipVowels button').first
    button.hover();p.mouse.down()
    assert tick()[0]==1
    p.mouse.up()
    assert tick()[0]==0
    p.reload()
    p.wait_for_selector('#story')
    click('timelineOpen');click('lipTab')
    assert p.input_value('#lipMesh')==face and p.input_value('#lipKey-aa')=='41'
    if not p.is_visible('#lipDefault'):p.locator('#lipRouting summary').click()
    click('lipSuggest')
    assert p.input_value('#lipKey-aa')=='39'
    if os.getenv('LIP_SHOT'):p.locator('#lipRouting').screenshot(path='private/lip-routing.png')
    click('lipDefault')
    assert p.input_value('#lipMesh')==''
    p.locator('#lipRouting summary').click()
    p.set_input_files('#tlAudio',dict(name='あいうえお.wav',mimeType='audio/wav',buffer=vowels()))
    p.wait_for_selector('#lipEdit')
    click('lipEdit')
    def seek(t):
        lane=p.locator('#tlLane').bounding_box()
        p.mouse.click(lane['x']+16+(lane['width']-32)*t/3,lane['y']+26)
        return tick()
    for i in range(5):
        row=seek(i*.6+.3)
        print('AIUEO'[i],row)
        assert row.index(max(row))==i and max(row)>.35
        assert max(seek(i*.6))<.01
    seek(.3)
    p.locator('#lipButtons button').nth(2).click()
    assert tick()[2]>.8
    p.keyboard.press('Control+z')
    assert tick()[0]>.6
    p.keyboard.press('Control+y')
    assert tick()[2]>.8
    click('lipOn')
    assert tick()[2]<.01
    click('lipOn')
    p.locator('#lipOffset').focus()
    p.keyboard.press('End')
    assert p.input_value('#lipOffset')=='300'
    assert max(seek(.15))<.01
    assert seek(.6)[0]>.6
    click('lipBake')
    p.wait_for_function("!document.querySelector('#timeline').inert")
    assert seek(.3)[2]>.8
    with p.expect_download() as dl:click('tlProjectCopy')
    data=dl.value.path().read_bytes()
    click('tlNew')
    assert not p.locator('#lipRow').is_visible()
    p.set_input_files('#tlFile',dict(name='test.json',mimeType='application/json',buffer=data))
    p.wait_for_selector('#lipEdit')
    click('lipEdit')
    assert seek(.3)[2]>.8 and seek(.6)[0]>.6
    p.select_option('#tlFPS','60 fps')
    assert seek(.3)[2]>.8
    click('tlClose')
    assert tick()[2]<.01
    # Drop the five expression presets and rename one morph in memory only.
    if os.getenv('LIP_VRM'):
        src=Path(os.environ['LIP_VRM']).read_bytes()
        size=struct.unpack_from('<I',src,12)[0]
        gltf=json.loads(src[20:20+size])
        groups=gltf['extensions']['VRM']['blendShapeMaster']['blendShapeGroups']
        groups[:]=[g for g in groups if g['presetName'].lower() not in ('a','i','u','e','o')]
        meta=json.dumps(gltf,separators=(',',':')).replace('Fcl_MTH_A"','TalkCustom"').encode()
        meta+=b' '*(-len(meta)%4)
        data=src[:8]+struct.pack('<II',len(src)+len(meta)-size,len(meta))+src[16:20]+meta+src[20+size:]
        p.goto((Path('MorningStudio.html').resolve()).as_uri()+'?test')
        p.set_input_files('#vrmFile',dict(name='missing.vrm',mimeType='application/octet-stream',buffer=data))
        p.wait_for_selector('#toggle')
        tick();click('timelineOpen');click('lipTab')
        p.locator('#lipRouting summary').click()
        assert '未設定' in p.inner_text('#lipMeshNote')
        p.select_option('#lipMesh',face)
        assert p.input_value('#lipKey-aa')=='-1'
        p.select_option('#lipKey-aa','39')
        assert 'TalkCustom' in p.locator('#lipKey-aa option:checked').inner_text()
        p.set_input_files('#tlAudio',dict(name='test.wav',mimeType='audio/wav',buffer=vowels()))
        p.wait_for_selector('#lipEdit')
        assert seek(.3)[0]>.6 and seek(.9)[1]>.6
        print('PASS manual mesh with missing VRM presets and nonstandard shape')
    assert not errors,errors
    b.close()
    print('PASS')

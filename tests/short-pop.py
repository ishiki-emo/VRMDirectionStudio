"""Build a local 9:16 short from synthetic captions, without external services."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import json,os
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    p=b.new_page(viewport=dict(width=1440,height=960),offline=True)
    errors=[]
    p.on('pageerror',lambda e:(errors.append(str(e)),print(str(e)[:160])))
    p.goto((Path.cwd()/'Emo-MorningStudio.html').as_uri())
    p.wait_for_selector('#story',timeout=90000)
    def click(name):p.click('#tl'+name)
    def save():
        with p.expect_download() as d:click('ProjectCopy')
        return json.loads(d.value.path().read_bytes())['timeline']
    p.click('#timelineOpen')
    click('Add')
    click('ColorTab')
    p.locator('#tlGiPresets button').nth(2).click()
    p.locator('#tlAerialPresets button').nth(1).click()
    click('ColorTab')
    project=save()
    project['stop']=360
    project['subtitles']=[]
    for a,z,s,w,color in [
        (0,2500,'朝のあと5分、信じてますか？','あと5分','#ffde5c'),
        (2500,5500,'私も今朝、あと5分だけって目を閉じたんです。','目を閉じた','#ffaadc'),
        (5500,8300,'次に時計を見たら、まさかの30分後！','30分後','#ff756c'),
        (8300,12000,'私の布団だけ、時差があるのかもしれません。','時差','#80fbe8')]:
        start=s.index(w)
        project['subtitles'].append(dict(text=s,startMs=a,endMs=z,emphasis=[dict(source='manual',from_=start,to=start+len(w),size=122,color=color)]))
        m=project['subtitles'][-1]['emphasis'][0]
        m['from']=m.pop('from_')
    def load(data):
        p.set_input_files('#tlFile',dict(name='pop.morning.json',mimeType='application/json',buffer=json.dumps({'timeline':data},ensure_ascii=False).encode()))
        expect(p.locator('#tlStatus')).to_have_text('プロジェクトを開きました')
    load(project)
    original=save()
    click('Short')
    click('ShortRange')
    p.fill('#tlShortTitle','朝の「あと5分」')
    p.select_option('#tlShortStyle','pop')
    click('ShortBuild')
    expect(p.locator('#tlSwap')).to_be_visible(timeout=10000)
    result=save()
    print([(k['at'],k['mode']) for k in result['keys']])
    print([(c['text'],c['startMs']) for c in result['subtitles']])
    assert len(result['subtitles'])>4 and result['subtitleStyle']['shortSafe']
    assert result['aspect']=='portrait' and result['length']==360
    click('Swap')
    assert save()==original
    click('Swap')
    click('Export')
    p.select_option('#tlResolution','1280')
    p.uncheck('#tlDirect')
    click('Encode')
    p.wait_for_function("!document.querySelector('#tlEncode').disabled",timeout=180000)
    with p.expect_download() as d:click('Download')
    if os.getenv('SHORT_DEMO'):d.value.save_as('private/short-pop.mp4')
    assert not errors,errors
    print('PASS vertical camera, caption split, untouched master, export')
    b.close()

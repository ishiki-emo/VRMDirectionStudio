"""Daily sticker folder through the launcher UI and MCP. Synthetic images only."""
import os,subprocess,json,tempfile,zlib,struct
from pathlib import Path
from playwright.sync_api import sync_playwright
def png(rgb,n=200):
    row=lambda y:b'\0'+b''.join(bytes(rgb)+(b'\xff' if 60<=x<140 and 40<=y<160 else b'\0') for x in range(n))
    chunk=lambda k,d:struct.pack('>I',len(d))+k+d+struct.pack('>I',zlib.crc32(k+d))
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',n,n,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(b''.join(map(row,range(n)))))+chunk(b'IEND',b'')
with tempfile.TemporaryDirectory() as temp,sync_playwright() as pw:
    out=Path(temp)/'daily'/'20260101'/'out';out.mkdir(parents=True)
    (out/'01_red.png').write_bytes(png((255,0,0)));(out/'02_blue.png').write_bytes(png((0,0,255)))
    (out/'inserts.json').write_text(json.dumps({'inserts':[dict(file='01_red.png',anchor='今日は雪',seconds=1.5,position='右'),dict(file='02_blue.png',anchor='贈り物',seconds=1.5,position='左')]}),encoding='utf-8')
    env=dict(os.environ,TEMP=temp,TMP=temp,TMPDIR=temp,EMORNING_INSERTS=str(Path(temp)/'daily'))
    studio=subprocess.Popen(['node','studio.mjs','--no-open'],stdout=subprocess.PIPE,env=env)
    mcp=subprocess.Popen(['node','studio-mcp.mjs'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,env=env)
    try:
        url=studio.stdout.readline().decode().split()[-1]
        def call(tool,fail=False,**args):
            mcp.stdin.write((json.dumps(dict(jsonrpc='2.0',id=1,method='tools/call',params=dict(name='studio_'+tool,arguments=args)))+'\n').encode());mcp.stdin.flush()
            r=json.loads(mcp.stdout.readline())['result'];assert bool(r.get('isError'))==fail,str(r)[:300]
            return None if fail else json.loads(r['content'][0]['text'])
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
        p=b.new_page(viewport=dict(width=1440,height=900));p.set_default_timeout(20000)
        errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(url);p.wait_for_selector('#story',timeout=60000)
        for bad in ('inserts/20260101/inserts.json','inserts/20260101/03.png','inserts/..%2f..','inserts/20260102'):assert p.request.get(url+bad).status==404
        p.click('#timelineOpen')
        srt='1\n00:00:00,500 --> 00:00:03,000\n今日は雪です\n\n2\n00:00:04,000 --> 00:00:06,000\n贈り物です\n'
        p.set_input_files('#tlFile',dict(name='20260101.srt',mimeType='text/plain',buffer=srt.encode()))
        p.wait_for_function("document.querySelector('#tlStatus').textContent.includes('字幕を')")
        p.click('#tlFxTab');p.wait_for_selector('#tlInsertRow:not([hidden])')
        assert p.input_value('#tlInsertDate')=='20260101'
        p.click('#tlInsertPlace');p.wait_for_function("document.querySelectorAll('#tlFxRail [data-clip]').length===2")
        p.click('#tlAI');p.wait_for_selector('#tlAI.primary')
        media=lambda:[c for c in call('overlays')['clips'] if c['type']=='media']
        first=media();assert [c['startMs'] for c in first]==[500,4000] and first[0]['x']>0>first[1]['x'],first
        assert all(c['source']=='ai' and c['enter']!='none' for c in first)
        call('inserts',action='place',date='20260101');assert media()==first and len(call('overlays')['assets'])==2
        call('inserts',True,action='place',date='20260101',items=[dict(file='no.png')]);assert media()==first
        # A hand-adjusted clip survives the next placement and clear.
        p.select_option('#tlFxList','0');p.select_option('#tlMediaIdle','hop')
        r=call('inserts',action='place',date='20260101',items=[dict(file='02_blue.png',size=20,enter='spin')])
        assert len(r['kept'])==1 and [c['idle'] for c in media() if c['source']=='manual']==['hop']
        assert [c['size'] for c in media() if c['source']=='ai']==[20]
        with p.expect_download() as d:p.click('#tlProjectCopy')
        saved=d.value.path().read_bytes()
        call('inserts',action='clear',date='20260101');assert len(media())==1 and len(call('overlays')['assets'])==1
        p.keyboard.press('Control+z');assert len(media())==2
        p.set_input_files('#tlFile',dict(name='a.morning.json',mimeType='application/json',buffer=saved))
        p.wait_for_function("document.querySelector('#tlStatus').textContent.includes('開きました')")
        assert len(media())==2 and not errors,errors
        # Only synthetic subtitles and images. No real CLI.
        requests=[]
        def plan(route):
            requests.append(route.request.post_data_json)
            route.fulfill(json=dict(rows=[dict(cue=2,shot='keep',word='贈り物',tone='pink',enter='rise',se='-2',beat='start',fx='note')],
                                    cuts=[dict(cue=1,offsetMs=0,angle='front',size='close',move='push',look=True),
                                          dict(cue=2,offsetMs=0,angle='farLeft',size='wide',move='pull',look=False)],
                                    board=dict(title='今日のテスト',startCue=1,headlines=[dict(cue=2,text='贈り物')],outCue=0)))
        p.route('**/director',plan)
        def generate():
            p.click('#tlDirector')
            assert p.inner_text('#tlDirDate')=='20260101'
            assert p.is_checked('#tlDirFlow')
            p.click('#tlDirGenerate')
            p.wait_for_function("!document.querySelector('#tlDirOptions').inert")
            status=p.inner_text('#tlDirStatus')
            assert '画像 20260101 ・ 1 点' in status,status
            if os.getenv('INSERT_CAPTURE'):
                Path('captures').mkdir(exist_ok=True)
                p.screenshot(path='captures/director-inserts.png')
            p.click('#tlDirApply')
            assert len(media())==2 and [c['idle'] for c in media() if c['source']=='manual']==['hop']
        generate()
        assert 4000<next(c for c in media() if c['source']=='ai')['startMs']<4500
        generate()
        assert len(requests)==2 and '01_red' not in str(requests) and '20260101' not in str(requests)
        if os.getenv('INSERT_CAPTURE'):
            call('seek',frame=142)
            p.wait_for_timeout(350)
            p.screenshot(path='captures/director-picture.png')
        p.click('#tlDirector')
        for key in ('Camera','Captions','SE','FX','Board'):p.uncheck('#tlDir'+key)
        p.click('#tlDirGenerate')
        p.wait_for_selector('#tlDirApply:enabled')
        assert len(requests)==2
        p.click('#tlDirApply')
        assert len(media())==2
        p.click('#tlDirector')
        for key in ('Camera','Captions','SE','FX','Board'):p.check('#tlDir'+key)
        fetched=[]
        def missing(route):
            fetched.append(route.request.url)
            route.fulfill(status=404,json={'error':'素材なし'})
        p.route('**/inserts/20260101',missing)
        for enabled in (False,True):
            p.set_checked('#tlDirInserts',enabled)
            p.click('#tlDirGenerate')
            p.wait_for_selector('#tlDirApply:enabled')
            assert len(fetched)==int(enabled)
            assert ('素材なし' in p.inner_text('#tlDirStatus'))==enabled
        p.click('#tlDirApply')
        assert len(media())==2
        assert not errors,errors
        b.close();print('PASS inserts UI and MCP')
    finally:mcp.kill();studio.kill()

"""Local end-to-end check with isolated session discovery. No real devices."""
import os, subprocess, json, tempfile, base64
from pathlib import Path
from playwright.sync_api import sync_playwright

with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
    env=dict(os.environ,TEMP=temp,TMP=temp,TMPDIR=temp)
    if os.getenv('MORNING_VERIFY_CHANNEL')!='1':env['MORNING_STUDIO_CONFIG']=str(Path(__file__).resolve().parents[1]/'examples/studio-config.example.json')
    studio=subprocess.Popen(['node','studio.mjs','--no-open'],stdout=subprocess.PIPE,env=env)
    mcp=subprocess.Popen(['node','studio-mcp.mjs'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,env=env)
    try:
        url=studio.stdout.readline().decode().split()[-1]
        def rpc(method,**params):
            mcp.stdin.write((json.dumps(dict(jsonrpc='2.0',id=1,method=method,params=params))+'\n').encode())
            mcp.stdin.flush()
            return json.loads(mcp.stdout.readline())['result']
        def call(tool,fail=False,**args):
            r=rpc('tools/call',name='studio_'+tool,arguments=args)
            assert bool(r.get('isError'))==fail,str(r)[:200]
            if fail:return
            c=r['content'][0]
            if tool in ('preview','design_preview'):
                data=base64.b64decode(c['data'])
                assert data[:2]==b'\xff\xd8' and len(data)>2000
                return data
            return json.loads(c['text'])
        assert rpc('initialize',protocolVersion='2025-06-18')['capabilities']=={'tools':{}}
        assert 'studio_subtitles' in [t['name'] for t in rpc('tools/list')['tools']]
        call('state',True)
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
        p=b.new_page(viewport=dict(width=1440,height=900))
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(url)
        p.wait_for_selector('#story',timeout=90000)
        assert p.request.post(url+'../camera',data={}).status==403
        p.click('#timelineOpen')
        p.click('#tlAI')
        p.wait_for_selector('#tlAI.primary')
        publish_names={t['name'] for t in rpc('tools/list')['tools'] if t['name'].startswith('studio_publish_')}
        assert publish_names=={'studio_publish_'+s for s in ('info','status','draft','update')}
        call('publish_submit',True)
        if os.getenv('MORNING_VERIFY_CHANNEL')=='1':
            info=call('publish_info')
            assert info['channel']['matches']
            print('PASS studio_publish_info',info['channel']['name'],len(info['playlists']),len(info['files']))
        lit=call('lighting')['lighting']
        assert call('lighting',tint='#fff1e0',gain=33)['lighting']==dict(lit,tint='#fff1e0',gain=33)
        call('lighting',True,tint='cream');call('lighting',True,gain=500)
        p.click('#tlUndo')
        assert call('lighting')['lighting']==lit
        first=call('state')
        assert first['actor'] and not first['draft']
        p.click('#tlFxTab')
        p.click('[data-effect="heart"]')
        assert call('overlays')['clips'][0]['source']=='manual'
        def drag(selector,x,y):
            r=p.locator(selector).bounding_box()
            a,b=r['x']+r['width']/2,r['y']+r['height']/2
            p.mouse.move(a,b);p.mouse.down();p.mouse.move(a+x,b+y,steps=5);p.mouse.up()
        drag('#tlFxGrip',40,15)
        manual=call('overlays')['clips'][0]
        assert manual['x']>2 and manual['y']>1,manual
        drag('#tlFxRail button',90,0)
        moved=call('overlays')['clips'][0]
        assert moved['startMs']>3000 and moved['endMs']==moved['startMs']+1500,moved
        drag('#tlFxRail button b[data-side="right"]',50,0)
        clip=call('overlays')['clips'][0]
        assert clip['endMs']>moved['endMs']+1200,clip
        p.click('#tlUndo')
        assert call('overlays')['clips'][0]==moved
        print('drag PASS')
        items=[dict(type=t,startMs=i*1000,endMs=i*1000+900,lane=2) for i,t in enumerate('focus speed shock surprise anger sweat gloom spiral sparkle heart note confetti'.split())]
        call('overlay_edit',True,mode='add',clips=[dict(items[0],size=999)])
        call('overlay_edit',True,mode='add',clips=items+[items[0]])
        call('overlay_edit',True,mode='clearAI',clips=items)
        assert call('overlay_edit',mode='replaceAI',clips=items)['total']==13
        assert call('overlays')['clips'][0]==moved
        for i in range(12):
            call('seek',frame=i*30+7)
            call('preview',overlays=True)
            assert p.locator('#tlOverlay').evaluate('el=>el.getContext("2d").getImageData(0,0,el.width,el.height).data.some(v=>v>0)'),i
        print('12 FX PASS')
        call('seek',frame=12)
        fx_preview=call('preview',overlays=True)
        assert call('preview')!=fx_preview
        with p.expect_download() as d:p.click('#tlProjectCopy')
        data=d.value.path().read_bytes()
        call('overlay_edit',mode='clearAI')
        assert call('overlays')['clips']==[moved]
        p.set_input_files('#tlFile',dict(name='test.morning.json',mimeType='application/json',buffer=data))
        p.wait_for_function("document.querySelectorAll('#tlFxRail button').length===13")
        assert call('overlays')['clips'][0]==moved
        print('save PASS')
        p.click('#tlFxDone')
        p.click('#tlNew')
        assert not call('overlays')['clips']
        def scopes(**settings):
            content=rpc('tools/call',name='studio_scopes',arguments=settings)['content']
            assert len(content)==3 and all(base64.b64decode(im['data'])[:2]==b'\xff\xd8' for im in content[1:])
            return json.loads(content[0]['text'])
        initial=scopes()
        assert initial['frame']==0 and initial['view']=='current'
        assert set(initial['stats'])=={'R','G','B','Yprime'}
        changes=dict(exposure=-1.25,Lift=[-.11,.1,.01],sat=0)
        trial=scopes(**changes)
        assert trial['view']=='trial' and trial['current']==initial['current']
        assert trial['stats']['R']==trial['stats']['B']
        assert scopes()['current']==initial['current']
        call('scopes',True,original=True,temp=10)
        call('grade',True)
        call('grade',True,temp=101)
        call('grade',True,Gain=[1,1,0])
        call('grade',True,lut='hidden')
        p.click('#tlColorTab')
        p.click('#tlCompare')
        assert scopes(original=True)['view']=='original' and p.is_visible('#tlGuide')
        assert call('grade',**changes)['grade']==trial['measured']
        assert not p.is_visible('#tlGuide')
        assert scopes()['current']==trial['measured']
        assert p.input_value('#tlGradeexposure')=='-1.25'
        p.click('#tlUndo')
        assert scopes()['current']==initial['current']
        p.click('#tlColorTab')
        assert call('subtitles')['total']==0
        words='おはようございます！\n今日は海に来ています。'
        srt='1\n00:00:00,125 --> 00:00:02,000\n'+words+'\n\n2\n00:00:02,000 --> 00:00:03,001\n夕日がきれいですね。'
        with p.expect_file_chooser() as picker:p.click('#tlSrtBtn')
        picker.value.set_files(dict(name='test.srt',mimeType='text/plain',buffer=srt.replace('\n','\r\n').encode('utf-8-sig')))
        p.wait_for_selector('#tlSrtClear')
        assert call('state')['subtitleCount']==2
        assert 'おはよう' not in str(call('state'))
        page=call('subtitles',limit=1)
        assert page['nextOffset']==1 and page['cues']==[dict(startMs=125,endMs=2000,text=words)]
        assert call('subtitles',offset=1)['cues'][0]['endMs']==3001
        assert call('subtitles',startMs=2000)['total']==1
        assert call('subtitles',endMs=125)['total']==0
        call('subtitles',True,startMs=20,endMs=10)
        before_board=call('broadcast')
        assert not before_board['configured'] and len(before_board['designs'])==3
        board=dict(title='朝の海',start=dict(cueStartMs=125),out=dict(startMs=4500),end=dict(startMs=5000),
                   headlines=[dict(text='夕日の海',cueStartMs=2000,offsetMs=250)])
        call('broadcast_edit',True,headlines=[dict(text='error',cueStartMs=999)])
        call('broadcast_edit',True,headlines=[dict(text='error',startMs=0,cueStartMs=125)])
        assert call('broadcast')==before_board
        assert call('broadcast_edit',**board)['content']['headlines'][0]['startMs']==2250
        call('seek',frame=91)
        design=dict(name='海風',layout='arcade',mint='#48ffbc',slideMs=350)
        assert call('design_preview',design=design)!=call('design_preview',name='朝刊')
        assert call('broadcast')['active']=='朝色'
        call('design_edit',True,action='save',design=dict(design,script='test'))
        assert call('design_edit',action='save',design=design)['active']=='朝色'
        assert call('design_edit',action='apply',name='海風')['active']=='海風'
        call('design_edit',True,action='delete',name='海風')
        p.click('#tlFxTab');p.click('#tlBroadcast summary')
        p.fill('#tlBoard_one','変更');p.press('#tlBoard_one','Enter')
        call('broadcast_edit',True,**board)
        assert call('broadcast')['content']['headlines'][0]['text']=='変更'
        p.click('#tlUndo');p.click('#tlUndo');p.click('#tlUndo');p.click('#tlUndo')
        assert not call('broadcast')['configured']
        p.click('#tlFxDone')
        print('broadcast MCP PASS')
        assert {'studio_se','studio_se_edit'} <= {t['name'] for t in rpc('tools/list')['tools']}
        sounds=call('se')
        assert len(sounds['assets'])==(21 if os.path.exists('private/studio-library/se/ピコッ.mp3') else 6) and not sounds['clips']
        se=dict(asset=-2,cueStartMs=page['cues'][0]['startMs'],offsetMs=100,volume=48)
        call('se_edit',True,mode='clearAI',clips=[se])
        call('se_edit',True,mode='add',clips=[dict(se,track='bgm')])
        call('se_edit',True,mode='add',clips=[se,dict(se,cueStartMs=555)])
        assert not call('se')['clips']
        call('se_edit',mode='add',clips=[se,dict(asset=-1,cueStartMs=2000)])
        assert call('se')['clips'][0]['startMs']==225
        call('se_edit',True,mode='add',clips=[se])
        call('se_edit',True,mode='replaceAI',clips=[dict(asset=999,startMs=1000)])
        assert len(call('se')['clips'])==2
        p.click('#tlMixTab')
        p.fill('#tlMix_start','0.3');p.press('#tlMix_start','Enter')
        assert call('se')['clips'][0]['source']=='manual'
        more=[dict(asset=-i,startMs=1000*i) for i in range(3,7)]
        assert call('se_edit',mode='replaceAI',clips=more)==dict(added=4,removed=1,totalAI=4)
        p.click('#tlMixClear')
        assert len(call('se')['clips'])==1
        p.click('#tlUndo')
        assert len(call('se')['clips'])==5
        call('se_edit',mode='clearAI')
        assert call('se')['clips'][0]['startMs']==300
        p.click('#tlMixRemove');p.click('#tlMixDone')
        print('SE MCP PASS')
        cap=p.locator('#tlCaption')
        call('seek',frame=3)
        assert not cap.is_visible()
        call('seek',frame=4)
        assert cap.is_visible() and cap.text_content()==words
        p.click('#tlStyleTab')
        sheet=rpc('tools/call',name='studio_fonts',arguments=dict(sample='ゲームで大慌て！'))['content']
        fonts=json.loads(sheet[0]['text'])['fonts']
        print('catalog',len(fonts),[f['label'] for f in fonts])
        assert sheet[1]['type']=='image' and len(sheet[1]['data'])>2000
        if os.getenv('FONT_CAPTURE'):
            open('captures/MCP-Fonts.jpg','wb').write(base64.b64decode(sheet[1]['data']))
        assert any(f['font']=='Meiryo' for f in fonts)
        p.click('#tlFontBrowse')
        p.fill('#tlFontExample','ゲームで大慌て！')
        if os.getenv('FONT_CAPTURE'):p.screenshot(path='captures/FontCatalog.png')
        p.evaluate("""()=>{window.queryLocalFonts=async()=>[{family:'Mock Private Family'}]}""")
        if p.is_visible('#tlFontScan'):
            p.click('#tlFontScan')
            p.fill('#tlFontSearch','Private')
            assert p.locator('#tlFontGrid button').count()==1
        p.fill('#tlFontSearch','メイリオ')
        p.click('#tlFontGrid [data-font="Meiryo"]')
        assert p.input_value('#tlFont')=='Meiryo'
        assert 'Mock Private Family' not in str(call('fonts'))
        p.click('#tlEmphasis summary')
        assert p.input_value('#tlWords')==words
        p.locator('#tlWords').evaluate("e=>{e.focus();e.setSelectionRange(0,6)}")
        p.click('#tlWordApply')
        assert call('subtitles')['cues'][0]['emphasis'][0]['source']=='manual'
        p.click('#tlMarks button')
        p.click('#tlWordBrowse')
        assert p.input_value('#tlFontExample')==words[:6]
        p.click('#tlFontGrid [data-font="Yu Mincho"]')
        p.click('#tlWordFontOnly')
        manual=call('subtitles')['cues'][0]['emphasis'][0]
        assert manual['font']=='Yu Mincho' and manual['size']==125 and manual['color']=='#ffda54'
        edits=[dict(startMs=125,word='海',size=145,color='#79f4ff'),dict(startMs=2000,word='夕日',color='#ffcc44')]
        call('emphasize',True,edits=edits+[dict(startMs=125,word='おは',size=130)])
        call('emphasize',True,edits=edits+[dict(startMs=125,word='見つからない',size=130)])
        call('emphasize',True,edits=[dict(startMs=125,word='海',size=500)])
        assert 'emphasis' not in call('subtitles')['cues'][1]
        assert call('emphasize',edits=edits)['applied']==2
        assert call('subtitles')['cues'][0]['emphasis'][1]['word']=='海'
        assert p.locator('#tlMarks button').count()==2
        p.click('#tlUndo')
        assert 'emphasis' not in call('subtitles')['cues'][1]
        assert len(call('subtitles')['cues'][0]['emphasis'])==1
        p.click('#tlRedo')
        call('emphasize',True,baseFont='MissingFace')
        call('emphasize',True,baseFont='Yu Gothic',edits=[dict(startMs=125,word='海',font='MissingFace')])
        assert p.input_value('#tlFont')=='Meiryo'
        assert call('emphasize',baseFont='Yu Gothic',edits=[dict(startMs=125,word='海',font='Yu Mincho'),dict(startMs=2000,word='夕日',font='Meiryo')])['applied']==2
        assert p.input_value('#tlFont')=='Yu Gothic'
        ai=call('subtitles')['cues'][0]['emphasis'][1]
        assert ai['color']=='#79f4ff' and ai['size']==145 and ai['font']=='Yu Mincho'
        p.click('#tlUndo')
        assert p.input_value('#tlFont')=='Meiryo' and 'font' not in call('subtitles')['cues'][0]['emphasis'][1]
        p.click('#tlRedo')
        effects=[dict(startMs=125,enter='type',exit='fade',stagger=45)]
        call('emphasize',True,effects=[dict(startMs=125,enter='bad')])
        call('emphasize',True,effects=effects,edits=[dict(startMs=125,word='海',motion='shake',delay=2000)])
        assert 'fx' not in call('subtitles')['cues'][0]
        call('emphasize',effects=effects,edits=[dict(startMs=125,word='海',motion='bounce',delay=400)])
        assert call('subtitles')['cues'][0]['emphasis'][1]['motion']=='bounce'
        def pixels(frame):
            call('seek',frame=frame)
            return cap.evaluate('c=>c.toDataURL()')
        early=pixels(5)
        assert early!=pixels(25) and early==pixels(5)
        p.click('#tlEffects summary')
        p.select_option('#tlFxScope','cue')
        assert p.input_value('#tlEnter')=='type'
        p.select_option('#tlEnter','rise')
        call('emphasize',True,effects=effects)
        p.click('#tlFxPreview')
        p.wait_for_function("document.querySelector('#tlPlay').textContent==='▶'")
        assert call('state')['frame']==59
        p.click('#tlFxReset')
        assert 'fx' not in call('subtitles')['cues'][0]
        p.click('#tlEffects summary')
        p.click('#tlWordNext')
        assert p.input_value('#tlWords')=='夕日がきれいですね。'
        p.click('#tlWordPrev')
        assert p.input_value('#tlWords')==words
        if os.getenv('EMPHASIS_CAPTURE'):p.screenshot(path='captures/Emphasis.png')
        p.locator('#tlMarks button').last.click()
        p.click('#tlWordClear')
        assert len(call('subtitles')['cues'][0]['emphasis'])==1
        p.click('#mcCameraTab')
        if os.getenv('SRT_SCREENSHOT'):p.screenshot(path=os.environ['SRT_SCREENSHOT'])
        call('seek',frame=60)
        assert cap.text_content()=='夕日がきれいですね。'
        call('seek',frame=91)
        assert not cap.is_visible()
        call('seek',frame=0)
        before=call('preview')
        call('camera',True,fov=101)
        draft=call('camera',orbit=24,distance=.84,roll=4,fov=32)
        assert draft['draft']=='ai' and draft['camera']['fov']==32
        assert float(p.input_value('#tlRoll'))==4
        after=call('preview')
        assert after!=before
        call('seek',True,frame=5)
        assert call('reset')['camera']==first['camera']
        call('seek',frame=30)
        call('camera',pan=-3)
        assert call('key',mode='linear')['keyCount']==1
        call('camera',up=.1)
        call('key',True)
        assert call('key',overwrite=True,mode='cut')['currentKey']=='cut'
        p.click('#tlUndo')
        assert call('state')['currentKey']=='linear'
        with p.expect_download() as saved:p.click('#tlProjectCopy')
        data=saved.value.path().read_bytes()
        assert json.loads(data)['timeline']['subtitles'][0]['text']==words
        p.click('#tlSrtClear')
        assert not cap.is_visible() and call('subtitles')['total']==0
        p.click('#tlUndo')
        assert cap.text_content()==words
        p.click('#tlNew')
        p.set_input_files('#tlFile',dict(name='saved.morning.json',mimeType='application/json',buffer=data))
        p.wait_for_selector('#tlSrtClear')
        assert call('seek',frame=30)['currentKey']=='linear' and cap.text_content()==words
        assert call('subtitles')['cues'][1]['emphasis'][0]['color']=='#ffcc44'
        assert call('subtitles')['cues'][1]['emphasis'][0]['font']=='Meiryo'
        p.set_input_files('#tlSrt',dict(name='bad.srt',mimeType='text/plain',buffer=b'bad'))
        p.wait_for_function("document.querySelector('#tlStatus').textContent.includes('処理できません')")
        assert call('subtitles')['total']==2
        import io,wave
        wav=io.BytesIO()
        with wave.open(wav,'wb') as w:
            w.setparams((1,2,48000,0,'NONE',''))
            w.writeframes(bytes(48000))
        for track in ('bgm','se'):
            p.set_input_files('#tlMixFile'+track,dict(name=track+'.wav',mimeType='audio/wav',buffer=wav.getvalue()))
            p.wait_for_selector('#tlMixRail [data-track='+track+']')
        catalog=call('se')
        assert 'bgm.wav' not in str(catalog) and 'data' not in catalog['assets'][-1]
        assert catalog['assets'][-1]==dict(id=1,name='se.wav',durationMs=500)
        call('se_edit',True,mode='add',clips=[dict(asset=0,startMs=5000)])
        call('se_edit',mode='add',clips=[dict(asset=1,startMs=5000)])
        assert len(call('se')['clips'])==2
        call('se_edit',mode='clearAI')
        assert len(call('se')['clips'])==1 and p.is_visible('#tlMixRail [data-track=bgm]')
        p.click('#tlMixDone')
        assert 'studio_short' in [t['name'] for t in rpc('tools/list')['tools']]
        cuts=[dict(cueStartMs=2000),dict(startMs=125,endMs=2000)]
        master=call('state')
        assert master['shortTimeline']['active']=='master'
        for bad in [[],[dict(fromX=0,to=1)],[dict(startMs=10,endMs=0)],[dict(cueStartMs=111)],[dict(startMs=0,endMs=9999999)]]:
            call('short',True,action='build',cuts=bad)
        plan=call('short',action='plan',cuts=cuts)
        assert plan['durationMs']==2867 and not plan['paired'],plan
        assert call('state')==master
        result=call('short',action='build',cuts=cuts,title='夕日の海')
        assert result['active']=='short' and result['aspect']=='portrait'
        assert [s['text'] for s in call('subtitles')['cues']]==['夕日がきれいですね。',words]
        assert call('broadcast')['content']['title']=='夕日の海'
        call('short',True,action='build',cuts=cuts,overwrite=True)
        call('short',action='master')
        assert call('subtitles')['cues'][0]['text']==words
        assert call('state')['frame']==master['frame']
        call('short',True,action='build',cuts=cuts)
        assert call('short',action='short')['length']==plan['length']
        call('short',action='master')
        revised=call('short',action='build',cuts=[dict(cueStartMs=125,lastCueStartMs=2000)],overwrite=True)
        assert revised['subtitleCount']==2
        call('short',action='master')
        # The subtitle starts at 125 ms, which rounds to frame 4 at 30 fps.
        split=call('short',action='build',cuts=[{'from':0,'to':4}],overwrite=True)
        assert split['subtitleCount']==0
        call('short',action='master')
        assert call('state')['aspect']==master['aspect']
        p.fill('#tlFov','41')
        p.press('#tlFov','Enter')
        call('camera',True,orbit=2)
        call('reset',True)
        assert call('state')['draft']=='manual'
        call('grade',True,exposure=1)
        call('se_edit',True,mode='add',clips=[se])
        p.click('#tlAI')
        p.wait_for_timeout(150)
        call('state',True)
        p.click('#tlAI')
        p.wait_for_selector('#tlAI.primary')
        p.click('#tlClose')
        p.wait_for_timeout(150)
        call('state',True)
        assert not errors,errors
        print('PASS camera MCP, JPEG bytes',len(before),len(after))
        b.close()
    finally:
        for proc in (mcp,studio):
            proc.terminate()
            proc.wait()

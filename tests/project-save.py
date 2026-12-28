"""Use real Chrome file handles in isolated browser storage, without native dialogs."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--enable-gpu','--mute-audio'])
    p=browser.new_page(offline=True)
    downloads=[]
    p.on('download',lambda d:downloads.append(d))
    p.add_init_script("""window.choices=['main.morning.json',null,'copy.morning.json']
    window.showSaveFilePicker=async()=>{
      const name=choices.shift()
      if(!name)throw new DOMException('cancel','AbortError')
      return (await navigator.storage.getDirectory()).getFileHandle(name,{create:true})
    }
    window.showOpenFilePicker=async()=>[await (await navigator.storage.getDirectory()).getFileHandle('main.morning.json')]
    window.readProject=async name=>JSON.parse(await (await (await (await navigator.storage.getDirectory()).getFileHandle(name+'.morning.json')).getFile()).text()).timeline
    """)
    p.route('http://127.0.0.1:31971/',lambda route:route.fulfill(path=Path(__file__).resolve().parents[1]/'MorningStudio.html',content_type='text/html'))
    p.goto('http://127.0.0.1:31971/')
    p.wait_for_selector('#timelineOpen',timeout=90000)
    p.click('#timelineOpen')
    def done():
        p.wait_for_function("!document.querySelector('#timeline').inert",timeout=5000)
    def key(k):
        p.keyboard.press(k)
        done()
    def aspect(a):
        p.select_option('#tlAspect',a)
    def read(name):
        return p.evaluate('name=>readProject(name)',name)['aspect']
    aspect('wide')
    p.click('#tlSave')
    done()
    expect(p.locator('#tlSave')).to_have_text('上書き保存')
    assert read('main')=='wide'
    aspect('portrait')
    key('Control+s')
    assert read('main')=='portrait'
    key('Control+z')
    key('Control+s')
    assert read('main')=='wide'
    key('Control+Shift+s')
    expect(p.locator('#tlSave')).to_have_attribute('title','上書き先　main.morning.json（Ctrl+S）')
    p.click('#tlSaveAs')
    done()
    aspect('portrait')
    key('Control+s')
    assert read('copy')=='portrait' and read('main')=='wide'
    p.click('#tlNew')
    expect(p.locator('#tlSave')).to_have_text('保存')
    p.click('#tlOpen')
    expect(p.locator('#tlStatus')).to_have_text('プロジェクトを開きました')
    expect(p.locator('#tlSave')).to_have_attribute('title','上書き先　main.morning.json（Ctrl+S）')
    aspect('portrait')
    key('Control+s')
    assert read('main')=='portrait'
    p.evaluate("""async()=>{const [h]=await showOpenFilePicker();const w=await h.createWritable();await w.write('external');await w.close()}""")
    key('Control+s')
    assert p.evaluate("async()=>await (await (await showOpenFilePicker())[0].getFile()).text()")=='external'
    assert not downloads and p.evaluate("choices.length")==0
    print('PASS project save, overwrite, undo, cancel, save as, new, reopen, conflict')
    browser.close()

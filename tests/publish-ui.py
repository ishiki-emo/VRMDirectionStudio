"""Browser test against a mock-only Node transport, no real account."""
import os, subprocess, tempfile, shutil
from playwright.sync_api import sync_playwright, expect

with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
    server = subprocess.Popen(['node','tests/youtube.mjs','--browser'],stdout=subprocess.PIPE,env=dict(os.environ,TEMP=temp,TMP=temp,TMPDIR=temp))
    try:
        url = server.stdout.readline().decode().strip()
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
        page = browser.new_page()
        page.on('pageerror',lambda e:print(e))
        page.goto(url)
        page.set_default_timeout(6000)
        expect(page.locator('#channel')).to_contain_text('模擬チャンネル')
        expect(page.locator('#preview')).to_be_visible()
        page.click('#short')
        page.click('#edit')
        expect(page.locator('#thumb')).to_be_hidden()
        page.click('#master')
        page.click('#edit')
        page.fill('[name=title]','UI 編集')
        page.click('form [type=submit]')
        expect(page.locator('#headline')).to_have_text('UI 編集')
        page.click('#undo')
        expect(page.locator('#headline')).to_contain_text('#2500')
        page.on('dialog',lambda d:d.accept())
        page.click('#submit')
        expect(page.locator('#progress')).to_contain_text('done',timeout=12000)
        page.reload()
        expect(page.locator('#review')).to_be_visible()
        expect(page.locator('#submit')).to_be_disabled()
        print('PASS publish UI')
        browser.close()
    finally:
        server.terminate()
        server.wait()

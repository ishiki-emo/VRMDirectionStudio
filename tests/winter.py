"""Winter office: Timeline save/restore, MP4, 4K still. Needs the personal HTML and CHROMIUM_PATH (Chrome)."""
from pathlib import Path
import json, os, subprocess, sys
from playwright.sync_api import sync_playwright
root = Path(__file__).resolve().parents[1]
out = Path(sys.argv[1]) if len(sys.argv) > 1 else None
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--enable-gpu', '--mute-audio'])
    p = b.new_page(viewport={'width': 1440, 'height': 900})
    p.set_default_timeout(60000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('request', lambda r: errors.append(r.url[:120]) if r.url.startswith('http') else None)
    p.goto((root / 'Emo-MorningStudio.html').as_uri())
    p.wait_for_function("document.querySelector('#muse').hidden===false")
    p.select_option('#locationPick', '2')
    p.wait_for_function("document.querySelector('#tag').textContent.includes('WINTER')")
    p.wait_for_timeout(500)
    fps = p.evaluate("new Promise(r=>{let n=0,s;const f=t=>{s??=t;if(t-s>3000)r(n/3);else{n++;requestAnimationFrame(f)}};requestAnimationFrame(f)})")
    print('live fps', round(fps, 1))
    p.click('#quality')
    p.select_option('#outputSize', '3840'); p.select_option('#passes', '4'); p.click('#qualityOK')
    with p.expect_download() as d: p.click('#shutter')
    data = d.value.path().read_bytes()
    assert int.from_bytes(data[16:20], 'big') == 3840
    if out: (out / 'winter4k.png').write_bytes(data)
    p.click('#timelineOpen')
    assert not p.is_visible('#tlLook')
    p.keyboard.press('k')
    with p.expect_download() as d: p.click('#tlProjectCopy')
    saved = d.value.path().read_bytes()
    project = json.loads(saved)['timeline']
    assert project['scene'] == '2' and len(project['keys']) == 1
    p.set_input_files('#tlFile', dict(name='winter.json', mimeType='application/json', buffer=saved))
    p.wait_for_timeout(800)
    with p.expect_download() as d: p.click('#tlProjectCopy')
    assert json.loads(d.value.path().read_bytes())['timeline']['keys'] == project['keys']
    p.locator('#tlLength').evaluate("el=>{el.value='2';el.dispatchEvent(new Event('change'))}")
    p.click('#tlExport'); p.select_option('#tlResolution', '1280'); p.uncheck('#tlDirect')
    with p.expect_download() as d: p.click('#tlEncode')
    movie = d.value.path()
    info = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'stream=nb_frames', '-of', 'json', movie]))
    assert info['streams'][0]['nb_frames'] == '60', info
    if out: (out / 'winter.mp4').write_bytes(Path(movie).read_bytes())
    assert not errors, errors
    b.close()
    print('PASS winter office: live, 4K still, project restore, MP4, no network')

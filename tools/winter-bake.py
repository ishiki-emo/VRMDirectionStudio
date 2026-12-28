"""Trace the winter office's indirect light. Run after moving geometry or changing room colours:
   python tools/winter-bake.py   (needs Playwright, Chrome and Node), then build again.
   An optional number sets rays per vertex: 250 for a quick look, 450 (default) for the final file."""
from pathlib import Path
import base64, os, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright
root = Path(__file__).resolve().parents[1]
subprocess.run(['node', 'build.mjs'], cwd=root, check=True)
tmp = Path(tempfile.mkdtemp(prefix='winter-bake-'))
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), channel=None if os.getenv('CHROMIUM_PATH') else 'chrome', args=['--enable-gpu'])
    p = b.new_page()
    p.set_default_timeout(60000)
    p.goto((root / 'MorningStudio.html').as_uri() + '?test')
    p.wait_for_function("typeof walk==='function'")
    p.select_option('#locationPick', '2')
    p.wait_for_function("document.querySelector('#tag').textContent.includes('WINTER')")
    (tmp / 'room.bin').write_bytes(base64.b64decode(p.evaluate('winterDump()')))
    b.close()
subprocess.run(['node', 'tools/winter-bake.mjs', str(tmp / 'room.bin'), 'assets/winter-light.bin', *sys.argv[1:]], cwd=root, check=True)

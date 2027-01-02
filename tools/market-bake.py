"""Recompute the shopping street's static indirect lighting, then run npm run build."""
from pathlib import Path
import base64, os, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
subprocess.run(['node', 'build.mjs'], cwd=root, check=True)
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    source = Path(tmp) / 'street.bin'
    chrome = os.getenv('CHROMIUM_PATH')
    b = pw.chromium.launch(executable_path=chrome, channel=None if chrome else 'chrome', args=['--enable-gpu'])
    p = b.new_page()
    p.on('pageerror', lambda e: print(e))
    p.goto((root / 'MorningStudio.html').as_uri() + '?test')
    p.select_option('#locationPick', '3')
    p.wait_for_function("document.querySelector('#tag').textContent.includes('SHOPPING')")
    source.write_bytes(base64.b64decode(p.evaluate('marketDump()')))
    b.close()
    subprocess.run(['node', 'tools/winter-bake.mjs', str(source), 'assets/market-light.bin',
                    sys.argv[1] if len(sys.argv)>1 else '180', 'outdoor'], cwd=root, check=True)

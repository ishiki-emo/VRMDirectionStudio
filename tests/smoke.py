"""Run after npm run build. Optionally set CHROMIUM_PATH or pass --personal."""
from pathlib import Path
import os, sys, argparse
from playwright.sync_api import sync_playwright

args = argparse.ArgumentParser()
args.add_argument("--personal", action="store_true")
personal = args.parse_args().personal
html = Path(__file__).resolve().parents[1] / ("Emo-MorningStudio.html" if personal else "MorningStudio.html")
assert html.is_file(), html
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 960, "height": 540})
    page.set_default_timeout(120000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: errors.append(r.url[:120]) if r.url.startswith(("https:", "http:")) else None)
    page.goto(html.as_uri() + "?test")
    page.wait_for_function("typeof window.walk === 'function'")
    if personal:
        page.wait_for_selector("#story")
    page.evaluate("walk(0.016)")
    page.click('#timelineOpen')
    page.click('#tlStyleTab')
    assert page.is_visible('#tlCaption')
    page.select_option('#tlFont','')
    page.fill('#tlFontName','MS Gothic')
    page.press('#tlFontName','Enter')
    page.click('#mcCameraTab')
    assert not page.is_visible('#tlCaption')
    page.click('#tlStyleTab')
    assert page.input_value('#tlFontName')=='MS Gothic'
    page.click('#tlClose')
    page.select_option("#locationPick", "1")
    page.evaluate("walk(0.016)")
    assert page.locator("#story option").count() == 6
    assert "コーヒーブレイク" in page.locator("#story").text_content()
    page.click("#movieOpen")
    page.evaluate("walk(0.016)")
    assert page.locator("body > canvas").evaluate("el => [el.width,el.height]") == [720, 1280]
    assert not page.is_checked("#voice")
    page.click("#closeMovie")
    page.select_option("#locationPick", "2")
    page.wait_for_function("document.querySelector('#tag').textContent.includes('WINTER')")
    page.evaluate("walk(0.016)")
    assert page.locator("#story option").count() == 6
    assert "冬の朝" in page.locator("#story").text_content()
    # The personal build also counts the avatar, about 81,000 triangles.
    assert page.evaluate("sceneStats().triangles") < (500000 if "--personal" in sys.argv else 400000)
    page.select_option("#locationPick", "0")
    page.evaluate("walk(0.016)")
    assert "きみと" in page.locator("#story").text_content()
    assert not errors, errors
    browser.close()
    print("PASS", html.name)

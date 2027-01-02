"""表情「ドヤ顔」が選べて顔が変わり、微笑みに戻せること。確認画像を captures/ に置く。"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,math,base64
ROOT=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),args=["--enable-gpu"])
    p=b.new_page(viewport={"width":700,"height":700},offline=True)
    errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto((ROOT/"Emo-MorningStudio.html").as_uri()+"?test")
    p.wait_for_selector("#story")
    p.evaluate("()=>{const s=document.getElementById('story');s.value=5;s.dispatchEvent(new Event('change'))}")
    def shot(name):
        assert p.evaluate("n=>{const f=document.getElementById('feeling');f.selectedIndex=[...f.options].findIndex(o=>o.text===n);f.dispatchEvent(new Event('change'));return f.selectedIndex}",name)>=0
        q=p.evaluate("()=>{for(let i=0;i<30;i++)walk(1/30);return footPose()[0]}")
        a=math.radians(float(p.input_value("#spin")));h=[q[0],q[1]+.5,q[2]]
        u=p.evaluate("([p,t])=>{testShot(p,t,11);return [...document.querySelectorAll('canvas')].sort((a,b)=>b.width*b.height-a.width*a.height)[0].toDataURL('image/jpeg',.9)}",[[h[0]+1.6*math.sin(a),h[1],h[2]+1.6*math.cos(a)],h])
        return base64.b64decode(u.split(",")[1])
    smile=shot("微笑み");smug=shot("ドヤ顔")
    (ROOT/"captures/Smug.jpg").write_bytes(smug)
    assert smile!=smug
    shot("微笑み")
    assert not errors,errors
    b.close()
print("smug ok")

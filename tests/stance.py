"""ポーズ「ガニ股で決め」。足首の高さ、左右の開き、元に戻す操作を確かめ、確認画像を captures/ に置く。"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,math,base64

ROOT=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),args=["--enable-gpu"])
    p=b.new_page(viewport={"width":900,"height":1100},offline=True)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto((ROOT/"Emo-MorningStudio.html").as_uri()+"?test")
    p.wait_for_selector("#story")
    def settle(n=40):
        return p.evaluate("n => {for(let i=0;i<n;i++)walk(1/30);return footPose()}",n)
    def choose(value):
        p.evaluate("v => {const g=document.getElementById('gesture');g.value=v;g.dispatchEvent(new Event('change'))}",value)
    p.evaluate("()=>{const s=document.getElementById('story');s.value=5;s.dispatchEvent(new Event('change'))}")
    stand=settle()
    choose("6")
    squat=settle()
    print("stand",[v[:3] for v in stand[:3]],"squat",[v[:3] for v in squat[:3]])
    hips=squat[0][:3]
    yaw=math.radians(float(p.input_value("#spin")))
    for name,turn in [("front",0),("side",70),("threequarter",-35)]:
        a=yaw+math.radians(turn);d=3.4
        url=p.evaluate("""([p,to]) => {testShot(p,to,34);return [...document.querySelectorAll('canvas')].sort((a,b)=>b.width*b.height-a.width*a.height)[0].toDataURL('image/jpeg',.9)}""",
          [[hips[0]+d*math.sin(a),hips[1]+.25,hips[2]+d*math.cos(a)],[hips[0],hips[1]+.12,hips[2]]])
        (ROOT/f"captures/Stance-{name}.jpg").write_bytes(base64.b64decode(url.split(",")[1]))
    ankles=[v[1] for v in squat[1:3]]
    assert max(abs(a-min(s[1] for s in stand[1:3])) for a in ankles)<.02
    assert stand[0][1]-hips[1]>.1
    assert math.dist(squat[1][:3],squat[2][:3])>math.dist(stand[1][:3],stand[2][:3])+.2
    choose("5")
    back=settle()
    assert max(math.dist(i[:3],j[:3]) for i,j in zip(stand[:3],back[:3]))<.005
    assert not errors,errors
    b.close()
print("stance ok")

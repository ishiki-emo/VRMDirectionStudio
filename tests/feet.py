"""Foot planting on the personal VRM. No camera, microphone or Leap device."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,math,json

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),args=["--enable-gpu"])
    p=b.new_page(viewport={"width":1366,"height":768},offline=True)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto((Path(__file__).resolve().parents[1]/"Emo-MorningStudio.html").as_uri()+"?test")
    p.wait_for_selector("#story")
    def click(name):
        p.locator("#"+name).click()
    def tick():
        return p.evaluate("() => {walk(1/30);return footPose()}")
    def drift(a,b):
        return max(math.dist(i[:3],j[:3]) for i,j in zip(a[1:],b[1:]) if i and j)
    def angle(a,b):
        return max(2*math.acos(min(1,abs(sum(x*y for x,y in zip(i[3:],j[3:]))))) for i,j in zip(a[1:],b[1:]) if i and j)
    tick()
    click("timelineOpen")
    click("mcTab")
    assert p.is_checked("#mcFeet")
    p.get_by_text("動作確認",exact=True).click()
    click("mcDemo")
    first=tick()
    click("mcRecord")
    # このページは walk() で手動で進める
    while p.locator("#timeline[data-countdown]").count():
        tick();p.wait_for_timeout(60)
    poses=[]
    for n in range(30):
        p.wait_for_timeout(60)
        poses.append(tick())
    p.keyboard.press("Space")
    print('Live ankle/toe max drift (m)',max(drift(first,v) for v in poses),'angle (rad)',max(angle(first,v) for v in poses))
    print('Hip height range',max(v[0][1] for v in poses)-min(v[0][1] for v in poses))
    with p.expect_download() as save:click("tlProjectCopy")
    data=json.loads(save.value.path().read_bytes())
    t=data["timeline"]
    assert t["takes"]
    rows=t["takes"][0]["frames"]
    t["base"].update(pos=[0,-.68,2.8],rot=[0,0,0,1],fov=42,blur=0)
    for i,row in enumerate(rows):
        a=math.radians(35*math.sin(2*math.pi*i/len(rows)))/2
        row[1:5]=[0,0,math.sin(a),math.cos(a)]
    p.set_input_files("#tlFile",{"name":"lean.json","mimeType":"application/json","buffer":json.dumps(data).encode()})
    p.wait_for_function("document.querySelector('#tlStatus').textContent.includes('開きました')")
    click("mcTab")
    click("mcFront")
    click("tlHome")
    rest=tick()
    t_end=rows[-1][0]
    lane=p.locator("#tlLane").bounding_box()
    def scrub(fraction):
        x=lane["x"]+16+(lane["width"]-32)*fraction*t_end*t["fps"]/t["length"]
        p.mouse.click(x,lane["y"]+24)
        return tick()
    playback=[]
    for _ in range(20):
        playback.append(scrub(_/20))
    planted=scrub(.25)
    click("mcFeet")
    floating=tick()
    print("Without IK (m)",drift(rest,floating))
    assert drift(rest,floating)>.025
    click("mcFeet")
    assert drift(planted,tick())<.001
    print("Replay max drift (m)",max(drift(rest,v) for v in playback),"angle (rad)",max(angle(rest,v) for v in playback))
    assert max(drift(first,v) for v in poses)<.001
    assert max(angle(first,v) for v in poses)<.001
    assert max(drift(rest,v) for v in playback)<.001
    assert max(angle(rest,v) for v in playback)<.001
    assert max(v[0][1] for v in poses)-min(v[0][1] for v in poses)>.005
    assert not errors,errors
    b.close()
    print("PASS")

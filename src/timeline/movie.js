import * as T from 'three'

export function movie(canvas,cam,visitor,fx,size){
 const $=id=>document.getElementById(id)
 const mic=$('voice'),script=$('scriptBox'),info=$('recStatus'),save=$('download'),btn=$('rec'),host=$('host')
 const fields=['spin','azimuth','altitude','sunPower','modelEV'].map($)
 const options=['dimensions','voice','limit','day','host','closeMovie'].map($)
 let saved=null,base={},state='off',chunks=[],recorder,stream,audio,ctx,analyser,data,volume=0,interval,start,deadline,url,elapsed=0
 const h=new T.Vector3(),q=new T.Quaternion()
 const stamp=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0')
 const dimensions=()=>$('dimensions').value.split('x').map(Number)
 function layout(){
  const [w,h]=dimensions(),wide=innerWidth>710
  const availW=wide?innerWidth-310:innerWidth,availH=wide?innerHeight:innerHeight*.61,k=Math.min(availW/w,availH/h)
  canvas.style.cssText='position:fixed;width:'+w*k+'px;height:'+h*k+'px;top:'+(availH-h*k)/2+'px;left:'+(availW-w*k)/2+'px'
 }
 function restore(){
  const m=visitor.model
  cam.position.copy(saved.position);cam.rotation.copy(saved.rotation);cam.fov=saved.fov;cam.updateProjectionMatrix()
  Object.assign(fx.lens,saved.lens)
  fields.forEach((el,i)=>el.value=saved.values[i])
  if(m){
   m.humanoid.resetNormalizedPose();m.humanoid.setNormalizedPose(saved.pose)
   m.expressionManager?.resetValues()
   for(const [k,v] of saved.expression)m.expressionManager.setValue(k,v)
   visitor.settings();m.update(0);m.springBoneManager?.reset()
  }
 }
 function compose(){
  restore()
  const m=visitor.model
  if($('day').checked){
   fields[1].value=39;fields[2].value=32;fields[3].value=88;fields[4].value=-1.5
  }
  fields[1].dispatchEvent(new Event('change'))
  if(m&&host.checked){
   const person=m.humanoid
   person.resetNormalizedPose()
   for(const side of ['left','right']){
    const sign=Math.sign(person.getNormalizedBoneNode(side+'LowerArm').position.x)||1
    person.getNormalizedBoneNode(side+'UpperArm').rotation.set(0,0,-sign*1.32)
    person.getNormalizedBoneNode(side+'LowerArm').rotation.set(0,-sign*.16,-sign*.09)
   }
   fields[0].value=T.MathUtils.radToDeg(cam.rotation.y)
   visitor.settings()
   m.expressionManager?.resetValues()
   if(m.expressionManager?.getExpression('relaxed'))m.expressionManager.setValue('relaxed',.44)
   m.update(0);m.springBoneManager?.reset()
  }
  base={}
  if(m)for(const name of ['spine','head']){
   const b=m.humanoid.getNormalizedBoneNode(name);if(b)base[name]=b.quaternion.clone()
  }
  if(m&&host.checked){
   cam.rotation.set(-.03,saved.rotation.y,0,'YXZ')
   const aspect=cam.aspect
   visitor.head(h)
   const scale=Math.max(.4,h.y-visitor.root.position.y)
   const span=scale*(aspect<1?.85:.71)
   cam.position.set(0,-span*.19,span/(2*Math.tan(.31))).applyQuaternion(cam.quaternion).add(h)
   fx.lens.enabled=true;fx.lens.blur=.26;fx.lens.ev=.1;fx.lens.lock=false
  }
  zoom()
 }
 function zoom(){
  const fov=host.checked&&visitor.model?35.52:saved.fov
  cam.fov=T.MathUtils.clamp(fov*+$('distance').value/100,12,110);cam.updateProjectionMatrix();cam.updateMatrixWorld()
  if(visitor.head(h)&&fx.lens.enabled)fx.lens.focus=Math.max(.1,-h.applyMatrix4(cam.matrixWorldInverse).z)
 }
 function animate(dt,t){
  const m=visitor.model
  if(!m)return
  if(analyser){
   analyser.getFloatTimeDomainData(data)
   let rms=0
   for(const s of data)rms+=s*s
   volume+=(T.MathUtils.clamp((Math.sqrt(rms/data.length)-.008)*10,0,1)-volume)*.58
  }else volume=0
  const em=m.expressionManager
  if(em?.getExpression('aa')&&(analyser||host.checked))em.setValue('aa',volume*.88)
  if(!host.checked)return
  const blink=Math.max(0,1-Math.abs((t+1.94)%3.73-3.5)/.115)
  if(em?.getExpression('blink'))em.setValue('blink',blink)
  for(const name in base){
   const b=m.humanoid.getNormalizedBoneNode(name)
   const head=name==='head'
   q.setFromEuler(new T.Euler(head?.021*Math.sin(t*2.4)+.055*volume:.013*Math.cos(t*2.1),head?.045*Math.sin(t*1.41):0,(head?.04:.013)*Math.sin(t*1.63)))
   b.quaternion.copy(base[name]).multiply(q)
  }
 }
 function enter(){
  if(state!=='off'||$('load').disabled)return
  visitor.cancel()
  const m=visitor.model
  saved={position:cam.position.clone(),rotation:cam.rotation.clone(),fov:cam.fov,lens:{...fx.lens},values:fields.map(el=>el.value),pose:m?.humanoid.getNormalizedPose(),expression:(m?.expressionManager?.expressions||[]).map(e=>[e.expressionName,e.weight])}
  state='idle';document.body.setAttribute('data-movie','')
  host.disabled=!m;host.checked=!!m
  $('distance').value=100;size();compose()
 }
 function exit(){
  if(state!=='idle')return
  restore();fields[1].dispatchEvent(new Event('change'))
  state='off';document.body.removeAttribute('data-movie');size();saved=null
 }
 function cleanup(){
  clearInterval(interval)
  for(const source of [audio,stream])source?.getTracks().forEach(t=>t.stop())
  ctx?.close().catch(()=>{})
  if(analyser&&visitor.model?.expressionManager?.getExpression('aa'))visitor.model.expressionManager.setValue('aa',0)
  stream=audio=ctx=analyser=recorder=null
  options.forEach(el=>el.disabled=false);host.disabled=!visitor.model
  state='idle';btn.disabled=false;btn.textContent='● 録画開始'
 }
 function stop(){
  if(state==='countdown'){cleanup();info.textContent='カウントダウンを中止しました';return}
  if(state!=='recording')return
  state='encoding';btn.disabled=true;clearInterval(interval)
  if(recorder.state!=='inactive')recorder.stop()
 }
 function meter(){
  const duration=+$('limit').value
  elapsed=Math.min(duration,(performance.now()-start)/1000)
  $('takeTime').textContent=stamp(elapsed);$('takeBar').value=elapsed
  if($('scrollText').checked)script.scrollTop=Math.max(0,script.scrollHeight-script.clientHeight)*Math.min(1,elapsed/(duration*.93))
  if(elapsed>=duration)stop()
 }
 async function record(){
  state='asking';btn.disabled=true
  options.forEach(el=>el.disabled=true)
  try{
   if(!window.MediaRecorder||!canvas.captureStream)throw Error('動画録画に対応したPCブラウザで開いてください。')
   if(mic.checked){
    if(!navigator.mediaDevices?.getUserMedia)throw Error('マイクを利用できません。マイクをオフにするか、localhost で開いてください。')
    info.textContent='マイクの許可を待っています'
    ctx=new AudioContext();await ctx.resume()
    audio=await navigator.mediaDevices.getUserMedia({audio:true,video:false})
    analyser=ctx.createAnalyser();analyser.fftSize=1024;data=new Float32Array(analyser.fftSize)
    ctx.createMediaStreamSource(audio).connect(analyser)
   }
   stream=canvas.captureStream(30)
   if(audio)stream.addTrack(audio.getAudioTracks()[0])
   const types=['video/mp4;codecs=avc1.42E028'+(audio?',mp4a.40.2':''),'video/webm;codecs=vp8'+(audio?',opus':''),'video/webm','video/mp4']
   const mimeType=types.find(s=>MediaRecorder.isTypeSupported(s))
   recorder=new MediaRecorder(stream,{...(mimeType?{mimeType}:{}),videoBitsPerSecond:canvas.width*canvas.height>1000000?12000000:6500000})
   chunks=[]
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
   recorder.onerror=()=>{info.textContent='録画が中断されました。保存できた範囲をご確認ください。'}
   recorder.onstop=()=>{
    const type=recorder.mimeType||chunks[0]?.type||'video/webm',ext=type.includes('mp4')?'mp4':'webm'
    if(chunks.length){
     if(url)URL.revokeObjectURL(url)
     url=URL.createObjectURL(new Blob(chunks,{type}));save.href=url;save.hidden=false
     save.download='Morning-'+Date.now()+'.'+ext
     info.textContent=ext.toUpperCase()+' を保存できます。次の録画完了時に置き換わります。'
    }else info.textContent='録画データがありません。画質を下げて再試行してください。'
    cleanup()
   }
   state='countdown';deadline=performance.now()+3000;btn.disabled=false;btn.textContent='中止'
   $('takeBar').max=+$('limit').value;$('takeBar').value=0;$('takeTime').textContent='00:00'
   if($('scrollText').checked)script.scrollTop=0
   info.textContent='3 秒後にスタート'
   interval=setInterval(()=>{
    if(state==='recording'){meter();return}
    const left=Math.ceil((deadline-performance.now())/1000)
    if(left>0){info.textContent=left+' 秒後にスタート';return}
    try{
     recorder.start(1000);state='recording';start=performance.now();btn.textContent='■ 停止'
     info.textContent=audio?'録画中　マイク ON':'録画中　音声なし'
    }catch(e){cleanup();info.textContent='録画を開始できませんでした。'+e.message}
   },80)
  }catch(e){cleanup();info.textContent=e.name==='NotAllowedError'?'マイクの使用が許可されませんでした。マイクをオフにして再試行できます。':e.message}
 }
 $('movieOpen').onclick=enter;$('closeMovie').onclick=exit
 $('dimensions').onchange=()=>{size();compose()}
 $('day').onchange=host.onchange=compose;$('distance').oninput=zoom
 script.oninput=()=>$('letters').textContent=Array.from(script.value.replace(/\s/g,'')).length+' 文字'
 btn.onclick=()=>state==='idle'?record():stop()
 window.addEventListener('pagehide',()=>{if(state==='recording')stop();audio?.getTracks().forEach(track=>track.stop())})
 return {get active(){return state!=='off'},dimensions,layout,animate,escape(){if(state==='idle')exit();else stop()}}
}

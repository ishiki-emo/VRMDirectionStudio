import {Quaternion,MathUtils} from 'three'
import {countdown} from './countdown.js'
import {facePresets,validFaces} from './face-presets.js'
import {AvatarRig,DEFAULT_LEAP} from '../../motion/avatar/rig.ts'
import {steadyTake} from '../../motion/avatar/cameraMotion.ts'
import {handBones} from '../../motion/avatar/handRig.ts'
import {LeapClient,toDesktopFrame} from '../../motion/tracking/leap.ts'
import {WebcamTracker} from '../../motion/tracking/webcam.ts'
import {VmcClient,vmcPose,vmcUpper,vmcLegs,extraBones} from '../../motion/tracking/vmc.js'

const $=id=>document.getElementById('mc'+id)
const bones=['hips','spine','chest','neck','head','leftUpperArm','rightUpperArm',...handBones('left'),...handBones('right')]
const inputs=[
 ['左まばたき','blinkLeft'],['右まばたき','blinkRight'],['開口','aa'],['横に引く','ee'],
 ['すぼめ','ou'],['丸い口','oh'],['口角','ih'],['笑顔','happy'],['眉を寄せる','angry'],['眉を上げる','sad']
]
const options=['AutoCenter','CenterTime','Smooth','Mirror','Pose','Feet','Steady','Low','AutoLow','Mount','SameHand','Flip','IK','Only','Lost','Delay','Arm','Up','Forward','Elbow','VmcPort','VmcLegs']
const defaults=Object.fromEntries(options.map(k=>[k,$(k).type==='checkbox'?$(k).checked:$(k).value]))
const clamp=MathUtils.clamp
const local=location.hostname==='127.0.0.1'&&/^\/[a-f0-9]{36}\/$/.test(location.pathname)
const firstValue=1+bones.length*4
// VMC takes append the bones the normal take leaves out, then the hip travel in metres.
const tail=t=>t.extra?t.extra.length*4+3:0
function check(condition){if(!condition)throw Error('演技データの形式が不正です')}
export function validateMotion(p){
 const takes=p.takes??[]
 check(Array.isArray(takes)&&(!takes.length||p.actor))
 const ids=new Set([0])
 for(const t of takes){
  check(t&&Number.isSafeInteger(t.id)&&t.id>0&&!ids.has(t.id)&&ids.has(t.parent))
  ids.add(t.id)
  check(Array.isArray(t.names)&&t.names.length<=128&&t.names.every(n=>typeof n==='string'&&n.length<256))
  if(t.extra!==undefined)check(Array.isArray(t.extra)&&t.extra.length>0&&new Set(t.extra).size===t.extra.length&&t.extra.every(n=>extraBones.has(n)))
  check(Array.isArray(t.frames)&&t.frames.length>0&&t.frames.every((a,i)=>
   Array.isArray(a)&&a.length===firstValue+t.names.length+2+tail(t)&&a.every(v=>Number.isFinite(v)&&Math.abs(v)<=3601)&&
   a[0]>=0&&(!i||a[0]>t.frames[i-1][0])))
  const unit=(a,j)=>check(Math.abs(Math.hypot(a[j],a[j+1],a[j+2],a[j+3])-1)<.002)
  for(const a of t.frames){
   for(let j=1;j<firstValue;j+=4)unit(a,j)
   if(t.extra){
    for(let j=a.length-tail(t);j<a.length-3;j+=4)unit(a,j)
    check(a.slice(-3).every(v=>Math.abs(v)<=10))
   }
  }
 }
 check(ids.has(p.take??0))
 if(p.tracking!==undefined){
  check(p.tracking&&typeof p.tracking==='object'&&!Array.isArray(p.tracking))
  check(validFaces(p.tracking))
  check(p.tracking.AutoCenter===undefined||typeof p.tracking.AutoCenter==='boolean')
  check(p.tracking.CenterTime===undefined||['2','5','10'].includes(p.tracking.CenterTime))
  check(p.tracking.SameHand===undefined||typeof p.tracking.SameHand==='boolean')
  if(p.tracking.yaw!==undefined)check(Number.isFinite(p.tracking.yaw))
  const {map,neutral}=p.tracking
  if(map)check(Array.isArray(map)&&map.length===inputs.length&&map.every(m=>typeof m.name==='string'&&Number.isFinite(m.gain)&&m.gain>=0&&m.gain<=2))
  if(neutral){
   const quat=q=>Array.isArray(q)&&q.length===4&&q.every(Number.isFinite)&&Math.abs(Math.hypot(...q)-1)<.002
   check(quat(neutral.head)&&Array.isArray(neutral.body)&&neutral.body.every(([k,q])=>bones.includes(k)&&quat(q)))
  }
 }
}
function takeAt(p,time){
 let id=p.take
 while(id){
  const t=p.takes.find(t=>t.id===id)
  if(!t)return
  if(time>=t.frames[0][0]-1e-6&&time<=t.frames.at(-1)[0]+1e-6)return t
  id=t.parent
 }
}
const steadied=new WeakMap()
function sample(model,t,time,nodes,steady){
 const frames=t.frames
 let lo=0,hi=frames.length-1
 while(hi-lo>1){const mid=(lo+hi)>>1;if(frames[mid][0]<=time)lo=mid;else hi=mid}
 const a=frames[lo],b=frames[hi],u=a===b?0:clamp((time-a[0])/(b[0]-a[0]),0,1)
 const q=new Quaternion()
 nodes.forEach((node,i)=>{
  if(node)node.quaternion.fromArray(a,1+i*4).normalize().slerp(q.fromArray(b,1+i*4).normalize(),u)
 })
 if(steady){
  let torso=steadied.get(t.frames)
  if(!torso)steadied.set(t.frames,torso=steadyTake(t.frames))
  for(let k=0;k<3;k++)nodes[k]?.quaternion.copy(torso[lo][k]).slerp(torso[hi][k],u)
 }
 if(t.extra){
  const at=a.length-tail(t)
  t.extra.forEach((name,i)=>model.humanoid.getNormalizedBoneNode(name)?.quaternion.fromArray(a,at+i*4).normalize().slerp(q.fromArray(b,at+i*4).normalize(),u))
  const hips=nodes[0]
  if(hips)['x','y','z'].forEach((k,i)=>hips.position[k]+=MathUtils.lerp(a[a.length-3+i],b[b.length-3+i],u))
 }
 let i=firstValue
 const next=()=>MathUtils.lerp(a[i],b[i++],u)
 const em=model.expressionManager
 em?.resetValues()
 for(const name of t.names){const value=next();if(em?.expressions.some(e=>e.expressionName===name))em.setValue(name,value)}
 if(model.lookAt){model.lookAt.yaw=next();model.lookAt.pitch=next()}
}
export function motion(visitor,root,api){
 let model,baseline,nodes,rig,tracker,leap,live=false,recording,settings,face,lastFace=-Infinity,lastHand=-Infinity,lastPose=-Infinity
 let applied=false,lastSample='',lastStatus=0,values=[],maps=[],lastPacket=-Infinity
 let vmc,vmcBody,vmcYaw=0,vmcInfo='',lastVmc=-Infinity
 const faces=facePresets($)
 const count=countdown(root,document.getElementById('tlPreview'))
 const pending=new Map()
 const compact={width:320,height:240,fps:15}
 let switching=false,rateStart=0,handFrames=0,renderFrames=0,rates=''
 const p=()=>api.project()
 const log=s=>$('Log').textContent=s
 const opts=()=>({mirror:$('Mirror').checked,pose:$('Pose').checked,cameraSmooth:+$('Smooth').value/100,recenterSeconds:settings.neutral&&$('AutoCenter').checked?+$('CenterTime').value:0})
 const ready=()=>$('Demo').checked||performance.now()-Math.max(lastFace,lastPose,lastHand,lastVmc)<700
 function tab(motion,lips=false,captions=false){
  if(motion&&local&&!tracker)refreshDevices()
  $('Panel').hidden=!motion;$('CameraPanel').hidden=motion||lips||captions
  document.getElementById('tlStyle').hidden=!captions
  document.getElementById('tlStyleTab').classList.toggle('primary',captions)
  root.toggleAttribute('data-captions',captions)
  document.getElementById('lipPanel').hidden=!lips
  document.getElementById('lipTab').classList.toggle('primary',lips)
  $('CameraTab').classList.toggle('primary',!motion&&!lips&&!captions);$('Tab').classList.toggle('primary',motion)
  $('Panel').parentElement.scrollTop=0
  root.toggleAttribute('data-motion',motion||!!p().takes?.length)
  $('Row').hidden=!root.hasAttribute('data-motion')
  api.resize()
 }
 $('Tab').onclick=$('Edit').onclick=()=>tab(true)
 $('CameraTab').onclick=()=>tab(false)
 document.getElementById('tlStyleTab').onclick=()=>tab(false,false,true)
 document.getElementById('lipTab').onclick=document.getElementById('lipEdit').onclick=()=>tab(false,true)
 function resetPose(){
  if(!model||!baseline)return
  visitor.root.rotation.y=baseline.yaw
  model.humanoid.resetNormalizedPose();model.humanoid.setNormalizedPose(baseline.pose)
  model.expressionManager?.resetValues()
  for(const [n,v] of baseline.expr)model.expressionManager.setValue(n,v)
  if(model.lookAt)Object.assign(model.lookAt,baseline.look)
  model.update(0);applied=false;lastSample=''
 }
 // Hand IK expects an actor facing +Z. Studio presets may rotate the parent by any angle.
 function inActorSpace(fn){
  const root=visitor.root,yaw=root.rotation.y
  try{root.rotation.y=0;root.updateMatrixWorld(true);return fn()}
  finally{root.rotation.y=yaw;root.updateMatrixWorld(true)}
 }
 function ensureRig(){
  if(rig)return
  model.humanoid.resetNormalizedPose();model.update(0);model.scene.updateMatrixWorld(true)
  rig=inActorSpace(()=>new AvatarRig(model))
  const neutral=settings.neutral
  if(neutral)rig.setCalibration({head:new Quaternion().fromArray(neutral.head),body:new Map(neutral.body.map(([k,a])=>[k,new Quaternion().fromArray(a)]))})
  resetPose()
 }
 function groundFeet(on=$('Feet').checked){
  // The rest ankles were measured at zero stage yaw. Only update the bone
  // ancestor chains during the solve, then let the normal VRM update draw it.
  const root=visitor.root,yaw=root.rotation.y
  try{root.rotation.y=0;rig.solveFeet(on)}
  finally{root.rotation.y=yaw;root.updateMatrixWorld(false)}
 }
 function setLive(on){
  if(on)ensureRig()
  if(on!==live){resetPose();if(on){model.expressionManager?.resetValues();model.humanoid.resetNormalizedPose()}}
  if(!on){faces.reset();cancelCount()}
  live=on
  $('Live').classList.toggle('primary',on);$('Review').classList.toggle('primary',!on)
  $('Record').disabled=!on||!ready()
 }
 $('Live').onclick=()=>{api.pause();setLive(true);log('入力を確認して IN から収録します')}
 $('Front').onclick=()=>{
  if(settings.yaw===undefined)settings.yaw=api.angle()
  else delete settings.yaw
  $('Front').textContent=settings.yaw===undefined?'今のカメラに正対':'元の向きに戻す'
  lastSample=''
  log('人物の向きはライブとテイク再生に反映されます')
 }
 $('Review').onclick=()=>{api.pause();setLive(false);log('タイムラインの演技を表示中')}
 let listRequest=0,scanning=false
 function cameraError(e){
  const detail={
   NotAllowedError:'カメラが許可されていません。ブラウザのサイト設定と Windows のカメラのアクセス許可を確認してください。',
   NotReadableError:'映像を取得できません。他のアプリやタブのカメラを停止してから再試行してください。',
   AbortError:'カメラの開始が中断されました。別の機器を選ぶか、再試行してください。',
   NotFoundError:'映像入力が見つかりません。接続後に一覧を更新してください。',
   OverconstrainedError:'選択した機器または設定を使用できません。一覧を更新して再選択してください。'
  }
  return detail[e.name]??e.message
 }
 function cameraLock(lock){
  $('Device').disabled=$('Low').disabled=$('Scan').disabled=lock||!local
  $('Cam').disabled=!local||scanning
 }
 async function refreshDevices(activeId){
  const request=++listRequest
  const select=$('Device')
  try{
   const all=await WebcamTracker.listCameras()
   if(request!==listRequest||!model)return
   const devices=all.filter(d=>d.deviceId)
   const id=activeId||select.value
   select.replaceChildren(new Option('自動選択（Leap を除く）',''),...devices.map((d,i)=>new Option(d.label||'カメラ '+(i+1),d.deviceId)))
   select.value=devices.find(d=>d.deviceId===id)?.deviceId??(devices.length===1?devices[0].deviceId:'')
   const hidden=!devices.some(d=>d.label)
   $('Scan').dataset.permission=hidden?'yes':'no'
   $('Scan').textContent=hidden?'許可して一覧取得':'一覧を更新'
   $('ListState').textContent=hidden?'機器名の取得時だけカメラを一時的に開きます。':(tracker?'切り替えるにはカメラを OFF にします。':'')
   select.title=select.selectedOptions[0].text
  }catch(e){if(request===listRequest)$('ListState').textContent=cameraError(e)}
 }
 $('Device').onchange=()=>{$('Device').title=$('Device').selectedOptions[0].text}
 $('Scan').onclick=async()=>{
  if(scanning||tracker||!local)return
  if($('Scan').dataset.permission!=='yes')return refreshDevices()
  scanning=true;cameraLock(true)
  $('CamState').textContent='カメラの許可を確認中…'
  let stream
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:false,video:true})
   if(model)await refreshDevices()
   $('CamState').textContent=$('Device').options.length>1?'映像入力を選んで「カメラ ON」を押してください。':'Leap 以外のカメラを取得できませんでした。'
  }catch(e){
   if(model)await refreshDevices()
   $('CamState').textContent=cameraError(e)
  }finally{
   stream?.getTracks().forEach(t=>t.stop())
   scanning=false;cameraLock(!!tracker)
  }
 }
 if(local)navigator.mediaDevices?.addEventListener('devicechange',()=>{
  if(model&&!scanning&&!tracker&&!$('Panel').hidden)refreshDevices()
 })
 function stopCamera(){
  tracker?.stop();tracker=null;face=null;lastFace=lastPose=-Infinity;switching=false
  $('Cam').textContent='カメラ ON';$('CamState').textContent=''
  cameraLock(scanning)
  if(local&&model&&!$('Panel').hidden)refreshDevices()
 }
 function stopLeap(){
  leap?.stop();leap=null;pending.clear();lastHand=lastPacket=-Infinity
  rig?.setLeapOptions(DEFAULT_LEAP)
  $('Leap').textContent='Leap ON';$('LeapState').textContent=''
  $('Rates').textContent=''
 }
 function stopVmc(){
  vmc?.stop();vmc=vmcBody=null;vmcInfo='';vmcYaw=0;lastVmc=-Infinity
  $('Vmc').textContent='VMC 受信 ON';$('VmcState').textContent=''
  $('VmcPort').disabled=$('VmcLan').disabled=!local
 }
 $('Vmc').onclick=()=>{
  if(vmc){stopVmc();setLive(false);return}
  stopCamera();stopLeap();$('Demo').checked=false
  setLive(true)
  const url=new URL('vmc',location.href)
  url.protocol='ws:';url.search='?port='+$('VmcPort').value+($('VmcLan').checked?'&lan=1':'')
  const body=vmcBody=vmcPose(model),client=vmc=new VmcClient({url:url.href,
   onFrame(frame,time){if(vmc===client){body.receive(frame);lastVmc=time}},
   onStatus(s){
    if(vmc!==client)return
    if(s.type==='error'){stopVmc();setLive(false);$('VmcState').textContent=s.message}
    else vmcInfo='ポート '+s.port+(s.lan?'（ほかの機器からも可）':'')
   }})
  $('Vmc').textContent='VMC 受信 OFF';$('VmcState').textContent='受信を準備中…'
  $('VmcPort').disabled=$('VmcLan').disabled=true
 }
 function disconnect(){
  stopCamera();stopLeap();stopVmc();$('Demo').checked=false;setLive(false);rig=null
 }
 $('Off').onclick=()=>{disconnect();log('入力を停止しました')}
 $('Devices').onclick=()=>{if(!recording)$('Off').click()}
 window.addEventListener('pagehide',()=>{if(model){api.pause();disconnect()}})
 function mapping(reset=false){
  const names=model.expressionManager?.expressions.filter(e=>e.binds?.length).map(e=>e.expressionName)??[]
  $('Map').replaceChildren()
  maps=inputs.map(([label,source],i)=>{
   const row=document.createElement('div'),select=document.createElement('select'),slider=document.createElement('input')
   row.className='pair map'
   select.ariaLabel=label+'の表情';slider.ariaLabel=label+'の強さ'
   select.add(new Option('オフ',''))
   for(const n of names)select.add(new Option(n,n))
   const saved=!reset&&settings.map?.[i]
   const name=saved?saved.name:source
   select.value=names.includes(name)?name:''
   slider.type='range';slider.max=200;slider.value=String(Math.round((saved?saved.gain:1)*100))
   slider.title=slider.value+'%'
   select.onchange=slider.oninput=()=>{
    slider.title=slider.value+'%'
    settings.map=maps.map(({select,slider})=>({name:select.value,gain:+slider.value/100}))
    log(label+' → '+(select.value||'オフ')+' '+slider.title)
   }
   row.append(label,select,slider);$('Map').append(row)
   return {select,slider}
  })
 }
 $('Reset').onclick=()=>{delete settings.map;mapping(true)}
 function mapFace(dt){
  const em=model.expressionManager
  if(!em)return
  const b=face?.blendshapes??{},detected=performance.now()-lastFace<500
  const targets=new Map()
  const learned=faces.apply(detected?b:null,dt,targets)
  const eyes=faces.eyes(rig.expressionInput('blinkLeft'),rig.expressionInput('blinkRight'),dt)
  inputs.forEach(([,name],i)=>{
   if(learned&&i>=7)return
   let v=i<2?eyes[i]:rig.expressionInput(name)
   if(i>=8){
    const raw=i===8?((b.browDownLeft??0)+(b.browDownRight??0))/2:b.browInnerUp??0
    v=MathUtils.lerp(values[i]??0,detected?raw:0,1-Math.exp(-dt*20));values[i]=v
   }
   const {select,slider}=maps[i]
   if(select.value)targets.set(select.value,Math.max(targets.get(select.value)??0,Math.min(1,v*slider.value/100)))
  })
  em.resetValues()
  for(const [n,v] of targets)em.setValue(n,v)
 }
 function showCenter(){
  const active=$('AutoCenter').checked
  $('CenterTime').disabled=!active
  $('CenterHint').hidden=!active
  $('CenterHint').textContent=settings.neutral?'正面付近で動きが落ち着いた時だけ、頭と体のズレを補正します。':'ライブで「正面を登録」すると補正が始まります。'
 }
 $('Cal').onclick=()=>{
  if(vmc){
   const yaw=vmcBody.center()
   if(!live||yaw===null)return log('VMC を受信してから登録してください')
   vmcYaw=yaw;log('受信中の体の向きと立ち位置を正面にしました');return
  }
  if(!live||!rig||performance.now()-lastFace>500)return log('顔を検出してから登録してください')
  rig.calibrate()
  const c=rig.getCalibration()
  settings.neutral={head:c.head.toArray(),body:[...c.body].map(([k,q])=>[k,q.toArray()])}
  showCenter()
  log('正面を登録しました。設定はプロジェクトに保存されます')
 }
 function syncLeap(){
  const only=$('Only').checked
  $('LostRow').hidden=!only
  $('DelayRow').hidden=!only||$('Lost').value!=='drop'
  rig?.setLeapOptions({...DEFAULT_LEAP,mount:$('Mount').value,enabled:only?!!leap:leap?.state==='ready',
   armLength:+$('Arm').value,ik:$('IK').checked,leapOnlyArms:only,
   lostMode:only?$('Lost').value:'drop',dropDelay:only?+$('Delay').value:DEFAULT_LEAP.dropDelay,
   offsetUp:+$('Up').value,offsetForward:+$('Forward').value,elbowOut:+$('Elbow').value/100})
 }
 const showSmooth=()=>$('SmoothLevel').value=$('Smooth').value+'%'
 $('Smooth').oninput=()=>{settings.Smooth=$('Smooth').value;showSmooth()}
 for(const key of options)$(key).onchange=()=>{
  const el=$(key)
  if(el.type==='number')el.value=clamp(+el.value,+el.min,+el.max)
  settings[key]=el.type==='checkbox'?el.checked:el.value
  if(key==='AutoCenter'){rig?.resetCenter();return showCenter()}
  if(key==='CenterTime')return
  if(key==='Smooth')return showSmooth()
  if(key==='Feet'||key==='Steady')lastSample=''
  if(key==='Pose'&&tracker)tracker.enablePose=el.checked
  if(key==='Mount')leap?.setMount(el.value)
  // Release both arms so the pose held by the previous side does not remain.
  if(key==='SameHand'){pending.clear();rig?.setLeapOptions(DEFAULT_LEAP)}
  if(key==='AutoLow'&&el.checked)compactIfNeeded()
  syncLeap()
 }
 function watchCamera(camera){
  $('Video').srcObject.getVideoTracks()[0].onended=()=>{if(camera===tracker){stopCamera();log('カメラ接続が終了しました')}}
 }
 async function compactIfNeeded(){
  const camera=tracker
  if(!leap||!$('AutoLow').checked||!camera?.isRunning||switching)return
  switching=true
  try{
   await camera.useCompactMode(compact)
   if(camera===tracker)watchCamera(camera)
  }catch(e){
   if(camera===tracker){stopCamera();$('CamState').textContent='軽量設定に切り替えられませんでした。'+cameraError(e)}
  }finally{if(camera===tracker)switching=false}
 }
 $('Cam').onclick=async()=>{
  if(tracker){stopCamera();if(!leap)setLive(false);return}
  $('Demo').checked=false;if(vmc)stopVmc()
  const camera=tracker=new WebcamTracker({video:$('Video'),onVideo:(label,id)=>{
   if(camera!==tracker)return
   $('CamState').textContent=label+'　映像取得済み・認識モデルを準備中…'
   refreshDevices(id)
  },onFrame:f=>{
   if(camera!==tracker)return
   if(f.face){face=f.face;lastFace=f.time;if(live&&!recording)faces.sample(f.time,face.blendshapes)}
   if(f.pose?.image[11]?.visibility>.5&&f.pose.image[12].visibility>.5)lastPose=f.time
   if(live)rig.applyFrame(f,$('Video'),opts())
  }})
  camera.enablePose=$('Pose').checked
  $('Cam').textContent='キャンセル';$('CamState').textContent='カメラの許可・映像入力を確認中…'
  cameraLock(true)
  try{
   const light=$('Low').checked||leap&&$('AutoLow').checked
   await camera.start($('Device').value||undefined,light?compact:{width:640,height:480,fps:30})
   if(camera!==tracker)return
   setLive(true);$('Cam').textContent='カメラ OFF'
   watchCamera(camera)
   await compactIfNeeded()
  }catch(e){if(camera===tracker){
   stopCamera()
   $('CamState').textContent=camera.cameraLabel?'映像取得済み。認識の開始に失敗しました　'+e.message:cameraError(e)
  }}
 }
 $('Leap').onclick=()=>{
  if(leap){stopLeap();if(!tracker)setLive(false);return}
  $('Demo').checked=false;if(vmc)stopVmc()
  setLive(true)
  const client=leap=new LeapClient({url:new URL('leap',location.href).href.replace('http:','ws:'),onState:syncLeap,onFrame:f=>{
   if(leap!==client)return
   lastPacket=f.time
   // Empty frames and updates for the other hand must not erase a usable sample.
   for(const hand of f.hands){
    if(hand.confidence<.1)continue
    pending.set(hand.side,{hand,time:f.time,sampleTime:f.sampleTime})
    lastHand=f.time
   }
  }})
  leap.setMount($('Mount').value);leap.start();$('Leap').textContent='Leap OFF'
  rateStart=performance.now();handFrames=renderFrames=0;rates=''
  compactIfNeeded()
 }
 $('Demo').onchange=()=>{
  if($('Demo').checked){stopCamera();stopLeap();stopVmc();setLive(true);log('模擬入力で演技を確認中')}
  else{stopCamera();setLive(false)}
 }
 function animate(dt){
  const now=performance.now()
  if(vmc){
   const legs=$('VmcLegs').checked
   if(legs)groundFeet(false)
   vmcBody.apply(dt,{smooth:+$('Smooth').value/100,legs,yaw:vmcYaw})
   if(!legs)groundFeet()
   return
  }
  if($('Demo').checked){
   const t=now/1000
   face={headRotation:new Quaternion().setFromAxisAngle({x:0,y:1,z:0},.55*Math.sin(t*2)),blendshapes:{jawOpen:.25+.25*Math.sin(t*9),mouthSmileLeft:.65,mouthSmileRight:.65,eyeBlinkLeft:Math.max(0,Math.cos(t*3)*12-11)}}
   lastFace=now;rig.applyFrame({time:now,face},$('Video'),opts())
  }
  const mount=$('Mount').value
  if(pending.size){
   let appliedHand=false
   inActorSpace(()=>{
    for(const {hand,time,sampleTime} of pending.values()){
     if(now-time<500&&rig.applyLeap({time,sampleTime,hands:[toDesktopFrame(hand,mount,$('Flip').checked)]},{...opts(),mirror:!$('SameHand').checked}))appliedHand=true
    }
   })
   if(appliedHand)handFrames++
   pending.clear()
  }
  rig.update(dt,opts())
  if($('Demo').checked&&nodes[0])nodes[0].rotation.z=.28*Math.sin(now*.002)
  groundFeet();mapFace(dt)
 }

 function refresh(){
  const project=p(),takes=project.takes??[]
  $('Take').replaceChildren(new Option('演技なし',0),...takes.map(t=>new Option('Take '+t.id,t.id)))
  $('Take').value=project.take??0;$('Delete').disabled=!project.take
  $('Label').textContent=project.take?'Take '+project.take:'演技'
  const show=!$('Panel').hidden||takes.length>0
  if(root.hasAttribute('data-motion')!==show){
   root.toggleAttribute('data-motion',show);$('Row').hidden=!show;api.resize()
  }else api.draw()
 }
 $('Take').onchange=()=>{api.remember();p().take=+$('Take').value;lastSample='';setLive(false);refresh()}
 $('Delete').onclick=()=>{
  const project=p(),id=project.take
  if(!id)return
  api.remember()
  const parent=project.takes.find(t=>t.id===id).parent
  project.takes=project.takes.filter(t=>t.id!==id).map(t=>t.parent===id?{...t,parent}:t)
  project.take=parent;lastSample='';refresh()
 }
 function capture(){
  const time=Math.round(api.time()*1e7)/1e7
  if(recording.frames.at(-1)?.[0]>=time)return
  const a=[time]
  for(const node of nodes){
   const q=node?.quaternion
   if(q)a.push(q.x,q.y,q.z,q.w)
   else a.push(0,0,0,1)
  }
  for(const n of recording.names)a.push(model.expressionManager.getValue(n)??0)
  a.push(model.lookAt?.yaw??0,model.lookAt?.pitch??0)
  if(recording.extra){
   for(const n of recording.extra)a.push(...model.humanoid.getNormalizedBoneNode(n).quaternion.toArray())
   a.push(...vmcBody.offset.toArray())
  }
  if(a.every(Number.isFinite))recording.frames.push(a.map(n=>Math.round(n*1e7)/1e7))
 }
 $('Record').onclick=()=>{
  if(recording||count.active){api.pause();return}
  if(!live||!ready())return log('入力を検出してから収録してください')
  api.pause()
  root.setAttribute('data-recording','')
  $('Record').textContent='■ 開始を取り消す　Space'
  $('Panel').parentElement.scrollTop=0
  log('まもなく収録を始めます')
  count.start(record)
 }
 function resetRecord(){
  root.removeAttribute('data-recording')
  $('Record').textContent='● IN から収録'
 }
 function cancelCount(){
  if(!count.cancel())return
  resetRecord();log('収録の開始を取り消しました')
 }
 function record(){
  // 位置につく間に顔や手が一瞬外れても始める。機器ごと切れたときだけ中止する
  if(!tracker&&!leap&&!vmc&&!$('Demo').checked){resetRecord();return log('入力が切断されたため収録を始めませんでした')}
  api.start()
  const project=p()
  recording={id:(project.takes?.at(-1)?.id??0)+1,parent:project.take??0,frames:[],
   names:model.expressionManager?.expressions.filter(e=>e.binds?.length).map(e=>e.expressionName)??[]}
  if(vmc){
   const extra=[...vmcUpper,...$('VmcLegs').checked?vmcLegs:[]].filter(n=>model.humanoid.getNormalizedBoneNode(n))
   if(extra.length)recording.extra=extra
  }
  $('Record').textContent='■ 収録を停止　Space'
  log('収録中　Take '+recording.id)
  capture()
 }
 function finish(){
  cancelCount()
  if(!recording)return
  capture()
  const take=recording
  recording=null;resetRecord()
  setLive(false)
  if(take.frames.length<2){log('収録が短すぎるため中止しました');return}
  const project=p()
  project.takes=[...(project.takes??[]),take];project.take=take.id
  refresh();log('Take '+take.id+' を記録しました。Space で確認、ライブで撮り直し')
 }
 function init(){
  disconnect();resetPose()
  model=visitor.model
  $('Tab').hidden=document.getElementById('lipTab').hidden=!model
  if(!model){tab(false);return}
  baseline={yaw:visitor.root.rotation.y,pose:model.humanoid.getNormalizedPose(),expr:model.expressionManager?.expressions.map(e=>[e.expressionName,e.weight])??[],
   look:{yaw:model.lookAt?.yaw??0,pitch:model.lookAt?.pitch??0}}
  nodes=bones.map(n=>model.humanoid.getNormalizedBoneNode(n))
  settings=p().tracking??={}
  $('Front').textContent=settings.yaw===undefined?'今のカメラに正対':'元の向きに戻す'
  for(const key of options){
   const el=$(key),v=settings[key]??defaults[key]
   if(el.type==='checkbox')el.checked=!!v
   else{
    el.value=v
    if(!el.value||!el.validity.valid)el.value=defaults[key]
   }
  }
  faces.init(settings,model.expressionManager);showCenter();showSmooth();syncLeap();mapping();values=[]
  $('Cam').disabled=$('Leap').disabled=$('Vmc').disabled=$('VmcPort').disabled=$('VmcLan').disabled=!local
  $('Setup').textContent=local?'':'実機入力は Start-MorningStudio.cmd から起動。下の「動作確認」はこのまま使えます。'
  log('IN / OUT で収録範囲を指定')
  tab(false);refresh()
 }
 function update(dt){
  if(!model)return
  count.tick()
  const now=performance.now()
  if(leap){
   renderFrames++
   const seconds=(now-rateStart)/1000
   if(seconds>=1){
    rates='手の反映 '+Math.round(handFrames/seconds)+' 回/秒　描画 '+Math.round(renderFrames/seconds)+' fps'
    rateStart=now;handFrames=renderFrames=0
   }
  }
  faces.tick(now,live&&tracker?.isRunning&&!recording)
  if(now-lastStatus>200){
   lastStatus=now
   $('Devices').hidden=!tracker&&!leap&&!vmc
   $('Devices').textContent='● '+[tracker?'カメラ':'',leap?'Leap':'',vmc?'VMC':''].filter(Boolean).join(' + ')+'　切断'
   $('Record').disabled=!recording&&!count.active&&(!live||!ready())
   if(tracker?.isRunning)$('CamState').textContent=switching?'カメラの負荷を調整中…':tracker.cameraLabel+'　認識 '+Math.round(tracker.fps)+' fps　'+(now-lastFace<500?'顔 ✓':'顔待ち')+(now-lastPose<500?'　体 ✓':'')
   if(vmc&&vmcInfo)$('VmcState').textContent=vmcInfo+'　'+(lastVmc<0?'送信待ち':now-lastVmc>1000?'受信が止まっています':'受信 '+Math.round(vmc.fps)+' fps')+(live?'':'　再生確認中')
   if(leap){
    const state=leap.state==='ready'?(now-lastPacket>600?'受信待ち':'受信 '+Math.round(leap.fps)+' fps'):({'no-service':'サービス待ち','no-device':'機器待ち',connecting:'接続中…',disconnected:'再接続待ち'})[leap.state]
    $('LeapState').textContent=state+(live?'　左 '+rig.handStatus('left',now)+' / 右 '+rig.handStatus('right',now):'　再生確認中')
    $('Rates').textContent=live?rates:''
   }
  }
  if(live){
   visitor.root.rotation.y=settings.yaw??baseline.yaw
   animate(dt);if(recording)capture()
   applied=true;return
  }
  const time=api.time(),take=takeAt(p(),time)
  if(!take){if(applied)resetPose();return}
  const key=take.id+'@'+time
  if(lastSample!==key){
   ensureRig()
   visitor.root.rotation.y=settings.yaw??baseline.yaw
   model.humanoid.resetNormalizedPose()
   // A VMC take has its own torso and may carry its own legs.
   const legs=take.extra?.some(n=>vmcLegs.includes(n))
   if(legs)groundFeet(false)
   sample(model,take,time,nodes,$('Steady').checked&&!take.extra)
   if(!legs)groundFeet()
   lastSample=key;applied=true
  }
 }
 function close(){
  disconnect();resetPose();baseline=null;model=null;$('Devices').hidden=true
 }
 return {init,update,close,finish,refreshMapping:()=>mapping(),get live(){return live},get recording(){return !!recording||count.active},get driving(){return applied||live}}
}

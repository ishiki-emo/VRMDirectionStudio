import {timeline} from './timeline/timeline.js'
import {spoutOutput} from './export/spout.js'
import {programs} from './timeline/program.js'
import {movie} from './timeline/movie.js'
import {office} from './stage/office.js'
import {market} from './stage/market.js'
import {winterOffice} from './stage/winter-office.js'
import {loadStage} from './stage/glb-stage.js'
import {stageHeight} from './stage/stage-height.js'
import {lobbyTime,timeOptions} from './stage/lobby-time.js'
import {quality} from './quality.js'
import {director} from './director/director.js'
import {finder} from './camera/finder.js'
import {daylight} from './look/sunlight.js'
import {avatar} from './avatar/avatar.js'
import {shoreline} from './stage/bedrock.js'
import {vegetation} from './stage/foliage.js'
import {ambience} from './audio/sound.js'
import * as T from 'three'
import {ocean} from './stage/ocean.js'
import {coast} from './stage/coast.js'
import {road} from './stage/road.js'
import {town} from './stage/town.js'
import {rail} from './stage/rail.js'
import {train} from './stage/train.js'
import {optics} from './look/post.js'
const $=s=>document.querySelector(s),buttons=document.querySelectorAll('nav button'),hint=$('#hint')
const scene=new T.Scene(),cam=new T.PerspectiveCamera(64,1,.11,4400)
const renderer=new T.WebGLRenderer({powerPreference:'high-performance',preserveDrawingBuffer:true})
const canvas=renderer.domElement
document.body.append(canvas)
let inside=false,room,winter,street,interior,stage,locationId='0',localFile
const sun=new T.Vector3(-.134,.127,-1).normalize(),height=z=>inside?0:Math.max(0,z-4)*.142
scene.fog=new T.FogExp2(0xffc698,.0058)
const shore=shoreline(),waves=ocean(scene,sun,shore)
const key=new T.DirectionalLight(0xffd197,5.6)
key.target.position.set(0,1,8);key.position.copy(key.target.position).addScaledVector(sun,92)
const hemi=new T.HemisphereLight(0xb5d7ff,0xfcb588,.89)
const oceanSky=scene.children[0]
const refreshSky=daylight(renderer,scene,sun,key,hemi)
scene.add(key,key.target,hemi)
key.castShadow=true;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
key.shadow.mapSize.set(2048,2048)
Object.assign(key.shadow.camera,{left:-40,right:40,top:36,bottom:-36,near:2,far:161})
key.shadow.camera.updateProjectionMatrix()
key.shadow.normalBias=.022;key.shadow.bias=-.00008
const plants=vegetation(scene,sun);coast(scene,height,plants,shore);town(scene,height,plants);plants.finish();road(scene,height)(renderer)
const gates=rail(scene),cars=train(scene),fx=optics(renderer,scene,cam,sun,key)
const shoreGroup=new T.Group()
for(const obj of scene.children.slice(1))if(![key,key.target,hemi].includes(obj))shoreGroup.add(obj)
scene.add(shoreGroup)
const officeViews=[[.17,3.5,.08,-.14],[-2.53,1.55,.27,-.16],[1.9,2.75,-.46,-.16]]
const spots=[[-5.12,-1.77,-2.04,.26],[2.11,5.14,-1.26,.02],[2.85,4.42,.05,1.59],[-3.44,-2.58,-4.52,-3.68],[4.99,5.94,-4.42,-3.44],[-6.12,-5.2,3.24,4.08],[-3.7,.8,4.12,4.92]]
const clear=(x,z)=>interior?interior.clear(x,z):true
const officeClear=(x,z)=>!spots.some(([a,b,c,d])=>x>a&&x<b&&z>c&&z<d)
const evening={views:officeViews,clear:officeClear,names:['窓際','デスク','ラウンジ'],light:[-19,10,100,28],fog:.00365,
 tag:'<small>STUDIO 27　 /　 SKYLINE</small>夕暮れのオフィス'}
let lite=matchMedia('(pointer:coarse)').matches
let fine=false,qualityUI,booth,editor
function size(){
 if(qualityUI?.busy)return
 if(editor?.active){
  const [w,h]=editor.layout()
  cam.aspect=w/h;cam.updateProjectionMatrix()
  renderer.setSize(w,h,false);fx.resize(w,h,lite);return
 }
 if(booth?.active){
  const [a,b]=booth.dimensions()
  cam.aspect=a/b;cam.updateProjectionMatrix()
  if(canvas.width!==a||canvas.height!==b)renderer.setSize(a,b,false)
  fx.resize(a,b,true);booth.layout();return
 }
 const w=innerWidth,h=innerHeight,k=Math.min(fine?Math.max(2,devicePixelRatio):devicePixelRatio,Math.sqrt((fine?8294400:lite?640000:2300000)/(w*h)))
 cam.aspect=w/h;if(!document.body.hasAttribute("data-cam"))cam.fov=cam.aspect<1?78:63;cam.updateProjectionMatrix()
 const a=Math.round(w*k),b=Math.round(h*k)
 if(a!==canvas.width||b!==canvas.height)renderer.setSize(a,b,false);canvas.style.cssText='width:100vw;height:100dvh'
 fx.resize(a,b,lite);buttons[4].classList.toggle('on',lite)
}
qualityUI=quality(canvas,cam,fx,lite,n=>{lite=n===0;fine=n===2;size()})
onresize=size;size()
let x,z,yaw,pitch,step=0,sway=0,t=0,phase=27,drag=null,keys={},jx=0,jy=0
const clamp=T.MathUtils.clamp
function jump(i){if(stage?.lobby){[x,z,yaw,pitch]=[[-2.38,3.36,-.19,-.072],[-3.1,-3,-1.2,-.08],[-2.76,-2.3,2.94,-.1]][i%3];return}if(inside){[x,z,yaw,pitch]=interior.views[i%3];return}[x,z,yaw,pitch]=[[.58,20,.055,-.136],[1.44,6.92,.38,-.05],[-3.8,-13.44,-.022,-.066],[1.5,19,-.81,.24],[15,-14.19,-.31,-.173],[-18,-14.18,.2,-.25],[34,-14.3,-1.1,-.14]][i]}
jump(0)
const visitor=avatar(scene,cam,canvas,height,sun,(p,stepBack)=>{
 if(document.body.hasAttribute('data-cam')){
 if(!p)cam.position.z=stepBack
 else cam.lookAt(p.x,p.y+.87,p.z)
 return
 }
 if(!p){z=stepBack;cam.position.z=z;cam.position.y=height(z)+1.62;return}
 const d=p.clone().sub(cam.position)
 yaw=Math.atan2(-d.x,-d.z)
 pitch=Math.atan2(d.y+.87,Math.hypot(d.x,d.z))
})
const photoMode=finder(cam,canvas,fx,visitor,size)
const artist=director(cam,visitor,photoMode,{get phase(){return phase},set phase(v){phase=v}})
booth=movie(canvas,cam,visitor,fx,size)
const loc=$('#locationPick')
const floor=stageHeight(fx)
editor=timeline(cam,canvas,fx,visitor,artist,size,()=>{keys={};drag=null;jx=jy=0},update,floor)
const coastTag=$('#tag').innerHTML
let oldSeaSound=false,oldSun=null
function placement(point){
 if(stage){
  point.y=0
  return point.x>=stage.bounds.min.x&&point.x<=stage.bounds.max.x&&point.z>=stage.bounds.min.z&&point.z<=stage.bounds.max.z&&stage.clear(point.x,point.z)
 }
 if(street?.group.visible){point.y=0;return clear(point.x,point.z)}
 if(Math.abs(point.x)>=6.26||Math.abs(point.z)>=4.8)return false
 point.x=clamp(point.x,-6.05,6.08);point.y=0;point.z=clamp(point.z,-4.55,4.36)
 return clear(point.x,point.z)
}
visitor.office=()=>inside?placement:null
function addLocations(items){
 for(const item of items)if(item.glb&&![...loc.options].some(o=>o.value===item.scene))
  loc.add(new Option(item.label,item.scene),loc.options.length-1)
}
const baseId=id=>id.replace(/-astra$/,'')
const timePick=$('#lobbyTime')
timeOptions(timePick)
function syncPeriod(){
 timePick.hidden=!(stage?.lobby&&locationId.endsWith('-astra'))
 lobbyTime.value=timePick.hidden?-1:timePick.selectedIndex
}
timePick.onchange=()=>{syncPeriod();timePick.blur()}
loc.addEventListener('stagechange',syncPeriod)
const decorPick=$('#roomDecor')
decorPick.onchange=()=>{stage?.setDecor?.(decorPick.value==='newyear');fx.refreshGI();decorPick.blur()}
loc.addEventListener('stagechange',()=>decorPick.hidden=!stage?.setDecor)
const stageFile=$('#stageFile')
stageFile.onchange=()=>{
 const file=stageFile.files[0];stageFile.value=''
 if(!file)return
 addLocations([{scene:'local',label:'GLB ・ Original',glb:true},{scene:'local-astra',label:'GLB ・ Astra',glb:true}])
 changeLocation('local',file).catch(showError)
}
function showError(e){$('#message').textContent='背景を開けませんでした ・ '+e.message}
loc.onchange=()=>{
 const id=loc.value;loc.value=locationId;loc.blur()
 if(id==='import'){stageFile.click();return}
 changeLocation(id).catch(showError)
}
async function changeLocation(id,file){
 if(!file&&id===locationId)return
 const next=id!=='0',shopping=id==='3'||id==='4',glb=next&&!shopping&&!['1','2'].includes(id)
 const compare=stage&&glb&&!file&&baseId(id)===baseId(locationId)
 if(compare){
  stage.setLook(id.endsWith('-astra'))
  locationId=loc.value=id
  loc.dispatchEvent(new Event('stagechange'))
  return
 }
 let loaded
 if(glb){
  const local=file||localFile
  loc.disabled=true;$('#message').textContent='背景を読み込み中 ・ 反射を準備しています…'
  const panel=$('#studio');panel.inert=true
  try{
   const source=baseId(id)==='local'?local:await fetch('library/glbs/'+encodeURIComponent(baseId(id)))
   if(!source||source.ok===false)throw Error('GLB を確認してください')
   loaded=await loadStage(await source.arrayBuffer(),renderer)
   if(file)localFile=file
   loaded.setLook(id.endsWith('-astra'))
   $('#message').textContent=''
  }finally{loc.disabled=false;panel.inert=false}
 }
 if(shopping&&!street){
  const panel=$('#studio');loc.disabled=panel.inert=true
  $('#message').textContent='商店街を準備しています…'
  await new Promise(r=>setTimeout(r,40))
  try{street=await market(sun);scene.add(street.group);$('#message').textContent=''}
  finally{loc.disabled=panel.inert=false}
 }
 if(id==='2'&&!winter){
  const panel=$('#studio');loc.disabled=panel.inert=true
  $('#message').textContent='冬の朝のオフィスを準備しています…'
  // Let the message paint before the one-time scene construction.
  await new Promise(r=>setTimeout(r,40))
  try{winter=await winterOffice(sun);scene.add(winter.group);winter.group.visible=false;$('#message').textContent=''}
  finally{loc.disabled=panel.inert=false}
 }
 const wasInside=inside
 locationId=loc.value=id
 stage?.dispose();stage=loaded
 floor.load(stage,baseId(id)==='local'?[localFile.name,localFile.size,localFile.lastModified].join(':'):baseId(id))
 fx.refreshGI()
 timePick.value='morning';decorPick.value='none'
 if(stage)scene.add(stage.wrap)
 const camera=photoMode.active
 artist.leave()
 if(photoMode.active)photoMode.toggle()
 visitor.cancel();$('#panel').hidden=true;$('#lensPanel').hidden=true
 if(!room&&id==='1'){room=office();scene.add(room)}
 inside=next;if(room)room.visible=id==='1';shoreGroup.visible=!inside
 if(street)street.group.visible=shopping
 if(shopping)street.season(id==='3')
 interior=shopping?street:id==='2'?winter:inside?evening:undefined
 if(winter)winter.group.visible=id==='2'
 oceanSky.visible=id!=='2'&&!shopping
 refreshSky.setStage(shopping?street.daylight:id==='2'?{tone:winter.tone,probe:pm=>winter.probe(pm,scene,[visitor.root],renderer)}:null)
 fx.stageGI(...(interior?.gi??[1,1]))
 scene.fog.density=interior?.fog??.0058
 const size=shopping?16:inside?10:40
 Object.assign(key.shadow.camera,{left:-size,right:size,top:shopping?16:inside?9:36,bottom:shopping?-16:inside?-9:-36})
 key.shadow.camera.updateProjectionMatrix()
 key.shadow.normalBias=inside?.006:.022
 key.target.position.set(0,1,shopping?-9:inside?0:8)
 const params=['azimuth','altitude','sunPower','penumbra'].map(n=>document.getElementById(n))
 if(inside&&!wasInside)oldSun=params.map(f=>f.value)
 const light=interior?.light??oldSun
 params.forEach((f,i)=>f.value=light[i]);params[0].dispatchEvent(new Event('change'))
 if(inside&&!wasInside){oldSeaSound=buttons[6].classList.contains('on');if(oldSeaSound)buttons[6].click()}
 else if(!inside&&oldSeaSound)buttons[6].click()
 buttons[6].hidden=buttons[3].hidden=inside
 const names=stage?['正面','左側','右側']:interior?.names??['坂の上','踏切','海辺']
 names.forEach((n,i)=>buttons[i].textContent=n)
 $('#tag').innerHTML=interior?.tag??coastTag
 if(stage)$('#tag').textContent=baseId(id)==='lobby'?'LOBBY　/　ラウンジ':baseId(id)
 jump(0);keys={};drag=null;step=0;sway=0;hint.style.opacity=0
 cam.position.set(x,height(z)+1.62,z);cam.rotation.set(pitch,yaw,0,'YXZ')
 if(visitor.model){
  visitor.root.position.set(shopping?-1.14:0,inside?0:height(16.6),inside?-.33:16.6)
  $('#spin').value=0;visitor.settings();visitor.model.springBoneManager?.reset()
 }
 artist.swap(inside,camera&&!!visitor.model,stage,id==='2',shopping)
 loc.dispatchEvent(new Event('stagechange'))
 if(camera&&!photoMode.active)photoMode.toggle()
}
function call(){if(inside)return;if(Math.abs(z)<3.95)z=Math.sign(z||1)*4.3;phase=2}
const hide=()=>document.body.classList.toggle('off')
Array.from(buttons).slice(0,6).forEach((b,i)=>b.onclick=()=>{b.blur();if(i<3)jump(i);else if(i===3)call();else if(i===4){fine=false;lite=!lite;size();qualityUI.sync(lite?0:1)}else hide()})
const sound=ambience(buttons[6])
onkeydown=e=>{if(booth.active){if(e.code==="Escape")booth.escape();return}if(qualityUI.busy||$("#options").open)return;if(e.code==="Escape"&&visitor.cancel())return;if(e.target.matches('select,input')&&e.code.startsWith('Arrow'))return;
 if(e.code==='KeyC'||(e.code==='Escape'&&photoMode.active&&!document.body.className)){if(!e.repeat)photoMode.toggle();return}
 if(e.code==='Space'&&photoMode.active){e.preventDefault();if(!e.repeat)photoMode.shot();return}
 keys[e.code]=true;if(e.repeat)return;if(e.code==="KeyH"||(e.code==="Escape"&&document.body.className))hide();if(e.code==='KeyT')call();if(+e.key>=1&&+e.key<=3){if(photoMode.active)photoMode.toggle();jump(+e.key-1)}}
onkeyup=e=>keys[e.code]=false;onblur=()=>{keys={};jx=jy=0;drag=null}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,e.pointerId];if(document.body.className && e.clientY<100)hide()}
canvas.onpointermove=e=>{if(drag?.[2]===e.pointerId){
 if(photoMode.active)photoMode.turn(e.clientX-drag[0],e.clientY-drag[1])
 else {yaw-=(e.clientX-drag[0])*.004;pitch=clamp(pitch-(e.clientY-drag[1])*.004,-1.42,1.43)}drag=[e.clientX,e.clientY,e.pointerId]}}
canvas.onlostpointercapture=()=>drag=null
canvas.ondblclick=()=>{if(document.body.className)hide()}
const pad=$('#pad')
pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);pad.onpointermove(e)}
pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId)){
 let a=pad.getBoundingClientRect();jx=(e.clientX-a.left-53)/36;jy=(e.clientY-a.top-53)/36;const l=Math.max(1,Math.hypot(jx,jy));jx/=l;jy/=l;$('i').style.transform='translate('+jx*35+'px,'+jy*35+'px)'}}
pad.onlostpointercapture=()=>{jx=jy=0;$('i').style.transform=''}
function update(dt,backgroundOffset=0){
 const sim=editor.active?0:photoMode.frozen&&!booth.active?0:dt
 t+=sim;phase=(phase+sim)%32
 const held=k=>keys[k]?1:0

 let f=held('KeyW')-held('KeyS')+held('ArrowUp')-held('ArrowDown')-jy,r=held('KeyD')-held('KeyA')+jx
 if(editor.active)editor.update(dt)
 else if(booth.active)booth.animate(dt,t)
 else if(photoMode.active){
  photoMode.move(dt,held,f,r)
  if(street?.group.visible){
   cam.position.clamp(new T.Vector3(-2.07,.14,-39),new T.Vector3(2.07,4,13));cam.updateMatrixWorld(true)
  }else if(inside&&!stage){
   cam.position.clamp(new T.Vector3(-6.18,.14,-4.64),new T.Vector3(6.14,3.48,4.67))
   cam.updateMatrixWorld(true)
  }
 }
 else {
 yaw+=(held('ArrowLeft')-held('ArrowRight'))*dt*1.6
 const l=Math.hypot(f,r),v=(keys.ShiftLeft?4.4:2.18)*dt/Math.max(1,l)
 if(stage||street?.group.visible){
  const nx=x+(Math.cos(yaw)*r-Math.sin(yaw)*f)*v,nz=z-(Math.cos(yaw)*f+Math.sin(yaw)*r)*v
  if((stage??interior).clear(nx,z))x=nx
  if((stage??interior).clear(x,nz))z=nz
 }else if(inside){
  const nx=clamp(x+(Math.cos(yaw)*r-Math.sin(yaw)*f)*v,-6.04,6.08)
  const nz=clamp(z-(Math.cos(yaw)*f+Math.sin(yaw)*r)*v,-4.55,4.36)
  if(clear(nx,z))x=nx
  if(clear(x,nz))z=nz
 }else{
 let nz=clamp(z-(Math.cos(yaw)*f+Math.sin(yaw)*r)*v,-14.39,59)
 if(phase>2.8&&phase<20){
 if(Math.abs(z)<3.88)nz=(z<0?-1:1)*Math.min(3.91,Math.abs(z)+dt*3.3)
 else if(Math.abs(nz)<3.88)nz=z
 }
 if(nz>-3.85&&Math.abs(x)>2.37&&z<=-3.85)nz=z
 const edge=nz<=-3.85?40:nz<4?2.37:2.57
 x=clamp(x+(Math.cos(yaw)*r-Math.sin(yaw)*f)*v,-edge,edge);z=nz}
 step+=v*l*4.25;sway+=(Math.min(l,1)-sway)*Math.min(1,dt*9)
 cam.position.set(x,height(z)+1.62+.12*clamp((-z-11.83)*3,0,1)+.032*Math.sin(step*2)*sway,z)
 cam.rotation.set(pitch+.004*Math.sin(step*2+.7)*sway,yaw+.003*Math.cos(step)*sway,.007*Math.sin(step)*sway,'YXZ')
 }
 // Export samples the background without advancing the editor, avatar or audio clocks.
 const backgroundTime=t+backgroundOffset
 if(!inside){
  const trainPhase=(phase+backgroundOffset)%32
  sound(t,phase,cam.position.x,cam.position.z)
  gates(trainPhase);cars(trainPhase);plants.animate(backgroundTime)
 }
 // In the editor the stage follows the playhead, exactly as the export will.
 stage?.animate(t+(backgroundOffset||editor.time))
 interior?.animate?.(street?.group.visible&&editor.active?editor.time:backgroundTime)
 waves(backgroundTime)
 visitor.update(editor.driving?dt:sim,t,editor.driving,editor.eyeContact)
 interior?.contact?.(visitor)
 try{
  if(editor.active)editor.beforeRender()
  refreshSky();fx.draw(t,dt,visitor)
 }finally{editor.restoreCamera()}
 editor.afterRender()
}
programs(editor,visitor,artist,canvas,{get phase(){return phase},set phase(v){phase=v}},addLocations,changeLocation)
const spout=spoutOutput(canvas,editor)
let prev=0
function frame(now){if(!qualityUI.busy&&!editor.exporting){update(prev?Math.min(.1,(now-prev)/1000):0);spout.frame(now)}prev=now;requestAnimationFrame(frame)}
if(location.search.includes('test')){
 window.view=(i,p)=>{jump(i);phase=p;update(0);return cam.position.toArray()}
 window.walk=dt=>{update(dt);return cam.position.toArray()}
 window.lipWeights=()=>['aa','ih','ou','ee','oh'].map(name=>visitor.model.expressionManager.getValue(name))
 window.footPose=()=>['hips','leftFoot','rightFoot','leftToes','rightToes'].map(name=>{
  const bone=visitor.model.humanoid.getRawBoneNode(name)
  return bone&&[...bone.getWorldPosition(new T.Vector3()).toArray(),...bone.getWorldQuaternion(new T.Quaternion()).toArray()]
 })
 window.sceneStats=()=>{let triangles=0,meshes=0;scene.traverseVisible(o=>{if(o.isMesh){meshes++;const g=o.geometry;triangles+=(g.index?.count??g.attributes.position.count)/3*(o.isInstancedMesh?o.count:g.isInstancedBufferGeometry?g.instanceCount:1)}});return {triangles:Math.round(triangles),meshes}}
 window.look=(p,to,fov=45)=>{cam.position.fromArray(p);cam.lookAt(...to);cam.fov=fov;cam.updateProjectionMatrix()}
 window.testShot=(...args)=>{window.look(...args);refreshSky();fx.draw(t,0,visitor)}
 window.marketDump=async()=>{const b=new Uint8Array(await street.dump().arrayBuffer());let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)}
 window.winterDump=async()=>{const b=new Uint8Array(await winter.dump().arrayBuffer());let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)}
}else requestAnimationFrame(frame)
hint.textContent=matchMedia('(pointer:coarse)').matches?'左スティックで移動　・　ドラッグで見回す':'WASD で移動　／　ドラッグで見回す　／　H で表示切替'
setTimeout(()=>hint.style.opacity=0,6500)

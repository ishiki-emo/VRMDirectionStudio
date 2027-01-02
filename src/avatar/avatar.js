import {hairSettle} from './hair-settle.js'
import {cameraGaze} from './camera-gaze.js'
import {connectSurprise} from './face-presets.js'
import {connectSmug} from './smug.js'
import {materials} from '../look/materials.js'
import {markNeck} from '../look/neck-tone.js'
import {identifyEyeline} from './eyeline.js'
import {materialMemory} from '../look/material-memory.js'
import {mouthRig} from './lip-mesh.js'
import {portrait} from '../look/rim.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {VRMLoaderPlugin,VRMUtils} from '@pixiv/three-vrm'

export function avatar(scene,cam,canvas,height,sun,aim){
 const applyLight=portrait(sun),editor=materials(applyLight.attachMaterial)
 const by=id=>document.getElementById(id)
 const file=by('vrmFile'),panel=by('panel'),toggle=by('toggle'),load=by('load'),msg=by('message')
 const spin=by('spin'),scale=by('scale'),lift=by('lift')
 const root=new T.Group(),rig=new T.Group()
 root.add(rig);scene.add(root)
 const manager=new T.LoadingManager()
 manager.setURLModifier(url=>{
   if(/^blob:|^data:/i.test(url))return url
   throw Error('External asset')
 })
 const loader=new GLTFLoader(manager)
 loader.register(parser=>new VRMLoaderPlugin(parser))
 const reef=scene.getObjectByName('Wave cut platforms')
 const ray=new T.Raycaster()
 let gaze,model=null,placing=false,wide=false,timer,busy=false,foot=0,down
 function tell(text,ms=3600){
  clearTimeout(timer);msg.textContent=text
  if(ms)timer=setTimeout(()=>msg.textContent='',ms)
 }
 function select(on){
  placing=on;canvas.style.cursor=on?'crosshair':''
  by('place').classList.toggle('on',on)
  by('place').textContent=on?'指定をやめる':'場所を指定'
  if(on){
   panel.hidden=true;toggle.textContent='キャンセル'
   tell('立たせる床や地面をタップ　／　ドラッグで見回す',0)
  }else{toggle.textContent='VRM 設定';tell('')}
 }
 function settings(){
  if(!model)return
  by('degrees').textContent=spin.value+'°';by('percent').textContent=scale.value+'%';by('cm').textContent=lift.value+' cm'
  root.rotation.y=T.MathUtils.degToRad(+spin.value)
  rig.scale.setScalar(+scale.value/100)
  rig.position.y=+lift.value/100-foot*rig.scale.y
  root.updateMatrixWorld(true)
 }
 function face(){
  spin.value=Math.round(T.MathUtils.radToDeg(Math.atan2(cam.position.x-root.position.x,cam.position.z-root.position.z)));settings()
 }
 function pose(){
  const human=model.humanoid
  human.resetNormalizedPose()
  if(!wide){
   for(const side of ['left','right']){
    const s=Math.sign(human.getNormalizedBoneNode(side+'LowerArm').position.x)||(side==='left'?1:-1)
    human.getNormalizedBoneNode(side+'UpperArm').rotation.set(0,0,-s*1.29)
    human.getNormalizedBoneNode(side+'LowerArm').rotation.set(0,-s*.13,-s*.102)
   }
  }
  by('pose').textContent=wide?'腕を下ろす':'腕を広げる'
  model.update(0);root.updateMatrixWorld(true)
 }
 function reset(){wide=false;scale.value=100;lift.value=0;pose();face();model.springBoneManager?.reset()}
 function move(point){
  root.position.copy(point);face();model.springBoneManager?.reset()
 }
 function front(){
  const dir=cam.getWorldDirection(new T.Vector3());dir.y=0;dir.normalize()
  const p=cam.position.clone().addScaledVector(dir,3.35)
  if(api.office?.()){
    if(!api.office()(p)||p.distanceTo(cam.position)<1.2)p.set(0,0,-.33)
    move(p);aim(p);return
  }
  if(cam.position.z<=-3.8){
    p.z=T.MathUtils.clamp(p.z,-14.16,-3.75)
    if(Math.hypot(p.x-cam.position.x,p.z-cam.position.z)<2.7){
      if(dir.z<-.5)aim(null,p.z+3.35)
      else p.x=cam.position.x+(dir.x<-.05?-3.1:3.1)
    }
  }else{
    p.x=T.MathUtils.clamp(p.x,-2.34,2.34)
    if(Math.abs(p.z)<2.3)p.z=cam.position.z+3.3
  }
  p.y=p.z<-12?.12:height(p.z)
  move(p);aim(p)
 }
 // Pick against the mathematical street profile and the generated reef.
 // Invert the post-process UV warp so a click near the edge still lines up.
 function hit(e){
  const b=canvas.getBoundingClientRect(),q=new T.Vector2((e.clientX-b.left)/b.width-.5,.5-(e.clientY-b.top)/b.height)
  q.multiplyScalar(2*.974*(1+.057*q.lengthSq()))
  ray.setFromCamera(q,cam)
  let best=null,dist=180
  const plane=(s,h,valid)=>{
   const p=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,-s),-h),new T.Vector3())
   if(!p||!valid(p))return
   const d=p.distanceTo(cam.position)
   if(d<dist){dist=d;best=p}
  }
  if(api.office?.()){
   plane(0,0,p=>api.office()(p))
   return best
  }
  plane(.142,-4*.142,p=>p.z>=4&&p.z<77&&Math.abs(p.x)<3.28)
  plane(0,0,p=>p.z>=-3&&p.z<4&&Math.abs(p.x)<=2.7)
  plane(0,0,p=>p.z>=-12&&p.z<=-3&&Math.abs(p.x)<=90)
  plane(0,.12,p=>p.z>=-14.73&&p.z< -12&&Math.abs(p.x)<=90)
  if(reef&&ray.ray.direction.z<0){
   ray.far=dist
   const rock=ray.intersectObject(reef,false)[0]
   if(rock&&rock.point.y> -2.68&&rock.point.z< -15&&rock.face.normal.y>.24)best=rock.point
  }
  return best
 }
 canvas.addEventListener('pointerdown',e=>{down=placing?[e.clientX,e.clientY,e.pointerId]:null})
 canvas.addEventListener('pointermove',e=>{if(down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])>6)down=null})
 canvas.addEventListener('pointerup',e=>{
  if(!placing||!down||down[2]!==e.pointerId||document.body.classList.contains('off'))return
  down=null;const p=hit(e)
  if(!p){tell(api.office?.()?'家具のない床をタップしてください':'坂道・踏切・海沿いの道路や歩道・岩の上を選んでください',0);return}
  move(p);select(false);panel.hidden=innerWidth<680
 })
 const muse=by('muse')
 function release(){
  muse.hidden=true;muse.dispatchEvent(new Event('release'))
  gaze=null;api.mouth=null;editor.load(null);if(model){rig.remove(model.scene);VRMUtils.deepDispose(model.scene);model=null}
 }
 async function open(f){
  if(!f||busy)return
  if(!/\.vrm$/i.test(f.name)){tell('拡張子が .vrm のファイルを選んでください');return}
  select(false);busy=true;load.disabled=true;load.textContent='読込中…'
  let gltf
  try{
   const data=await f.arrayBuffer()
   if(new DataView(data).getUint32(0,true)!==0x46546c67)throw Error('Not GLB')
   const memory=materialMemory(data)
   gltf=await loader.parseAsync(data,'')
   const v=gltf.userData.vrm
   if(!v?.humanoid)throw Error('No VRM humanoid')
   // Match the baked glasses by their source material and neighboring lens.
   const eyeline=await identifyEyeline(gltf.parser)
   const names=(gltf.parser.json.materials||[]).map(m=>m.name)
   const glasses=names[2]==='Material.001'&&names[3]==='Grass'&&names[4]==='Material.002'&&names.includes('AD_Knit_PaleOrange')
   const done=new Set()
   v.scene.traverse(o=>{
    if(!o.isMesh)return
    for(const m of [o.material].flat()){
     if(done.has(m))continue
     done.add(m)
     if(m.map)m.map.anisotropy=8
     markNeck(gltf.parser.json,m)
     if(eyeline&&m.name===eyeline&&!m.isOutline)m.userData.maskLidTint=true
     if(glasses&&m.isMToonMaterial&&!m.isOutline&&(gltf.parser.associations.get(m)?.materials===2||/^Material[._]001(?:$|[ ._])/.test(m.name))){
      m.userData.frame=true
      m.color.set('#6a3429');m.shadeColorFactor.set('#52271f')
      m.parametricRimColorFactor.set('#200e09')
     }
    }
   })
   connectSurprise(v);connectSmug(v)
   VRMUtils.rotateVRM0(v);applyLight.apply(v.scene)
   v.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false}})
   v.scene.updateMatrixWorld(true)
   const bounds=new T.Box3().setFromObject(v.scene,true)
   if(bounds.isEmpty()||!isFinite(bounds.min.y))throw Error('Empty model')
   const saved=await memory
   const mouth=mouthRig(v,gltf.parser,saved)
   const replace=!!model;release();model=v;gaze=cameraGaze(v);foot=bounds.min.y
   api.mouth=mouth
   api.costume=null
   rig.add(model.scene);reset();editor.load(model,saved,root.position.y+bounds.max.y-foot)
   if(!replace)front()
   by('modelName').textContent=f.name;toggle.hidden=false;panel.hidden=innerWidth<680
   muse.hidden=false;muse.dispatchEvent(new Event('ready'));load.textContent='VRM 変更';tell(panel.hidden?'「VRM 設定」で光と立ち位置を調整できます':'「ふんわり」で顔の影をやわらげられます')
   return true
  }catch(err){
   if(gltf?.scene&&gltf.scene!==model?.scene)VRMUtils.deepDispose(gltf.scene)
   console.warn(err);tell('読み込めませんでした。素材を内蔵した VRM 0.x / 1.0 を選んでください。',5200)
  }finally{busy=false;load.disabled=false;load.textContent=model?'VRM 変更':'＋ VRM 読込'}
 }
 load.onclick=()=>file.click()
 file.onchange=()=>{open(file.files[0]);file.value=''}
 window.addEventListener('dragover',e=>e.preventDefault())
 window.addEventListener('drop',e=>{e.preventDefault();if(document.body.hasAttribute('data-movie'))return;document.body.classList.remove('off');open(e.dataTransfer.files[0])})
 by('solar').onclick=()=>{
  select(false)
  if(!panel.hidden&&!by('sunControls').hidden){panel.hidden=true;return}
  applyLight.tab(3);panel.hidden=false
 }
 toggle.onclick=()=>{if(!by('sunControls').hidden&&!placing){applyLight.tab(2);panel.hidden=false;return}tell("");if(placing){select(false);panel.hidden=false}else panel.hidden=!panel.hidden}
 by('close').onclick=()=>panel.hidden=true
 by('place').onclick=()=>select(!placing)
 by('front').onclick=front;by('face').onclick=face
 by('pose').onclick=()=>{wide=!wide;pose()}
 by('reset').onclick=reset
 by('remove').onclick=()=>{select(false);release();by('modelName').textContent='';panel.hidden=toggle.hidden=true;load.textContent='＋ VRM 読込'}
 for(const el of [spin,scale,lift]){
  el.oninput=settings;el.onchange=()=>model?.springBoneManager?.reset()
 }
 const eyeRight=new T.Vector3()
 const settle=hairSettle()
 const api={root,open,materials:editor,get actorScale(){return rig.scale.x},get canGaze(){return !!gaze},get model(){return model},settings,get placing(){return placing},head(out){
   if(!model)return false
   model.humanoid.getRawBoneNode('head').getWorldPosition(out);return true
  },eyes(out){
   if(!model)return false
   const l=model.humanoid.getRawBoneNode('leftEye'),r=model.humanoid.getRawBoneNode('rightEye')
   if(!l||!r){api.head(out);out.y+=.05*rig.scale.x;return true}
   l.updateWorldMatrix(true,false);r.updateWorldMatrix(true,false)
   out.setFromMatrixPosition(l.matrixWorld).lerp(eyeRight.setFromMatrixPosition(r.matrixWorld),.5)
   return true
  },cancel(){if(!placing)return false;select(false);panel.hidden=false;return true},
  update(dt,t,driving=false,eyeContact=false){if(!model)return
    if(!driving&&!document.body.hasAttribute('data-movie')&&!muse.hasAttribute('data-shot'))model.expressionManager?.setValue('blink',Math.max(0,1-Math.abs(t%4.73-3.2)/.085))
    if(gaze)gaze(Math.min(dt,.05),editor.flashBlink,eyeContact?cam:null)
    else updateWithBlink(model,Math.min(dt,.05),editor.flashBlink)
    settle(model)
    applyLight.track(model,root);editor.apply(Math.min(dt,.05))
  }}
 return api
}

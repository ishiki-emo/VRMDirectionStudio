import * as T from 'three'

export function finder(cam,canvas,fx,visitor,resize){
 const $=s=>document.getElementById(s)
 const {clamp,degToRad}=T.MathUtils
 const lens=fx.lens
 const box=$('lensPanel'),grid=$('finder'),spot=$('target')
 let on=false,still=false,track=false,start,initial,drag,up=0,fade,roll=0
 const p=new T.Vector3()
 function show(value){box.hidden=!value;$('openLens').classList.toggle('on',value);if(value)$('panel').hidden=true}
 function auto(b){track=b;$('eyeFocus').classList.toggle('on',b)}
 function controls(){
  roll=+$('bank').value
  if(on){cam.fov=+$('fovy').value;cam.updateProjectionMatrix()}
  lens.focus=10**(+$('focus').value)
  lens.blur=+$('blurAmt').value/100
  lens.ev=+$('ev').value
  $('ae').textContent=lens.lock?'AE 固定':'AE 自動';$('ae').classList.toggle('on',lens.lock)
  status()
 }
 function status(){
  const f=lens.focus>=999?'∞':lens.focus.toFixed(lens.focus<10?2:1)+' m'
  const ev=(lens.ev>=0?'+':'')+lens.ev.toFixed(1)+' EV'
  $('readout').textContent='◉  '+(track?'顔 AF':'MF')+'  '+f+'  /  '+cam.fov+'°  /  '+ev+(lens.lock?'  LOCK':'')+(still?'  Ⅱ':'')
  for(const [k,v] of Object.entries({fovy:cam.fov+'°',focus:f,bank:roll.toFixed(1)+'°',blurAmt:$('blurAmt').value+'%',ev})){
   const out=$(k).nextElementSibling;if(out.textContent!==v)out.textContent=v
  }
 }
 function reset(){
  for(const i of box.querySelectorAll('input'))i.value=i.defaultValue
  lens.lock=false;auto(!!visitor.head(p));controls()
 }
 function paused(v){still=v;$('pause').textContent=v?'再生':'静止';$('pause').classList.toggle('on',v)}
 function toggle(){
  on=!on;lens.enabled=on;drag=null;up=0
  document.body.classList.remove('off');document.body.toggleAttribute('data-cam',on)
  visitor.cancel();$('panel').hidden=true;show(false);paused(false)
  if(on){
   start=cam.position.clone();initial=cam.rotation.clone();cam.rotation.z=degToRad(roll)
   auto(!!visitor.head(p));clearTimeout(fade);spot.classList.remove('lock');spot.style.left=spot.style.top='50%'
   controls();spot.style.opacity=.68
  }else{cam.position.copy(start);cam.rotation.copy(initial);resize()}
 }
 function shot(){
  $('photo').click()
  grid.classList.add('flash');setTimeout(()=>grid.classList.remove('flash'),100)
 }
 $('goCam').onclick=toggle;$('exitCam').onclick=toggle
 $('shutter').onclick=shot
 $('gridBtn').onclick=()=> $('gridBtn').classList.toggle('on',!grid.classList.toggle('nolines'))
 $('openLens').onclick=()=>show(box.hidden);$('lensX').onclick=()=>show(false)
 $('pause').onclick=()=>paused(!still)
 $('recall').onclick=()=>{cam.position.copy(start);cam.rotation.copy(initial);$('bank').value=0;controls()}
 $('level').onclick=()=>{$('bank').value=0;controls()}
 $('resetLens').onclick=reset
 $('ae').onclick=()=>{lens.lock=!lens.lock;controls()}
 $('eyeFocus').onclick=()=>{if(visitor.head(p))auto(!track)}
 for(const i of box.querySelectorAll('input'))i.oninput=()=>{if(i.id==='focus')auto(false);controls()}
 for(const [id,dir] of [['rise',1],['descend',-1]]){
  $(id).onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);up=dir}
  $(id).onlostpointercapture=()=>up=0
 }
 for(const n of ['toggle','solar','load'])$(n).addEventListener('click',()=>show(false))
 canvas.addEventListener('wheel',e=>{
  if(!on)return
  e.preventDefault();$('fovy').value=cam.fov+Math.sign(e.deltaY)*3;controls()
 },{passive:false})
 canvas.addEventListener('pointerdown',e=>{
  if(!on||visitor.placing||document.body.classList.contains('off'))return
  drag={x:e.clientX,y:e.clientY,id:e.pointerId}
 })
 canvas.addEventListener('pointermove',e=>{
  if(drag&&Math.hypot(drag.x-e.clientX,drag.y-e.clientY)>5)drag=null
 })
 canvas.addEventListener('pointerup',e=>{
  if(!on||drag?.id!==e.pointerId)return
  drag=null;auto(false)
  const r=canvas.getBoundingClientRect()
  const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height
  $('focus').value=Math.log10(clamp(fx.distance(x,1-y),.11,1000));controls()
  spot.style.left=x*100+'%';spot.style.top=y*100+'%';spot.style.opacity=1;spot.classList.add('lock')
  clearTimeout(fade);fade=setTimeout(()=>{spot.classList.remove('lock');spot.style.opacity=.45},1200)
 })
 return {compose(fov,bank,blur,ev){
   if(!on)toggle()
   show(false);paused(true);auto(true);lens.lock=false
   for(const [k,v] of Object.entries({fovy:fov,bank,blurAmt:blur,ev}))$(k).value=v
   controls();cam.rotation.z=degToRad(roll);cam.updateMatrixWorld(true)
  },get active(){return on},get frozen(){return on&&still},toggle,shot,
  turn(dx,dy){
   const k=cam.fov*.000064
   cam.rotation.y-=dx*k;cam.rotation.x=clamp(cam.rotation.x-dy*k,-Math.PI/2,Math.PI/2)
  },
  move(dt,held,f,r){
   const speed=dt*(held('ShiftLeft')?6.8:held('AltLeft')?.28:1.8)
   cam.rotation.y+=(held('ArrowLeft')-held('ArrowRight'))*dt*1.2
   const spin=held('KeyZ')-held('KeyX')
   if(spin){roll=(roll+spin*dt*47+540)%360-180;$('bank').value=roll}
   cam.rotation.z=degToRad(roll)
   p.set(r,0,-f).clampLength(0,1).applyQuaternion(cam.quaternion)
   p.y+=held('KeyE')-held('KeyQ')+up
   cam.position.addScaledVector(p,speed)
   cam.position.y=clamp(cam.position.y,-2.48,95)
   cam.updateMatrixWorld(true)
   const head=visitor.head(p);$('eyeFocus').disabled=!head
   if(!head)auto(false)
   if(track&&head){const depth=-p.applyMatrix4(cam.matrixWorldInverse).z
    if(depth>.11){lens.focus=clamp(depth,.11,1000);$('focus').value=Math.log10(lens.focus)}}
   status()
  }
 }
}

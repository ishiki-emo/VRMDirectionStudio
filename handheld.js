import {Euler,Quaternion,Vector3} from 'three'
import {ImprovedNoise} from 'three/addons/math/ImprovedNoise.js'

const presets={
 gentle:{strength:24,speed:75,fine:12},
 natural:{strength:48,speed:100,fine:32},
 active:{strength:85,speed:135,fine:65}
}
const ranges={strength:[0,100],speed:[25,175],fine:[0,100]}
export function validateHandheld(s){
 if(s===undefined)return
 if(typeof s?.enabled!=='boolean'||Object.entries(ranges).some(([k,[lo,hi]])=>!Number.isInteger(s[k])||s[k]<lo||s[k]>hi))
  throw Error('手持ちカメラの設定を確認してください')
}

const noise=new ImprovedNoise()
// Independent paths through the same fixed Perlin field. Sample by absolute
// timeline time so a seek, dropped preview frame or export never changes phase.
function wave(t,i){
 return noise.noise(t+13.71*i,t*.37+5.43*i,t*.19+1.62*i)
}
export function handheld(cam,lens){
 const pos=new Vector3(),rot=new Quaternion(),travel=new Vector3(),angles=new Euler(),delta=new Quaternion()
 const offset=new Vector3(),pivot=new Vector3()
 let applied=false,zoom,focus
 function restore(){
  if(!applied)return
  cam.position.copy(pos);cam.quaternion.copy(rot);cam.zoom=zoom;applied=false
  if(lens)lens.focus=focus
  // Keep the rendered matrices available to projected FX and AI image review.
 }
 function apply(s,time,hit,subject){
  restore()
  if(!hit&&(!s?.enabled||!s.strength))return
  pos.copy(cam.position);rot.copy(cam.quaternion);zoom=cam.zoom;applied=true
  focus=lens?.focus
  if(hit){
   if(hit.arc||hit.crane||hit.dolly){
    if(subject)pivot.copy(subject)
    else pivot.set(0,0,-(focus||2)).applyQuaternion(rot).add(pos)
    offset.copy(pos).sub(pivot).applyQuaternion(delta.copy(rot).invert())
    if(offset.z>cam.near){
     // Rotate about the pivot in camera space, preserving its screen position.
     angles.set(-hit.crane,hit.arc,0,'YXZ')
     cam.quaternion.multiply(delta.setFromEuler(angles))
     // Match the change in focal length to the head-plane depth.
     const dz=Math.max(Math.min(0,.32-offset.z),offset.z*hit.dolly)
     cam.zoom*=1+dz/offset.z
     offset.z+=dz
     cam.position.copy(offset).applyQuaternion(cam.quaternion).add(pivot)
     if(lens)lens.focus=Math.max(.11,focus+dz)
    }
   }
   const limit=Math.min(1,Math.tan(cam.fov*Math.PI/360)*Math.min(1,cam.aspect)/.24)
   cam.zoom*=hit.zoom
   angles.set(hit.pitch*limit,hit.yaw*limit,hit.roll,'YXZ')
   cam.quaternion.multiply(delta.setFromEuler(angles))
   if(hit.landing)cam.rotateZ(hit.landing.aim.roll*Math.PI/180*hit.landing.weight)
  }
  if(!s?.enabled||!s.strength)return
  const t=time*s.speed/100,gain=s.strength/100,fine=s.fine/100
  const axis=i=>wave(t*.74,i)+.32*wave(t*1.83,i+7)+.38*fine*wave(t*5.7,i+14)
  // Millimetres of local travel produce parallax. Limit angular movement
  // for telephoto shots and narrow portrait frames.
  const angle=gain*Math.min(.029,.095*Math.tan(cam.fov*Math.PI/360)*Math.min(1,cam.aspect))
  travel.set(.011*axis(1),.008*axis(2),.014*wave(t*.55,3)).multiplyScalar(gain).applyQuaternion(rot)
  angles.set(angle*.85*axis(4),angle*axis(5),gain*.023*axis(6),'YXZ')
  cam.position.add(travel);cam.quaternion.multiply(delta.setFromEuler(angles))
 }
 return {apply,restore}
}

export function shakeSettings(global,strength){
 if(strength===undefined)return global
 return {...(global??presets.natural),enabled:strength>0,strength}
}

export function handheldPanel($,project,undo){
 const read=()=>project().handheld??{...presets.natural,enabled:false}
 const toggle=$('HandheldOn'),preset=$('HandheldStyle')
 let editing=null
 function sync(){
  const s=read()
  toggle.checked=s.enabled
  preset.value=Object.keys(presets).find(name=>Object.keys(ranges).every(k=>presets[name][k]===s[k]))??'custom'
  for(const k of Object.keys(ranges)){
   $('Shake'+k).value=s[k]
   $('Shake'+k+'Value').textContent=s[k]+'%'
  }
 }
 function set(patch){
  if(!editing)undo()
  project().handheld={...read(),...patch}
  sync()
 }
 toggle.onchange=()=>set({enabled:toggle.checked})
 preset.onchange=()=>set({...presets[preset.value],enabled:true})
 for(const k of Object.keys(ranges)){
  const slider=$('Shake'+k)
  slider.oninput=()=>{set({[k]:+slider.value,enabled:true});editing=slider}
  slider.onchange=slider.onblur=()=>{editing=null}
 }
 return ()=>{editing=null;sync()}
}

import {PerspectiveCamera,Quaternion,Vector3,MathUtils} from 'three'
import {adjustCamera} from './ai-camera.js'
import {moves} from '../director/director-plan.js'
export {moves}
const {lerp}=MathUtils

// Sample the authored orbit, before handheld motion or screen-space framing.
export function viewAt(project,frame,cam){
  const keys=project.keys
  const next=keys.findIndex(k=>k.at>frame)
  const a=keys.length?keys[next===-1?keys.length-1:Math.max(0,next-1)]:project.base
  const b=next>0?keys[next]:a
  let t=a===b||a.mode==='cut'?0:(frame-a.at)/(b.at-a.at)
  if(a.mode==='ease')t=t*t*(3-2*t)
  const q=new Quaternion().fromArray(a.rot),r=new Quaternion().fromArray(b.rot)
  cam.quaternion.copy(q).slerp(r,t)
  cam.position.fromArray(a.pos)
  const target=new Vector3().fromArray(b.pos)
  // Orbit around the face to avoid passing through it between opposing angles.
  if(project.actor&&cam.position.distanceToSquared(target)>1e-12)cam.position.applyQuaternion(q.invert()).lerp(target.applyQuaternion(r.invert()),t).applyQuaternion(cam.quaternion)
  else cam.position.lerp(target,t)
  cam.fov=lerp(a.fov,b.fov,t)
  return {a,b,t,next}
}

export function spotKeys(p,start,durationMs,move,ai=false,view=null){
 const end=start+Math.round(durationMs*p.fps/1000)
 if(!Object.hasOwn(moves,move)||start<0||end>p.length||end-start<5)return null
 // A preceding hold key gives a true instantaneous cut without changing
 // the outgoing interpolation of a user's existing key.
 let from=start
 while(from<end&&p.keys.some(k=>k.at===from||k.at===from-1))from++
 if(from-start>2||end-from<5||p.keys.some(k=>k.at>=from&&k.at<=end))return null
 const cam=new PerspectiveCamera(),anchor=new Vector3()
 cam.rotation.order='YXZ'
 function key(at,mode,orbit=0,distance=1,roll=0){
  const {a,b,t,next}=viewAt(p,at,cam)
  const held=next===0?p.base:a
  const lens={focus:lerp(a.focus,b.focus,t)}
  if(view&&distance<1){
   // Avoid stacking a second extreme zoom on a reaction shot.
   const depth=cam.position.dot(new Vector3(0,0,1).applyQuaternion(cam.quaternion))
   const height=2*depth*Math.tan(cam.fov*Math.PI/360)
   if(height>0)distance=Math.max(distance,Math.min(1,view.scale*Math.max(.33,.315/view.aspect)/height))
  }
  if(orbit||distance!==1)adjustCamera(cam,lens,anchor,p.actor,{orbit,distance})
  if(roll)cam.rotateZ(roll*Math.PI/180)
  const k={...a,at,mode:mode??a.mode??'ease',pos:cam.position.toArray(),rot:cam.quaternion.toArray(),
   fov:cam.fov,ev:lerp(a.ev,b.ev,t),blur:lerp(a.blur,b.blur,t),focus:lens.focus,
   eyeContact:held.eyeContact,shake:held.shake,source:ai?'ai':'manual'}
  delete k.director;delete k.spot
  if(ai)k.director=true
  return k
 }
 const keys=from?[key(from-1,'cut')]:[]
 const peak=from+Math.round((end-from)*.35)
 const sign=move.endsWith('Left')?-1:1
 if(move==='cutLeft'||move==='cutRight')keys.push(key(from,'cut',sign*26,.87))
 else if(move==='orbitLeft'||move==='orbitRight'){
  keys.push(key(from,'ease'),key(end-1,'cut',sign*34,1.15))
 }else if(move==='roll'){
  keys.push(key(from,'ease',0,1,-6),key(peak,'ease',0,.78,14),key(end-1,'cut',0,.94,-5))
 }else{
  const pull=move==='whipOut'
  keys.push(key(from,'ease',0,pull?.76:1.15,pull?5:0),key(peak,'cut',0,pull?1.65:.66,pull?-3:8))
 }
 keys.at(-1).spot=move
 keys.push(key(end))
 return keys
}

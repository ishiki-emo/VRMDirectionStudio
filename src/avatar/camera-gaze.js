import {Euler,Vector3,MathUtils} from 'three'
import {updateWithBlink} from './face-presets.js'

// Both merged outfits have a second pair of eye bones on the face skin.
// Their humanoid eye nodes mark the pivots but don't deform the irises.
export function cameraGaze(model){
 const look=model.lookAt,eyes=['leftEye','rightEye'].map(n=>model.humanoid.getRawBoneNode(n))
 const joints=['L','R'].map(side=>model.scene.getObjectByName('J_Adj_'+side+'_FaceEye'))
 let merged=false
 if(model.meta.metaVersion==='0'&&eyes.every(Boolean)&&joints.every(Boolean)){
  model.scene.traverse(o=>{
   const bones=o.skeleton?.bones
   if(bones&&joints.every(j=>bones.includes(j))&&eyes.every(j=>!bones.includes(j)))merged=true
  })
 }
 if(merged){
  const rest=joints.map(j=>({rot:j.quaternion.clone(),pos:j.position.clone()}))
  const pivots=eyes.map(()=>new Vector3())
  const target=new Vector3(),mid=new Vector3(),angles=new Euler()
  let applied=false
  return (dt,flash,cam)=>{
   if(applied)joints.forEach((j,i)=>{
    j.quaternion.copy(rest[i].rot);j.position.copy(rest[i].pos)
   })
   updateWithBlink(model,dt,flash)
   applied=!!cam
   if(!cam)return
   const parent=joints[0].parent
   eyes.forEach((eye,i)=>parent.worldToLocal(eye.getWorldPosition(pivots[i])))
   mid.copy(pivots[0]).lerp(pivots[1],.5)

   parent.worldToLocal(cam.getWorldPosition(target)).sub(mid)
   // VRM0 faces local -Z. Keep the iris inside the eyelid on side shots.
   const yaw=Math.atan2(-target.x,-target.z),pitch=Math.atan2(target.y,Math.hypot(target.x,target.z))
   const front=MathUtils.smoothstep(-target.z/Math.max(1e-6,target.length()),0,.35)
   angles.set(.12*Math.tanh(pitch*4)*front,.18*Math.tanh(yaw*3)*front,0,'YXZ')
   joints.forEach((j,i)=>{
    j.quaternion.setFromEuler(angles)
    j.position.copy(rest[i].pos).sub(pivots[i]).applyQuaternion(j.quaternion).add(pivots[i])
    j.quaternion.multiply(rest[i].rot)
   })
  }
 }
 if(!look||look.applier?.type==='bone'&&!eyes.some(Boolean))return null
 return (dt,flash,cam)=>{
  if(!cam)return updateWithBlink(model,dt,flash)
  // Keep the performer's gaze in the take. Only override it for this render.
  const {autoUpdate,target,yaw,pitch}=look
  look.autoUpdate=true;look.target=cam
  try{updateWithBlink(model,dt,flash)}
  finally{Object.assign(look,{target,autoUpdate,yaw,pitch})}
 }
}

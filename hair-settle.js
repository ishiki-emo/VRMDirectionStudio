import {Quaternion,Vector3} from 'three'

// Springs remember the previous frame. After a seek or a cut the head can be
// somewhere else at once, which whips the bangs around. Restart them there.
const steps=15,far=.09,turn=Math.PI/6
export const jumped=(a,b)=>a.pos.distanceTo(b.pos)>far||a.rot.angleTo(b.rot)>turn
export function hairSettle(){
 let model,last
 const sample=(head,root)=>{
  // Measured inside the root, so walking and driving never count as a jump.
  return {pos:root.worldToLocal(head.getWorldPosition(new Vector3())),
   rot:root.getWorldQuaternion(new Quaternion()).invert().multiply(head.getWorldQuaternion(new Quaternion()))}
 }
 return next=>{
  const head=next.humanoid.getRawBoneNode('head'),springs=next.springBoneManager
  if(!head||!springs||!next.scene.parent)return
  const now=sample(head,next.scene.parent),jump=model===next&&jumped(last,now)
  model=next;last=now
  if(!jump)return
  springs.reset()
  for(let i=0;i<steps;i++)springs.update(1/30)
 }
}

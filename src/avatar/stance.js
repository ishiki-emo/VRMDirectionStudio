import * as T from 'three'
const V=T.Vector3,Q=T.Quaternion,rad=T.MathUtils.degToRad
// 片手を頭上へ上げ、ガニ股で腰を落とすポーズ。
// 向きは人物基準：+X が人物の左、+Y が上、+Z が正面。正規化ボーンを初期姿勢に戻した直後に呼ぶ。
export function stance(model,root){
 const h=model.humanoid,bone=n=>h.getNormalizedBoneNode(n)
 root.updateMatrixWorld(true)
 const world=o=>o.getWorldQuaternion(new Q()),rootQ=world(root)
 // 初期姿勢での人物の軸を、ボーンの座標で表す（VRM 0.x と 1.0 で前後が違う）
 const axes=world(bone('hips').parent).invert().multiply(rootQ)
 const axis=(x,y,z)=>new V(x,y,z).normalize().applyQuaternion(axes)
 const local=name=>world(bone(name).parent).invert().multiply(rootQ).multiply(axes.clone().invert())
 const turn=(name,x,y,z)=>{
  if(bone(name))bone(name).quaternion.copy(axes).multiply(new Q().setFromEuler(new T.Euler(rad(x),rad(y),rad(z),'YXZ'))).multiply(axes.clone().invert())
 }
 const frame=(dir,front)=>{
  const y=dir.clone().normalize(),z=front.clone().addScaledVector(y,-front.dot(y)).normalize()
  return new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(new V().crossVectors(y,z),y,z))
 }
 // ボーンを dir へ向け、初期姿勢で from を向いていた面を to へ向ける
 const aim=(name,end,dir,from,to)=>{
  const b=bone(name),rest=bone(end)?.position
  if(!b||!rest)return
  b.quaternion.copy(local(name)).multiply(frame(axis(...dir),axis(...to))).multiply(frame(rest,axis(...from)).invert())
 }
 const ankles=()=>['leftFoot','rightFoot'].map(n=>root.worldToLocal(bone(n).getWorldPosition(new V())).y)
 const floor=Math.min(...ankles())
 turn('spine',3,0,-8);turn(bone('chest')?'chest':'upperChest',2,0,-6);turn('neck',0,-3,5);turn('head',0,-5,5)
 for(const side of ['left','right']){
  const s=side==='left'?1:-1,front=[0,0,1]
  // つま先と膝を同じ外向きにそろえる
  const out=[s*.8,0,.6]
  aim(side+'UpperLeg',side+'LowerLeg',[s*.76,-.6,.32],front,out)
  aim(side+'LowerLeg',side+'Foot',[-s*.26,-.95,-.12],front,out)
  const foot=bone(side+'Foot')
  foot.quaternion.copy(local(side+'Foot')).multiply(axes).multiply(new Q().setFromAxisAngle(new V(0,1,0),s*rad(50))).multiply(axes.clone().invert())
  if(s<0){
   aim(side+'UpperArm',side+'LowerArm',[-.6,.78,.16],front,[.7,.5,.5])
   aim(side+'LowerArm',side+'Hand',[.84,.6,.2],front,[.6,-.6,.5])
  }else{
   aim(side+'UpperArm',side+'LowerArm',[.66,-.75,.05],front,front)
   aim(side+'LowerArm',side+'Hand',[.27,-.95,.14],front,front)
  }
  // 指を手のひら側へ巻く
  const along=axis(s,0,0),curl=along.clone().cross(axis(0,-1,0)).normalize()
  for(const f of ['Index','Middle','Ring','Little'])[['Proximal',74],['Intermediate',88],['Distal',52]].forEach(([j,a])=>bone(side+f+j)?.quaternion.setFromAxisAngle(curl,rad(a)))
  const thumb=axis(0,0,1).cross(along).normalize()
  for(const [j,a] of [['Metacarpal',10],['Proximal',32],['Distal',40]])bone(side+'Thumb'+j)?.quaternion.setFromAxisAngle(thumb,rad(a))
 }
 // 曲げた脚のぶん腰を下げ、足首を元の高さへ戻す
 root.updateMatrixWorld(true)
 const hips=bone('hips'),at=root.worldToLocal(hips.getWorldPosition(new V()))
 at.y-=Math.min(...ankles())-floor
 hips.position.copy(hips.parent.worldToLocal(root.localToWorld(at)))
 root.updateMatrixWorld(true)
}

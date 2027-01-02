import {VRMExpression,VRMExpressionMorphTargetBind} from '@pixiv/three-vrm'
// VRoid系の顔の部品を混ぜて「ドヤ顔」を作る。部品のないモデルには追加しない。
const mix={Fcl_BRW_Angry:.9,Fcl_EYE_Angry:.4,Fcl_EYE_Close:.22,Fcl_MTH_Fun:1,Fcl_MTH_Up:.5}
export function connectSmug(vrm){
 const em=vrm.expressionManager
 if(!em||em.getExpression('ドヤ顔'))return
 const smug=new VRMExpression('ドヤ顔'),found=new Set()
 vrm.scene.traverse(mesh=>{
  if(!mesh.isMesh)return
  for(const [name,weight] of Object.entries(mix)){
   const index=mesh.morphTargetDictionary?.[name]
   if(!Number.isInteger(index)||!(mesh.morphTargetInfluences?.length>index))continue
   smug.addBind(new VRMExpressionMorphTargetBind({primitives:[mesh],index,weight}));found.add(name)
  }
 })
 if(found.size===Object.keys(mix).length)em.registerExpression(smug)
}

import assert from 'node:assert/strict'
import {mouthRig} from '../src/avatar/lip-mesh.js'
import {VRMExpressionManager,VRMExpression,VRMExpressionMorphTargetBind} from '@pixiv/three-vrm'
function sample(){
 const a={isMesh:true,morphTargetInfluences:[0],name:'Other'}
 const b={isMesh:true,morphTargetInfluences:[0,0,0,0,0]}
 const c={...b,morphTargetInfluences:[0,0,0,0,0]}
 const scene={traverse(fn){[a,b,c].forEach(fn)}}
 const parser={associations:new Map([[a,{meshes:0}],[b,{meshes:1}],[c,{meshes:1}]]),
  json:{meshes:[{}, {name:'Face',extras:{targetNames:['mouthOpen','vrc.v_ih','CustomU','え','Fcl_MTH_O']}}]}}
 return {a,b,c,parser,scene}
}
const {a,b,c,parser,scene}=sample()
const em=new VRMExpressionManager(),expr=new VRMExpression('aa')
expr.addBind(new VRMExpressionMorphTargetBind({primitives:[a],index:0,weight:.5}))
em.registerExpression(expr);em.setValue('aa',1);em.update()
const rig=mouthRig({expressionManager:em,scene},parser)
const value=rig.suggest(rig.groups.get('mesh-1'))
assert.deepEqual(value.keys,[0,1,-1,3,4])
value.keys[2]=2
rig.assign(value)
em.setValue('ou',.7);em.update()
assert.equal(a.morphTargetInfluences[0],0)
for(const m of [b,c])assert.deepEqual(m.morphTargetInfluences,[1,0,.7,0,0])
rig.assign();em.update()
assert.equal(em.getExpression('ou'),null)
assert.equal(a.morphTargetInfluences[0],.5)
assert.deepEqual(b.morphTargetInfluences,[0,0,0,0,0])
const v=sample()
mouthRig(v,v.parser,{mouth:value})
v.expressionManager.setValue('ih',1);v.expressionManager.update()
assert.equal(v.b.morphTargetInfluences[1],1)
console.log('PASS disconnected and missing VRM vowel bindings, primitive groups and original weights')

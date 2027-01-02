import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {hitAt,hits,hitInfo,validateHits,landings} from '../src/camera/camera-hits.js'
import {protectBoard} from '../src/camera/board-framing.js'
import {sampleFrames} from '../src/director/review-shots.js'
import {handheld} from '../src/camera/handheld.js'
import {neutral,validateGrade,colorPipeline} from '../src/look/grading.js'
import {makeShort} from '../src/timeline/shorts.js'
const cam=new PerspectiveCamera(),lens={focus:2},shake=handheld(cam,lens)
cam.position.z=2
const head=new Vector3(.12,.02,0)
function screen(){
 cam.updateMatrixWorld()
 cam.updateProjectionMatrix()
 return head.clone().project(cam).setZ(0)
}
const initial=screen()
const clip={type:'in',strength:80,startMs:1100,endMs:1500}
for(const type of Object.keys(hits)){
 const clips=[{...clip,type}]
 validateHits(clips)
 assert.equal(hitAt(clips,1099),null)
 assert.equal(hitAt(clips,1500),null)
 const hit=hitAt(clips,1100)
 shake.apply(null,1.1,hit)
 if(type==='in')assert(cam.zoom>1)
 else if(type==='out')assert(cam.zoom<1)
 else if(['drop','shake'].includes(type))assert(cam.rotation.z!==0)
 shake.restore()
 assert.equal(cam.zoom,1)
 assert.deepEqual(cam.quaternion.toArray(),[0,0,0,1])
 for(const fps of [24,30,60]){
  const h={...clip,type,startMs:0,endMs:hitInfo[type][1]}
  const [frame]=sampleFrames({cameraHits:[h],start:0,stop:200,fps,keys:[]})
  for(let f=0;f*1000/fps<h.endMs;f++){
   const v=hitAt([h],f*1000/fps)
   shake.apply(null,f/fps,v,head)
   if(f===frame)assert(cam.zoom!==1||cam.quaternion.w!==1||cam.position.z!==2,type)
   if(['arc','crane','dolly'].includes(type))assert(screen().distanceTo(initial)<1e-8)
   if(type==='dolly')assert(Math.abs(cam.zoom/cam.position.z-.5)<1e-8)
   if(hitInfo[type][3]){
    const reversed=hitAt([{...h,reverse:true}],f*1000/fps)
    for(const k of ['roll','pitch','yaw','arc','crane','dolly']){
     if(type==='dizzy'&&k==='pitch')continue
     assert(Math.abs(reversed[k]+v[k])<1e-8)
    }
   }
   shake.restore()
   assert.deepEqual(cam.position.toArray(),[0,0,2])
   assert.deepEqual(cam.quaternion.toArray(),[0,0,0,1])
   assert.equal(cam.zoom,1)
   assert.equal(lens.focus,2)
  }
 }
}
assert.throws(()=>validateHits([{...clip,reverse:1}]))
const aim={x:68,y:37,size:60,roll:12}
assert.throws(()=>validateHits([{...clip,aim:{...aim,x:95}}]))
assert.throws(()=>validateHits([{...clip,aim,type:'shake'}]))
const actor={eyes(out){out.copy(head);return true},head(out){out.copy(head);return true}}
for(const [type,[t]] of Object.entries(landings)){
 const h={...clip,type,aim}
 validateHits([h])
 for(const aspect of [16/9,9/16]){
  cam.aspect=aspect
  const hit=hitAt([h],1100+400*t)
  shake.apply(null,1,hit,head)
  protectBoard(cam,actor,{actor:true},30,head,hit)
  const pt=head.clone().project(cam)
  assert(Math.abs(pt.x-.36)<1e-8&&Math.abs(pt.y-.26)<1e-8,type)
  const depth=-head.clone().applyMatrix4(cam.matrixWorldInverse).z
  assert(Math.abs(cam.projectionMatrix.elements[5]*.24/(2*depth)-.6)<1e-8,type)
  assert(pt.unproject(cam).distanceTo(head)<1e-8)
  if(aspect>1){
   protectBoard(cam,actor,{actor:true,fps:30,broadcast:{enabled:true,title:'テーマ',start:0,out:5}},30,head,hit)
   assert(head.clone().project(cam).x<.36)
  }
  shake.restore()
 }
}
assert.throws(()=>validateHits([{...clip,strength:900}]))
const old={...neutral}
for(const field of ['diffusion','mistThreshold','mistRadius'])delete old[field]
validateGrade(old)
const pipeline=colorPipeline()
pipeline.apply(old)
assert.equal(pipeline.uniforms.grading.value,false)
pipeline.apply({...old,diffusion:50})
assert.equal(pipeline.uniforms.mist.value.x,.5)
assert.throws(()=>validateGrade({...old,mistRadius:130}))
const {project}=await makeShort({keys:[],length:150,fps:30,cameraHits:[clip]},null,[{from:30,to:39},{from:39+1,to:55}],{view:()=>({})})
assert.deepEqual(project.cameraHits,[{...clip,startMs:100,endMs:300}])
console.log('PASS camera hit timing, restore, Short cut, legacy grade and diffusion')

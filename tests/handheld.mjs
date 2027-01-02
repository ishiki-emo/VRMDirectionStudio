import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {handheld,validateHandheld} from '../src/camera/handheld.js'
const cam=new PerspectiveCamera(35,16/9,.01,200)
cam.position.set(1,2,3);cam.rotation.set(.2,.1,-.3)
const pose=()=>[...cam.position.toArray(),...cam.quaternion.toArray()]
const original=pose(),shake=handheld(cam)
const s={enabled:true,strength:48,speed:100,fine:32}
validateHandheld(s)
assert.throws(()=>validateHandheld({...s,speed:0}))
function render(t,settings=s){
 shake.apply(settings,t)
 cam.updateMatrixWorld()
 const result=pose()
 shake.restore()
 assert.deepEqual(pose(),original)
 return result
}
const ref=render(1)
assert.notDeepEqual(ref,original)
assert.deepEqual(render(1,{...s,enabled:false}),original)
assert.deepEqual(render(1,{...s,strength:0}),original)
assert.deepEqual(render(2,{...s,speed:50}),ref)
assert.notDeepEqual(render(1,{...s,fine:0}),ref)
for(let n=0;n<300;n++){
 const a=render(n/30),b=render((n+1)/30)
 assert(Math.hypot(...a.map((x,i)=>x-b[i]))<.01)
}
assert.deepEqual(render(60/60),ref)
console.log('PASS shake continuity, frame-rate independence, seeking and pose restoration')

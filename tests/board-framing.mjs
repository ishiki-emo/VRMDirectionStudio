import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {protectBoard} from '../src/camera/board-framing.js'
import {styles} from '../src/text/broadcast-tools.js'

const cam=new PerspectiveCamera(30,16/9,.01,100)
const anchor=new Vector3(.25,0,-1),head=anchor.clone()
const visitor={head(out){out.copy(head);return true}}
const b={enabled:true,title:'テーマ',start:2,one:'項目',first:3,out:5,cta:'締め',end:6}
const p={actor:true,broadcast:b,fps:60}
const base=cam.projectionMatrix.clone()
function at(t){
 protectBoard(cam,visitor,p,t*p.fps,anchor)
 return cam.projectionMatrix.clone()
}
const fixed=at(4)
assert(fixed.elements[8]>0)
head.x+=.025
assert.deepEqual(at(4),fixed)
head.copy(anchor)
assert.deepEqual(at(1),base)
assert.deepEqual(at(7),base)
assert(at(1.75).elements[8]<fixed.elements[8]&&at(1.75).elements[8]>0)
b.title=''
assert.deepEqual(at(2),base)
assert.deepEqual(at(4),fixed)
assert.deepEqual(at(5.5),base)
b.title='テーマ'
p.avoidBoard=false
assert.deepEqual(at(4),base)
delete p.avoidBoard
cam.aspect=9/16
assert.equal(at(4).elements[8],0)
cam.aspect=16/9
for(const d of styles){
 p.boardStyle=d.name
 const limit=1-(610*d.scale/100+d.margin+(d.entrance==='spring'?.08*(710+d.margin):0))/1920
 for(let i=120;i<360;i++){
  cam.rotation.z=Math.sin(i*.02)*.32
  head.set(.25+.19*Math.sin(i*.04),0,-.76+.35*Math.cos(i*.04))
  const m=at(i/60)
  assert.deepEqual(at(i/60),m)
  for(let j=0;j<60;j++){
   const pt=head.clone().add(new Vector3(.155*Math.cos(j),.05,.155*Math.sin(j)))
   const screen=pt.clone().project(cam)
   assert((screen.x+1)/2<limit)
   assert(screen.unproject(cam).distanceTo(pt)<1e-12)
  }
 }
}
// Panning or trucking the head out of the shot must release the lens instead
// of shearing the picture, without a jump on the way.
cam.rotation.set(0,0,0);p.boardStyle=undefined;delete p.boardStyle
let last=null,most=0
for(let i=0;i<=900;i++){
 anchor.set(.1+i*.01,0,-1);head.copy(anchor)
 const m=at(4).elements
 if(last!==null)assert(Math.abs(m[8]-last)<.09,'jump '+i)
 last=m[8];most=Math.max(most,m[8])
}
assert(most>.3&&most<.85,String(most))
assert.equal(last,0)
for(let i=0;i<=360;i++){
 const a=i*Math.PI/180
 anchor.set(1.5*Math.sin(a),0,-1.5*Math.cos(a));head.copy(anchor)
 assert(Math.abs(at(4).elements[8])<.85)
}
// Composing by hand lets go of the correction completely.
anchor.set(.25,0,-1);head.copy(anchor)
protectBoard(cam,visitor,p,240,anchor,null,0)
assert.equal(cam.projectionMatrix.elements[8],0)
protectBoard(cam,visitor,p,240,anchor,null,.5)
assert(cam.projectionMatrix.elements[8]>0&&cam.projectionMatrix.elements[8]<at(4).elements[8])
assert.equal(cam.fov,30)
assert.equal(cam.position.length(),0)
console.log('PASS 720 frames, motion, roll, close-ups, toggle, portrait, timing and inverse projection')

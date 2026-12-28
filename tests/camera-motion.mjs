import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {Quaternion,Vector3} from 'three'
const result=await build({stdin:{contents:`
 export {AutoCenter,CameraMotion,TorsoMotion,torsoAngles,steadyTake,writeLean} from './motion/avatar/cameraMotion.ts'
 export {QuaternionFilter} from './motion/avatar/filter.ts'
`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm'})
const {AutoCenter,CameraMotion,TorsoMotion,torsoAngles,steadyTake,writeLean,QuaternionFilter}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
const yaw=a=>new Quaternion().setFromAxisAngle(new Vector3(0,1,0),a)
function simulate(strength,spike=false,fps=60){
 const smooth=new CameraMotion(.6),cur=yaw(0),target=yaw(0)
 const filter=new QuaternionFilter({minCutoff:.3,beta:5.25,dCutoff:1})
 const angles=[]
 for(let n=0;n<4*fps;n++){
  const t=n/fps
  if(n%(fps/15)===0&&!(spike==='drop'&&t===2)){
   const q=yaw(spike&&t===2?1:.24*Math.sin(t*3))
   if(smooth.accept(q,t,strength))target.copy(filter.filter(q,t))
  }
  smooth.follow(cur,target,1/fps,20,strength)
  angles.push(2*Math.atan2(cur.y,cur.w))
 }
 return angles
}
const rms=a=>Math.sqrt(a.reduce((v,n)=>v+n*n,0)/a.length)
const diff=a=>a.slice(1).map((v,i)=>v-a[i])
const rough=a=>rms(diff(diff(a)))
const base=simulate(0),smoothed=simulate(.5)
assert.deepEqual(simulate(.5,true),simulate(.5,'drop'))
const deviation=s=>Math.max(...simulate(s,true).map((v,i)=>Math.abs(v-simulateClean[s][i])))
const simulateClean={0:base,0.5:smoothed}
console.log('Peak deviation from clean input (rad)',deviation(0),deviation(.5))
assert(deviation(.5)<deviation(0)*.2)
assert.notDeepEqual(simulate(0,true),base)
assert(rough(smoothed)<rough(base)*.7)
assert(rms(smoothed)>rms(base)*.95)
for(const fps of [30,120]){
 const samples=simulate(.5,false,fps)
 for(let i=1;i<=120;i++)assert(Math.abs(samples[i*fps/30-1]-smoothed[i*2-1])<1e-6)
}
for(const fps of [15,30,60])for(const fraction of [1,.5,.45,.25]){
 const center=new AutoCenter(fraction)
 const input=yaw(.12*fraction),turn=yaw(.55*fraction)
 let result
 for(let i=0;i<=6*fps;i++)result=center.apply(input,i/fps,2)
 assert(result.angleTo(yaw(0))<.01*fraction)
 assert(input.angleTo(yaw(.12*fraction))<1e-6)
 const held=center.apply(turn,6.1,2)
 for(let i=1;i<=8*fps;i++)result=center.apply(turn,6.1+i/fps,2)
 assert(held.angleTo(result)<1e-6)
 assert(center.apply(turn,15,0).angleTo(turn)<1e-6)
 center.reset()
 assert(center.apply(input,16,2).angleTo(input)<1e-6)
 assert(center.apply(input,25,2).angleTo(input)<1e-6)
}
console.log('PASS drift, held turn, off, reset, tracking gap')
const guard=new CameraMotion(.6)
assert(guard.accept(yaw(0),0,.5))
assert(!guard.accept(yaw(.7),.066,.5))
assert(guard.accept(yaw(.71),.133,.5))
guard.reset()
assert(guard.accept(yaw(0),.2,.5))
const total=a=>({yaw:a.hips.yaw+a.upper.yaw,roll:a.hips.roll+a.upper.roll})
// Small lean stays linear; hidden hips are ignored; a false lean from turning fades.
assert(Math.abs(total(torsoAngles({yaw:0,roll:8})).roll-7.2)<1e-6)
assert.deepEqual(torsoAngles({yaw:4,roll:4},{yaw:90,roll:-40},0),torsoAngles({yaw:4,roll:4}))
assert(Math.abs(total(torsoAngles({yaw:30,roll:-15})).roll)<6)
for(let yaw=-90;yaw<=90;yaw+=5)for(let roll=-45;roll<=45;roll+=5){
 const a=torsoAngles({yaw,roll},{yaw:-yaw,roll:-roll},1),t=total(a)
 assert(Math.abs(t.yaw)<=24.01&&Math.abs(t.roll)<=18.01&&Math.abs(a.hips.roll)<=5&&Math.abs(a.hips.yaw)<=9)
}
for(const fps of [30,60,120]){
 const m=new TorsoMotion(),pose=torsoAngles({yaw:40,roll:-20})
 let old=0,speed=0,peak=0
 for(let n=0;n<fps*6;n++){
  if(n===fps)m.aim(pose)
  if(n===fps*3)m.aim({hips:{yaw:NaN,roll:0},upper:{yaw:0,roll:0}})
  const v=total(m.update(1/fps,.5,n>=fps*4)).yaw,s=(v-old)*fps
  // No sudden start at new samples or at tracking loss, and a bounded speed.
  assert(Math.abs(s)<=60.01&&Math.abs(s-speed)*fps<=1900)
  if(n===fps*4-1)assert(Math.abs(v-total(pose).yaw)<.1)
  old=v;speed=s;peak=Math.max(peak,Math.abs(s))
 }
 assert(peak>20&&Math.abs(old)<1)
}
{
 const identity=[0,0,0,1],q=new Quaternion()
 const frames=Array.from({length:181},(_,n)=>{
  const turned=n>60&&n<120
  return [n/30,...identity,...writeLean(q,{yaw:turned?24:0,roll:turned?-14:0},.45/.7).toArray(),...writeLean(q,{yaw:turned?24:0,roll:turned?-14:0},.25/.7).toArray()]
 })
 const copy=JSON.stringify(frames),out=steadyTake(frames)
 assert.equal(JSON.stringify(frames),copy)
 const y=out.map(a=>a.reduce((s,q)=>s+2*Math.atan2(q.y,q.w)*180/Math.PI,0))
 assert(y[90]>15&&Math.abs(y[20])<.01&&Math.abs(y[170])<.01)
 assert(Math.max(...diff(y).map(Math.abs))*30<70)
 // Zero phase: the rise is centered on the recorded turn.
 assert(Math.abs((y[60]+y[61])/2-y[90]/2)<.5)
 const one=steadyTake(frames.slice(0,1));assert(one[0].every(q=>Number.isFinite(q.x)))
}
console.log('PASS torso: limits, hidden hips, no abrupt start, loss, recorded take')
console.log('PASS 15 Hz tracking, single spike, 30/60/120 fps. RMS second difference ratio',rough(smoothed)/rough(base))

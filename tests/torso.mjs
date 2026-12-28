// The whole rig with synthetic shoulders: a head turn whose depth error looks
// like a twist and a lean, guessed off-screen hips, and a short tracking loss.
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {Object3D,Quaternion} from 'three'
const source=process.argv[2]??'./motion/avatar/rig.ts'
const result=await build({stdin:{contents:`export {AvatarRig} from ${JSON.stringify(source)}`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',nodePaths:['node_modules']})
const {AvatarRig}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
let clock=0
Object.defineProperty(globalThis,'performance',{value:{now:()=>clock},configurable:true})
function run(fps){
 clock=0
 const nodes=new Map(),scene=new Object3D(),add=(name,parent,x,y,z=0)=>{const o=new Object3D();o.position.set(x,y,z);nodes.set(name,o);(parent??scene).add(o);return o}
 const hips=add('hips',null,0,.9),spine=add('spine',hips,0,.1),chest=add('chest',spine,0,.15),neck=add('neck',chest,0,.2)
 add('head',neck,0,.1)
 for(const [side,k] of [['left',1],['right',-1]]){
  const u=add(side+'UpperArm',chest,k*.1,.15),l=add(side+'LowerArm',u,k*.25,0),h=add(side+'Hand',l,k*.22,0)
  for(const [f,z] of [['Thumb',.03],['Index',.02],['Middle',.01],['Ring',0],['Little',-.02]]){
   let p=h
   for(const j of f==='Thumb'?['Metacarpal','Proximal','Distal']:['Proximal','Intermediate','Distal'])p=add(side+f+j,p,k*.03,0,p===h?z:0)
  }
  const a=add(side+'UpperLeg',hips,k*.08,-.05),b=add(side+'LowerLeg',a,0,-.4,.01);add(side+'Foot',b,0,-.4)
 }
 const vrm={scene,meta:{metaVersion:'1'},humanoid:{getNormalizedBoneNode:n=>nodes.get(n)??null}}
 const rig=new AvatarRig(vrm),opts={mirror:false,pose:true,cameraSmooth:.95,recenterSeconds:0}
 let seed=3
 const noise=()=>{seed=seed*16807%2147483647;return seed/2147483647-.5}
 const video={videoWidth:640,videoHeight:480}
 const angles=[],q=new Quaternion(),heights=[]
 const deg=Math.PI/180
 for(let n=0;n<fps*9;n++){
  clock=1000+n*1000/fps
  const t=n/fps,turned=t>2&&t<4
  if(n%(fps/30)===0&&!(t>6&&t<7.2)){
   const yaw=(turned||t>5?26:0)*deg+noise()*2*deg,roll=(turned||t>5?-12:0)*deg+noise()*deg
   const p=Array.from({length:33},()=>({x:0,y:0,z:0,visibility:.1}))
   const pair=(a,b,w,y,yaw,roll,visibility)=>{
    const x=w*Math.cos(yaw)*Math.cos(roll),dz=w*Math.sin(yaw),dy=w*Math.sin(roll)
    p[a]={x,y:y+dy,z:dz,visibility};p[b]={x:-x,y:y-dy,z:-dz,visibility}
   }
   pair(11,12,.18,-.45,yaw,roll,.99)
   pair(23,24,.1,0,yaw*1.3+noise()*20*deg,roll+noise()*20*deg,.2)
   const image=p.map(v=>({x:.5+v.x,y:1.1+v.y,z:v.z,visibility:v.visibility}))
   rig.applyFrame({time:clock,pose:{world:p,image}},video,opts)
  }
  rig.update(1/fps,opts);rig.solveFeet(true)
  q.copy(hips.quaternion).multiply(spine.quaternion).multiply(chest.quaternion)
  angles.push(q.clone());heights.push(hips.position.y)
 }
 const speed=angles.slice(1).map((q,i)=>q.angleTo(angles[i])*fps/deg)
 const accel=speed.slice(1).map((v,i)=>Math.abs(v-speed[i])*fps)
 const still=angles.slice(fps,fps*2).map(q=>q.angleTo(new Quaternion())/deg)
 return {speed:Math.max(...speed),accel:Math.max(...accel),peak:Math.max(...angles.map(q=>2*Math.acos(Math.min(1,Math.abs(q.w)))/deg)),
  held:2*Math.acos(Math.abs(angles[Math.round(fps*3.9)].w))/deg,still:Math.sqrt(still.reduce((a,v)=>a+v*v,0)/still.length),drop:(heights[0]-Math.min(...heights))*1000}
}
for(const fps of [30,60]){
 const r=run(fps)
 console.log(fps+' fps',Object.fromEntries(Object.entries(r).map(([k,v])=>[k,+v.toFixed(2)])))
 if(process.argv[2])continue
 assert(r.speed<60&&r.peak<26&&r.still<1&&r.held>10)
}
if(!process.argv[2])console.log('PASS torso rig')

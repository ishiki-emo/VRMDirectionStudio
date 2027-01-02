import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3,Quaternion} from 'three'
import {compile} from '../src/director/ai-director.js'
import {promptFor,parseReply} from '../server/director-cli.mjs'
import {viewAt} from '../src/camera/camera-spots.js'
import {corrections,mergeKeys} from '../src/director/review-shots.js'

const cues=Array.from({length:8},(_,i)=>({text:'字幕'+i,startMs:i*5000,endMs:(i+1)*5000}))
const a={camera:true,flow:true,spots:true,style:'standard',engine:'claude',captions:false,cues,note:''}
const cut=(cue,angle,size,move='push',look=false,offsetMs=0)=>({cue,offsetMs,angle,size,move,look})
const cuts=[cut(1,'front','close','push',true),cut(2,'right','wide'),cut(3,'front','medium','orbit'),cut(4,'farLeft','close'),
 cut(5,'right','wide','pull'),cut(6,'left','tight','push',false,1500),cut(7,'left','tight'),cut(8,'front','medium','pull')]
const plan={rows:[],cuts,spots:[{cue:5,offsetMs:2000,durationMs:900,move:'crash'}]}
assert(promptFor(a).includes('cuts は時刻順')&&!promptFor(a).includes('spots は通常'))
assert.deepEqual(parseReply('claude',JSON.stringify({structured_output:plan}),8,a),plan)
assert.throws(()=>promptFor({...a,portrait:true}))
for(const bad of [[],[{...cuts[0],angle:'behind'}],[{...cuts[0],cue:9}],[{...cuts[0],offsetMs:5000}],[{...cuts[0],look:1}]])
 assert.throws(()=>parseReply('claude',JSON.stringify({structured_output:{...plan,cuts:bad}}),8,a))
const base={pos:[0,0,1.5],rot:[0,0,0,1],fov:25,focus:1.5,ev:0,blur:.2}
const board={enabled:true,brand:'x',title:'題名',start:10,out:35,end:40}
for(const [fps,scale,yaw] of [[24,1,0],[30,1,150],[60,1.3,-40]]){
 const p={actor:true,base,length:40*fps,fps,aspect:'wide',keys:[],subtitles:cues,broadcast:board}
 const view={aspect:16/9,scale,yaw,gaze:true}
 const {keys,cameraCount,patch}=compile(p,a,plan,view)
 assert.equal(keys.length,16);assert.equal(cameraCount,16)
 assert(keys.every((k,i)=>k.director&&k.flow&&(!i||keys[i-1].at<k.at)))
 assert.equal(patch.cameraHits.length,1)
 const cam=new PerspectiveCamera(30,16/9,.05,100)
 const see=n=>{viewAt({...p,keys},n,cam);cam.updateMatrixWorld(true);cam.updateProjectionMatrix();return cam.position.clone()}
 let still=0
 for(let n=0;n<p.length-1;n++){
  const before=see(n)
  // Hair and hat stay in frame, the face stays clear of the title.
  const top=new Vector3(0,.25*scale,0).project(cam),head=new Vector3().project(cam)
  assert(top.y<1&&Math.abs(head.x)<.6)
  if(n>10*fps)assert(head.x<-.2)
  if(keys.some(k=>k.at===n&&k.mode==='cut'))continue
  const speed=before.distanceTo(see(n+1))*fps/scale
  assert(speed<.12,'speed '+speed);if(speed<.01)still++
 }
 assert(still<3*fps,'still '+still/fps)
 for(const k of keys.filter(k=>k.mode==='cut'))assert(see(k.at).distanceTo(see(k.at+1))>.15*scale)
 assert.deepEqual(keys.map(k=>k.eyeContact),keys.map((_,i)=>i<2))
 assert(!compile(p,a,plan,{...view,gaze:false}).keys.some(k=>k.eyeContact))
 // Manual keys win unless a full rebuild is requested, and reruns are stable.
 const manual={...base,at:12*fps,mode:'ease'}
 const kept=compile({...p,keys:[manual]},a,plan,view).keys
 assert(kept.includes(manual)&&kept.length===15)
 const rebuilt=compile({...p,keys:[manual]},{...a,replace:true},plan,view)
 assert.deepEqual(rebuilt.keys,keys);assert.equal(rebuilt.replaced,1)
 assert.deepEqual(compile({...p,keys},a,plan,view).keys,keys)
 // A framing correction moves the whole shot and adds no key.
 const sample={frame:keys[2].at+fps,key:{...keys[2],at:keys[2].at+fps},flow:[keys[2],keys[3]],face:{x:.7,y:.4,rx:.1,ry:.15,depth:1.5,width:1.4,height:.8},
  mask:{width:10,height:10,data:new Uint8ClampedArray(400)}}
 const edits=corrections([sample],[{id:1,issue:'text',dx:-15,dy:0,pull:0,reason:''}])
 const fixed=mergeKeys({keys},edits)
 assert.equal(fixed.length,keys.length)
 const shift=i=>new Vector3().fromArray(fixed[i].pos).sub(new Vector3().fromArray(keys[i].pos)).applyQuaternion(new Quaternion().fromArray(keys[i].rot).invert())
 assert(shift(2).length()>.05&&shift(2).distanceTo(shift(3))<1e-9)
}
console.log('PASS continuous shots, cuts, headroom, title side, protection, rebuild, corrections')

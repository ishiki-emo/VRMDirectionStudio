import assert from 'node:assert/strict'
import {compile} from '../src/director/ai-director.js'
import {compose} from '../src/director/director-layout.js'
import {promptFor,parseReply} from '../server/director-cli.mjs'
import {PerspectiveCamera} from 'three'
import {viewAt} from '../src/camera/camera-spots.js'

const base={pos:[0,0,2.5],rot:[0,0,0,1],fov:36,focus:2.5,ev:0,blur:0}
const shots=['close','reaction','wide','push','left','right']
const cues=shots.map((text,i)=>({startMs:i*2000,endMs:i*2000+1900,text}))
const a={camera:true,youtube:true,style:'standard',engine:'codex',captions:false,spots:true,cues,note:''}
const plan={rows:shots.map((shot,i)=>({shot,cue:i+1,word:'',tone:'pink',enter:'none'})),spots:[{cue:2,offsetMs:250,durationMs:500,move:'snapIn'}]}
assert(promptFor(a).includes('reaction'))
assert.throws(()=>parseReply('codex',JSON.stringify(plan),6,{...a,youtube:false}))
assert.deepEqual(parseReply('codex',JSON.stringify(plan),6,a),plan)
for(const fps of [24,30,60]){
 const p={actor:true,base,length:12*fps,fps,aspect:'wide',keys:[],subtitles:cues}
 const {keys}=compile(p,a,plan)
 assert(keys.every((k,i)=>k.director&&(!i||keys[i-1].at<k.at)))
 const cam=new PerspectiveCamera()
 function height(frame){
  viewAt({...p,keys},frame,cam)
  return cam.position.z*2*Math.tan(cam.fov*Math.PI/360)
 }
 assert(Math.abs(height(2*fps-1)-.51)<.001)
 assert(Math.abs(height(2*fps)-.33)<.001)
 assert(height(keys.find(k=>k.spot).at)>.329)
 assert(height(4*fps)>1)
 assert(height(6*fps-Math.round(fps*.24))>1)
 assert(height(6*fps)<.38)
 const portrait=compile({...p,aspect:'portrait'},a,plan)
 assert(portrait.keys.find(k=>k.at===2*fps).pos[2]>keys.find(k=>k.at===2*fps).pos[2])
 const manual={...base,at:2*fps,mode:'linear',shake:0}
 assert.deepEqual(compile({...p,keys:[manual]},a,plan).keys.find(k=>k.at===manual.at),manual)
}
console.log('PASS YouTube cuts, push timing, zoom limit, portrait and key protection')
const p={actor:true,base,length:360,fps:30,aspect:'wide',keys:[],subtitles:cues}
const zoom={rows:[{...plan.rows[0],shot:'keep'}],spots:[{cue:1,offsetMs:500,durationMs:600,move:'double'}]}
const hit=compile(p,a,zoom).patch.cameraHits[0]
assert.equal(hit.source,'ai')
assert.equal(compile({...p,cameraHits:[{...hit,director:false}]},a,zoom).patch.cameraHits,undefined)
assert.deepEqual(compile({...p,cameraHits:[hit]},a,zoom).patch.cameraHits,[hit])
assert.throws(()=>parseReply('codex',JSON.stringify(zoom),6,{...a,youtube:false}))
const sub={text:'とても長い字幕の一行目です\nそしてこちらが二行目です',startMs:0,endMs:1800}
const y=pos=>compose({...p,subtitles:[sub],subtitleStyle:{font:'Yu Gothic',weight:800,x:50,y:pos,size:150,stroke:12}},16/9,500,1100,65).aim.y
assert(y(0)>y(100))
assert(compose({...p,broadcast:{enabled:true,title:'テスト',start:0}},9/16,0,600,68).reading)
console.log('PASS zoom schema, protected edits, repeat generation, high and low captions')

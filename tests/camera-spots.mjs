import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {moves,spotKeys,viewAt} from '../src/camera/camera-spots.js'
import {shakeSettings} from '../src/camera/handheld.js'
import {parseReply,promptFor} from '../server/director-cli.mjs'
import {planSchema} from '../src/director/director-plan.js'
const base={pos:[0,0,1],rot:[0,0,0,1],fov:32,focus:1,blur:0,ev:0}
const p={actor:true,base,fps:30,length:180,keys:[{...base,at:0,shake:0,mode:'ease'},{...base,at:120,pos:[0,0,1.8],mode:'cut'}]}
const old=structuredClone(p)
for(const move of Object.keys(moves)){
 const keys=spotKeys(p,30,600,move,true)
 assert(keys.every((k,i)=>k.director&&k.shake===0&&k.source==='ai'&&(!i||keys[i-1].at<k.at)))
 assert.equal(keys[0].at,29)
 assert.equal(keys[0].mode,'cut')
 const cam=new PerspectiveCamera()
 viewAt(p,48,cam)
 assert.deepEqual(keys.at(-1).pos,cam.position.toArray())
 assert.deepEqual(keys.at(-1).rot,cam.quaternion.toArray())
 if(move==='whipOut')assert(keys[2].pos[2]>keys[1].pos[2]*2)
 if(move==='cutLeft')assert.equal(keys[1].mode,'cut')
 if(move==='roll')assert(keys[1].rot[2]<0&&keys[2].rot[2]>0)
 assert.equal(spotKeys(p,113,600,move),null)
 assert.equal(spotKeys(p,175,600,move),null)
}
assert.deepEqual(p,old)
assert.equal(shakeSettings({enabled:true},0).enabled,false)
assert.equal(shakeSettings(undefined,62).strength,62)
assert.equal(shakeSettings(undefined,62).enabled,true)
const a={camera:true,captions:false,spots:true,engine:'codex',style:'comic',note:'',cues:[{startMs:0,endMs:3000,text:'オチ'}]}
assert(promptFor(a).includes('whipOut'))
assert(planSchema(a).properties.spots)
const plan={rows:[{cue:1,word:'',tone:'gold',enter:'none',shot:'keep'}],spots:[{cue:1,move:'roll',offsetMs:450,durationMs:500}]}
for(const engine of ['codex','claude']){
 const read=()=>parseReply(engine,JSON.stringify(engine==='codex'?plan:{structured_output:plan}),1,a)
 assert.deepEqual(read(),plan)
 for(const bad of [{move:'unknown'},{offsetMs:3000},{durationMs:-1},{cue:0}]){
  const original=plan.spots[0]
  plan.spots[0]={...original,...bad}
  assert.throws(read)
  plan.spots[0]=original
 }
}
console.log('PASS seven moves, protected keys, return pose, shake overrides, both CLI formats')

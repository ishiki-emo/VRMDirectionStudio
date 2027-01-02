import assert from 'node:assert/strict'
import {extras} from '../src/director/director-extras.js'
import {parseReply,promptFor} from '../server/director-cli.mjs'
import {planSchema} from '../src/director/director-plan.js'
import {makeClip,validateOverlays} from '../src/text/overlay-clips.js'

const cues=[0,2000,4000,6000].map((startMs,i)=>({startMs,endMs:startMs+2000,text:'テスト'+i}))
const a={engine:'codex',style:'standard',camera:false,captions:false,board:true,fx:true,se:true,lenses:true,cues,note:'',
 imports:[{id:7,name:'鈴',durationMs:1000,data:'PRIVATE'}]}
const p={length:240,fps:30,subtitles:cues,actor:true,sounds:[{track:'bgm',asset:2,start:0},{track:'se',asset:-3,start:6.03,source:'manual'}],
 overlays:[makeClip({type:'heart',lane:1,startMs:0,endMs:800},'manual',true)]}
const row={cue:1,se:'-1',fx:'lensFlash',beat:'start',shot:'keep',word:'',tone:'gold',enter:'none'}
const plan={rows:[row,{...row,cue:2,se:'7',fx:'none'},{...row,cue:4,se:'-2',fx:'none'}],
 board:{title:'テスト回',startCue:1,headlines:[{cue:2,text:'新しい話題'},{cue:3,text:'まとめ'}],outCue:4}}
const original=structuredClone(p)
assert(!promptFor(a).includes('PRIVATE'))
assert(promptFor(a).includes('鈴'))
assert(planSchema(a).properties.rows.items.properties.se.enum.includes('7'))
assert.deepEqual(parseReply('codex',JSON.stringify(plan),4,a),plan)
assert.deepEqual(parseReply('claude',JSON.stringify({structured_output:plan}),4,a),plan)
const make=(p,plan)=>extras(p,a,plan,plan.rows)
const missed=extras(p,{...a,board:false},plan,[{...row,beat:'spot'}],new Map([[1,null]]))
assert.equal(missed.counts.skipped,1)
assert.deepEqual(missed.patch,{})
const r=make(p,plan)
assert.deepEqual(original,p)
assert.equal(r.counts.skipped,1)
assert.equal(r.patch.sounds[2].start,.18)
assert.equal(r.patch.sounds[3].asset,7)
assert.deepEqual(r.patch.sounds.slice(0,2),p.sounds)
assert.equal(r.patch.overlays[1].lane,2)
validateOverlays(r.patch.overlays)
assert.equal(r.patch.broadcast.out,6)
assert.equal(r.patch.broadcast.first,2)
assert.equal(r.patch.broadcast.second,4)
const live={...p,...r.patch}
live.broadcast.one='手動の見出し'
live.broadcast.ai=live.broadcast.ai.filter(k=>k!=='one')
const repeat=make(live,plan)
assert.equal(repeat.patch.broadcast.one,'手動の見出し')
assert.equal(repeat.counts.removedFX,1)
assert.equal(repeat.counts.removedSE,2)
assert.equal(repeat.patch.sounds.length,4)
assert.throws(()=>parseReply('codex',JSON.stringify(plan),4,{...a,lenses:false}))
assert.throws(()=>parseReply('codex',JSON.stringify(plan),4,{...a,imports:[]}))
assert.throws(()=>parseReply('codex',JSON.stringify({...plan,board:{...plan.board,outCue:2}}),4,a))
const nofx=make({...p,overlays:[...p.overlays,{...p.overlays[0],lane:2}]},plan)
assert(!nofx.patch.overlays)
console.log('PASS lens timing, manual protection, re-run, CLI schemas, FX conflicts')

import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {anchorTime,planInserts,checkInserts} from '../src/text/inserts.js'
import {makeClip,validateOverlays,checkOverlay} from '../src/text/overlay-clips.js'
const cues=[{startMs:0,endMs:4000,text:'おはようございます☀\n今日は雪です'},{startMs:4000,endMs:9000,text:'あの揚げパンも\n生んだそうで…！'},{startMs:9000,endMs:12000,text:'贈り物です'}]
assert.equal(anchorTime(cues,'見つからない'),undefined)
assert.equal(anchorTime(cues,'あの揚げパンも生んだ').startMs,4000)
assert(anchorTime(cues,'「今日は雪」').startMs>1500)
assert(anchorTime(cues,'雪ですあの揚げ').startMs<4000)
const p={fps:30,length:360,aspect:'wide',actor:true,subtitles:cues,broadcast:{enabled:true,start:0,one:'a',first:1,two:'b',second:3,three:'',third:8,out:11,end:11.5}}
const list=[{file:'2.png',anchor:'贈り物',seconds:9,position:'左'},{file:'1.png',anchor:'今日は雪',seconds:9,position:'左'},{file:'3.png',anchor:'無い',seconds:2,position:'右'}]
const plan=planInserts(list,p)
assert.deepEqual(plan.missing,['3.png']);assert.deepEqual(plan.clips.map(c=>c.file),['1.png','2.png'])
assert(plan.clips[0].endMs<plan.clips[1].startMs&&plan.clips[1].endMs<=11500)
assert(plan.clips.every(c=>c.x>0))
for(const aspect of ['wide','portrait'])for(const on of [true,false])for(const c of planInserts(list,{...p,aspect,broadcast:{...p.broadcast,enabled:on}}).clips){
 const {file,...look}=c,h=aspect==='wide'?1080:1920,w=aspect==='wide'?1920:1080,r=look.size/100*1080/2
 assert(w*(.5+look.x/100)-r>=0&&w*(.5+look.x/100)+r<=w&&h*(.5+look.y/100)+r<=h*.701,JSON.stringify([aspect,on,c]))
 validateOverlays([makeClip({type:'media',asset:1,loop:false,...look},'ai',true)])
}
assert.equal(planInserts(list,p,[{file:'1.png',skip:true},{file:'2.png',x:-20,enter:'spin'}]).clips[0].x,-20)
for(const bad of [{action:'place'},{action:'list',date:'../x'},{action:'place',date:'20261224',items:[{file:'a.png',x:300}]},{action:'place',date:'20261224',items:[{file:'a.png',nope:1}]},{action:'x'}])assert.throws(()=>checkInserts(bad))
checkInserts({action:'list'})
// Older projects have no movement fields; built-in FX reject them.
validateOverlays([(({enter,...c})=>c)(makeClip({type:'media',asset:1,startMs:0,endMs:500},'manual',true))])
assert.throws(()=>checkOverlay({type:'heart',startMs:0,endMs:9,enter:'pop'}))
const root=mkdtempSync(join(tmpdir(),'inserts-'))
try{
 process.env.EMORNING_INSERTS=root
 const out=join(root,'20260101','out');mkdirSync(out,{recursive:true});mkdirSync(join(root,'20260102'))
 writeFileSync(join(out,'01_a.png'),'x');writeFileSync(join(root,'secret.png'),'x')
 writeFileSync(join(out,'inserts.json'),JSON.stringify({inserts:[{file:'01_a.png',anchor:'x',seconds:99},{file:'../../secret.png'},{file:'gone.png'}]}))
 const {insertDates,manifest}=await import('../server/studio-inserts.mjs')
 assert.deepEqual(insertDates(),['20260101'])
 assert.deepEqual(manifest('20260101').map(i=>[i.file,i.seconds]),[['01_a.png',10]])
 assert.throws(()=>manifest('..'));assert.throws(()=>manifest('20260102'))
}finally{rmSync(root,{recursive:true})}
console.log('PASS inserts')

import './example-config.mjs'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {spawn,execFileSync} from 'node:child_process'
import {generate,parseReply} from '../server/director-cli.mjs'
import {risk,corrections,sampleFrames} from '../src/director/review-shots.js'
const jpeg=execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','color=c=blue:s=320x180','-frames:v','1','-f','mjpeg','pipe:1']).toString('base64')
const review={id:1,issue:'text',reason:'画面右の小見出しと重なっています',dx:-15,dy:0,pull:5}
const answer={reviews:[review]}
for(const engine of ['codex','claude']){
 let temp
 const r=await generate({engine,review:true,jpeg,count:1,skill:'morning-director'},new AbortController().signal,(exe,args,opts)=>{
  temp=opts.cwd
  assert.equal(exe.replace(/\.exe$/,''),engine)
  const codex=engine==='codex'
  if(codex){
   assert.equal(readFileSync(args[args.indexOf('--image')+1]).toString('base64'),jpeg)
  }else assert.equal(args[args.indexOf('--input-format')+1],'stream-json')
  const out=codex?args[args.indexOf('--output-last-message')+1]:''
  return spawn(process.execPath,['-e',String.raw`
   const fs=require('fs'),[out,answer]=process.argv.slice(1),q=fs.readFileSync(0,'utf8')
   if(!q.includes('# 番組ディレクター')||!q.includes('Inspect the attached'))process.exit(3)
   if(out)fs.writeFileSync(out,answer)
   else{
    const input=JSON.parse(q)
    if(input.message.content[0].source.data!==process.env.TEST_IMAGE)process.exit(2)
    console.log(JSON.stringify({type:'system'}))
    console.log(JSON.stringify({type:'result',structured_output:JSON.parse(answer)}))
   }
  `,out,JSON.stringify(answer)],{...opts,env:{...process.env,TEST_IMAGE:jpeg}})
 })
 assert.deepEqual(r,answer)
 assert(!existsSync(temp))
}
assert.throws(()=>parseReply('codex',JSON.stringify({reviews:[{...review,dx:-99}]}),1,{review:true}))
assert.throws(()=>parseReply('codex',JSON.stringify(answer),2,{review:true}))
const mask={width:100,height:100,data:new Uint8ClampedArray(40000)}
for(let i=0;i<10000;i++)if(i%100>=60)mask.data[4*i+3]=255
const face={x:.68,y:.5,rx:.09,ry:.12,depth:1,width:1,height:1}
const s={mask,face,frame:30,key:{pos:[0,0,1],rot:[0,0,0,1],focus:1,manualFocus:true}}
const k=corrections([s],[review]).get(30)
assert(k.pos[0]>0&&k.focus===k.pos[2])
const x=.5+(face.x-.5-k.pos[0])/k.pos[2]
assert(risk(mask,{...face,x})<risk(mask,face))
assert.equal(corrections([{...s,manual:true}],[review]).size,0)
assert.equal(corrections([s],[{...review,issue:'ok'}]).size,0)
const frames=sampleFrames({start:100,stop:500,fps:30,keys:Array.from({length:100},(_,i)=>({at:7*i}))},0,false)
assert(frames.length<=12&&frames.every(f=>f>=100&&f<500))
console.log('PASS two image transports, cleanup, face collision, bounds, schema')

import assert from 'node:assert/strict'
import {defaults,masterAudio,validateMixer} from '../src/audio/loudness.js'
import {soundtrack} from '../src/audio/timeline-audio.js'
import {spawnSync} from 'node:child_process'
const range={start:10,stop:40,fps:10}
for(const rate of [44100,48000]){
 const a=Float32Array.from({length:rate*4},(_,i)=>i<rate?.8:.04*Math.sin(2*Math.PI*i*1000/rate))
 const channel={sampleRate:rate,numberOfChannels:1,length:a.length,getChannelData:()=>a}
 a[2*rate]=1.6
 const mix=soundtrack({mixer:{...defaults,voice:-3,master:-3}},channel,{sampleRate:rate})
 const mastered=await masterAudio(mix,range,defaults)
 assert(Math.abs(mastered.before.integrated+36.7)<.3)
 assert(Math.abs(mastered.after.integrated+14)<.15)
 const out=new Float32Array(rate*3)
 for(let i=0;i<out.length;i+=1024){
  const data=out.subarray(i,i+1024)
  mastered.buffer.read(data,rate+i,data.length)
 }
 const r=spawnSync('ffmpeg',['-hide_banner','-f','f32le','-ar',String(rate),'-ac','1','-i','pipe:0','-af','ebur128=peak=true','-f','null','-'],{input:Buffer.from(out.buffer)})
 assert.equal(r.status,0)
 const stats=r.stderr.toString().split('Summary:').at(-1)
 assert(Math.abs(Number(stats.match(/I:\s+([-\d.]+)/)[1])+14)<.2)
 assert(Number(stats.match(/Peak:\s+([-\d.]+)/)[1])<=-1.4)
 const short=await masterAudio(channel,{...range,stop:12},defaults)
 assert.equal(short.before.integrated,-Infinity)
 a.fill(0)
 const silent=await masterAudio(channel,range,defaults)
 assert.equal(silent.after.peak,-Infinity)
 console.log('PASS',rate)
}
assert.throws(()=>validateMixer({...defaults,target:0}))

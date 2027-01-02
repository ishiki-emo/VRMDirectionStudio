import assert from 'node:assert/strict'
import {voiceRange} from '../src/audio/voice-range.js'
import {boundaryCaptions} from '../src/timeline/shorts.js'
import {resolveCuts} from '../src/timeline/short-tools.js'
const sampleRate=48000,data=new Float32Array(12*sampleRate)
const say=(a,b)=>{for(let i=a*sampleRate;i<b*sampleRate;i++)data[i|0]=.3*Math.sin(i*.05)}
for(let i=0;i<data.length;i++)data[i]=.0002*Math.sin(i*1.7)
say(.5,2);say(2.2,4.1);say(5,7.2);say(7.7,11)
const buffer={sampleRate,length:data.length,duration:12,numberOfChannels:1,getChannelData:()=>data}
const near=(v,w)=>assert(v.every((x,i)=>Math.abs(x-w[i])<.025),v+' '+w)
near(voiceRange(buffer,0,4),[.42,4.18])      // voice outlasts its subtitle
near(voiceRange(buffer,4,7),[4.92,7.28])
near(voiceRange(buffer,4.2,4.6),[4.2,4.6])   // silence keeps the given time
near(voiceRange(undefined,1,2),[1,2])
const flat={...buffer,getChannelData:()=>new Float32Array(data.length).fill(.2)}
near(voiceRange(flat,1,2),[1,2])
const cues=[{text:'a',startMs:0,endMs:4000,emphasis:[{from:0,to:1,delay:100}]},{text:'b',startMs:4000,endMs:7000,emphasis:[{from:0,to:1,delay:100}]},{text:'c',startMs:7000,endMs:11000}]
assert.deepEqual(resolveCuts({fps:30,length:360,subtitles:cues},[{cueStartMs:4000}],buffer).map(c=>[c.from,c.to]),[[148,218]])
assert.deepEqual(resolveCuts({fps:30,length:360,subtitles:cues},[{cueStartMs:4000}]),[{from:120,to:210}])
let list=boundaryCaptions(cues,4900,7280)
assert.deepEqual(list.map(c=>[c.text,c.startMs,c.endMs]),[['b',4000,7280]])
list=boundaryCaptions(cues,3800,7000)
assert.deepEqual(list.map(c=>[c.text,c.startMs,c.endMs]),[['b',3800,7000]]);assert.equal(list[0].emphasis[0].delay,300)
assert.equal(boundaryCaptions(cues,0,11000).length,3)
assert.equal(boundaryCaptions(cues,3000,8000).length,3)
assert.equal(boundaryCaptions([{text:'x',startMs:0,endMs:200}],0,1000).length,1)
assert.equal(cues[1].endMs,7000)
console.log('PASS spoken ranges, subtitle flashes at cuts, source untouched')

import assert from 'node:assert/strict'
import {episodeDate,rhythm,fitPictures} from '../src/director/director-inserts.js'
assert.equal(episodeDate('回20270102','2027-01-02.wav'),'20270102')
for(const names of [[],['20270102','20270103'],['20270229'],['Morning-2027-01-02T11-00-01.morning.json'],['1202701022']])assert.equal(episodeDate(...names),'')
const p={keys:[],actor:true,fps:30,subtitles:[],sounds:[{track:'se',start:1}]}
const c={startMs:1000,endMs:3000,x:32,y:0}
assert.equal(rhythm(p,[c],'comic')[0].startMs,1090)
assert.equal(rhythm(p,[c],'comic')[0].enter,'none')
assert.equal(rhythm({...p,keys:[{at:30,mode:'cut'}]},[c],'standard')[0].startMs,1230)
assert.deepEqual(rhythm({...p,cameraHits:[{startMs:900,endMs:2950}]},[c],'soft'),[])
const review=full=>async(p,frames,signal,grade,inspect)=>{
 const width=320,height=180,data=new Uint8Array(width*height*4)
 for(const n of frames){
  if(n===frames.at(-1))for(let y=0;y<height;y++)for(let x=full?0:160;x<width;x++)data[(y*width+x)*4+3]=255
  inspect(n,{width,height,data},{x:.5,y:.5,rx:.1,ry:.23})
 }
}
assert((await fitPictures(p,[c],review(false)))[0].x<-15)
assert.deepEqual(await fitPictures(p,[c],review(true)),[])
console.log('PASS episode dates, timing, mask and face clearance')

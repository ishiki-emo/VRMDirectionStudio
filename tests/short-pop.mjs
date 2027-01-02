import {prepareSounds} from '../src/audio/timeline-audio.js'
import {Quaternion,Vector3} from 'three'
import assert from 'node:assert/strict'
import {shortCaptions} from '../src/timeline/short-direction.js'
import {makeShort} from '../src/timeline/shorts.js'
import {makeClip} from '../src/text/overlay-clips.js'
import {checkShort} from '../src/timeline/short-tools.js'
import {validateSubtitles} from '../src/text/subtitles.js'
import {validateStyle} from '../src/text/subtitle-style.js'
import {promptFor} from '../server/director-cli.mjs'
const text='私も今朝、あと5分だけって目を閉じたんです。'
const cue={text,startMs:0,endMs:3000,emphasis:[{source:'manual',from:13,to:18,color:'#ff8800',size:117,delay:2000}]}
const pages=shortCaptions([cue])
validateSubtitles(pages)
assert.equal(pages.map(c=>c.text.replace('\n','')).join(''),text)
assert(pages.some(c=>c.text.replace('\n','').includes('あと5分')))
assert(pages.some(c=>c.emphasis.some(m=>c.text.slice(m.from,m.to).replace('\n','')===text.slice(13,18))))
assert.equal(pages[0].startMs,0)
assert.equal(pages.at(-1).endMs,3000)
assert(pages.every((c,i)=>!i||c.startMs===pages[i-1].endMs))
for(const text of ['1️⃣ はじめての朝です。','今日の話です👨‍👩‍👧‍👦\n今日は12月16日ですね','私の布団だけ、時差があるのかもしれません。']){
 const list=shortCaptions([{text,startMs:0,endMs:3700}])
 validateSubtitles(list)
 if(text.includes('かも'))assert(list.some(c=>c.text.replace('\n','').includes('かもしれません')))
}
for(const fps of [24,30,60]){
 const p={fps,actor:true,keys:[],length:fps*12,subtitles:[cue,{text:'まさかの30分後！',startMs:4100,endMs:5800}],cameraHits:[{type:'in',startMs:200,endMs:400,strength:70}]}
 const copy=structuredClone(p),cuts=[{from:0,to:fps*9},{from:fps*10,to:fps*12}]
 const {project:q}=await makeShort(p,null,cuts,{view:()=>({pos:[0,0,2],rot:[0,0,0,1],fov:35}),style:'pop',title:'おはよう'})
 assert.deepEqual(p,copy)
 assert.deepEqual(q.cameraHits,[])
 assert(q.keys.every((k,i)=>k.at<q.length&&(!i||q.keys[i-1].at<k.at)&&k.pos.every(Number.isFinite)))
 assert(q.keys.some(k=>k.at===fps*9))
 validateStyle(q.subtitleStyle)
 validateSubtitles(q.subtitles)
 checkShort({action:'build',cuts,style:'pop'})
 assert.throws(()=>checkShort({action:'build',cuts,style:'bad'}))
}
// Two-line captions keep words, verb endings and emphasis whole.
{
 const t='じゃんけんに勝って大喜びしたら、\nきなこでむせて涙目になったことも…笑',from=t.indexOf('涙目')
 const list=shortCaptions([{text:t,startMs:0,endMs:5400,emphasis:[{source:'ai',from,to:from+2,color:'#ffffff',size:118}]}])
 validateSubtitles(list)
 assert(list.every(c=>c.text.split('\n').length<3&&!/涙$|^目/m.test(c.text)))
 assert(list.some(c=>c.emphasis.some(m=>c.text.slice(m.from,m.to)==='涙目')))
}
// Stickers inside a cut get a wide picture beat; extra ones come from the pictures option.
{
 const media=(startMs,endMs,size=32)=>({...makeClip({type:'media',asset:1,startMs,endMs,size,x:31,y:-4},'ai',true)})
 const p={fps:30,actor:true,keys:[],length:600,assets:[{id:1},{id:2}],subtitles:[{text:'最初の問いです',startMs:0,endMs:4000},{text:'その理由はこちらです',startMs:4000,endMs:10000}],overlays:[{...media(6000,7500),enter:'pop'},media(15000,16000),media(1000,2000,90)]}
 const copy=structuredClone(p),options={view:()=>({pos:[0,0,2],rot:[0,0,0,1],fov:35}),style:'pop',title:'題名'}
 const {project:q}=await makeShort(p,null,[{from:0,to:300}],{...options,pictures:[{asset:2,startMs:100,endMs:1800,enter:'spin'}]})
 assert.deepEqual(p,copy)
 const shown=q.overlays.filter(c=>c.type==='media')
 assert.deepEqual(shown.map(c=>[c.asset,c.startMs,c.endMs,c.enter]).sort((a,b)=>a[1]-b[1]),[[2,0,1700,'none'],[1,6000,7500,'pop']])
 for(const c of shown){
  const at=Math.round(c.startMs*.03),k=q.keys.find(k=>k.at===at),close=q.keys.find(k=>k.at===Math.round(c.endMs*.03))
  assert(k&&close&&k.focus>close.focus*1.3,'picture beat is wider')
 }
 await assert.rejects(makeShort(p,null,[{from:0,to:300}],{...options,pictures:[{asset:9,startMs:0,endMs:900}]}))
 checkShort({action:'build',style:'pop',cuts:[{from:0,to:9}],pictures:[{asset:1,startMs:0,endMs:900,idle:'hop'}]})
 for(const pictures of [[{asset:0,startMs:0,endMs:9}],[{asset:1,startMs:9,endMs:9}],[{asset:1,startMs:0,endMs:9,enter:'zoom'}],{}])
  assert.throws(()=>checkShort({action:'build',style:'pop',cuts:[{from:0,to:9}],pictures}))
}
// The camera follows a performer who leans to one side in the second cut.
{
 const p={fps:30,actor:true,keys:[],length:300,subtitles:[]}
 const track=Array.from({length:20},(_,i)=>[i*15,new Vector3(i<10?0:.2,0,0)])
 const {project:q}=await makeShort(p,null,[{from:0,to:60},{from:200,to:260}],{view:()=>({pos:[0,0,2],rot:[0,0,0,1],fov:35}),style:'pop',subject:{scale:1,yaw:0,eyes:new Vector3(),track}})
 const side=k=>new Vector3(0,0,-k.focus).applyQuaternion(new Quaternion().fromArray(k.rot)).add(new Vector3().fromArray(k.pos)).x
 assert(Math.abs(side(q.keys[0]))<.03&&side(q.keys.find(k=>k.at===60))>.17)
}
// One continuous BGM under all cuts; effects keep their attack.
{
 const se=start=>({track:'se',asset:-1,start,duration:1,trim:0,volume:40,loop:false,fadeIn:0,fadeOut:.01})
 const bgm=(start,duration)=>({track:'bgm',asset:0,start,duration,trim:0,volume:33,loop:true,fadeIn:.3,fadeOut:1})
 const soundAssets=[{name:'bgm.wav',data:'AAAA'}]
 await prepareSounds({soundAssets},()=>({decodeAudioData:async()=>({duration:12,numberOfChannels:2})}))
 const make=sounds=>makeShort({fps:30,keys:[],length:1200,sounds,soundAssets},null,[{from:9,to:120},{from:600,to:750},{from:900,to:1050}],{view:()=>({}),context:()=>({})})
 const {project:q}=await make([se(.1),se(3.95),se(19.5),se(18),se(24.8),bgm(0,40)])
 const music=q.sounds.filter(s=>s.track==='bgm')
 assert.equal(music.length,1)
 assert(Math.abs(music[0].start)<1e-9&&Math.abs(music[0].duration-q.length/30)<1e-9&&music[0].volume===33)
 assert(Math.abs(music[0].trim-.3)<1e-9)
 const effects=q.sounds.filter(s=>s.track==='se')
 assert.deepEqual(effects.map(s=>+s.start.toFixed(2)),[0,3.7,8.5])
 assert(effects.every(s=>s.trim===0&&s.duration===1))
 const two=(await make([bgm(0,21),bgm(21,19)])).project.sounds
 assert.equal(two.length,2)
 assert(Math.abs(two[0].start+two[0].duration-two[1].start)<1e-9)
}
assert(promptFor({portrait:true,camera:true,captions:false,cues:[cue],note:'',style:'standard',engine:'codex'}).includes('縦9:16'))
console.log('PASS Short timing, Japanese marks, protected master, cuts, MCP and portrait prompt')

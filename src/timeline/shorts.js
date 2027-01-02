import {Vector3,Quaternion} from 'three'
import {soundBuffer} from '../audio/timeline-audio.js'
import {rate} from '../avatar/vowels.js'
import {directShort} from './short-direction.js'
import {voiceRange} from '../audio/voice-range.js'
import {makeClip} from '../text/overlay-clips.js'
import {shortDirector} from './short-director.js'

export function shortEditor($,api){
 const box=$('ShortBox'),rows=$('ShortRows'),pick=$('ShortCue')
 let list=[],p
 const sec=n=>+(n/p.fps).toFixed(3)
 function update(){
  const t=sec(list.reduce((sum,c)=>sum+c.to-c.from,0))
  $('ShortTotal').textContent=t+' 秒 ／ 目安 30 秒'
  $('ShortBuild').disabled=true
  try{segments(list,p);$('ShortBuild').disabled=false}catch(e){if(list.length)$('ShortTotal').textContent+='　'+e.message}
 }
 function draw(){
  rows.replaceChildren()
  for(const [i,c] of list.entries()){
   const row=document.createElement('div')
   row.className='pair'
   const label=document.createElement('span')
   label.textContent=(i+1)+'　'+(p.subtitles?.find(s=>s.startMs<c.to*1000/p.fps&&s.endMs>c.from*1000/p.fps)?.text??'区間')
   label.title=label.textContent
   row.append(label)
   for(const key of ['from','to']){
    const input=document.createElement('input')
    Object.assign(input,{type:'number',step:'any',min:0,value:sec(c[key]),title:key==='from'?'開始秒':'終了秒'})
    input.onchange=()=>{c[key]=Math.round(+input.value*p.fps);draw()}
    row.append(input)
   }
   for(const [icon,d] of [['↑',-1],['↓',1],['×',0]]){
    const btn=document.createElement('button')
    btn.textContent=icon;btn.disabled=!list[i+d]
    btn.onclick=()=>{list.splice(i,1);if(d)list.splice(i+d,0,c);draw()}
    row.append(btn)
   }
   rows.append(row)
  }
  update()
 }
 const cue=i=>{
  const c=p.subtitles[i],f=n=>Math.min(p.length,Math.round(n*p.fps))
  const [from,to]=voiceRange(api.voice?.(),c.startMs/1000,c.endMs/1000)
  return {from:f(from),to:f(to)}
 }
 const suggest=shortDirector($,{...api,cue})
 $('ShortRange').onclick=()=>{list.push({from:p.start,to:p.stop});draw()}
 $('ShortAdd').onclick=()=>{list.push(cue(+pick.value));draw()}
 $('ShortClear').onclick=()=>{list=[];draw()}
 $('ShortAuto').onclick=()=>{
  list=[]
  if(!p.subtitles?.length)list.push({from:p.start,to:Math.min(p.stop,p.start+30*p.fps)})
  else{
   let total=0
   for(let i=0;i<p.subtitles.length;i++){
    const c=cue(i)
    if(c.from>=c.to)continue
    if(total>=30*p.fps||Math.abs(total+c.to-c.from-30*p.fps)>Math.abs(total-30*p.fps))break
    list.push(c);total+=c.to-c.from
   }
   if(!list.length)list.push({from:0,to:Math.min(p.stop,30*p.fps)})
  }
  draw()
 }
 $('ShortStyle').onchange=()=>{$('ShortHint').hidden=$('ShortStyle').value!=='pop'}
 $('ShortBuild').onclick=()=>{
  const cuts=structuredClone(list)
  box.close()
  api.build(cuts,$('ShortTitle').value,$('ShortStyle').value)
 }
 return {open(project,previous){
  p=project
  list=structuredClone(previous??[])
  pick.replaceChildren(...(p.subtitles??[]).map((s,i)=>new Option((i+1)+'　'+s.text,i)))
  $('ShortAdd').disabled=!p.subtitles?.length
  $('ShortTitle').value=p.broadcast?.enabled?p.broadcast.title:''
  suggest(p);draw();box.showModal()
 }}
}

// A cut list uses half-open frame ranges. Merge adjacent ranges so a subtitle
// boundary does not produce an audible splice or an extra camera cut.
export function segments(list,p){
 const cuts=[]
 let length=0
 for(const {from,to} of list){
  if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to>p.length||to<=from)throw Error('区間の開始と終了を確認してください')
  const last=cuts.at(-1)
  if(last?.to===from)last.to=to
  else cuts.push({from,to,at:length})
  length+=to-from
 }
 if(!length||length>180*p.fps)throw Error('ショートの合計を 0 秒より長く、180 秒以内にしてください')
 return {cuts,length}
}
function audioFile(b,cuts,length,fps){
 const sr=b.sampleRate,channels=Math.min(2,b.numberOfChannels),sample=n=>Math.round(n*sr/fps)
 const count=sample(length),bytes=new ArrayBuffer(44+count*channels*2),v=new DataView(bytes)
 const str=(n,s)=>[...s].forEach((x,i)=>v.setUint8(n+i,x.charCodeAt(0)))
 const u16=(n,x)=>v.setUint16(n,x,true),u32=(n,x)=>v.setUint32(n,x,true)
 str(0,'RIFF');u32(4,bytes.byteLength-8);str(8,'WAVEfmt ');u32(16,16);u16(20,1);u16(22,channels)
 u32(24,sr);u32(28,sr*channels*2);u16(32,channels*2);u16(34,16);str(36,'data');u32(40,bytes.byteLength-44)
 for(const {from,to,at} of cuts){
  const start=sample(from),dest=sample(at),n=sample(at+to-from)-dest
  for(let c=0;c<channels;c++){
   const data=b.getChannelData(c)
   for(let i=0;i<n;i++){
    const fade=Math.min(1,i/(.002*sr),(n-1-i)/(.002*sr))
    const x=Math.round((data[start+i]??0)*fade*32768)
    v.setInt16(44+2*((dest+i)*channels+c),Math.min(32767,Math.max(-32768,x)),true)
   }
  }
 }
 return new File([bytes],'Short.wav',{type:'audio/wav'})
}
// The voice may run a little past its subtitle. Leave out a neighbouring line
// that would only flash, and hold the spoken line to the edge of the cut.
export function boundaryCaptions(cues,from,to){
 const inside=(cues??[]).filter(c=>c.endMs>from&&c.startMs<to)
 const shown=c=>Math.min(to,c.endMs)-Math.max(from,c.startMs)
 const keep=inside.filter(c=>shown(c)>=450||shown(c)>=(c.endMs-c.startMs)*.6)
 if(!keep.length||keep.length===inside.length)return inside
 return keep.map(c=>{
  const startMs=c===keep[0]&&inside[0]!==c?Math.min(c.startMs,from):c.startMs
  const endMs=c===keep.at(-1)&&inside.at(-1)!==c?Math.max(c.endMs,to):c.endMs
  if(startMs===c.startMs&&endMs===c.endMs)return c
  const shift=c.startMs-startMs
  return {...c,startMs,endMs,...shift&&c.emphasis?{emphasis:c.emphasis.map(m=>m.delay===undefined?m:{...m,delay:m.delay+shift})}:{}}
 })
}
function poseAt(take,t){
 const frames=take.frames
 let l=0,r=frames.length-1
 while(l+1<r){const m=(l+r)>>1;if(frames[m][0]<=t)l=m;else r=m}
 const a=frames[l],b=frames[r],f=a===b?0:(t-a[0])/(b[0]-a[0])
 const row=a.map((x,i)=>x+(b[i]-x)*f)
 row[0]=t
 // VMC takes end with extra bones and three metres of hip travel.
 const extra=take.extra?row.length-take.extra.length*4-3:row.length
 const turn=(from,to)=>{for(let i=from;i<to;i+=4)new Quaternion().fromArray(a,i).slerp(new Quaternion().fromArray(b,i),f).normalize().toArray(row,i)}
 turn(1,extra-take.names.length-2)
 if(take.extra)turn(extra,row.length-3)
 return row
}
function cutTakes(p,q,from,to,at){
 const chain=[]
 for(let id=p.take;id;){
  const t=p.takes.find(t=>t.id===id)
  chain.unshift(t);id=t.parent
 }
 for(const t of chain){
  const a=Math.max(from,t.frames[0][0]),b=Math.min(to-1e-5,t.frames.at(-1)[0])
  if(a>b||a>=to)continue
  const frames=[poseAt(t,a),...t.frames.filter(f=>f[0]>a&&f[0]<b)]
  if(b>a)frames.push(poseAt(t,b))
  const id=q.takes.length+1
  q.takes.push({id,parent:q.take,names:t.names,...t.extra?{extra:t.extra}:{},frames:frames.map(([time,...row])=>[at+(time-from),...row])})
  q.take=id
 }
}
function portrait(k,actor){
 if(!actor)return k
 const rotation=new Quaternion().fromArray(k.rot),v=new Vector3().fromArray(k.pos).applyQuaternion(rotation.clone().invert())
 v.x*=.10
 const h=2*v.z*Math.tan(k.fov*Math.PI/360)
 v.y+=.09*h
 k.fov=Math.min(95,k.fov*1.24)
 k.pos=v.applyQuaternion(rotation).toArray()
 return k
}
export async function makeShort(p,clip,list,{decode,context,view,title,style,subject,pictures=[]}){
 const {cuts,length}=segments(list,p),fps=p.fps
 const {keys,takes,assets,soundAssets,subtitles,sounds,overlays,...common}=p
 const q={...structuredClone(common),fps,length,aspect:'portrait',start:0,stop:length,name:(p.name||'Morning')+'-Short',
  keys:[],takes:[],take:0,subtitles:[],sounds:[],overlays:[],assets,soundAssets}
 q.shortCuts=cuts
 if(p.cameraHits)q.cameraHits=[]
 q.base=portrait(view(cuts[0].from),p.actor)
 q.subtitleStyle={font:'Yu Gothic',weight:800,fill:'#ffffff',edge:'#151326',stroke:16,...q.subtitleStyle,x:45,y:79,size:112}
 if(!q.broadcast&&title)q.broadcast={enabled:true,title,brand:'',show:'',episode:'',date:''}
 if(q.broadcast){
  Object.assign(q.broadcast,{enabled:!!title||q.broadcast.enabled,title,start:0,one:'',two:'',three:'',first:0,second:0,third:0,out:length/fps,cta:'',end:length/fps,profile1:'',profile2:'',profile3:'',profile4:'',schedule:''})
  delete q.broadcast.ai
 }
 const shown=style==='pop'?[...(p.overlays??[]).filter(c=>c.type==='media'&&c.size<=60&&!pictures.some(x=>x.startMs<c.endMs&&x.endMs>c.startMs)),...pictures.map(x=>{
  if(!assets?.some(a=>a.id===x.asset))throw Error('ショートの素材番号を確認してください')
  return {...makeClip({type:'media',enter:'pop',idle:'float',exit:'pop',...x},'ai',p.actor)}
 })].sort((a,b)=>a.startMs-b.startMs):[]
 const raw=p.lips?atob(p.lips.data):''
 let lip=''
 if(q.lips)q.lips.edits=[]
 let score=new Map()
 for(const cut of cuts){
  const from=cut.from/fps,to=cut.to/fps,at=cut.at/fps,delta=at-from
  const ms=Math.round(from*1000),end=Math.round(to*1000),base=Math.round(at*1000)
  cutTakes(p,q,from,to,at)
  if(q.lips){
   const last=Math.round((cut.at+cut.to-cut.from)*rate/fps)
   for(let i=Math.round(at*rate);i<last;i++){
    const j=Math.round(i-delta*rate)*6
    lip+=raw.slice(j,j+6).padEnd(6,'\0')
   }
   for(const [a,b,v] of p.lips.edits)if(a<to&&b>from)
    q.lips.edits.push([Math.max(a,from)+delta,Math.min(to,b)+delta,v])
  }
  const positions=new Set([cut.from,...keys.filter(k=>k.at>cut.from&&k.at<cut.to).map(k=>k.at),cut.to-1])
  for(const frame of positions){
   const mode=frame===cut.to-1?'cut':keys.findLast(k=>k.at<=frame)?.mode??'ease'
   q.keys.push({...portrait(view(frame),p.actor),at:cut.at+frame-cut.from,mode})
  }
  const lines=boundaryCaptions(subtitles,ms,end)
  for(const [src,dest] of [[lines,q.subtitles],[overlays,q.overlays],[p.cameraHits,q.cameraHits]]){
   for(const c of src??[]){
    if(src===p.cameraHits&&Math.round(c.startMs*fps/1000)<cut.from)continue
    if(c.endMs<=ms||c.startMs>=end||c.type==='media')continue
    // An SRT boundary can round to either side of the selected video frame.
    // Snap the boundary cues, otherwise a few ms of the previous line flash
    // at the start of a cut, and the selected line may miss its first frame.
    const atBoundary=ms=>Math.round(ms*fps/1000)
    const caption=src===lines
    if(caption&&(atBoundary(c.endMs)<=cut.from||atBoundary(c.startMs)>=cut.to))continue
    const limit=Math.round((cut.at+cut.to-cut.from)*1000/fps)
    const startMs=caption&&atBoundary(c.startMs)<=cut.from?base:base+Math.max(0,c.startMs-ms)
    const endMs=caption&&atBoundary(c.endMs)>=cut.to?limit:Math.min(base+Math.min(end,c.endMs)-ms,limit)
    if(endMs<=startMs)continue
    const copy={...structuredClone(c),startMs,endMs}
    for(const m of copy.emphasis??[])if(m.delay!==undefined)m.delay=Math.max(0,Math.min(endMs-startMs-1,m.delay-Math.max(0,ms-c.startMs)))
    dest.push(copy)
   }
  }
  // Stickers spoken in this cut move between the headline and the presenter.
  for(const c of shown){
   if(c.startMs<ms-20||c.startMs>=end-500)continue
   const limit=Math.round((cut.at+cut.to-cut.from)*1000/fps),early=c.startMs-ms<400
   const startMs=early?base:base+c.startMs-ms
   let endMs=Math.min(limit,startMs+Math.max(1400,c.endMs-c.startMs))
   if(limit-endMs<1250)endMs=limit
   const last=q.overlays.findLast(o=>o.type==='media')
   if(last&&last.endMs>startMs)last.endMs=startMs
   q.overlays.push({...structuredClone(c),startMs,endMs,x:-4,y:-20.5,size:46,rotation:0,anchor:'screen',lane:3,...(!startMs?{enter:'none'}:{})})
  }
  // Effects always play from their attack and may ring over the next cut.
  for(const s of sounds??[]){
   if(s.track==='bgm'||s.start+s.duration<=from||s.start>=to-.1||from-s.start>.7)continue
   const start=at+Math.max(0,s.start-from)
   q.sounds.push({...s,start,duration:Math.min(s.duration,length/fps-start)})
  }
  // Music runs on through the cuts: only the voice is edited. It restarts when the master changes tracks.
  const music=(sounds??[]).filter(s=>s.track==='bgm'&&s.start<to&&s.start+s.duration>from).map(s=>{
   const going=score.get(s),shift=Math.max(0,s.start-from),end=at+Math.min(to,s.start+s.duration)-from
   if(going&&!shift&&at-going.start-going.duration<.001){going.duration=end-going.start;return [s,going]}
   const len=soundBuffer(p,s.asset,context()).duration
   const next={...s,start:at+shift,duration:end-at-shift,trim:(s.trim+Math.max(0,from-s.start))%len,fadeIn:cut.at?.25:Math.min(s.fadeIn,.08),fadeOut:.25}
   q.sounds.push(next)
   return [s,next]
  })
  score=new Map(music)
 }
 if(q.lips)q.lips.data=btoa(lip)
 for(const m of q.sounds)if(m.track==='bgm'&&m.start+m.duration>length/fps-.01)m.fadeOut=Math.min(.8,m.duration/2)
 if(style==='pop')directShort(q,subject)
 const audio=clip?await decode(audioFile(clip.buffer,cuts,length,fps)):null
 return {project:q,clip:audio}
}

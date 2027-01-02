import {validateMarks} from './emphasis.js'
import {plain,validFx} from './caption-fx.js'
// Keep cue times in milliseconds even when the timeline frame rate changes.
const timestamp=/^(\d{1,2}):([0-5]\d):([0-5]\d)[,.](\d{1,3})$/
function millis(value){
 const m=timestamp.exec(value)
 if(!m)throw Error('時刻の形式を確認してください')
 return ((+m[1]*60 + +m[2])*60 + +m[3])*1000 + Number(m[4].padEnd(3,'0'))
}
export function validateSubtitles(cues){
 if(cues===undefined)return
 if(!Array.isArray(cues)||cues.length>30000)throw Error('字幕データが不正です')
 for(const [i,c] of cues.entries()){
  if(!c||!Number.isSafeInteger(c.startMs)||!Number.isSafeInteger(c.endMs)||c.startMs<0||
   c.endMs<=c.startMs||c.startMs<cues[i-1]?.startMs||typeof c.text!=='string'||!c.text.trim()||c.text.length>8192)
   throw Error('字幕 '+(i+1)+' の時刻または本文を確認してください')
  if(c.fx!==undefined&&(!validFx(c.fx)||!['manual','ai'].includes(c.fx.source)))throw Error('字幕の演出設定が不正です')
  validateMarks(c)
 }
}
export async function readSrt(file){
 if(file.size>8*1024*1024)throw Error('SRT は8MB以内にしてください')
 const bytes=new Uint8Array(await file.arrayBuffer())
 const encoding=bytes[0]===255&&bytes[1]===254?'utf-16le':bytes[0]===254&&bytes[1]===255?'utf-16be':'utf-8'
 let source
 try{source=new TextDecoder(encoding,{fatal:true}).decode(bytes)}
 catch{source=new TextDecoder('shift_jis',{fatal:true}).decode(bytes)}
 const blocks=source.replace(/\r\n?/g,'\n').replace(/^(?:[ \t]*\n)+|\n[ \t\n]*$/g,'').split(/\n(?:[ \t]*\n)+/)
 const cues=blocks.map((block,i)=>{
  const lines=block.split('\n')
  if(/^\s*\d+\s*$/.test(lines[0]))lines.shift()
  const times=lines.shift()?.trim().match(/^(\S+)\s*-->\s*(\S+)(?:\s+.*)?$/)
  try{
   if(!times)throw Error()
   return {startMs:millis(times[1]),endMs:millis(times[2]),text:lines.join('\n')}
  }catch{throw Error('SRT '+(i+1)+' 件目の時刻を確認してください')}
 }).sort((a,b)=>a.startMs-b.startMs)
 validateSubtitles(cues)
 return cues
}

export function subtitlePage(cues=[],{startMs=0,endMs=Infinity,offset=0,limit=80}){
 if(endMs<=startMs)throw Error('終了時刻は開始時刻より後にしてください')
 const matches=cues.filter(c=>c.startMs<endMs&&c.endMs>startMs)
 const items=[]
 let chars=0
 for(const c of matches.slice(offset,offset+limit)){
  if(chars+c.text.length>16000)break
  const item={startMs:c.startMs,endMs:c.endMs,text:c.text}
  if(c.fx)item.fx=c.fx
  if(c.emphasis?.length)item.emphasis=c.emphasis.map(({from,to,color,size,font,source,motion,delay})=>({from,to,color,size,font,source,motion,delay,word:c.text.slice(from,to)}))
  items.push(item)
  chars+=c.text.length
 }
 const next=offset+items.length
 return {total:matches.length,offset,nextOffset:next<matches.length?next:null,cues:items}
}

export function subtitleOverlay(renderer){
 let track,ends=[]
 function show(cues,frame,fps,allowSample=true){
  if(track!==cues){
   track=cues;ends=[]
   let last=0
   for(const cue of cues??[])ends.push(last=Math.max(last,cue.endMs))
  }
  // Find the first potential overlap, including after a backwards seek.
  let lo=0,hi=ends.length
  while(lo<hi){
   const mid=(lo+hi)>>1
   if(ends[mid]*fps<=frame*1000)lo=mid+1
   else hi=mid
  }
  const lines=[],marks=[],timing=[]
  let offset=0,first=-1
  for(let i=lo;i<ends.length&&track[i].startMs*fps<=frame*1000;i++){
   const cue=track[i]
   if(cue.endMs*fps<=frame*1000)continue
   if(first<0)first=i
   for(const m of cue.emphasis??[])marks.push({...m,from:m.from+offset,to:m.to+offset})
   const fx=cue.fx??renderer.style().fx??plain
   if(fx.enter!=='none'||fx.exit!=='none'||cue.emphasis?.some(m=>m.motion&&m.motion!=='none')){
    timing.push({from:offset,to:offset+cue.text.length,fx,elapsed:frame*1000/fps-cue.startMs,length:cue.endMs-cue.startMs})
   }
   lines.push(cue.text);offset+=cue.text.length+1
  }
  renderer.show(lines.join('\n'),allowSample,marks,timing)
  return first
 }
 return {layout:renderer.layout,show}
}

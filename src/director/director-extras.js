import {catalog,makeClip,validateOverlays} from '../text/overlay-clips.js'
import {contentPatch,rowKeys} from '../text/broadcast-tools.js'
import {fields,validateBroadcast} from '../text/broadcast.js'
import {sounds} from './director-plan.js'

const ours=c=>c.source==='ai'&&c.director===true
const fmt=ms=>(ms/1000).toFixed(2)
const volumes={soft:32,standard:46,comic:55}
const duration={lensFlash:850,focus:660,shock:680,surprise:700,speed:650,confetti:1550,gloom:1250}
export function extras(p,a,plan,rows,spotTimes=new Map()){
 const patch={},events=[],counts={se:0,fx:0,board:0,skipped:0,removedSE:0,removedFX:0}
 const limit=Math.floor(p.length*1000/p.fps)
 const cue=n=>p.subtitles[n-1]
 const soundsById=new Map(sounds(a).map(s=>[String(s.id),s]))
 const se=(p.sounds??[]).filter(c=>c.track!=='se'||!ours(c))
 const overlays=(p.overlays??[]).filter(c=>c.type==='media'||!ours(c))
 function event(n,time,labels,skip=false){
  if(skip)counts.skipped++
  events.push({cue:n,time:fmt(time),labels,text:cue(n).text,color:skip?'#FFBC85':'#84E6D6'})
 }
 function fx(r,t){
  const type=r.fx
  if(!a.fx||type==='none')return
  const endMs=Math.min(limit,t+(duration[type]??1050))
  const lane=[1,2].find(i=>!overlays.some(c=>c.lane===i&&c.startMs<endMs&&c.endMs>t))
  if(!lane||endMs-t<120||overlays.length>=500){
   event(r.cue,t,'FX 見送り ・ '+(!lane?'両レーン使用中':'尺・件数の上限'),true);return
  }
  const c=makeClip({type,startMs:t,endMs,lane},'ai',p.actor)
  overlays.push({...c,director:true})
  counts.fx++
  event(r.cue,t,'FX '+lane+'　'+catalog[type][0]+'　〜'+fmt(endMs)+' 秒')
  return c
 }
 function sound(r,t,clip){
  if(!a.se||r.se==='none')return
  const s=soundsById.get(r.se)
  if(clip?.type==='lensFlash'&&s.id===-1)t=Math.max(0,t+Math.round(.30*(clip.endMs-t))-75)
  const ms=Math.min(s.durationMs,limit-t,5000)
  if(!(ms>=20)||se.some(c=>c.track==='se'&&Math.abs(c.start*1000-t)<180)){
   event(r.cue,t,'SE 見送り ・ '+(ms>=20?'既存の音に近接':'残り時間不足'),true);return
  }
  const volume=volumes[a.style]
  se.push({track:'se',asset:s.id,source:'ai',director:true,start:t/1000,trim:0,duration:ms/1000,
   loop:false,fadeIn:0,fadeOut:Math.min(ms/2000,ms<s.durationMs?.12:.015),volume})
  counts.se++
  event(r.cue,t,'SE　'+s.name+'　'+volume+'%')
 }
 for(const r of rows){
  const c=cue(r.cue),span=Math.max(0,Math.min(c.endMs,limit)-c.startMs)
  const time=r.beat==='spot'?spotTimes.get(r.cue):c.startMs+Math.round(r.beat==='middle'?span*.5:r.beat==='end'?Math.max(0,span-500):0)
  if(time==null){
   if((a.se&&r.se!=='none')||(a.fx&&r.fx!=='none'))event(r.cue,c.startMs,'同期先のスポットがないため見送り',true)
   continue
  }
  sound(r,time,fx(r,time))
 }
 if(counts.se){
  counts.removedSE=(p.sounds?.length??0)+counts.se-se.length
  patch.sounds=se
 }
 if(counts.fx){
  validateOverlays(overlays)
  counts.removedFX=(p.overlays?.length??0)+counts.fx-overlays.length
  patch.overlays=overlays
 }
 if(a.board){
  const b=plan.board
  const base=p.broadcast??{enabled:false,...Object.fromEntries(fields.map(([k,,v])=>[k,v]))}
  const manual=k=>!!p.broadcast&&!base.ai?.includes(k)
  const at=n=>cue(n).startMs
  const args={enabled:true}
  const proposed=[]
  const protect=(n,note)=>event(n,at(n),'テロップ ・ '+note,true)
  if(!base.title||!manual('title'))args.title=b.title
  else protect(b.startCue,'手動テーマを維持')
  if(!base.title||!manual('start'))args.start={startMs:at(b.startCue)}
  if(args.title||args.start)proposed.push([b.startCue,args.start?.startMs??base.start*1000,'テーマ　'+(args.title??base.title)])
  const hasRows=rowKeys.some(([k])=>base[k])
  const locked=hasRows&&rowKeys.some(([k,t])=>base[k]&&(manual(k)||manual(t)))
  if(locked)protect(b.startCue,'手動の小見出しと順序を維持')
  else if(b.headlines.length){
   args.headlines=b.headlines.map(h=>({text:h.text,startMs:at(h.cue)}))
   for(const h of b.headlines)proposed.push([h.cue,at(h.cue),'小見出し　'+h.text])
   if(!hasRows||!manual('out')){
    args.out={startMs:b.outCue?at(b.outCue):limit}
    if(b.outCue)proposed.push([b.outCue,at(b.outCue),'小見出し終了'])
   }
  }
  try{
   const next=contentPatch(p,base,args)
   validateBroadcast(next)
   if(proposed.length){
    patch.broadcast=next
    counts.board=proposed.length
    for(const item of proposed)event(...item)
   }
  }catch(err){protect(b.startCue,'反映見送り　'+err.message)}
 }
 return {patch,events,counts}
}

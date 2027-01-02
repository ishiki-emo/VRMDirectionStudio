import {availableSounds,checkSize,readSound,soundBuffer} from './timeline-audio.js'
import {presets} from './se-catalog.js'

export function soundEditor($,root,api){
 const p=api.project,rail=$('MixRail'),panel=$('MixPanel')
 const clips=()=>p().sounds??[],duration=()=>p().length/p().fps
 const name=c=>c.asset<0?presets[-c.asset-1].name:p().soundAssets[c.asset].name
 const ai=c=>c.track==='se'&&c.source==='ai'
 const manual=c=>{if(ai(c))c.source='manual'}
 const buffer=c=>soundBuffer(p(),c.asset,api.context())
 const label=c=>(ai(c)?'AI ':'')+c.track.toUpperCase()+' ・ '+name(c)
 const fields=['start','duration','trim','volume','fadeIn','fadeOut']
 const input=k=>$('Mix_'+k)
 const round=v=>Math.round(v*1000)/1000
 let current,drag,editing
 function tracks(){
  const on=!panel.hidden||!!clips().length
  root.toggleAttribute('data-sounds',on)
  $('MixRow').hidden=rail.hidden=!on
 }
 function show(on){
  if(on&&root.hasAttribute('data-fx'))$('FxDone').click()
  panel.hidden=!on
  root.toggleAttribute('data-mix',on)
  $('MixTab').classList.toggle('primary',on)
  $('MixTab').setAttribute('aria-pressed',String(on))
  tracks();sync();api.resize()
 }
 function sync(){
  const list=$('MixList')
  $('MixClear').hidden=!clips().some(ai)
  list.replaceChildren(...clips().map((c,i)=>new Option(round(c.start)+'s　'+label(c),i)))
  list.hidden=!clips().length
  list.selectedIndex=clips().indexOf(current)
  $('MixEdit').hidden=!current
  if(!current)return
  for(const k of fields)input(k).value=round(current[k])
  $('MixValue').value=current.volume+'%'
  $('MixLoop').checked=current.loop
  $('MixInfo').textContent=label(current)+'　/　素材 '+round(buffer(current).duration)+' 秒'
 }
 function select(c){current=c;editing=null;show(true)}
 function normalize(c){
  const len=buffer(c).duration
  c.trim=Math.max(0,Math.min(c.trim,len-.001))
  c.start=Math.max(0,Math.min(c.start,duration()-.001))
  c.duration=Math.min(Math.max(.001,c.duration),duration()-c.start,c.loop?Infinity:len-c.trim)
  c.volume=Math.max(0,Math.min(200,c.volume))
  for(const k of ['fadeIn','fadeOut'])c[k]=Math.max(0,Math.min(c.duration,c[k]))
 }
 function add(c,keepFX=false){
  normalize(c)
  ;(p().sounds??=[]).push(c)
  if(keepFX){tracks();sync();api.resize()}
  else select(c)
  api.message(label(c)+' を '+round(c.start)+' 秒に配置しました')
 }
 function insert(track,asset,start=api.frame()/p().fps,keepFX=false,preset=-1){
  if(start>=duration())return api.message('終端より前に移動してください')
  const assets=asset?[...(p().soundAssets??[]),asset]:[]
  checkSize(assets)
  api.remember()
  if(asset)p().soundAssets=assets
  const bgm=track==='bgm'
  const id=asset?assets.length-1:preset
  add({track,asset:id,start,duration:bgm?duration()-start:buffer({asset:id}).duration,
   volume:bgm?20:80,loop:bgm,trim:0,fadeIn:bgm?.35:0,fadeOut:bgm?1:.015},keepFX)
 }
 function importFile(file,track,start){
  if(file)api.run(async()=>insert(track,await readSound(file,api.context()),start))
 }
 for(const track of ['se','bgm']){
  const picker=$('MixFile'+track)
  $('MixAdd'+track).onclick=$('MixRow'+track).onclick=()=>picker.click()
  picker.onchange=()=>{importFile(picker.files[0],track);picker.value=''}
 }
 $('MixTab').onclick=()=>show(panel.hidden)
 $('MixDone').onclick=()=>show(false)
 $('MixPreset').replaceChildren(...availableSounds().map(s=>new Option(s.name,s.id)))
 $('MixStar').onclick=()=>insert('se',null,undefined,false,+$('MixPreset').value)
 $('MixClear').onclick=()=>apply({mode:'clearAI'})
 $('MixList').onchange=e=>select(clips()[e.target.selectedIndex])
 $('MixCopy').onclick=()=>{
  const start=api.frame()/p().fps
  if(start>=duration())return api.message('終端より前に移動してください')
  api.remember();add({...current,start,source:'manual'})
 }
 function prune(ids){
  for(const id of [...ids].sort((a,b)=>b-a)){
   if(id<0||clips().some(c=>c.asset===id))continue
   p().soundAssets=p().soundAssets.filter((_,i)=>i!==id)
   for(const c of clips())if(c.asset>id)c.asset--
  }
 }
 $('MixRemove').onclick=()=>{
  api.remember()
  const id=current.asset
  p().sounds.splice(clips().indexOf(current),1)
  prune([id])
  select(clips().at(-1))
 }
 $('MixPlay').onclick=()=>api.preview({startMs:current.start*1000,endMs:(current.start+current.duration)*1000})
 $('MixLoop').onchange=e=>{
  api.remember();manual(current);current.loop=e.target.checked
  normalize(current);sync();api.draw()
 }
 for(const k of fields){
  const el=input(k)
  function apply(){
   if(!Number.isFinite(el.valueAsNumber))return sync()
   if(editing!==el)api.remember()
   editing=el
   manual(current);current[k]=el.valueAsNumber
   normalize(current);sync();api.draw()
  }
  if(k==='volume')el.oninput=apply
  el.onchange=()=>{apply();editing=null}
 }
 function draw(x){
  rail.replaceChildren()
  const fps=p().fps
  clips().forEach((c,i)=>{
   const left=x(c.start*fps),right=x((c.start+c.duration)*fps)
   if(right<0||left>rail.clientWidth)return
   const b=document.createElement('button')
   b.dataset.index=i;b.dataset.track=c.track
   b.title=label(c)+' ・ '+round(c.start)+' 秒 ・ '+c.volume+'%'
   b.textContent=(ai(c)?'AI ・ ':'')+(c.loop?'↻ ':'')+name(c)
   b.setAttribute('aria-pressed',String(!panel.hidden&&current===c))
   b.style.left=left+'px';b.style.width=Math.max(10,right-left)+'px'
   for(const edge of ['left','right']){
    const h=document.createElement('b')
    h.dataset.edge=edge;h.style[edge]='0';b.append(h)
   }
   rail.append(b)
  })
 }
 rail.onpointerdown=e=>{
  const b=e.target.closest('button')
  if(!b||e.button!==0)return
  e.stopPropagation();e.preventDefault();api.pause()
  const c=clips()[+b.dataset.index]
  rail.setPointerCapture(e.pointerId)
  drag={x:e.clientX,original:{...c},edge:e.target.dataset.edge}
  select(c)
 }
 rail.onpointermove=e=>{
  if(!drag||!rail.hasPointerCapture(e.pointerId))return
  if(!drag.changed){
   if(Math.abs(e.clientX-drag.x)<2)return
   api.remember();manual(current);drag.changed=true
  }
  const c=drag.original,len=buffer(c).duration
  const delta=round((e.clientX-drag.x)*api.secondsPerPixel())
  if(drag.edge==='left'){
   const d=Math.min(c.duration-.001,Math.max(-c.start,c.loop?-Infinity:-c.trim,delta))
   current.start=c.start+d;current.duration=c.duration-d;current.trim=((c.trim+d)%len+len)%len
  }else if(drag.edge==='right')current.duration=c.duration+delta
  else current.start=Math.min(duration()-c.duration,c.start+delta)
  normalize(current);sync();api.draw()
 }
 rail.onlostpointercapture=()=>drag=null
 function catalog(){
  const se=clips().filter(c=>c.track==='se')
  const assets=availableSounds().map(({id,name,durationMs,use})=>({id,name,durationMs,use}))
  for(const id of new Set(se.map(c=>c.asset))){
   if(id>=0&&!clips().some(c=>c.track==='bgm'&&c.asset===id))
    assets.push({id,name:name({asset:id}),durationMs:Math.round(buffer({asset:id}).duration*1000)})
  }
  return {durationMs:Math.round(duration()*1000),assets,clips:se.map(c=>({
   asset:c.asset,startMs:Math.round(c.start*1000),durationMs:Math.round(c.duration*1000),
   volume:c.volume,trimMs:Math.round(c.trim*1000),loop:c.loop,source:ai(c)?'ai':'manual',
   fadeInMs:Math.round(c.fadeIn*1000),fadeOutMs:Math.round(c.fadeOut*1000)
  }))}
 }
 function apply({mode,clips:edits=[]}){
  const next=mode==='add'?[...clips()]:clips().filter(c=>!ai(c))
  const available=new Set(catalog().assets.map(a=>a.id))
  const cues=new Set(p().subtitles?.map(c=>c.startMs))
  for(const e of edits){
   if(!available.has(e.asset))throw Error('登録済みの SE を指定してください')
   if(e.cueStartMs!==undefined&&!cues.has(e.cueStartMs))throw Error('指定した字幕が見つかりません')
   const start=(e.startMs??(e.cueStartMs+(e.offsetMs??0)))/1000
   const trim=(e.trimMs??0)/1000,len=buffer(e).duration
   if(start<0||start>=duration()||trim>=len)throw Error('SE が配置可能な範囲を超えています')
   if(next.some(c=>c.track==='se'&&c.asset===e.asset&&Math.abs(c.start-start)<.001))
    throw Error('同じ位置に同じ SE があります')
   const c={track:'se',asset:e.asset,source:'ai',start,trim,loop:false,volume:e.volume??55,
    duration:Math.min((e.durationMs??5000)/1000,len-trim),fadeIn:(e.fadeInMs??0)/1000,fadeOut:(e.fadeOutMs??15)/1000}
   normalize(c);next.push(c)
  }
  const removed=clips().length+edits.length-next.length
  if(removed||edits.length){
   const previous=new Set(clips().filter(ai).map(c=>c.asset))
   api.remember()
   p().sounds=next
   prune(previous)
   if(!next.includes(current))current=next.find(ai)??next.at(-1)
   tracks();sync();api.resize()
   api.message('AI の SE を '+edits.length+' 件追加、'+removed+' 件削除しました。Ctrl+Z で戻せます')
  }
  return {added:edits.length,removed,totalAI:next.filter(ai).length}
 }
 return {
  catalog,apply,get busy(){return !!drag||!!editing},
  init(){current=clips()[0];editing=drag=null;tracks();sync()},
  draw, get open(){return !panel.hidden},show,
  flash(c){insert('se',null,Math.max(0,c.startMs/1000+.30*(c.endMs-c.startMs)/1000-.075),true)},
  drop(e,file,start){
   if(!file)return false
   if($('MixRow').contains(e.target)){
    importFile(file,e.clientY-$('MixRow').getBoundingClientRect().top<27?'se':'bgm')
    return true
   }
   if(!rail.contains(e.target))return false
   importFile(file,e.clientY-rail.getBoundingClientRect().top<27?'se':'bgm',start)
   return true
  }
 }
}

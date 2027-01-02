import {validName} from './font-catalog.js'
import {validMotion,motions,entrances,exits,plain} from './caption-fx.js'
const hex=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)
const scale=v=>Number.isInteger(v)&&v>=100&&v<=200
let graphemes
export function validateMarks(cue){
 if(cue.emphasis===undefined)return
 const invalid=()=>{throw Error('強調範囲・色・倍率・書体を確認してください')}
 if(!Array.isArray(cue.emphasis)||cue.emphasis.length>128)invalid()
 graphemes??=new Intl.Segmenter('ja',{granularity:'grapheme'})
 const segments=graphemes.segment(cue.text)
 const boundary=i=>i===cue.text.length||segments.containing(i)?.index===i
 let last=0
 for(const m of cue.emphasis){
  if(!m||!Number.isInteger(m.from)||!Number.isInteger(m.to)||m.from<last||m.to<=m.from||
   m.to>cue.text.length||!boundary(m.from)||!boundary(m.to)||!cue.text.slice(m.from,m.to).trim()||
   (m.font!==undefined&&!validName(m.font))||(m.color!==undefined&&!hex(m.color))||!scale(m.size)||!['manual','ai'].includes(m.source))invalid()
  if(m.motion!==undefined&&!validMotion(m.motion)||m.delay!==undefined&&(!Number.isSafeInteger(m.delay)||m.delay<0||m.delay>=cue.endMs-cue.startMs))throw Error('動きと字幕内の開始秒を確認してください')
  last=m.to
 }
}
function mark(cue,from,to,value){
 const keep=[]
 for(const m of cue.emphasis??[]){
  if(m.to<=from||m.from>=to){keep.push(m);continue}
  if(value?.source==='ai'&&m.source!=='ai')throw Error('手動の強調と重なっています')
  if(m.from<from&&cue.text.slice(m.from,from).trim())keep.push({...m,to:from})
  if(m.to>to&&cue.text.slice(to,m.to).trim())keep.push({...m,from:to})
 }
 if(value)keep.push({from,to,...value})
 const next={...cue,emphasis:keep.sort((a,b)=>a.from-b.from)}
 validateMarks(next)
 return next
}

// Copy only changed cues. The timeline undo stack shares immutable subtitle arrays.
export function applyAI(cues=[],edits){
 const next=cues.slice(),used=new Map()
 for(const {startMs,word,occurrence=1,color,size,font,motion,delay} of edits){
  const indices=[]
  for(const [i,c] of cues.entries())if(c.startMs===startMs&&c.text.includes(word))indices.push(i)
  if(indices.length!==1)throw Error(startMs+'ms の字幕と指定語を一意に特定できません')
  const i=indices[0],cue=next[i]
  let from=-word.length
  for(let n=0;n<occurrence;n++){
   from=cue.text.indexOf(word,from+word.length)
   if(from<0)throw Error(startMs+'ms の指定語の出現回数を確認してください')
  }
  const to=from+word.length,spans=used.get(i)??[]
  if(spans.some(s=>s.from<to&&s.to>from))throw Error('同じ字幕の強調範囲が重複しています')
  spans.push({from,to});used.set(i,spans)
  const previous=cue.emphasis?.find(m=>m.from<=from&&m.to>=to)
  if(!previous&&cue.emphasis?.some(m=>m.from<to&&m.to>from))throw Error('既存の強調をまたいでいます。語句ごとに指定してください')
  next[i]=mark(cue,from,to,{source:'ai',size:size??previous?.size??100,color:color??previous?.color,font:font??previous?.font,motion:motion??previous?.motion,delay:delay??previous?.delay})
 }
 return next
}

export function emphasisEditor($,project,remember,draw,seek,message,preview,style){
 const area=$('Words'),list=$('Marks'),size=$('WordSize'),color=$('WordColor'),use=$('UseColor')
 let index=-1,lastCue,track,group
 for(const [id,options] of Object.entries({Motion:motions,Enter:entrances,Exit:exits}))
  for(const [value,label] of Object.entries(options))$(id).add(new Option(label,value))
 const local=()=>$('FxScope').value==='cue'
 const common=()=>project().subtitleStyle?.fx??plain
 const fields={enter:$('Enter'),exit:$('Exit'),duration:$('Duration'),strength:$('Strength'),stagger:$('Stagger')}
 function syncFx(){
  const f=local()&&lastCue?.fx||common()
  $('FxInfo').textContent=lastCue?(index+1)+' 枚目 ・ '+(lastCue.fx?'個別設定':'共通設定')+' ・ '+lastCue.text.slice(0,16):'現在の字幕なし'
  $('FxPreview').disabled=!lastCue
  $('FxReset').textContent=local()?'共通に戻す':'共通の動きを解除'
  $('FxReset').disabled=local()&&!lastCue
  for(const [key,input] of Object.entries(fields)){
   input.disabled=local()&&!lastCue
   input.value=f[key]
   if(input.type==='range')input.nextElementSibling.value=f[key]+(key==='strength'?'%':'ms')
  }
 }
 function setFx(f,input){
  if(local()&&!lastCue)return
  if(!input||group!==input)remember()
  group=input
  if(local()){
   const next=track.slice()
   next[index]={...lastCue,fx:f?{...f,source:'manual'}:undefined}
   project().subtitles=track=next;lastCue=next[index]
  }else project().subtitleStyle={...style(),fx:f}
  syncFx();draw()
 }
 for(const [key,input] of Object.entries(fields)){
  input.oninput=()=>setFx({...((local()&&lastCue?.fx)||common()),[key]:input.type==='range'?+input.value:input.value},input)
  input.onchange=input.onblur=()=>group=null
 }
 $('FxScope').onchange=syncFx
 $('FxReset').onclick=()=>setFx(undefined)
 $('FxPreview').onclick=()=>{if(lastCue)preview(lastCue)}
 function select(m){
  $('Motion').value=m.motion??'none';$('Delay').value=(m.delay??0)/1000
  const fonts=$('WordFont')
  if(m.font&&!Array.from(fonts.options).some(o=>o.value===m.font))fonts.add(new Option(m.font,m.font))
  fonts.value=m.font??''
  use.checked=!!m.color;color.disabled=!use.checked
  if(m.color)color.value=m.color
  size.value=m.size;size.oninput()
  area.focus();area.setSelectionRange(m.from,m.to)
 }
 function sync(frame,first){
  if($('Style').hidden)return
  const {subtitles=[],fps}=project(),time=frame*1000
  if(track!==subtitles||!lastCue||lastCue.startMs*fps>time||lastCue.endMs*fps<=time)index=first
  const changed=track!==subtitles
  track=subtitles
  const cue=subtitles[index]
  $('WordPrev').disabled=!subtitles.length||index===0||(index<0&&subtitles[0].startMs*fps>=time)
  $('WordNext').disabled=!subtitles.length||index===subtitles.length-1||(index<0&&subtitles.at(-1).startMs*fps<=time)
  $('WordPrev').onclick=()=>jump(index>=0?index-1:subtitles.findLastIndex(c=>c.startMs*fps<time))
  $('WordNext').onclick=()=>jump(index>=0?index+1:subtitles.findIndex(c=>c.startMs*fps>time))
  function jump(i){
   const item=subtitles[i]
   if(!item)return
   const at=Math.ceil(item.startMs*fps/1000)
   if(at>project().length||at*1000>=item.endMs*fps)return message('この字幕は表示できるフレームがありません')
   if(seek(at)===false)return
   if(index!==i){index=i;lastCue=null;sync(at,i)}
  }
  if(changed||cue!==lastCue)render(cue)
  if(lastCommon!==common()){lastCommon=common();syncFx()}
 }
 let lastCommon
 function render(cue){
  lastCue=cue
  syncFx()
  $('Motion').value='none';$('Delay').value=0
  $('WordIndex').textContent=cue?(index+1)+' / '+track.length:track.length?'字幕の間':'SRT 未読込'
  $('WordFields').hidden=!cue
  area.value=cue?.text??''
  list.replaceChildren()
  for(const m of cue?.emphasis??[]){
   const b=document.createElement('button')
   b.textContent=cue.text.slice(m.from,m.to)+' ・ '+m.size+'%'+(m.font?' ・ '+m.font:'')
   if(m.motion&&m.motion!=='none')b.textContent+=' ・ '+motions[m.motion]
   b.title=b.textContent
   b.style.borderLeft='4px solid '+(m.color??project().subtitleStyle?.fill??'#ffffff')
   b.onclick=()=>select(m)
   list.append(b)
  }
 }
 function edit(clear,fontOnly=false,motionOnly=false){
  const from=area.selectionStart,to=area.selectionEnd
  if(!lastCue||!area.value.slice(from,to).trim())return message('上の字幕から強調したい文字を選択してください')
  const font=$('WordFont').value||undefined
  const old=lastCue.emphasis?.find(m=>m.from<=from&&m.to>=to)
  if((fontOnly||motionOnly)&&!old&&lastCue.emphasis?.some(m=>m.from<to&&m.to>from))return message('強調済みの語句は1つずつ選択してください')
  const motion=fontOnly?old?.motion:$('Motion').value
  const delay=fontOnly?old?.delay:motion==='none'?0:Math.round(1000*Number($('Delay').value))
  const keep=fontOnly||motionOnly
  const value=clear?null:{source:'manual',font:motionOnly?old?.font:font,motion,delay,size:keep?old?.size??100:+size.value,color:keep?old?.color:use.checked?color.value:undefined}
  if(value&&!value.font&&!value.color&&value.size===100&&(!motion||motion==='none'))return message('色・倍率・書体・動きのいずれかを指定するか、解除してください')
  try{
   const cues=track.slice(),i=index
   cues[i]=mark(lastCue,from,to,value)
   remember();project().subtitles=track=cues
   index=i;render(cues[i]);draw()
   message(clear?'選択範囲の強調を解除しました':'選択範囲を強調しました')
  }catch(e){message(e.message)}
 }
 size.oninput=()=>$('WordPct').value=size.value+'%'
 use.onchange=()=>color.disabled=!use.checked
 $('MotionOnly').onclick=()=>edit(false,false,true)
 $('WordApply').onclick=()=>edit(false)
 $('WordFontOnly').onclick=()=>edit(false,true)
 $('WordClear').onclick=()=>edit(true)
 return sync
}

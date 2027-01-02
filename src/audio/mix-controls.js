import {defaults,validateMixer,masterAudio,report} from './loudness.js'

export function mixControls($,api){
 const inputs={},result=$('MixResult')
 let editing
 const settings=()=>api.project().mixer??defaults
 function reset(){result.textContent='';editing=null}
 function sync(){
  const m=settings()
  for(const [k,[el,value]] of Object.entries(inputs)){
   el.value=m[k]
   value.value=m[k]<=-60?'消音':(m[k]>0?'+':'')+m[k].toFixed(1)
  }
  $('Normalize').checked=m.normalize
  $('Target').value=m.target;$('Ceiling').value=m.ceiling
 }
 function set(patch,source){
  const next={...settings(),...patch}
  validateMixer(next)
  if(!source||source!==editing)api.remember()
  editing=source
  api.project().mixer=next
  api.adjust(next)
  result.textContent=''
  sync()
 }
 for(const [k,label] of Object.entries({voice:'台詞',se:'SE',bgm:'BGM',master:'全体'})){
  const row=document.createElement('label'),title=document.createElement('span')
  const el=document.createElement('input'),value=document.createElement('output')
  row.className='pair bus';title.textContent=label
  Object.assign(el,{type:'range',min:-60,max:12,step:.5,id:'tlBus_'+k})
  inputs[k]=[el,value];row.append(title,el,value);$('Buses').append(row)
  el.oninput=()=>set({[k]:+el.value},el)
  el.onchange=el.onblur=()=>editing=null
 }
 $('BusReset').onclick=()=>set({voice:0,bgm:0,se:0,master:0})
 $('YouTube').onclick=()=>set({target:-14,ceiling:-1.5,normalize:true})
 $('Normalize').onchange=e=>set({normalize:e.target.checked})
 for(const [id,key] of [['Target','target'],['Ceiling','ceiling']]){
  $(id).onchange=e=>e.target.value&&e.target.validity.valid?set({[key]:+e.target.value}):sync()
 }
 $('Measure').onclick=()=>api.run(async()=>{
  const buffer=api.buffer()
  if(!buffer){result.textContent='音声を追加してください';api.message(result.textContent);return}
  const m=await masterAudio(buffer,api.project(),settings(),(pass,pct)=>{
   result.textContent=(pass?'補正を確認中 ':'測定中 ')+pct+'%'
  })
  result.textContent=report(m);api.message('測定完了 ・ IN〜OUT のミックス')
 })
 return {reset,init(){reset();sync()}}
}

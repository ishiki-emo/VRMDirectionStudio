const el=id=>document.getElementById(id)
const ranges=['azimuth','altitude','sunPower','penumbra','modelEV','gain','widthR','fill','sunWrap']
// Added later: works saved without it keep their look.
const complete=v=>{v.sunWrap??=0;return v}
function read(){
 const values=Object.fromEntries(ranges.map(id=>[id,Number(el(id).value)]))
 return {...values,tint:el('tint').value,rim:el('lightSwitch').getAttribute('aria-pressed')==='true'}
}
export function validateLighting(v){
 if(v===undefined)return
 if(v&&typeof v==='object')complete(v)
 if(!v||typeof v.rim!=='boolean'||typeof v.tint!=='string'||!/^#[0-9a-f]{6}$/i.test(v.tint)||
  ranges.some(id=>!Number.isFinite(v[id])||v[id]<Number(el(id).min)||v[id]>Number(el(id).max)))
  throw Error('照明の設定が不正です')
}

// Move the live controls so shader bindings, preset indicators and per-VRM
// material storage stay identical in the viewfinder and timeline.
export function timelineLight($,root,project,undo,fx){
 const panel=$('Lighting'),button=$('LightTab'),slots=[]
 let editing,restoring=false
 function show(on){
  if(on){
   if(root.hasAttribute('data-color'))$('ColorTab').click()
   if(root.hasAttribute('data-mix'))$('MixTab').click()
   if(root.hasAttribute('data-fx'))$('FxDone').click()
  }
  $('CameraPanel').hidden=on
  panel.hidden=!on
  button.classList.toggle('primary',on)
  button.setAttribute('aria-pressed',String(on))
 }
 button.onclick=()=>show(panel.hidden)
 $('LightDone').onclick=()=>show(false)
 new MutationObserver(()=>{
  if(!panel.hidden&&root.matches('[data-color],[data-mix],[data-fx]'))show(false)
 }).observe(root,{attributes:true,attributeFilter:['data-color','data-mix','data-fx']})
 function tab(material){
  $('LightSources').hidden=material
  $('LightMaterials').hidden=!material
  $('SunTab').classList.toggle('primary',!material)
  $('MatTab').classList.toggle('primary',material)
  panel.scrollTop=0
 }
 $('SunTab').onclick=()=>tab(false)
 $('MatTab').onclick=()=>tab(true)
 function mount(node,where){
  const marker=document.createComment('撮影用コントロール')
  slots.push({node,marker,hidden:node.hidden})
  node.before(marker);node.hidden=false;$(where).append(node)
 }
 function open(inherit){
  const p=project()
  if(inherit)p.lighting=read()
  mount(el('sunControls'),'SunHome')
  $('MatTab').hidden=$('RimHome').hidden=!p.actor
  if(p.actor){
   mount(el('modelEV').closest('label'),'RimHome')
   mount(el('lightingControls'),'RimHome')
   mount(el('materialControls'),'LightMaterials')
  }
  tab(false)
 }
 function close(){
  show(false)
  for(const {node,marker,hidden} of slots.splice(0)){
   node.hidden=hidden;marker.replaceWith(node)
  }
  editing=null
 }
 function sync(){
  const v=complete(project().lighting??=read())
  editing=null
  const now=read()
  if(Object.keys(now).every(id=>now[id]===v[id]))return
  restoring=true
  try{
   for(const id of [...ranges,'tint'])el(id).value=v[id]
   el('azimuth').dispatchEvent(new Event('change'))
   for(const id of ['gain','modelEV'])el(id).dispatchEvent(new Event('input'))
   if(read().rim!==v.rim)el('lightSwitch').click()
   fx.refreshGI()
  }finally{restoring=false}
 }
 const sources=$('LightSources')
 function record(e){
  if(restoring)return
  const v=read(),p=project()
  if(Object.keys(v).some(k=>p.lighting[k]!==v[k])){
   if(editing!==e.target)undo()
   p.lighting=v
   if(e.type==='input')editing=e.target
  }
  if(e.type!=='input'){
   editing=null
   if($('SunHome').contains(e.target))fx.refreshGI()
  }
 }
 sources.addEventListener('input',record)
 sources.addEventListener('change',record)
 sources.addEventListener('click',e=>{if(e.target.closest('button'))record(e)})
 function set(args){
  const next={...project().lighting??read(),...args}
  validateLighting(next)
  undo()
  project().lighting=next
  sync()
  project().lighting=read()
 }
 return {open,close,sync,set,values:()=>({...project().lighting??read()})}
}

import * as T from 'three'
import {detailPen} from './ink-detail.js'
import {mouthRegion} from '../avatar/mouth-region.js'
import {partNames as groups,partOf as groupOf} from './material-part.js'

// The shell shares the source mesh's skin, morph weights and UVs. Pressure
// follows the undeformed surface, never the frame number or screen pixels.
const vertex=`
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform float width,pressure,tooth,part,mouth;
attribute float inkMouth;
#ifdef INK_WIDTH_MASK
uniform sampler2D widthMask;
uniform mat3 widthMaskUv;
uniform float mask;
#endif
varying vec2 coord;
varying float wash;
void main(){
 #include <beginnormal_vertex>
 #include <morphnormal_vertex>
 #include <skinbase_vertex>
 #include <skinnormal_vertex>
 #include <begin_vertex>
 #include <morphtarget_vertex>
 #include <skinning_vertex>
 #include <project_vertex>
 coord=uv;
 vec3 n=normalize(normalMatrix*objectNormal);
 vec2 axis=n.xy-n.z*mvPosition.xy/min(-.001,mvPosition.z);
 vec2 dir=axis*inversesqrt(.045+dot(axis,axis));
 // Slow nib changes and a much finer tooth in rest space.
 vec3 p=position*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
 float stroke=sin(dot(p,vec3(43.,62.,-29.))+1.4*sin(dot(p,vec3(21.,-33.,17.))));
 float fine=sin(dot(p,vec3(-234.,357.,115.)))*sin(dot(p,vec3(420.,151.,-231.)));
 float shade=dot(dir,vec2(.36,-.72));
 float weight=clamp(1.+pressure*(.58*shade+.39*stroke)+tooth*.43*fine,.32,1.85);
 wash=.5+.36*shade+.12*stroke;
 // Reference pixels at 1080p. Soften the size change with camera distance.
 float scale=clamp(pow(projectionMatrix[1][1]/max(.01,gl_Position.w)*.42,.38),.48,1.75);
 float radius=width*part*weight*scale*mix(1.,mouth,inkMouth);
 #ifdef INK_WIDTH_MASK
 radius*=mix(1.,textureLod(widthMask,(widthMaskUv*vec3(uv,1.)).xy,0.).g,mask);
 #endif
 gl_Position.xy+=dir*vec2(projectionMatrix[0][0]/projectionMatrix[1][1],1.)*radius*(2./1080.)*gl_Position.w;
}`
const fragment=`
uniform vec3 pigment;
uniform float tint,cutoff,pressure;
uniform sampler2D paint;
varying vec2 coord;
varying float wash;
void main(){
 vec4 base=vec4(1.);
 #ifdef INK_MAP
 base=texture2D(paint,coord);
 if(base.a<cutoff)discard;
 #endif
 vec3 ink=pigment+sqrt(max(base.rgb,vec3(0.)))*tint*.073;
 gl_FragColor=vec4(ink*(1.+pressure*(.5-wash)*.95),1.);
 #include <colorspace_fragment>
}`
const presets={
 pen:{width:2.75,pressure:.89,tooth:.57,tint:.34,pigment:'#301d30'},
 anime:{width:2.1,pressure:.24,tooth:0,tint:.25,pigment:'#21182b'},
 soft:{width:2.35,pressure:.68,tooth:.26,tint:.68,pigment:'#553339'}
}
const defaults={...presets.pen,hair:.86,skin:.79,cloth:1.12,detail:.42,locks:1.25,folds:1.04,mouth:1,mask:1}
function region(m){
 const part=groupOf(m)
 return part==='face'||part==='body'?'skin':part
}
const isPen=v=>Object.hasOwn(presets,v.style)
export function inkEditor(changed,flush){
 const id=n=>document.getElementById(n)
 const style=id('inkStyle'),compare=id('inkCompare'),target=id('inkTarget')
 const inputs={},originals=new Map(),shells=[],pens=new Map(),detach=[]
 const indices=new Map(),overrides=new Map(),names=new Map(),nibs=new WeakMap()
 const labels={width:'線幅',pressure:'筆圧',tooth:'揺らぎ',tint:'色なじみ',pigment:'インク',hair:'髪',skin:'顔・肌',cloth:'衣装ほか',detail:'小物',locks:'髪束の線',folds:'シワの線',mouth:'口周りの線',mask:'線マスク'}
 const modes=new Map(Array.from(style.options,o=>[o.value,o.text]))
 const inherit=new Option('上位に従う','inherit')
 style.add(inherit,0)
 let state,scene,lips,items=[],comparing=false
 // A converted shader has no width mask of its own.
 const widthMask=m=>(items.find(item=>item.m===m)?.original??m).outlineWidthMultiplyTexture
 const hasLips=m=>!!lips&&[...lips.meshes].some(o=>[o.material].flat().includes(m))
 const materialKey=i=>'m'+i
 const selected=()=>target.value
 const group=key=>!key?undefined:groups[key]?key:indices.get(items[Number(key.slice(1))]?.m)?.group
 function effective(key,part){
  return overrides.get(key)??overrides.get(part)??state
 }
 function setting(m){
  if(!m)return state
  const entry=indices.get(m)
  const part=region(m)
  const v=effective(entry?.key,entry?.group)
  // Face details, eyes and transparent surfaces stay excluded unless explicitly selected.
  if(!part&&v===state&&isPen(v))return null
  return v
 }
 function save(){
  sync();changed();flush()
 }
 for(const [key,label] of Object.entries(labels)){
  const row=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output')
  input.id='ink-'+key;inputs[key]=input
  if(key==='pigment')input.type='color'
  else{
   input.type='range';input.min=key==='width'?'.25':'0';input.max=key==='width'?4:['pressure','tooth','tint','mouth','mask'].includes(key)?1:2;input.step='.01'
  }
  row.append(label,input,out);id('inkSliders').append(row)
  input.oninput=()=>{
   const v=overrides.get(selected())??state
   v[key]=key==='pigment'?input.value:+input.value
   sync();changed()
  }
  input.onchange=flush
 }
 function pen(m){
  if(!m||m.isOutline)return null
  if(pens.has(m))return pens.get(m)
  const part=region(m)
  if(!part&&!overrides.has(indices.get(m)?.key))return null
  // Keep the same uniform objects across rebuilds: an unchanged program is not relinked.
  let u=nibs.get(m)
  if(!u){
   u={pigment:{value:new T.Color()},part:{value:1}}
   for(const key of ['width','pressure','tooth','tint','locks','folds','mouth','mask'])u[key]={value:0}
   nibs.set(m,u)
  }
  if(part==='hair'||part==='cloth'){
   const remove=detailPen(m,part,u)
   if(remove)detach.push(remove)
  }
  const widths=widthMask(m)
  if(widths){widths.updateMatrix();u.widthMask={value:widths};u.widthMaskUv={value:widths.matrix}}
  const material=new T.ShaderMaterial({name:'Studio ink',side:T.BackSide,
   polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2,
   defines:{...(m.map&&{INK_MAP:1}),...(widths&&{INK_WIDTH_MASK:1})},vertexShader:vertex,fragmentShader:fragment,
   uniforms:{...u,paint:{value:m.map},cutoff:{value:m.alphaTest||0}}})
  pens.set(m,material)
  return material
 }
 function build(){
  const sources=[]
  scene.traverse(o=>{if(o.isMesh&&!o.userData.lensFX&&o.geometry.attributes.normal)sources.push(o)})
  for(const o of sources){
   const materials=Array.isArray(o.material)?o.material.map(pen):pen(o.material)
   if(!materials||Array.isArray(materials)&&!materials.some(Boolean))continue
   const shell=o.isSkinnedMesh?new T.SkinnedMesh(o.geometry,materials):new T.Mesh(o.geometry,materials)
   if(o.isSkinnedMesh){
    shell.bindMode=o.bindMode
    shell.bind(o.skeleton,o.bindMatrix)
   }
   shell.morphTargetInfluences=o.morphTargetInfluences
   shell.frustumCulled=false;shell.raycast=()=>{};shell.renderOrder=o.renderOrder+1
   o.add(shell);shells.push(shell)
  }
 }
 function clear(){
  for(const remove of detach.splice(0))remove()
  for(const shell of shells)shell.removeFromParent()
  shells.length=0
  for(const m of pens.values())m.dispose()
  pens.clear()
 }
 function index(){
  indices.clear()
  items.forEach(({m,original},i)=>{
   if(!original.isOutline)indices.set(m,{key:materialKey(i),group:groupOf(original)})
  })
 }
 function bind(list){
  items=list;index();names.clear();target.replaceChildren()
  const add=(parent,key,label)=>{
   names.set(key,label)
   parent.append(new Option(label,key))
  }
  add(target,'','全体 ・ 基本設定')
  for(const [key,name] of [...Object.entries(groups),['other','目・透過素材など']]){
   const members=[...indices.values()].filter(v=>(v.group??'other')===key)
   if(!members.length)continue
   const section=document.createElement('optgroup');section.label=name
   if(key!=='other')add(section,key,name+' ・ まとめて')
   for(const v of members)add(section,v.key,id('matSelect').options[Number(v.key.slice(1))].text)
   target.append(section)
  }
  target.value=''
 }
 function sync(){
  const key=selected(),part=group(key),v=effective(key,part)
  const inherited=!!key&&!overrides.has(key)
  inherit.hidden=inherit.disabled=!key
  style.value=inherited?'inherit':v.style
  id('inkReset').textContent=key?'継承に戻す':'初期値'
  id('inkReset').disabled=inherited
  id('inkClear').hidden=!overrides.size
  for(const o of target.options){
   const name=(overrides.has(o.value)?'● ':'')+names.get(o.value)
   if(o.text!==name)o.text=name
  }
  const excluded=key&&!part&&inherited&&isPen(v)
  id('inkInfo').textContent=!key?'個別指定 '+overrides.size+' 件 ・ ● は設定済み':
   excluded?'通常は線の対象外です。スタイルを選ぶと追加できます。':
   inherited?(v===state?'全体':groups[part])+'から継承中 ・ '+modes.get(v.style):
   '個別指定 ・ 全体の部位倍率は適用されません'
  id('inkSliders').hidden=inherited||!isPen(v)
  compare.disabled=state.style==='original'&&!overrides.size
  const surface=key?items[Number(key.slice(1))]?.m:null
  const members=surface?[surface]:items.flatMap(({m})=>!key||indices.get(m)?.group===key?[m]:[])
  const absent={mouth:!members.some(hasLips),mask:!members.some(widthMask)}
  for(const [k,input] of Object.entries(inputs)){
   input.parentElement.hidden=!!absent[k]||!!key&&(['hair','skin','cloth','detail'].includes(k)||k==='locks'&&part!=='hair'||k==='folds'&&part!=='cloth')
   input.value=v[k]
   input.nextSibling.textContent=k==='pigment'?v[k]:(+input.value).toFixed(2)
  }
  for(const [m,{visible,mesh}] of originals){
   const base=[mesh.material].flat().find(src=>src&&!src.isOutline)
   m.visible=visible&&(comparing||setting(base)?.style==='original')
  }
  const active=isPen(state)||[...overrides.values()].some(isPen)
  if(active&&scene&&!shells.length)build()
  for(const s of shells)s.visible=active&&!comparing
  for(const [src,m] of pens){
   const a=setting(src),u=m.uniforms,on=!comparing&&a&&isPen(a)
   u.part.value=on?(a===state?a[region(src)]:1):0
   u.locks.value=on?a.locks:0;u.folds.value=on?a.folds:0
   m.visible=u.part.value>0
   if(!on)continue
   u.pigment.value.set(a.pigment)
   for(const name of ['width','pressure','tooth','tint','mouth','mask'])u[name].value=a[name]
  }
 }
 function comparison(on){
  comparing=on
  compare.setAttribute('aria-pressed',String(on))
  sync()
 }
 compare.onpointerdown=e=>{
  if(e.button!==0||compare.disabled)return
  compare.setPointerCapture(e.pointerId);comparison(true)
 }
 compare.onlostpointercapture=compare.onblur=()=>{if(comparing)comparison(false)}
 window.addEventListener('blur',()=>{if(comparing)comparison(false)})
 target.onchange=sync
 id('matInk').onclick=()=>{
  target.value=materialKey(id('matSelect').selectedIndex)
  if(!target.value)return
  if(document.body.hasAttribute('data-edit')){
   id('tlLightDone').click()
   id('mcCameraTab').click()
   id('tlInk').open=true
  }else id('showInk').click()
  sync()
  target.scrollIntoView({block:'start'})
 }
 style.onchange=()=>{
  const key=selected(),mode=style.value
  if(!key){state.style=mode;Object.assign(state,presets[mode])}
  else if(mode==='inherit')overrides.delete(key)
  else{
   overrides.set(key,{...defaults,...presets[mode],style:mode})
   if(!group(key)&&isPen(overrides.get(key)))clear()
  }
  save();style.blur()
 }
 id('inkReset').onclick=()=>{
  if(selected())overrides.delete(selected())
  else state={...defaults,style:state.style,...presets[state.style]}
  save()
 }
 id('inkClear').onclick=()=>{
  if(!confirm('全素材と部位の個別指定を解除し、線画を全体設定に戻しますか？'))return
  overrides.clear();target.value='';save()
 }
 function parse(saved){
  const value={...defaults,style:'original'}
  if(saved&&modes.has(saved.style)){
   value.style=saved.style
   // Looks saved before masks were supported keep their lines.
   value.mask=0
   for(const [k,input] of Object.entries(inputs)){
    const v=saved[k]
    if(k==='pigment'?typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v):Number.isFinite(v)&&v>=+input.min&&v<=+input.max)value[k]=v
   }
  }
  return value
 }
 return {
  bind,
  clear,
  regroup(){
   const key=target.value
   bind(items)
   if(names.has(key))target.value=key
   sync()
  },
  load(v){
   clear();originals.clear();scene=v?.scene;lips=mouthRegion(v);items=[];indices.clear()
   scene?.traverse(o=>{if(o.isMesh)for(const m of [o.material].flat())if(m?.isOutline)originals.set(m,{visible:m.visible,mesh:o})})
  },
  restore(saved){
   clear();index();comparing=false;overrides.clear()
   state=parse(saved)
   for(const [key,v] of Object.entries(saved?.overrides??{})){
    if(key&&names.has(key)&&modes.has(v?.style))overrides.set(key,parse(v))
   }
   target.value='';sync()
  },
  snapshot(){
   if(state.style==='original'&&!overrides.size)return []
   return [['ink',{...state,overrides:Object.fromEntries([...overrides].map(([k,v])=>[k,{...v}]))}]]
  },
  update(){
   for(const [src,m] of pens){
    m.visible=src.visible&&src.opacity>.01&&m.uniforms.part.value>0
    m.uniforms.cutoff.value=src.alphaTest||0
   }
  },
  rebuild(){clear();index();sync()}
 }
}

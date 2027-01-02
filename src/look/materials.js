import {inkEditor} from './ink.js'
import {hairEditor} from './hair-glint.js'
import {eyeEditor} from './eye-glint.js'
import {eyeDepth} from '../avatar/eye-depth.js'
import {lensFlash} from './lens-flash.js'
import * as T from 'three'
import {convert,shaderName} from './material-shaders.js'
import {neckTone} from './neck-tone.js'
import {setupEyeline} from '../avatar/eyeline.js'
import {fields} from './material-fields.js'
import {namedPart,partNames,tagPart} from './material-part.js'

// A full rim breaks into bright dots in the narrow gaps between locks.
const rimShare=part=>part==='hair'?.2:1
const id=n=>document.getElementById(n)
const copy=v=>v?.isColor?v.clone():v
function write(m,k,v){
 if(m[k]?.isColor)m[k].copy(v);else m[k]=v
 if(m.isMToonMaterial)m.uniformsNeedUpdate=true
}
function controls(m){
 return fields.filter(([k,,lo])=>{
  if(k.startsWith('outline')&&!m.isOutline)return false
  if(m.isOutline&&!k.startsWith('outline'))return false
  if(k==='matcapFactor'&&!m.matcapTexture)return false
  if(k.startsWith('uvAnimation')&&!m.map)return false
  return lo===undefined?m[k]?.isColor:Number.isFinite(m[k])
 })
}
export function materials(attach){
 const pick=id('matSelect'),box=id('matParams'),shader=id('matShader'),part=id('matPart')
 const status=s=>id('matSaved').textContent=s
 let list=[],edits=new Map(),memory,timer,revision=0
 // Field-level history of AI edits. Panel changes to other fields survive an undo.
 const history=[]
 function forget(){history.length=0;id('undoAiMat').hidden=true}
 const converted=new Set()
 const ink=inkEditor(changed,flush)
 const hair=hairEditor(changed,flush)
 const eyes=eyeEditor(changed,flush)
 const lenses=eyeEditor(changed,flush,true)
 const flash=lensFlash()
 const depth=eyeDepth()
 function assign(item,m){
  for(const {obj,index} of item.slots){
   if(index===null)obj.material=m
   else obj.material[index]=m
  }
  if(item.m!==item.original)item.m.dispose()
  item.m=m;item.params=controls(m);item.transparent=m.transparent
 }
 function reset(item){
  item.variants.clear()
  if(item.m!==item.original)assign(item,item.original)
  converted.delete(item)
  item.shader='original'
  for(const [k,v] of Object.entries(item.start))write(item.m,k,v)
  if(item.m.transparent!==item.initialTransparent){item.m.transparent=item.initialTransparent;item.m.needsUpdate=true}
  item.transparent=item.initialTransparent
  edits.delete(item)
 }
 // Callers clear the ink first, because its shader hooks wrap these.
 function setPart(item,name){
  if(item.part===name)return
  item.part=name
  for(const m of new Set([item.original,item.m]))markPart(m,item)
  item.hair=hair.register(item.original)
  if(item.hair)hair.attach(item.m)
  if('studioRim' in item.start)item.start.studioRim=rimShare(name)
  edits.get(item)?.delete('studioRim')
  for(const [type,values] of item.variants)item.variants.set(type,values.filter(([k])=>k!=='studioRim'))
 }
 function markPart(m,item){
  tagPart(m,item.part)
  if('studioRim' in m)m.studioRim=rimShare(item.part)
 }
 function setParts(saved){
  ink.clear()
  list.forEach((item,i)=>setPart(item,Object.hasOwn(partNames,saved?.[i])&&!item.original.isOutline?saved[i]:''))
  ink.bind(list)
 }
 const serialize=values=>Array.from(values??[],([k,v])=>[k,v?.isColor?v.toArray():v])
 function applyValues(item,values){
   for(const field of values){
    if(!Array.isArray(field))continue
    const [k,value]=field
    if(!item.params.some(([key])=>key===k))continue
    if(item.m[k]?.isColor){
     if(Array.isArray(value)&&value.length===3&&value.every(Number.isFinite))set(item,k,new T.Color().fromArray(value))
    }else if(Number.isFinite(value))set(item,k,value)
   }
 }
 function switchShader(item,type){
  if(!item||item.original.isOutline||item.shader===type)return
  const variants=new Map(item.variants)
  if(edits.has(item))variants.set(item.shader,serialize(edits.get(item)))
  reset(item)
  if(type!=='original'){
   const next=convert(item.original,type,attach)
   if(next===item.original)return
   if(item.part)markPart(next,item)
   if(item.original.userData.suitNeck)neckTone(next)
   if(item.original.userData.maskLidTint)setupEyeline(next)
   if(item.hair)hair.attach(next)
   if(item.eye)depth.attach(next)
   if(item.iris)eyes.attach(next)
   if(item.lens)lenses.attach(next)
   assign(item,next)
   item.shader=type;converted.add(item)
  }
  item.variants=variants
  if(variants.has(type)){
   applyValues(item,variants.get(type))
   variants.delete(type)
  }
 }
 function snapshot(){
  const changes=[...ink.snapshot(),...hair.snapshot(),...eyes.snapshot(),...lenses.snapshot()]
  const chosen=list.flatMap((item,i)=>item.part?[[i,item.part]]:[])
  if(chosen.length)changes.push(['parts',Object.fromEntries(chosen)])
  list.forEach((item,i)=>{
   const values=edits.get(item)
   if(!values&&!converted.has(item)&&!item.variants.size)return
   changes.push([i,serialize(values),item.shader,Object.fromEntries(item.variants)])
  })
  return changes
 }
 function flush(){
  if(!timer)return
  clearTimeout(timer);timer=null
  const serial=revision,store=memory
  store.changes=snapshot()
  store.save(store.changes).then(()=>{
   if(serial===revision)status(store.where+'に自動保存しました')
  },()=>{if(serial===revision)status('保存に失敗しました。現在の画面にのみ反映しています')})
 }
 function changed(){
  if(!memory){status('保存領域を利用できないため、表示中のみ有効です');return}
  revision++;status('保存中…')
  clearTimeout(timer);timer=setTimeout(flush,220)
 }
 window.addEventListener('pagehide',flush)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()})
 function set(item,k,v){
  if(!edits.has(item))edits.set(item,new Map())
  edits.get(item).set(k,v)
  const m=item.m
  if(k==='opacity'&&m.transparent!==(item.transparent||v<1)){m.transparent=item.transparent||v<1;m.needsUpdate=true}
  write(m,k,v)
 }
 const same=(a,b)=>a?.isColor?!!b?.isColor&&a.equals(b):a===b
 const shown=v=>v?.isColor?'#'+v.getHexString():v
 const label=item=>item.name+(item.original.isOutline?' / 輪郭':'')
 function describe(){
  if(!list.length)throw Error('アバターを読み込んでから素材を調整してください')
  return {savedPerAvatar:true,undoSteps:history.length,materials:list.map((item,i)=>({
   material:i,name:label(item),shader:item.shader==='original'?'original ('+shaderName(item.m)+')':item.shader,part:item.part||namedPart(item.original)||null,
   fields:Object.fromEntries(item.params.map(([k,text,lo,hi])=>[k,{value:shown(item.m[k]),label:text,...lo===undefined?{}:{min:Math.min(lo,item.m[k]),max:Math.max(hi,item.m[k])},edited:!!edits.get(item)?.has(k)}]))
  }))}
 }
 function editAI(requests){
  const steps=[]
  for(const {material,name,values} of requests){
   const item=list[material]
   if(!item||label(item)!==name)throw Error('素材の番号と名前が一致しません。一覧を取り直してください: '+name)
   for(const [k,v] of Object.entries(values)){
    const field=item.params.find(([key])=>key===k)
    if(!field)throw Error(name+' には '+k+' がありません')
    const [,text,lo,hi]=field,now=item.m[k]
    if(lo!==undefined&&(v<Math.min(lo,now)||v>Math.max(hi,now)))throw Error(name+' の'+text+'は '+lo+'〜'+hi+' で指定してください')
    steps.push({item,k,before:copy(now),edited:!!edits.get(item)?.has(k),after:lo===undefined?new T.Color(v):v})
   }
  }
  for(const s of steps)set(s.item,s.k,s.after)
  history.push(steps);if(history.length>30)history.shift()
  id('undoAiMat').hidden=false
  show();changed();flush()
 }
 function undoAI(){
  const steps=history.pop()
  if(!steps)throw Error('戻せる AI の素材変更はありません')
  let kept=0
  for(const {item,k,before,edited,after} of steps.toReversed()){
   // A value changed by hand since then belongs to the user.
   if(!same(item.m[k],after)){kept++;continue}
   set(item,k,before)
   if(!edited){
    edits.get(item).delete(k)
    if(!edits.get(item).size)edits.delete(item)
   }
  }
  id('undoAiMat').hidden=!history.length
  show();changed();flush()
  return kept
 }
 id('undoAiMat').onclick=undoAI
 function show(){
  const item=list[pick.selectedIndex];box.replaceChildren()
  if(!item)return
  const {m}=item
  id('matType').textContent=item.shader==='glass'?'眼鏡レンズ':shaderName(m)
  id('shaderRow').hidden=!!item.original.isOutline
  id('matInk').hidden=id('partRow').hidden=!!item.original.isOutline
  const guess=partNames[namedPart(item.original)]
  part.options[0].textContent='自動 ・ '+(guess??'線の対象外')
  part.value=item.part
  shader.options[0].textContent='元の設定 ・ '+shaderName(item.original)
  shader.value=item.shader
  for(const [k,label,lo,hi,step=.01] of item.params){
    const row=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output')
    row.append(label,input,out);box.append(row)
    input.id='edit-'+k;input.ariaLabel=label
    const color=m[k]?.isColor
    if(color){input.type='color';input.value='#'+m[k].getHexString()}
    else{input.type='range';input.min=Math.min(lo,m[k]);input.max=Math.max(hi,m[k]);input.step=step;input.value=m[k]}
    const display=()=>out.textContent=step===1?(+input.value?'ON':'OFF'):color?input.value.toUpperCase():(+input.value).toFixed(step<.01?4:2)
    input.oninput=()=>{set(item,k,color?new T.Color(input.value):+input.value);display();changed()}
    input.onchange=flush
    display()
  }
 }
 pick.onchange=show
 shader.onchange=()=>{
  const item=list[pick.selectedIndex]
  forget();switchShader(item,shader.value);ink.rebuild();show();changed();flush()
 }
 part.onchange=()=>{
  const item=list[pick.selectedIndex]
  if(!item)return
  forget();ink.clear();setPart(item,part.value);ink.regroup();show();changed();flush()
 }
 id('resetMat').onclick=()=>{forget();const item=list[pick.selectedIndex];ink.clear();if(item){setPart(item,'');reset(item)}ink.regroup();show();changed();flush()}
 id('resetAllMat').onclick=()=>{forget();setParts();list.forEach(reset);ink.restore();hair.restore();eyes.restore();lenses.restore();show();changed();flush()}
 function restore(changes){
  forget()
  const savedInk=changes.find(e=>e?.[0]==='ink')?.[1]
  setParts(changes.find(e=>e?.[0]==='parts')?.[1])
  list.forEach(reset)
  for(const entry of changes){
   if(!Array.isArray(entry))continue
   const [i,values,type='original',variants]=entry,item=list[i]
   if(!Number.isInteger(i)||!item||!Array.isArray(values))continue
   switchShader(item,type)
   applyValues(item,values)
   for(const option of shader.options){
    const other=variants?.[option.value]
    if(option.value!==item.shader&&Array.isArray(other))item.variants.set(option.value,other)
   }
  }
  hair.restore(changes.find(e=>e?.[0]==='halo')?.[1])
  eyes.restore(changes.find(e=>e?.[0]==='eyes')?.[1])
  lenses.restore(changes.find(e=>e?.[0]==='sweep')?.[1])
  ink.restore(savedInk);show()
 }
 return {
  load(v,store,top){
   flash.clear();forget()
   flush();revision++;ink.load(v)
   hair.load(v,top)
   eyes.load(v)
   lenses.load(v)
   depth.load(v)
   for(const item of converted)assign(item,item.original)
   converted.clear();list=[];edits.clear();pick.replaceChildren();box.replaceChildren()
   memory=store
   if(!v)return
   const seen=new Map()
   v.scene.traverse(obj=>{
    if(!obj.isMesh)return
    const array=Array.isArray(obj.material)
    for(const [index,m] of (array?obj.material:[obj.material]).entries()){
     if(!m)continue
     const slot={obj,index:array?index:null}
     if(seen.has(m)){seen.get(m).slots.push(slot);continue}
     if(m.userData.suitNeck)neckTone(m)
     if(m.userData.maskLidTint)setupEyeline(m)
     const params=controls(m)
     if(!params.length)continue
     const name=m.name||obj.name||obj.parent?.name||'Material'
     const item={m,name,original:m,part:'',slots:[slot],params,variants:new Map(),shader:'original',transparent:m.transparent,initialTransparent:m.transparent,
      start:Object.fromEntries(params.map(([k])=>[k,copy(m[k])]))}
     item.hair=hair.register(m)
     seen.set(m,item);list.push(item)
     pick.add(new Option(String(list.length).padStart(2,'0')+'  '+name+(m.isOutline?' / 輪郭':''),String(list.length-1)))
    }
   })
   ink.bind(list)
   list.forEach(depth.register)
   list.forEach(eyes.register)
   list.forEach(lenses.register)
   list.forEach(flash.register)
   restore(memory?.changes??[])
   status(!memory?'保存領域を利用できないため、表示中のみ有効です':memory.changes?'この VRM の保存設定を復元しました':'この VRM の変更を'+memory.where+'に自動保存します')
  },
  snapshot,
  ai(args){
   const kept=args.undo?undoAI():void(args.edits&&editAI(args.edits))
   return {...describe(),...kept?{keptManualChanges:kept}:{}}
  },
  get hasLenses(){return flash.available},
  get flashBlink(){return flash.blink},
  flash:flash.show,
  get hash(){return memory?.hash},
  applyProfile(outfit){
   flush()
   if(memory?.changes||!Array.isArray(outfit?.materials))return
   if(outfit.materialHash&&outfit.materialHash!==memory?.hash)return
   restore(outfit.materials)
  },
  apply(dt){
   for(const item of converted){
    const {m,original}=item
    // VRM expressions still address the original material. Mirror their animated channels.
    if(item.shader!=='glass'){
     if(original.color)m.color.copy(original.color)
     m.opacity=original.opacity
     if(m.emissive&&original.emissive)m.emissive.copy(original.emissive)
    }
    if(m.isMToonMaterial)m.update(dt)
   }
   for(const [item,values] of edits)for(const [k,v] of values)write(item.m,k,v)
   ink.update()
   hair.update()
   eyes.update()
   depth.update()
   lenses.update()
  }
 }
}

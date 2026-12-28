import {bakeVowels,rate} from './vowels.js'
import {vowels as names} from './lip-mesh.js'
import {expressionCheck} from './expression-check.js'

const $=id=>document.getElementById('lip'+id)
const symbols=['あ','い','う','え','お','閉']
const colors=['#ff988a','#89d5ff','#a6dda2','#f8cf78','#c6a0ff','#8999ac']
const controls=['Gain','Gate','Offset']
const clamp=x=>Math.min(1,Math.max(0,x))

export function validateLips(p,clip){
 const l=p.lips
 if(l===undefined)return
 const ok=l&&p.actor&&clip&&typeof l.data==='string'&&l.data.length%8===0&&
  Math.abs(l.data.length/8-clip.buffer.duration*rate)<2&&/^[A-Za-z0-9+/]+$/.test(l.data)&&
  typeof l.enabled==='boolean'&&[.95,1.1,1.25].includes(l.scale)&&
  Number.isInteger(l.Gain)&&l.Gain>=0&&l.Gain<=180&&Number.isInteger(l.Gate)&&l.Gate>=0&&l.Gate<=60&&
  Number.isInteger(l.Offset)&&Math.abs(l.Offset)<=300&&Array.isArray(l.edits)&&
  l.edits.every((e,i)=>Array.isArray(e)&&e.length===3&&e.every(Number.isFinite)&&e[0]>=0&&e[0]<e[1]&&e[1]<=3601&&
    Number.isInteger(e[2])&&e[2]>=0&&e[2]<=5&&(!i||l.edits[i-1][1]<=e[0]))
 if(!ok)throw Error('口パクデータを読み込めません')
}

export async function bakeClip(clip,scale,progress,old){
 const bytes=await bakeVowels(clip.buffer,scale,progress)
 let raw=''
 for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return {Gain:90,Gate:14,Offset:0,edits:[],...old,scale,enabled:true,data:btoa(raw)}
}

function correction(edits,t){
 let lo=0,hi=edits.length
 while(lo<hi){
  const mid=(lo+hi)>>1
  if(edits[mid][1]<=t)lo=mid+1
  else hi=mid
 }
 const e=edits[lo]
 return e&&t>=e[0]?e[2]:undefined
}

// Corrections are tied to timeline seconds. Offset affects the automatic layer only.
export function weights(l,raw,t,out){
 out.fill(0)
 const manual=correction(l.edits,t)
 if(manual!==undefined){
  if(manual<5)out[manual]=clamp(l.Gain/100)
  return manual
 }
 const x=(t-l.Offset/1000)*rate-.5
 const left=Math.floor(x)
 for(let i=left;i<=left+1;i++){
  const j=i*6
  if(j<0||j>=raw.length)continue
  const gate=l.Gate/100
  const level=clamp((raw.charCodeAt(j)/255-gate)/(1-gate))
  const strength=clamp(level*l.Gain/100)*(1-Math.abs(i-x))
  for(let v=0;v<5;v++)out[v]+=strength*raw.charCodeAt(j+1+v)/255
 }
 return undefined
}

export function lipSync(visitor,root,api){
 let raw='',em,channels=[],prior=null,enabled=false,changing=false
 const out=new Float32Array(5)
 const bars=symbols.slice(0,5).map((s,i)=>{
  const el=document.createElement('div')
  el.textContent=s;el.style.setProperty('--v',colors[i]);$('Bars').append(el)
  return el
 })
 const p=api.project
 let preview=-1,revision=0,rig
 const check=expressionCheck(()=>!$('Panel').hidden&&api.canTest())
 const mesh=$('Mesh')
 const rows=names.map((name,i)=>{
  const row=document.createElement('div'),test=document.createElement('button'),select=document.createElement('select')
  row.className='pair'
  test.textContent=symbols[i];test.title='長押しで「'+symbols[i]+'」を確認'
  select.id='lipKey-'+name;select.ariaLabel=symbols[i]+'のシェイプキー'
  test.onpointerdown=e=>{
   if(e.button!==0||!api.canTest())return
   test.setPointerCapture(e.pointerId);preview=i
  }
  test.onlostpointercapture=test.onblur=()=>{if(preview===i)preview=-1}
  select.onchange=()=>route({mesh:mesh.value,keys:rows.map(r=>+r.select.value)})
  row.append(test,select);$('Vowels').append(row)
  return {test,select}
 })
 window.addEventListener('blur',()=>preview=-1)
 function showRoute(){
  const value=rig.current,g=rig.groups.get(value?.mesh)
  mesh.value=value?.mesh??''
  $('Manual').hidden=!g
  if(g)rows.forEach(({test,select},i)=>{
   select.replaceChildren(new Option('未指定','-1'),...g.keys.map((label,k)=>new Option(k+' ・ '+label,k)))
   select.value=value.keys[i];select.title=select.selectedOptions[0].text
   test.disabled=value.keys[i]<0
  })
  const missing=names.map((n,i)=>channels.includes(n)?'':symbols[i]).join('')
  const standard=rig.bound.map(g=>g.name).join('、')||'VRM 標準'
  $('MeshNote').textContent=!rig.groups.size?'シェイプキーのあるメッシュがありません。':
   !channels.length?'母音が未設定です。口を開くキーが1つだけなら「あ」に指定してください。':
   (g?g.name:standard)+' ・ '+(missing?'未対応 '+missing+'（ベイク時は代わりの母音で開口）':'5母音に対応')
 }
 async function route(value){
  preview=-1;restore()
  rig.assign(value)
  channels=names.filter(n=>em.getExpression(n)?.binds.length)
  api.remap();showRoute();check.load(em);paint()
  const serial=++revision
  $('SaveNote').textContent='保存中…'
  try{
   const s=await rig.save()
   if(serial===revision)$('SaveNote').textContent=s
  }catch{if(serial===revision)$('SaveNote').textContent='設定を保存できませんでした。表示中のみ有効です'}
 }
 mesh.onchange=()=>route(mesh.value?rig.suggest(rig.groups.get(mesh.value)):undefined)
 $('Default').onclick=()=>route()
 $('Suggest').onclick=()=>route(rig.suggest(rig.groups.get(mesh.value)))
 function restore(){
  if(!prior)return
  for(const [name,value] of prior)em.setValue(name,value)
  prior=null
 }
 function paint(){
  const l=p().lips
  enabled=!!l?.enabled
  $('On').disabled=!l;$('On').checked=enabled
  $('Controls').hidden=$('Bars').hidden=!l
  $('Bake').disabled=!api.clip()||!em
  $('Bake').textContent=l?'再ベイク':'音声をベイク'
  $('Edit').textContent=enabled?'編集':l?'OFF':'ベイク'
  $('Scale').value=l?.scale??1.1
  const missing=names.map((n,i)=>channels.includes(n)?'':symbols[i]).join('')
  $('Info').textContent=!api.clip()?'WAV を追加すると自動でベイクします。':!l?'「音声をベイク」で作成します。':
   !enabled?'元のテイク・カメラの口を使用中':!/[\x01-\xff]/.test(raw)?'母音が検出されません。音声を確認してください。':
    'ベイク済み　'+l.edits.length+' 区間を修正'+(missing?'　未対応：'+missing:'')
  if(l)for(const id of controls){
   $(id).value=l[id];label(id)
  }
 }
 function init(){
  restore()
  preview=-1;revision++;rig=visitor.mouth
  em=visitor.model?.expressionManager
  channels=names.filter(n=>em?.getExpression(n)?.binds?.length)
  check.load(em)
  $('SaveNote').textContent=''
  if(rig){
   mesh.replaceChildren(new Option('自動 ・ VRM 標準',''),...Array.from(rig.groups.values(),g=>new Option(g.name+' ('+g.keys.length+')',g.id)))
   showRoute()
  }
  raw=p().lips?atob(p().lips.data):''
  const show=!!(p().actor&&api.clip())
  root.toggleAttribute('data-lips',show);$('Row').hidden=!show
  changing=false;paint()
 }
 function label(id){
  const value=+$(id).value
  $(id).nextElementSibling.textContent=id==='Offset'?(value>0?'+':'')+value:value+'%'
 }
 $('Bake').onclick=()=>api.run(async()=>{
  const l=await bakeClip(api.clip(),+$('Scale').value,api.progress,p().lips)
  api.remember();p().lips=l;init();api.draw()
  api.message('口パクをベイクしました。Space で再生できます。')
 })
 $('On').onchange=()=>{
  api.remember();restore();p().lips.enabled=$('On').checked;paint();api.draw()
 }
 for(const id of controls){
  $(id).oninput=()=>{
   if(!changing){api.remember();changing=true}
   p().lips[id]=+$(id).value;label(id);api.draw()
  }
  $(id).onchange=()=>{changing=false}
 }
 function edit(index){
  const {fps,start,stop,length,lips:l}=p()
  const range=$('Span').value==='range'
  const a=range?start/fps:api.time()
  const b=range?stop/fps:Math.min(length/fps,a+(+$('Span').value)/fps)
  if(a>=b)return api.message('修正したいコマに移動してください')
  api.remember()
  const next=[]
  for(const [s,e,v] of l.edits){
   if(e<=a||s>=b)next.push([s,e,v])
   else{
    if(s<a)next.push([s,a,v])
    if(e>b)next.push([b,e,v])
   }
  }
  if(index!==undefined)next.push([a,b,index])
  l.edits=next.sort((x,y)=>x[0]-y[0])
  l.enabled=true;paint();api.draw()
  api.message(index===undefined?'指定区間を自動判定に戻しました':'指定区間を「'+symbols[index]+'」に変更しました。Ctrl+Z で取り消せます。')
 }
 symbols.forEach((s,i)=>{
  const btn=document.createElement('button')
  btn.textContent=s;btn.style.setProperty('--v',colors[i])
  btn.onclick=()=>edit(i);$('Buttons').append(btn)
 })
 $('Clear').onclick=()=>edit()
 function apply(){
  const l=p().lips
  if(preview>=0){
   if($('Panel').hidden||!$('Routing').open||!api.canTest())preview=-1
   else{
    prior=channels.map(n=>[n,em.getValue(n)??0])
    for(const name of channels)em.setValue(name,name===names[preview]?1:0)
    return
   }
  }
  prior=check.apply()
  if(prior)return
  if(!l||!em)return
  weights(l,raw,api.time(),out)
  if(!$('Panel').hidden)bars.forEach((bar,i)=>{
   const h=Math.round(out[i]*100)
   bar.style.background='linear-gradient(to top,'+colors[i]+'88 '+h+'%,#0e171e '+h+'%)'
  })
  if(!enabled||!channels.length)return
  // Only override the visible mouth. Preserve the live/captured expression
  // weights for the next frame, including when a take is being recorded.
  prior=channels.map(n=>[n,em.getValue(n)??0])
  let missing=0
  for(let i=0;i<5;i++)if(!channels.includes(names[i]))missing+=out[i]
  const fallback=channels.includes('aa')?'aa':channels[0]
  for(const name of channels)em.setValue(name,clamp(out[names.indexOf(name)]+(name===fallback?missing:0)))
  // This avatar's Fun expression also moves the entire mouth.
  const smile=em.getValue('relaxed')
  if(smile>0){
   prior.push(['relaxed',smile])
   em.setValue('relaxed',smile*(1-.8*clamp(out.reduce((a,b)=>a+b,0))))
  }
 }
 function graph(x,width,offset,span){
  const {lips:l,fps}=p()
  if(!l||!raw)return ''
  const y=root.hasAttribute('data-motion')?178:144
  let svg='<g opacity="'+(l.enabled?1:.4)+'">',last=-1,left=0,edited=false
  // Limit work to visible pixels even for an hour-long recording.
  for(let i=0;i<=width;i++){
   const manual=weights(l,raw,(offset+i*span/width)/fps,out)
   const max=Math.max(...out)
   const index=i===width?-1:manual??(max>.035?out.indexOf(max):-1)
   if(index===last&&edited===(manual!==undefined))continue
   if(last>=0){
    const w=i-left
    svg+='<rect x="'+(x(offset)+left)+'" y="'+(y+5)+'" width="'+Math.max(.5,w-.5)+'" height="24" rx="2" fill="'+colors[last]+'" fill-opacity=".76" '+(edited?'stroke="white"':'')+'/>'
    if(w>=19)svg+='<text style="fill:#111e2a;font-weight:bold" text-anchor="middle" x="'+(x(offset)+left+w/2)+'" y="'+(y+21)+'">'+symbols[last]+'</text>'
   }
   left=i;last=index;edited=manual!==undefined
  }
  return svg+'</g>'
 }
 return {init,apply,restore,graph}
}

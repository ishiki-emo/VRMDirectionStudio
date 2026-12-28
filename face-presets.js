import {VRMExpression,VRMExpressionMorphTargetBind} from '@pixiv/three-vrm'

// Some VRM0 exports have a surprised morph but no corresponding preset.
export function connectSurprise(vrm){
 const em=vrm.expressionManager
 if(!em||em.getExpression('surprised')?.binds.length)return
 const expression=new VRMExpression('surprised')
 vrm.scene.traverse(mesh=>{
  const index=mesh.morphTargetDictionary?.Fcl_ALL_Surprised
  if(mesh.isMesh&&Number.isInteger(index)&&mesh.morphTargetInfluences?.length>index)
   expression.addBind(new VRMExpressionMorphTargetBind({primitives:[mesh],index,weight:1}))
 })
 if(!expression.binds.length)return
 const old=em.getExpression('surprised')
 if(old)em.unregisterExpression(old)
 em.registerExpression(expression)
}

const labels={neutral:'普段の顔',happy:'笑顔 · Joy',angry:'怒り · Angry',sad:'悲しみ · Sad',surprised:'驚き · Surprise',relaxed:'微笑み · Fun'}
const emotions=Object.keys(labels).slice(1)
const clamp=v=>Math.max(0,Math.min(1,v))

// Mix at render time so previously recorded takes and lens flashes follow
// the same rule, without writing attenuated weights back into the take.
export function updateWithBlink(model,dt,flash){
 const em=model.expressionManager
 if(!em)return model.update(dt)
 const joy=Math.max(em.getValue('happy')??0,em.getValue('Joy')??0,em.getValue('joy')??0)
 const t=clamp((joy-.04)/.31)
 if(!t&&!flash)return model.update(dt)
 const gain=1-t*t*(3-2*t)
 const saved=['blink','blinkLeft','blinkRight'].map(k=>[k,em.getValue(k)]).filter(([,v])=>v!=null)
 const combined=!!em.getExpression('blink')?.binds.length
 try{
  for(const [name,value] of saved){
   const closing=(name==='blink'||!combined)?flash:0
   em.setValue(name,gain*(value*(1-flash)+closing))
  }
  return model.update(dt)
 }finally{
  for(const [name,value] of saved)em.setValue(name,value)
 }
}
// Collapse left/right noise. Exclude blinks and most speech-related mouth motion.
export function features(b){
 const pair=k=>((b[k+'Left']??0)+(b[k+'Right']??0))/2
 return [b.browInnerUp??0,pair('browOuterUp'),pair('browDown'),pair('eyeWide'),
  pair('cheekSquint'),pair('noseSneer'),pair('mouthSmile'),pair('mouthFrown'),
  pair('mouthDimple')*.6,pair('mouthPress')*.45,(b.jawOpen??0)*.18].map(clamp)
}
const size=features({}).length
export function validFaces({faces,eyeMode,faceOn,faceGain,faceFull}){
 return (eyeMode===undefined||['sync','wink','free'].includes(eyeMode))&&
  (faceOn===undefined||typeof faceOn==='boolean')&&
  (faceGain===undefined||Number.isFinite(faceGain)&&faceGain>=0&&faceGain<=100)&&
  (faceFull===undefined||!!faceFull&&typeof faceFull==='object'&&!Array.isArray(faceFull)&&
   Object.entries(faceFull).every(([key,v])=>emotions.includes(key)&&Number.isInteger(v)&&v>=0&&v<=100))&&
  (faces===undefined||!!faces&&typeof faces==='object'&&!Array.isArray(faces)&&
   Object.entries(faces).every(([key,v])=>Object.hasOwn(labels,key)&&Array.isArray(v)&&v.length===size&&v.every(x=>Number.isFinite(x)&&x>=0&&x<=1)))
}
const delta=(a,b)=>a.map((v,i)=>v-b[i])
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
const norm=a=>Math.sqrt(dot(a,a))
export function matchFace(samples,x,available,previous){
 const d=delta(x,samples.neutral),length=norm(d)
 let best='',score=0,level=0
 if(length<.065)return {best,level}
 for(const key of emotions){
  if(!samples[key]||!available.has(key))continue
  const ref=delta(samples[key],samples.neutral),span=norm(ref)
  if(span<.12)continue
  const similarity=dot(d,ref)/(length*span)
  const fraction=length/span
  const confidence=clamp((similarity-.64)/.26)*clamp((fraction-.26)/.64)
  // Distinguish a slight smile from a broad smile in the same direction.
  const rank=confidence/(1+.6*Math.abs(1-fraction))*(previous===key?1.12:1)
  if(rank>score){best=key;level=confidence;score=rank}
 }
 return {best,level}
}

export function facePresets($){
 let config,available,job,winkTime=0,lastLabel='',full='',winner='',weights={},lastRead=0
 const rows=$('FaceRows'),status=$('FaceStatus')
 function reset(){
  const pending=job
  job=null;winkTime=0;full='';winner='';weights={};lastLabel='';lastRead=0
  if(pending)show()
  status.textContent=''
 }
 function show(){
  rows.replaceChildren()
  for(const [key,label] of Object.entries(labels)){
   const row=document.createElement('div'),name=document.createElement('span')
   const add=document.createElement('button'),del=document.createElement('button')
   row.className='pair';name.textContent=label;name.style.flex='1'
   const missing=key!=='neutral'&&!available.has(key),saved=config.faces?.[key]
   add.textContent=missing?'未対応':saved?'再登録':'登録'
   add.disabled=missing||!!job||key!=='neutral'&&!config.faces?.neutral
   add.onclick=()=>{
    job={key,begin:performance.now()+800,frames:[]}
    status.textContent=label+' を作ってください…'
    show()
   }
   del.textContent='×';del.title=label+' を削除';del.disabled=!saved||!!job
   del.onclick=()=>{
    delete config.faces[key]
    if(config.faceFull)delete config.faceFull[key]
    reset();show()
   }
   row.append(name,add,del);rows.append(row)
   if(saved&&!missing&&key!=='neutral'){
    const line=document.createElement('label'),slider=document.createElement('input'),out=document.createElement('output')
    line.style.cssText='font-size:11px;padding:2px 0 8px'
    slider.type='range';slider.min=0;slider.max=100;slider.value=config.faceFull?.[key]??0
    slider.id='mcFull_'+key;slider.style.flex='1'
    slider.ariaLabel=label+' を100%にする読み取り値'
    const refresh=()=>{out.value=+slider.value?slider.value+'%以上':'オフ'}
    slider.oninput=()=>{
     config.faceFull??={}
     config.faceFull[key]=+slider.value
     full='';refresh()
    }
    refresh();line.append('100%にする',slider,out);rows.append(line)
   }
  }
 }
 function init(settings,em){
  config=settings
  available=new Set(em?.expressions.filter(e=>e.binds.length).map(e=>e.expressionName))
  reset();show()
  $('Eyes').value=config.eyeMode??'sync'
  $('FaceOn').checked=config.faceOn??true
  $('FaceGain').value=config.faceGain??80
  $('FaceLevel').value=$('FaceGain').value+'%'
 }
 $('Eyes').onchange=()=>{config.eyeMode=$('Eyes').value;winkTime=0}
 $('FaceOn').onchange=()=>{config.faceOn=$('FaceOn').checked;full='';winner='';weights={};status.textContent=''}
 $('FaceGain').oninput=()=>{
  config.faceGain=+$('FaceGain').value
  $('FaceLevel').value=config.faceGain+'%'
 }
 function finish(message){
  job=null;show();status.textContent=message;lastRead=performance.now()+1800
 }
 function tick(now,ready){
  if(!job)return
  if(!ready)return finish('ライブでカメラを ON にして顔を映してください')
  if(now-job.begin>1450)return finish('顔を連続して検出できませんでした。もう一度お試しください')
  if(now>=job.begin)status.textContent=labels[job.key]+' をキープ…'
 }
 function sample(time,b){
  if(!job||time<job.begin)return
  const x=features(b)
  if(!x.every(Number.isFinite))return
  job.frames.push(x)
  if(time-job.begin<650||job.frames.length<4)return
  const {frames,key}=job
  const v=x.map((_,i)=>frames.map(f=>f[i]).sort((a,b)=>a-b)[Math.floor(frames.length/2)])
  const faces=config.faces??={}
  if(key!=='neutral'&&norm(delta(v,faces.neutral))<.12)return finish('普段の顔に近すぎます。もう少しはっきり作ってください')
  faces[key]=v
  full='';winner='';weights={}
  finish(labels[key]+' を登録しました')
 }
 function eyes(left,right,dt){
  const mode=config.eyeMode??'sync'
  if(mode==='free')return [left,right]
  const high=Math.max(left,right),low=Math.min(left,right)
  winkTime=mode==='wink'&&high>.64&&low<.25?winkTime+dt:0
  const both=clamp(((left+right)*.5-.08)/.76)
  const w=clamp((winkTime-.09)/.07)
  return [both+(left-both)*w,both+(right-both)*w]
 }
 function apply(b,dt,targets){
  const samples=config.faces
  const enabled=config.faceOn!==false&&samples?.neutral&&emotions.some(k=>samples[k]&&available.has(k))
  if(!enabled)return false
  const {best,level}=b?matchFace(samples,features(b),available,winner):{best:'',level:0}
  winner=best
  // Compare the displayed match before gain. Release slightly lower to
  // keep detection noise from repeatedly switching the output on and off.
  const pct=Math.round(level*100),threshold=config.faceFull?.[best]??0
  full=threshold&&pct>=Math.max(1,threshold-(full===best?5:0))?best:''
  const k=1-Math.exp(-dt*(full?24:13))
  for(const key of emotions){
   const desired=best!==key?0:full===key?1:level*(config.faceGain??80)/100
   weights[key]=(weights[key]??0)*(1-k)+desired*k
   if(desired===1&&weights[key]>.995)weights[key]=1
   if(weights[key]>.001)targets.set(key,weights[key])
  }
  const now=performance.now()
  if(!job&&now>lastRead){
   const label=!b?'顔待ち':best?labels[best]+'　読取 '+pct+'% → 出力 '+Math.round(weights[best]*100)+'%':'普段の顔'
   if(label!==lastLabel||label!==status.textContent)status.textContent=lastLabel=label
   lastRead=now+100
  }
  return true
 }
 return {init,reset,tick,sample,eyes,apply}
}

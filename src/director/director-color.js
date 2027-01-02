import {directorSkill} from './director-plan.js'
import {directorTarget} from './director-models.js'
import {gradeValues,proposedGrade,proposedLight,lightValues,skinLevel} from './director-grade.js'
import {sampleFrames,sheet} from './review-shots.js'

function panel(sample){
 const c=document.createElement('canvas')
 c.width=1040;c.height=340
 const g=c.getContext('2d'),image=sample.image
 g.fillStyle='#101921';g.fillRect(0,0,c.width,c.height)
 const scale=Math.min(520/image.width,300/image.height)
 const w=image.width*scale,h=image.height*scale
 g.drawImage(image,(520-w)/2,(300-h)/2,w,h)
 g.drawImage(sample.scopes,520,10,520,280)
 g.fillStyle='#cef6ea';g.font='17px monospace'
 g.fillText(levels(sample),12,325)
 return {image:c}
}
function measure(list){
 for(const s of list){
  const c=s.image,g=c.getContext('2d',{willReadFrequently:true})
  s.skin=skinLevel(g.getImageData(0,0,c.width,c.height).data,c.width,c.height,s.face)
 }
 return list
}
function levels(s){
 const y=s.stats.Yprime
 return 'Y 1/50/99%  '+y.p01+' / '+y.p50+' / '+y.p99+'    Y=0 '+y.at0Pct+'%   Y=255 '+y.at255Pct+'%'+(s.skin==null?'':'   SKIN '+s.skin+'%')
}
export function directorColor($,api,run,ready,current){
 const build=$('DirGradeBuild'),send=$('DirGradeSend'),note=$('DirGradeNote')
 const grid=$('DirGradeImages'),info=$('DirGradeStatus'),use=$('DirGradeUse')
 let trial,frames,samples,grade,lighting
 function clear(){
  samples=trial=frames=grade=lighting=null
  grid.replaceChildren();info.textContent=''
  send.hidden=use.parentElement.hidden=true;use.checked=false
 }
 function show(after){
  grid.replaceChildren()
  for(const [i,s] of samples.entries()){
   const row=document.createElement('section')
   for(const item of after?[s,after[i]]:[s]){
    const fig=document.createElement('figure'),cap=document.createElement('figcaption')
    cap.textContent=(item===s?'現在':'補正案')+'　'+(s.frame/trial.fps).toFixed(2)+' 秒　'+levels(item)
    fig.append(cap,item.image,item.scopes);row.append(fig)
   }
   grid.append(row)
  }
  grid.scrollTop=0
 }
 use.onchange=ready
 build.onclick=()=>run(async signal=>{
  clear()
  trial=current()
  const list=sampleFrames(trial,api.current(),$('DirScope').value==='current')
  frames=list.length<=4?list:[0,1,2,3].map(i=>list[Math.round(i*(list.length-1)/3)])
  info.textContent='3D 映像とスコープを作成中…'
  const result=await api.reviewFrames(trial,frames,signal,true)
  signal.throwIfAborted()
  samples=measure(result);show()
  info.textContent='確認画像 '+samples.length+' 枚 ・ まだ送信していません'
  send.hidden=false
  send.scrollIntoView({block:'nearest'})
 },info)
 send.onclick=e=>{
  if(!e.isTrusted||!samples)return
  run(async signal=>{
   info.textContent='AI が色と明るさを確認中…'
   const body={...directorTarget($,true),count:samples.length,note:note.value,values:gradeValues(trial.grade),
    light:trial.actor&&trial.lighting?lightValues(trial.lighting):undefined,
    jpeg:sheet(samples.map(panel)),skill:$('DirSkill').checked?directorSkill:undefined}
   const response=await fetch('director/color',{method:'POST',headers:{'X-Studio':'director','Content-Type':'application/json'},body:JSON.stringify(body),signal})
   if(!response.ok)throw Error('カラー確認に失敗しました。ランチャーを再起動してください')
   const data=await response.json()
   signal.throwIfAborted()
   if(data.error)throw Error(data.error)
   const next=proposedGrade(trial.grade,data)
   const lit=body.light?proposedLight(trial.lighting,data):{labels:[]}
   next.labels.push(...lit.labels)
   if(next.labels.length){
    const after=measure(await api.reviewFrames({...trial,grade:next.grade,...lit.labels.length?{lighting:lit.lighting}:{}},frames,signal,true))
    signal.throwIfAborted()
    grade=next.grade;lighting=lit.labels.length?lit.lighting:null;show(after)
    use.parentElement.hidden=false
   }
   info.textContent=data.reason+'　'+(next.labels.join(' ／ ')||'現在のカラーを維持')
   send.hidden=true
   info.scrollIntoView({block:'nearest'})
  },info)
 }
 return {clear,get selected(){return use.checked&&grade&&{grade,...lighting?{lighting}:{}}},
  busy(on){build.disabled=send.disabled=note.disabled=use.disabled=on}}
}

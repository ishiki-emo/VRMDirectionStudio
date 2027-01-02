import {directorSkill} from './director-plan.js'
import {directorTarget} from './director-models.js'
import {directorColor} from './director-color.js'
import {sampleFrames,corrections,mergeKeys,sheet} from './review-shots.js'
import {checkReviews} from './review-plan.js'

export function reviewEditor($,api,base,hasChanges){
 const build=$('DirPreview'),send=$('DirEvaluate'),grid=$('DirImages'),notice=$('DirReviewStatus')
 const form=$('DirOptions'),apply=$('DirApply'),scope=$('DirScope')
 let job,trial,frames,before,edits
 const color=directorColor($,api,run,ready,()=>{
  const p=api.project(),plan=base()
  return {...p,...plan?.patch,keys:mergeKeys(plan??p,selection()),subtitles:plan?.subtitles??p.subtitles}
 })
 function selection(){
  const keys=new Map()
  for(const s of before??[])if(edits?.has(s.frame)&&s.use?.checked){
   for(const guard of s.guards)keys.set(guard.at,guard)
   keys.set(s.frame,edits.get(s.frame))
  }
  return keys
 }
 function ready(){
  const pending=!!job
  color.busy(pending)
  grid.inert=pending
  build.disabled=scope.disabled=form.inert=pending
  send.disabled=pending||!before
  const count=before?.filter(s=>s.use?.checked).length??0
  apply.disabled=pending||!(hasChanges()||count||color.selected)
  apply.textContent=color.selected?'カラー補正を含めて反映':count?'構図修正 '+count+' 件を含めて反映':'タイムラインに反映'
 }
 function clear(){
  job?.abort()
  color.clear()
  trial=frames=before=edits=null
  grid.replaceChildren();notice.textContent=''
  send.hidden=true
  $('DirList').hidden=false
  ready()
 }
 function show(after,reviews){
  grid.replaceChildren()
  let fixed=0
  for(const [i,s] of before.entries()){
   const row=document.createElement('section')
   const desc=document.createElement('div')
   const title=document.createElement('b'),why=document.createElement('span')
   const r=reviews?.[i],changed=edits?.has(s.frame)
   function picture(sample,label){
    const fig=document.createElement('figure'),cap=document.createElement('figcaption')
    fig.append(sample.image,cap);cap.textContent=label
    return fig
   }
   row.append(picture(s,after?'修正前':'確認画像'))
   let text=s.manual?'手動キー保護':!s.face?'顔位置を取得できません':s.risk>.08?'顔周辺に重なり・見切れの可能性':''
   if(after){
    if(changed){
     row.append(picture(after[i],'修正案'))
     fixed++;row.className='corrected'
     text='修正案あり'
     const toggle=document.createElement('label')
     s.use=document.createElement('input')
     s.use.type='checkbox';s.use.checked=true;s.use.onchange=()=>{color.clear();ready()}
     toggle.append(s.use,' この修正を採用')
     desc.append(toggle)
    }else if(!text)text=r.issue==='ok'?'維持':'要確認・変更なし'
   }
   title.textContent='#'+(i+1)+'　'+(s.frame/trial.fps).toFixed(2)+' 秒　'+text
   why.textContent=r?.reason??''
   desc.append(title,why);row.append(desc);grid.append(row)
  }
  notice.textContent=after?'AI 確認 '+before.length+' 枚　・　修正候補 '+fixed+' 件　｜　反映前に比較してください':
   (base()?'演出案':'現在のタイムライン')+'　'+before.length+' 枚　｜　画像はまだ送信していません'
 }
 async function run(fn,target=notice){
  if(job)return
  const ctl=job=new AbortController()
  ready()
  try{await fn(ctl.signal)}
  catch(e){if(!ctl.signal.aborted)target.textContent=e.message}
  finally{if(job===ctl){job=null;ready()}}
 }
 scope.onchange=clear
 build.onclick=()=>{
  if(job)return
  clear()
  const p=api.project(),plan=base()
  trial=plan?{...p,...plan.patch,keys:plan.keys,subtitles:plan.subtitles}:p
  frames=sampleFrames(trial,api.current(),scope.value==='current')
  run(async signal=>{
   notice.textContent='プレビューを描画中…'
   const samples=await api.reviewFrames(trial,frames,signal)
   signal.throwIfAborted()
   before=samples
   show()
   $('DirList').hidden=true
   send.hidden=false
   grid.scrollIntoView({block:'nearest'})
  })
 }
 send.onclick=e=>{
  if(!e.isTrusted||job||!before)return
  run(async signal=>{
   notice.textContent='AI が顔と文字の重なり・見切れを確認中…'
   const response=await fetch('director/review',{method:'POST',headers:{'X-Studio':'director','Content-Type':'application/json'},
    body:JSON.stringify({...directorTarget($,true),count:before.length,jpeg:sheet(before),skill:$('DirSkill').checked?directorSkill:undefined}),signal})
   if(!response.ok)throw Error('画像を送信できませんでした。ランチャーを確認してください')
   const data=await response.json()
   if(data.error)throw Error(data.error)
   signal.throwIfAborted()
   const {reviews}=checkReviews(data,before.length)
   const changes=corrections(before,reviews)
   let after=before
   if(changes.size){
    notice.textContent='修正後の構図を再描画して確認中…'
    after=await api.reviewFrames({...trial,keys:mergeKeys(trial,changes)},frames,signal)
    signal.throwIfAborted()
    for(const [i,s] of before.entries()){
     if(!changes.has(s.frame))continue
     const worse=!after[i].face||after[i].risk>s.risk+.015
     if(worse||s.risk>.12&&after[i].risk>=s.risk-.01){
      changes.delete(s.frame)
      reviews[i].reason+='（改善を確認できず保留）'
     }
    }
   }
   if(changes.size)color.clear()
   edits=changes
   show(after,reviews)
   send.hidden=true
   grid.scrollTop=0
  })
 }
 return {clear,get busy(){return !!job},result(){
  const keys=selection()
  if(!keys.size&&!color.selected)return base()
  const p=api.project(),result=base()??{patch:{},keys:p.keys,subtitles:p.subtitles}
  return {...result,keys:mergeKeys(result,keys),patch:color.selected?{...result.patch,...color.selected}:result.patch}
 }}
}

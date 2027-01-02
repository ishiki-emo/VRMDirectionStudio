import {PerspectiveCamera,Vector3,Quaternion} from 'three'
import {adjustCamera} from '../camera/ai-camera.js'
import {applyAI} from '../text/emphasis.js'
import {applyEffects,entrances} from '../text/caption-fx.js'
import {reviewEditor} from './review-editor.js'
import {modelPicker,directorTarget} from './director-models.js'
import {extras} from './director-extras.js'
import {hasLibrary} from '../audio/timeline-audio.js'
import {settings} from '../studio-settings.js'
import {checkPlan,shots,youtubeShots,tones,directorSkill} from './director-plan.js'
import {moves,spotKeys} from '../camera/camera-spots.js'
import {hits,landings} from '../camera/camera-hits.js'
import {compose,layoutHint} from './director-layout.js'
import {flowKeys} from './director-flow.js'

// Height of the view at the head plane (m), yaw, roll, horizontal
// subject offset, and approach duration. Zero duration is a hard cut.
const framing={
 close:[.51,0,0,0,.65],reaction:[.33,0,0,0,0],push:[.375,0,0,0,.24],
 punch:[.385,-9,9,-.045,0],wide:[1.08,0,0,-.09,0],
 left:[.66,-24,0,.12,0],right:[.555,22,-2,-.11,.82],base:[0,0,0,0,.55]
}
function shotKey(p,at,shot,style,view){
 const k=p.keys.filter(k=>!k.director&&k.at<=at).at(-1)??p.base
 const cam=new PerspectiveCamera(k.fov)
 cam.rotation.order='YXZ'
 cam.position.fromArray(k.pos);cam.quaternion.fromArray(k.rot)
 if(view){
  const [height,yaw,roll,offset]=framing[shot]
  if(!height)return {...k,at,mode:'ease',director:true,source:'ai'}
  const {aspect,scale}=view
  const h=Math.max(height,.315/aspect)*scale
  cam.fov=Math.min(36,Math.max(22,k.fov))
  const depth=h/(2*Math.tan(cam.fov*Math.PI/360))
  cam.rotation.y+=yaw*Math.PI/180
  cam.rotation.z=roll*Math.PI/180
  // Leave space beneath the mouth for two lines of captions.
  const y=.045*scale-h*(shot==='close'?.085:height>.5?.19:.135)
  cam.position.set(aspect<1?0:-offset*h*aspect,y,depth).applyQuaternion(cam.quaternion)
  return {...k,at,mode:'ease',pos:cam.position.toArray(),rot:cam.quaternion.toArray(),
   fov:cam.fov,focus:Math.min(1000,Math.max(.11,depth)),director:true,source:'ai'}
 }
 const scale={soft:.55,standard:1,comic:1.25}[style]*(p.aspect==='portrait'?.7:1)
 const delta={left:-13,right:13}[shot]??0
 const distance={close:-.17,punch:-.23,wide:.19,left:.06,right:-.07}[shot]??0
 adjustCamera(cam,{focus:k.focus},new Vector3(),p.actor,{orbit:delta*scale,distance:1+distance*scale})
 if(shot==='punch')cam.rotateZ(.105*scale)
 return {...k,at,mode:shot==='punch'?'cut':'ease',pos:cam.position.toArray(),rot:cam.quaternion.toArray(),director:true,source:'ai'}
}
export function compile(p,a,plan,geometry){
 const rows=checkPlan(plan,p.subtitles.length,a)
 const dropped=a.replace?p.keys.filter(k=>!k.director).length:0
 if(dropped)p={...p,keys:p.keys.filter(k=>k.director)}
 const view=(a.youtube||a.flow)&&p.actor?(geometry??{aspect:p.aspect==='portrait'?9/16:16/9,scale:1}):null
 const transitions=new Map(),framed=new Map()
 const spotTimes=new Map()
 let keys=p.keys.filter(k=>!k.director)
 const occupied=new Set(keys.map(k=>k.at))
 let cues=p.subtitles.slice(),cameraCount=0,styleCount=0,skipped=0
 const changes=[]
 for(const r of rows){
  const i=r.cue-1,c=cues[i],at=Math.round(c.startMs*p.fps/1000)
  const labels=[]
  if(a.camera&&r.shot!=='keep'){
   if(occupied.has(at)||at>=p.length){skipped++;labels.push('キー保護・範囲外')}
   else{
    const key=shotKey(p,at,r.shot,a.style,view)
    keys.push(key);occupied.add(at);cameraCount++
    if(view)transitions.set(key,framing[r.shot][4])
    if(view&&r.shot!=='base')framed.set(key,i)
    labels.push((view?youtubeShots:shots)[r.shot])
   }
  }
  if(a.captions){
   let next=c
   if(r.word.trim()){
    const from=c.text.indexOf(r.word),to=from+r.word.length
    if(from<0||r.word.includes('\n')||c.emphasis?.some(m=>m.from<to&&m.to>from&&m.source!=='ai')){
     skipped++;labels.push('語句をスキップ')
    }else{
     try{
      next=applyAI([next],[{startMs:c.startMs,word:r.word,color:tones[r.tone],size:{soft:108,standard:118,comic:130}[a.style],
       motion:r.tone==='red'&&a.style==='comic'?'bounce':'none'}])[0]
      labels.push('「'+r.word+'」')
     }catch{skipped++;labels.push('既存の強調を保護')}
    }
   }
   if(r.enter!=='none'){
    if(c.fx?.source==='manual'){skipped++;labels.push('手動効果を保護')}
    else{
     next=applyEffects([next],[{startMs:c.startMs,enter:r.enter,duration:320}])[0]
     labels.push(entrances[r.enter])
    }
   }
   if(next!==c){styleCount++;cues[i]=next}
  }
  if(labels.length)changes.push({cue:r.cue,time:(c.startMs/1000).toFixed(2),labels:labels.join('　'),text:c.text,color:tones[r.tone]})
 }
 const layout={...p,subtitles:cues}
 if(view&&a.board)Object.assign(layout,extras(p,a,plan,[]).patch)
 if(a.flow&&view){
  const flow=flowKeys(layout,plan.cuts,view,a.style)
  keys=flow.keys;cameraCount=flow.count;skipped+=flow.skipped;changes.push(...flow.changes)
 }
 for(const [key,i] of framed){
  const c=cues[i]
  const pos=new Vector3().fromArray(key.pos),q=new Quaternion().fromArray(key.rot)
  pos.applyQuaternion(q.clone().invert())
  const height=2*pos.z*Math.tan(key.fov*Math.PI/360)
  if(height<=0)continue
  const size=Math.round(24*view.scale/height)
  const {aim}=compose(layout,view.aspect,c.startMs,c.endMs,size,0,Math.round(50-100*pos.x/(height*view.aspect)),Math.round(50+100*(pos.y-.045*view.scale)/height))
  if(!aim)continue
  const h=height*size/aim.size
  pos.set((.5-aim.x/100)*h*view.aspect,.045*view.scale+(aim.y/100-.5)*h,pos.z*h/height)
  key.pos=pos.applyQuaternion(q).toArray()
  key.focus=Math.min(1000,Math.max(.11,h/(2*Math.tan(key.fov*Math.PI/360))))
 }
 if(transitions.size){
  if(!keys.some(k=>k.at===0))keys.push({...p.base,at:0,mode:'ease',director:true,source:'ai'})
  keys.sort((a,b)=>a.at-b.at)
  // End each hold just before the next shot, instead of interpolating
  // through an entire line of dialogue. Never edit the preceding user key.
  const holds=[]
  for(const [i,key] of keys.entries()){
   if(!i||!transitions.has(key))continue
   const previous=keys[i-1],seconds=transitions.get(key)
   const at=key.at-Math.max(1,Math.round(seconds*p.fps))
   if(at<=previous.at)continue
   const hold={...previous,at,mode:seconds?'ease':'cut',director:true,source:'ai'}
   delete hold.spot
   holds.push(hold)
  }
  if(holds.length){keys.push(...holds);keys.sort((a,b)=>a.at-b.at);cameraCount+=holds.length}
 }
 keys.sort((a,b)=>a.at-b.at)
 const kept=(p.cameraHits??[]).filter(h=>!h.director||h.source!=='ai')
 const planned=[]
 const sizes={crash:68,double:73,bounce:53,recoil:78,creep:60,deadpan:27,twist:72}
 for(const s of (plan.spots??[]).slice().sort((a,b)=>a.cue-b.cue||a.offsetMs-b.offsetMs)){
  const c=cues[s.cue-1],ms=c.startMs+s.offsetMs
  const at=Math.round(ms*p.fps/1000)
  const end=ms+s.durationMs
  const conflict=[...kept,...planned].some(h=>h.startMs<end+150&&h.endMs>ms-150)
  if(Object.hasOwn(sizes,s.move)){
   const peak=Math.round(ms+landings[s.move][0]*s.durationMs)
   const {aim,reading}=view?compose(layout,view.aspect,ms,end,sizes[s.move],s.move==='recoil'?8:0):{}
   const blocked=conflict||keys.some(k=>k.at>=at&&k.at<end*p.fps/1000&&(k.flow?k.mode==='cut':k.at!==at||!k.director))
   const reason=blocked?'既存の演出を保護':reading?'見出しを読む間':!aim?'顔の余白不足':
    peak>=c.endMs||end>p.length*1000/p.fps||kept.length+planned.length>=1000?'尺・件数の上限':''
   if(reason)skipped++
   else{
    planned.push({type:s.move,startMs:ms,endMs:end,strength:a.style==='comic'?78:56,aim,source:'ai',director:true})
    if(!spotTimes.has(s.cue))spotTimes.set(s.cue,peak)
   }
   changes.push({cue:s.cue,time:(ms/1000).toFixed(2),text:c.text,color:reason?tones.gold:tones.mint,
    labels:hits[s.move]+' ・ '+(reason?'見送り　'+reason:'目線 '+aim.x+'%, '+aim.y+'%　顔 '+aim.size+'%')})
   continue
  }
  const added=!conflict&&ms<c.endMs&&spotKeys({...p,keys},at,s.durationMs,s.move,true,view)
  if(!spotTimes.has(s.cue))spotTimes.set(s.cue,added?Math.round(added.find(k=>k.spot).at*1000/p.fps):null)
  if(added){
   keys.push(...added);keys.sort((a,b)=>a.at-b.at)
   cameraCount+=added.length
  }else skipped++
  changes.push({cue:s.cue,time:(at/p.fps).toFixed(2),labels:moves[s.move]+(added?' ・ '+s.durationMs+' ms':' ・ キー保護・範囲外'),text:c.text,color:added?tones.mint:tones.gold})
 }
 if(cameraCount&&!keys.some(k=>k.at===0))keys.unshift({...p.base,at:0,mode:'ease',director:true,source:'ai'})
 const {patch,events,counts}=extras(p,a,plan,rows,spotTimes)
 const removed=view&&a.spots&&(planned.length||cameraCount)?(p.cameraHits?.length??0)-kept.length:0
 if(planned.length||removed)patch.cameraHits=kept.concat(planned)
 if(removed)changes.push({cue:1,time:'0.00',labels:'前回のAIズーム '+removed+' 件を置換',text:'手動調整済みは維持',color:tones.gold})
 changes.push(...events)
 changes.sort((x,y)=>Number(x.time)-Number(y.time))
 return {patch,counts,keys:cameraCount?keys:p.keys,subtitles:cues,changes,cameraCount,styleCount,skipped:skipped+counts.skipped,
  replaced:cameraCount?p.keys.filter(k=>k.director).length+dropped:0}
}

export function directorEditor($,api){
 const box=$('DirectorBox'),form=$('DirOptions'),list=$('DirList'),apply=$('DirApply'),status=$('DirStatus')
 let task,proposal,imports=[]
 const loadModels=modelPicker($)
 const review=reviewEditor($,api,()=>proposal,()=>!!proposal&&(proposal.cameraCount||proposal.styleCount||Object.keys(proposal.patch).length))
 function reset(){
  proposal=null;list.replaceChildren();apply.disabled=true
  review.clear()
  $('DirGenerate').disabled=!api.project().subtitles?.length
  $('DirImportLabel').hidden=!imports.length||!$('DirSE').checked
  status.textContent='字幕 '+(api.project().subtitles?.length??0)+' 件　・　生成した案を確認してから反映できます。'
 }
 $('Director').onclick=()=>{
  if(!api.ready())return api.message('収録を止め、仮構図を登録または解除してください')
  if(!api.project().subtitles?.length)api.message('字幕なしで構図を確認できます')
  api.pause()
  imports=api.se().slice(0,60).map(({id,name,durationMs})=>({id,name:name.slice(0,100),durationMs}))
  $('DirImports').checked=false
  $('DirDate').textContent=api.episode()||'日付不明'
  tracks()
  reset();box.showModal();loadModels()
 }
 form.oninput=e=>{if(e.target!==$('DirEngine')&&!$('DirModelRow').contains(e.target))reset()}
 // Continuous shots are for the wide edition; shorts keep their own framing.
 const flowing=()=>$('DirCamera').checked&&$('DirFlow').checked&&!!api.project().actor&&api.project().aspect!=='portrait'
 function tracks(){
  const camera=$('DirCamera').checked,{actor,aspect}=api.project()
  $('DirSpots').disabled=$('DirReplace').disabled=!camera
  $('DirFlow').disabled=!camera||!actor||aspect==='portrait'
  $('DirYouTube').disabled=!camera||!actor||flowing()
 }
 $('DirCamera').onchange=$('DirFlow').onchange=tracks
 $('DirClose').onclick=()=>box.close()
 box.onclose=()=>{task?.abort();proposal=null;review.clear()}
 $('DirGenerate').onclick=async e=>{
  if(!e.isTrusted||task||review.busy)return
  reset()
  const p=api.project()
  const images=$('DirInserts').checked,date=api.episode()
  const remote=['Camera','Captions','SE','FX','Board'].some(k=>$('Dir'+k).checked)
  if(!remote&&!images){status.textContent='演出対象を選んでください';return}
  let target
  try{if(remote)target=directorTarget($)}catch(e){status.textContent=e.message;return}
  const a={...target,style:$('DirStyle').value,note:$('DirNote').value,
   camera:$('DirCamera').checked,captions:$('DirCaptions').checked,
   se:$('DirSE').checked,fx:$('DirFX').checked,board:$('DirBoard').checked,
   lenses:$('DirFX').checked&&api.lenses(),library:hasLibrary(),
   cues:p.subtitles.map(({text,startMs,endMs})=>({text,startMs,endMs}))}
  if(a.camera&&$('DirSpots').checked)a.spots=true
  if(p.aspect==='portrait')a.portrait=true
  if(flowing()||a.camera&&p.actor&&$('DirYouTube').checked){
   if(flowing())a.flow=true
   else a.youtube=true
   const {aspect}=api.framing()
   a.cues.forEach((c,i)=>c.layout=layoutHint(p,p.subtitles[i],aspect))
  }
  if($('DirSkill').checked)a.skill=directorSkill
  if(a.se&&$('DirImports').checked)a.imports=imports
  const body=JSON.stringify(a)
  if(remote&&(a.cues.length>100||new Blob([body]).size>64000)){status.textContent='字幕は100件、送信データは64KBまでです';return}
  const job=task=new AbortController()
  $('DirGradeBuild').disabled=$('DirScope').disabled=$('DirPreview').disabled=true
  form.inert=true;status.textContent='演出案を生成中…　閉じると中止します。'
  try{
   let result={keys:p.keys,subtitles:p.subtitles,patch:{},changes:[],cameraCount:0,styleCount:0,skipped:0,replaced:0,
    counts:{se:0,fx:0,board:0,removedSE:0,removedFX:0}}
   if(remote){
    const response=await fetch('director',{method:'POST',headers:{'X-Studio':'director','Content-Type':'application/json'},body,signal:job.signal})
    if(!response.ok)throw Error('ランチャーを再起動してください')
    const r=await response.json()
    if(r.error)throw Error(r.error)
    if(job.signal.aborted)return
    result=compile(p,{...a,replace:a.camera&&$('DirReplace').checked},r,api.framing())
   }
   let pictureStatus='',placedCount=0
   if(images&&!date)pictureStatus='画像 ・ 日付不明または不一致'
   if(images&&date){
    status.textContent='ワンポイント画像の位置を確認中…'
    try{
     const trial={...p,...result.patch,keys:result.keys,subtitles:result.subtitles}
     const {placed,skipped,assets,overlays}=await api.inserts({action:'place',date},{trial,style:a.style,review:api.reviewFrames,signal:job.signal})
     placedCount=placed.length
     pictureStatus='画像 '+date+' ・ '+placedCount+' 点'+(skipped?'（見送り '+skipped+'）':'')
     if(placedCount){
      Object.assign(result.patch,{assets,overlays})
      for(const c of placed)result.changes.push({time:(c.startMs/1000).toFixed(2),labels:'ワンポイント画像',text:c.file,color:'#84E6D6'})
      result.changes.sort((x,y)=>Number(x.time)-Number(y.time))
     }
    }catch(err){pictureStatus='画像見送り ・ '+err.message}
    if(job.signal.aborted)return
   }
   for(const item of result.changes){
    const line=document.createElement('div'),time=document.createElement('small'),label=document.createElement('b'),text=document.createElement('span')
    time.textContent=item.time+' 秒';label.textContent=item.labels;label.style.color=item.color;text.textContent=item.text
    line.append(time,label,text);list.append(line)
   }
   const {se,fx,board,removedSE,removedFX}=result.counts
   const totals=['構図 '+result.cameraCount,'字幕 '+result.styleCount,'SE '+se,'FX '+fx,'テロップ '+board,'スキップ '+result.skipped]
   if(pictureStatus)totals.push(pictureStatus)
   if(result.patch.cameraHits)totals.push('ズーム '+result.patch.cameraHits.filter(h=>h.director).length)
   if(a.skill)totals.unshift(settings.director)
   if(result.replaced+removedSE+removedFX)totals.push('置換　キー '+result.replaced+' / SE '+removedSE+' / FX '+removedFX)
   status.textContent=totals.join('　')
   proposal=result;apply.disabled=!(placedCount||result.cameraCount||result.styleCount||se||fx||board||result.patch.cameraHits)
  }catch(err){if(!job.signal.aborted)status.textContent=err.message}
  finally{form.inert=false;task=null;$('DirGradeBuild').disabled=$('DirScope').disabled=$('DirPreview').disabled=false}
 }
 apply.onclick=()=>{
  const result=review.result()
  if(!result||task||review.busy)return
  try{api.commit(result);box.close()}catch(e){status.textContent=e.message}
 }
}

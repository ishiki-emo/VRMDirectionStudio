import {settings,applySettings} from '../studio-settings.js'
import {copyStill,canvasPNG,stillSize} from '../export/still-copy.js'
import {Vector3,Quaternion,MathUtils} from 'three'
import {motion,validateMotion} from '../avatar/motion.js'
import {validateGrade} from '../look/grading.js'
import {analyze} from '../look/colorist.js'
import {overlayEditor} from '../text/overlay-editor.js'
import {protectBoard} from '../camera/board-framing.js'
import {handheld,handheldPanel,validateHandheld,shakeSettings} from '../camera/handheld.js'
import {moves,spotKeys,viewAt} from '../camera/camera-spots.js'
import {hits,hitInfo,hitGroups,hitAt,validateHits,landings,aimRanges} from '../camera/camera-hits.js'
import {validateBroadcast} from '../text/broadcast.js'
import {validateStyles} from '../text/broadcast-tools.js'
import {prepareAssets,mediaFile,mediaInfo} from '../text/overlay-media.js'
import {validateOverlays} from '../text/overlay-clips.js'
import {colorEditor} from '../look/color-editor.js'
import {aiCamera,adjustCamera} from '../camera/ai-camera.js'
import {faceAt,risk} from '../director/review-shots.js'
import {paintOverlays} from '../text/overlay-art.js'
import {episodeDate} from '../director/director-inserts.js'
import {directorEditor} from '../director/ai-director.js'
import {scriptEditor} from './script-editor.js'
import {headTop} from './short-direction.js'
import {exportDialog} from '../export/export-dialog.js'
import {exportName} from '../export/export-name.js'
import {readSrt,validateSubtitles,subtitleOverlay,subtitlePage} from '../text/subtitles.js'
import {styleEditor,validateStyle} from '../text/subtitle-style.js'
import {emphasisEditor,applyAI} from '../text/emphasis.js'
import {applyEffects} from '../text/caption-fx.js'
import {fontSheet,checkFont} from '../text/font-catalog.js'
import {bakeClip,lipSync,validateLips} from '../avatar/lips.js'
import {timeOptions,periods} from '../stage/lobby-time.js'
import {depthControls,validDepth} from '../camera/timeline-depth.js'
import {timelineFinder} from '../camera/timeline-finder.js'
import {soundEditor} from '../audio/sound-editor.js'
import {loadLibrary,prepareSounds,soundtrack,startSound} from '../audio/timeline-audio.js'
import {mixControls} from '../audio/mix-controls.js'
import {resolveCuts} from './short-tools.js'
import {shortEditor,makeShort,segments} from './shorts.js'
import {timelineLight,validateLighting} from '../look/timeline-light.js'
import {validateMixer,defaults as mixerDefaults} from '../audio/loudness.js'

const {clamp,degToRad,radToDeg,lerp}=MathUtils
const $=id=>document.getElementById('tl'+id)
const modes={ease:'◆',linear:'◇',cut:'■'}
const hint='目盛りをドラッグで移動　・　カメラ行をダブルクリックでキー追加　・　キーをドラッグで移動'
const pad=n=>String(n).padStart(2,'0')
const time=(n,fps)=>pad(Math.floor(n/fps/60))+':'+pad(Math.floor(n/fps)%60)+':'+pad(n%fps)
const fields=['fov','blur','ev','focus']
const validVector=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(x=>Number.isFinite(x)&&Math.abs(x)<1e5)
function validate(p){
 validateLighting(p.lighting)
 if(p.stageY!==undefined&&(!Number.isFinite(p.stageY)||Math.abs(p.stageY)>1000))throw Error('背景の高さが不正です')
 const frame=n=>Number.isInteger(n)&&n>=0&&n<=p.length
 const camera=k=>k&&(k.shake===undefined||Number.isInteger(k.shake)&&k.shake>=0&&k.shake<=100)&&validVector(k.pos,3)&&validVector(k.rot,4)&&Math.abs(Math.hypot(...k.rot)-1)<.001&&
  fields.every(f=>Number.isFinite(k[f]))&&k.fov>=10&&k.fov<=100&&k.blur>=0&&k.blur<=1&&Math.abs(k.ev)<=10&&k.focus>0&&k.focus<=1000&&validDepth(k)&&(k.eyeContact===undefined||typeof k.eyeContact==='boolean')
 if(p?.format!=='MorningStudio/1'||![24,30,60].includes(p.fps)||!frame(p.length)||p.length>3600*p.fps||
    !frame(p.start)||!frame(p.stop)||p.stop<=p.start||!['portrait','wide','screen'].includes(p.aspect)||
    !Array.from(document.getElementById('locationPick').options).some(o=>o.value===p.scene&&o.value!=='import')||typeof p.actor!=='boolean'||!camera(p.base)||!Array.isArray(p.keys)||
    !p.keys.every((k,i)=>camera(k)&&frame(k.at)&&(!i||k.at>p.keys[i-1].at)&&Object.hasOwn(modes,k.mode)))
  throw Error('プロジェクトの形式またはキーの値が不正です')
 if(p.timeOfDay!==undefined&&!periods.includes(p.timeOfDay))throw Error('時間帯が不正です')
 if(p.decor!==undefined&&p.decor!=='newyear')throw Error('部屋の飾りが不正です')
 validateSubtitles(p.subtitles)
 validateStyle(p.subtitleStyle)
 validateMotion(p)
 validateGrade(p.grade)
 validateOverlays(p.overlays)
 validateBroadcast(p.broadcast)
 validateHandheld(p.handheld)
 validateHits(p.cameraHits)
 if(p.avoidBoard!==undefined&&typeof p.avoidBoard!=='boolean')throw Error('テロップの顔回避設定を確認してください')
 validateStyles(p)
 validateMixer(p.mixer)
}

// One project per background. A camera is relative to the current head, or world space without a VRM.
export function timeline(cam,canvas,fx,visitor,artist,resize,resetInput,renderScene,floor){
 const body=document.body,root=document.getElementById('timeline'),lane=$('Lane'),lens=fx.lens
 const anchor=new Vector3(),held=new Set(),sessions=new Map()
 const styles=styleEditor($,()=>project,remember,pause)
 const captions=subtitleOverlay(styles)
 let outputSize=null,eyeContact=false
 const finder=timelineFinder($,cam,mark)
 let original,project,clip,frame=0,dirty=false,playing=false,loop=false,muted=false,busy=false
 let guide=1
 let alternate,vertical=false,recipe
 let undo=[],redo=[],zoom=1,offset=0,gesture,turn,audio,source,clock,epoch,origin,copied
 const active=()=>!!original
 const lighting=timelineLight($,root,()=>project,recordUndo,fx)
 const scene=()=>document.getElementById('locationPick').value
 const sessionId=()=>scene().replace(/-astra$/,'')+':'+(visitor.model?visitor.costume??'custom':'empty')
 const period=document.getElementById('lobbyTime'),decor=document.getElementById('roomDecor')
 const stageButton=floor.button('tlStageY',$('Look'),document.getElementById('timeline'),y=>{
  if(busy||performer.recording||exporter.active)return false
  remember();project.stageY=y;return true
 },()=>!busy&&!performer.recording&&!exporter.active)
 timeOptions($('TimeOfDay'))
 $('TimeOfDay').onchange=()=>{
  if(busy||performer.recording||exporter.active){$('TimeOfDay').value=period.value;return}
  remember()
  project.timeOfDay=$('TimeOfDay').value
  syncLook()
  $('TimeOfDay').blur()
 }
 const decorNow=()=>!decor.hidden&&decor.value!=='none'?decor.value:undefined
 $('Decor').onchange=()=>{
  if(busy||performer.recording||exporter.active){$('Decor').value=decor.value;return}
  remember()
  project.decor=$('Decor').value==='none'?undefined:$('Decor').value
  syncLook()
  $('Decor').blur()
 }
 function syncLook(){
  $('Decor').hidden=decor.hidden
  if(!decor.hidden){
   decor.value=$('Decor').value=project.decor??'none'
   decor.dispatchEvent(new Event('change'))
  }
  $('TimeOfDay').hidden=period.hidden
  if(!period.hidden){
   period.value=$('TimeOfDay').value=project.timeOfDay??'morning'
   period.dispatchEvent(new Event('change'))
  }
  if(project.program&&project.scene!==scene())project.program.stage=scene()
  project.scene=scene()
  $('Look').hidden=['0','1','2','3','4'].includes(scene())
  stageButton.hidden=$('Look').hidden
  if(!stageButton.hidden)floor.apply(project.stageY??=floor.value)
  $('Look').textContent=scene().endsWith('-astra')?'✦ Astra ⇄':'Original ⇄'
 }
 function switchLook(id){
  const pick=document.getElementById('locationPick')
  pick.value=id;pick.dispatchEvent(new Event('change'))
 }
 $('Look').onclick=()=>{
  if(busy||performer.recording||exporter.active)return
  switchLook(scene().endsWith('-astra')?scene().slice(0,-6):scene()+'-astra')
  syncLook()
 }
 const message=s=>$('Status').textContent=s
 const depth=depthControls($,fx,mark,pause,message,()=>project?.actor,()=>!!outputSize)
 const syncWords=emphasisEditor($,()=>project,remember,draw,n=>{
  if(dirty){message('未登録の構図を K で登録してください');return false}
  seek(n)
 },message,cue=>{
  if(dirty)return message('未登録の構図を K で登録してください')
  const start=Math.ceil(cue.startMs*project.fps/1000)
  if(start<project.start||start>=project.stop)return message('字幕の開始が再生区間外です')
  seek(start);previewEnd=Math.min(project.stop,Math.ceil(cue.endMs*project.fps/1000));play()
 },styles.style)
 let previewEnd,hitReturn
 const color=colorEditor($,canvas,fx,()=>project,remember,resize,message,n=>{
  if(dirty){message('未登録の構図を K で登録してください');return}
  seek(n)
 },active)
 const stamp=n=>time(n,project.fps)
 const selected=()=>project.keys.find(k=>k.at===frame)
 const activeKey=()=>project.keys.findLast(k=>k.at<=frame)??project.base
 const span=()=>project.length/zoom
 const width=()=>Math.max(1,lane.clientWidth-32)
 const x=n=>16+(n-offset)*width()/span()
 const at=e=>clamp(Math.round(offset+(e.clientX-lane.getBoundingClientRect().left-16)*span()/width()),0,project.length)
 const context=()=>audio??=new AudioContext()
 applySettings()
 if(location.hostname==='127.0.0.1'&&/^\/[a-f0-9]{36}\/$/.test(location.pathname)){
  $('Director').hidden=false
  $('SrtMake').hidden=false
  $('YouTubeOpen').hidden=!settings.youtube
  $('YouTubeOpen').onclick=()=>{pause();window.open('youtube','_blank','noopener')}
 }
 const mixBuffer=()=>project.sounds?.length||clip?soundtrack(project,clip?.buffer,context()):null
 const mixer=mixControls($,{project:()=>project,buffer:mixBuffer,remember:recordUndo,adjust:m=>source?.adjust(m),run,message})
 const mix=soundEditor($,root,{project:()=>project,frame:()=>frame,context,pause,draw,resize,remember,message,run,preview,
  secondsPerPixel:()=>span()/project.fps/width()})
 for(const id of ['tlColorTab','tlFxTab','lipEdit','mcEdit'])document.getElementById(id).addEventListener('click',()=>{
  if(mix.open)mix.show(false)
 },true)
 const overlays=overlayEditor($,root,cam,visitor,{
  flashSound:mix.flash,opening(){if(mix.open)mix.show(false)},
  project:()=>project,frame:()=>frame,playing:()=>playing,dirty:()=>dirty,
  msPerPixel:()=>span()*1000/project.fps/width(),pause,seek,draw,resize,remember,message,run,
  preview
 })
 function preview(c){
  if(!c||dirty)return message('未登録の構図を K で登録してください')
  const n=Math.max(project.start,Math.floor(c.startMs*project.fps/1000+1e-7))
  const end=Math.min(project.stop,Math.ceil(c.endMs*project.fps/1000))
  if(n>=end)return message('クリップが再生区間外です')
  seek(n);previewEnd=end;play()
 }
 const progress=n=>message('口パクをベイク中　'+n+'%')
 const lips=lipSync(visitor,root,{project:()=>project,time:()=>frame/project.fps,clip:()=>clip,draw,remember,run,progress,message,
  remap:()=>performer.refreshMapping(),canTest:()=>!busy&&!playing&&!performer.recording&&!outputSize})
 const performer=motion(visitor,root,{
  project:()=>project,time:()=>frame/project.fps,angle:()=>cam.rotation.y,draw,resize,pause,remember,
  start(){held.clear();turn=null;lips.restore();remember();loop=false;$('Loop').classList.remove('primary');seek(project.start);play()}
 })
 function capture(includeShake=true){
  return {pos:cam.position.clone().sub(anchor).toArray(),rot:cam.quaternion.toArray(),fov:cam.fov,blur:lens.blur,ev:lens.ev,focus:lens.focus,
   eyeContact,shake:includeShake?activeKey().shake:undefined,fStop:lens.fStop,optical:lens.optical,manualFocus:lens.manualFocus}
 }
 function fresh(){
  return {format:'MorningStudio/1',scene:scene(),grade:color.newGrade(),timeOfDay:period.hidden?undefined:period.value,decor:decorNow(),actor:!!visitor.model,aspect:'wide',fps:30,length:1800,start:0,stop:1800,base:{...capture(false),eyeContact:false},keys:[]}
 }
 function restoreView(){
  const {a,b,t,next}=viewAt(project,frame,cam)
  cam.position.add(anchor)
  lens.ev=lerp(a.ev,b.ev,t)
  eyeContact=!!(next===0?project.base:a).eyeContact
  depth.restore(a,b,t)
  refreshCamera()
 }
 function refreshCamera(){
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
  depth.refresh(-anchor.clone().applyMatrix4(cam.matrixWorldInverse).z)
  if(!outputSize)finder.readout()
  if(document.activeElement!==$('Fov'))$('Fov').value=+cam.fov.toFixed(1)
  if(document.activeElement!==$('Roll'))$('Roll').value=+radToDeg(cam.rotation.z).toFixed(1)
 }
 function layout(){
  const rect=$('Preview').getBoundingClientRect()
  const ratio=project.aspect==='wide'?16/9:project.aspect==='portrait'?9/16:original.aspect
  const h=Math.max(1,Math.min(rect.height-16,(rect.width-16)/ratio)),w=h*ratio
  captions.layout(w,h,outputSize);overlays.layout(w,h);finder.layout(w,h,!!outputSize)
  canvas.style.cssText='width:'+w+'px;height:'+h+'px;left:'+(rect.x+(rect.width-w)/2)+'px;top:'+(rect.y+(rect.height-h)/2)+'px'
  draw()
  color.layout()
  if(outputSize)return outputSize
  const scale=Math.min(Math.max(1,devicePixelRatio),Math.sqrt(2304000/(w*h)))
  return [Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale))]
 }
 function open(prepared){
  if(document.getElementById('load').disabled)return
  resetInput();copied=null
  original={pos:cam.position.clone(),rot:cam.quaternion.clone(),fov:cam.fov,aspect:cam.aspect,lens:{...lens}}
  loadLibrary(context()).catch(e=>message('標準の効果音を読み込めませんでした ・ '+e.message))
  body.setAttribute('data-edit','')
  lens.enabled=lens.fixed=true
  anchor.set(0,0,0);visitor.head(anchor)
  const session=sessions.get(sessionId())
  alternate=prepared?null:session?.alternate;vertical=prepared?false:session?.vertical??false;recipe=prepared?null:session?.recipe
  project=session?.project??fresh();clip=session?.clip;frame=session?.frame??0
  undo=session?.undo??[];redo=session?.redo??[]
  if(prepared){
   if(session)remember()
   project=prepared.timeline;clip=prepared.audio;frame=0
   $('Resolution').value=prepared.resolution
  }
  $('Preset').replaceChildren(new Option('✦ おまかせ構図を試す',''),...Array.from(document.getElementById('story').options,o=>new Option(o.text,o.value)))
  $('Preset').disabled=!project.actor
  $('Center').hidden=!project.actor
  $('Ink').hidden=!project.actor
  $('Ink').append(document.getElementById('inkControls'))
  $('Cel').hidden=!project.actor
  $('Cel').append(document.getElementById('shadeEditor'))
  $('Cel').append(document.getElementById('haloEditor'))
  $('Cel').append(document.getElementById('eyeEditor'))
  $('Sweep').hidden=!project.actor
  $('Sweep').append(document.getElementById('sweepEditor'))
  lighting.open(!prepared)
  if(!period.hidden)project.timeOfDay=period.value
  if(!decor.hidden)project.decor=decorNow()
  if(!prepared&&floor.value!==undefined)project.stageY=floor.value
  setMode(mode)
  init()
 }
 const shake=handheld(cam,lens),syncShake=handheldPanel($,()=>project,recordUndo),hitPivot=new Vector3()
 function init(){
  lighting.sync()
  syncShake()
  updateSaveButton()
  $('Short').hidden=vertical;$('Swap').hidden=!alternate
  $('Swap').textContent=vertical?'マスターへ':'縦版へ'
  syncLook()
  offset=0;zoom=1;muted=false;dirty=false
  $('Aspect').value=project.aspect;$('FPS').value=project.fps+' fps'
  $('Preset').value=''
  mixer.init();mix.init();overlays.init();color.init();styles.init();lips.init();performer.init();resize();seek(frame);draw();message(hint)
 }
 function close(){
  if(busy)return
  visitor.materials.flash()
  depth.cancel();ai.close();pause();lips.restore();performer.close();held.clear();gesture=turn=null
  sessions.set(sessionId(),{project,clip,frame,undo,redo,alternate,vertical,recipe})
  color.close()
  lighting.close()
  document.getElementById('inkHome').append(document.getElementById('inkControls'))
  document.getElementById('shadeControls').append(document.getElementById('shadeEditor'))
  document.getElementById('shadeControls').append(document.getElementById('haloEditor'))
  document.getElementById('shadeControls').append(document.getElementById('eyeEditor'))
  document.getElementById('shadeControls').append(document.getElementById('sweepEditor'))
  body.removeAttribute('data-edit')
  cam.position.copy(original.pos);cam.quaternion.copy(original.rot);cam.fov=original.fov
  Object.assign(lens,original.lens);original=null;resetInput();resize();cam.updateMatrixWorld()
 }
 document.getElementById('timelineOpen').onclick=()=>open()
 $('Close').onclick=close
 // Published takes are immutable. Share the large frame arrays across undo entries.
 function snapshot(){
  const {takes,subtitles,grade,assets,soundAssets,...edit}=project
  const copy={...structuredClone(edit),takes,subtitles,grade,assets,soundAssets}
  projectSources.set(copy,projectFile(project))
  return {project:copy,frame,clip,inspection:inspected?project.cameraHits?.indexOf(inspected):-1}
 }
 function remember(){
  pause();recordUndo()
 }
 function recordUndo(){
  mixer.reset()
  undo.push(snapshot());if(undo.length>80)undo.shift()
  redo=[]
  $('Undo').disabled=false;$('Redo').disabled=true
 }
 function history(from,to){
  if(!from.length)return
  const editingLips=!document.getElementById('lipPanel').hidden
  const editingStyle=!$('Style').hidden
  pause();to.push(snapshot())
  const state=from.pop()
  ;({project,frame,clip}=state)
  init()
  if(state.inspection>=0){inspected=project.cameraHits[state.inspection];syncHit()}
  if(editingLips&&project.actor)document.getElementById('lipTab').click()
  if(editingStyle)$('StyleTab').click()
 }
 $('Undo').onclick=()=>history(undo,redo)
 $('Redo').onclick=()=>history(redo,undo)
 function pause(){
  previewEnd=undefined
  hitReturn=undefined
  if(source){source();source=null}
  playing=false;$('Play').textContent='▶'
  if(!$('Style').hidden)captions.show(project.subtitles,frame,project.fps)
  if(performer.recording)lips.restore()
  performer.finish()
 }
 function play(){
  if(playing){pause();return}
  if(frame<project.start||frame>=project.stop)seek(project.start)
  if((clip&&!muted)||project.sounds?.length){
   const ctx=context()
   ctx.resume().catch(()=>{pause();message('音声を再生できません')})
   // Live preview applies adjustable bus gains after each clip's fade.
   const track=soundtrack({...project,mixer:undefined},muted?null:clip?.buffer,ctx)
   clock=()=>ctx.currentTime;epoch=clock()
   source=startSound(ctx,track,epoch,frame/project.fps,Math.min(project.stop,previewEnd??Infinity)/project.fps,project.mixer)
  }else{clock=()=>performance.now()/1000;epoch=clock()}
  origin=frame;playing=true;$('Play').textContent='Ⅱ';seek(frame,true)
 }
 function seek(n,running=false){
  inspected=null
  if(depth.picking)depth.cancel()
  if(!running)pause()
  if(dirty)message(hint)
  frame=clamp(Math.round(n),0,project.length);dirty=false
  restoreView()
  if(frame<offset||frame>offset+span()){
   offset=clamp(frame-span()*(running?.08:.5),0,project.length-span());draw()
  }
  cursor()
 }
 function cursor(){
  const cue=captions.show(project.subtitles,frame,project.fps,!playing)
  if(!outputSize){syncWords(frame,cue);color.frame(frame)}
  $('Cursor').style.left=x(frame)+'px';$('Time').textContent=stamp(frame)
  const key=selected()
  $('KeyInfo').textContent=dirty?'未登録':key?'◆ '+(project.keys.indexOf(key)+1)+' / '+project.keys.length:project.keys.length+' キー'
  $('Add').textContent=key?'◆ キーを更新　K':'◆ キーを追加　K'
  $('Delete').disabled=!key
  $('EyeContact').hidden=!project.actor
  $('EyeContact').disabled=!visitor.canGaze
  $('EyeContact').classList.toggle('primary',eyeContact)
  $('EyeContact').setAttribute('aria-pressed',String(eyeContact))
  $('EyeContact').textContent=!visitor.canGaze?'視線未対応':'カメラ目線 '+(eyeContact?'ON':'OFF')
  $('Curve').disabled=!key
  syncKeyShake(key)
  syncHit()
  $('Curve').value=key?.mode??'ease'
  for(const button of $('Keys').children)button.classList.toggle('selected',+button.dataset.at===frame)
 }
 function mark(source='manual'){pause();dirty=source;refreshCamera();cursor();message('構図を変更中　K で登録してください。再生やシークで未登録の変更は戻ります。')}
 function add(paste=null){
  remember()
  const old=selected()
  const k={...(paste??capture()),at:frame,mode:paste?.mode??old?.mode??'ease'}
  if(!paste&&!old)delete k.shake
  delete k.director
  if(old)project.keys[project.keys.indexOf(old)]=k
  else{project.keys.push(k);project.keys.sort((a,b)=>a.at-b.at)}
  dirty=false;restoreView();draw();message(hint)
 }
 function remove(){
  if(!selected())return
  remember();project.keys=project.keys.filter(k=>k.at!==frame);seek(frame);draw()
 }
 $('Add').onclick=()=>add();$('Delete').onclick=remove
 $('EyeContact').onclick=()=>{
  pause()
  const key=selected()
  eyeContact=!eyeContact
  if(!key||dirty)return mark()
  remember();delete key.director;key.eyeContact=eyeContact;draw()
  message('このキーからカメラ目線を'+(eyeContact?'オン':'オフ')+'にしました。')
 }
 let changingShake=null
 function syncKeyShake(key){
  const value=activeKey().shake
  $('KeyShake').disabled=!key
  $('KeyShake').value=value===undefined?'inherit':value?'on':'off'
  $('KeyStrength').disabled=!key||!value
  $('KeyStrength').value=value||project.handheld?.strength||48
  $('KeyAmount').textContent=value?value+'%':'—'
  $('ShakeHint').textContent=key?'次のキーまで適用。速さと細かな振動は全体と共通です。':'キーを選択、または K で追加して設定します。'
 }
 function editKeyShake(value){
  const key=selected()
  if(!key)return
  if(changingShake!==key)remember()
  delete key.director
  if(value===undefined)delete key.shake
  else key.shake=value
  draw()
 }
 $('KeyShake').onchange=e=>editKeyShake(e.target.value==='inherit'?undefined:e.target.value==='off'?0:project.handheld?.strength||48)
 $('KeyStrength').oninput=e=>{editKeyShake(+e.target.value);changingShake=selected()}
 $('KeyStrength').onchange=$('KeyStrength').onblur=()=>{changingShake=null}
 const hitFrame=h=>Math.round(h.startMs*project.fps/1000)
 let inspected=null
 const currentHit=()=>inspected&&frame===peakFrame(inspected)&&project.cameraHits?.includes(inspected)?inspected:project.cameraHits?.find(h=>hitFrame(h)===frame)
 const peakFrame=h=>clamp(Math.round((h.startMs+(h.endMs-h.startMs)*landings[h.type][0])*project.fps/1000),hitFrame(h),project.length-1)
 function inspect(h){
  if(!h||busy||dirty||playing||performer.recording)return
  seek(peakFrame(h));inspected=h;syncHit()
 }
 const presets={bust:[50,33,40,0],close:[50,39,65,0],left:[32,41,50,0],right:[68,41,50,0],eyes:[50,47,125,0],comic:[41,42,83,12]}
 const aimKeys=Object.keys(aimRanges)
 const aimInputs={}
 function syncAim(h){
  const enabled=h&&project.actor&&Object.hasOwn(landings,h.type)
  $('Aim').hidden=!enabled
  if(!enabled)return
  $('AimPeak').textContent=inspected===h?'開始に戻る':'山で停止'
  $('AimAdjust').hidden=!h.aim
  $('AimPreset').value=h.aim?Object.keys(presets).find(k=>aimKeys.every((key,i)=>h.aim[key]===presets[k][i]))??'custom':''
  if(h.aim)for(const key of aimKeys){
   aimInputs[key].value=h.aim[key]
   $('AimValue'+key).textContent=h.aim[key]+(key==='roll'?'°':'%')
  }
 }
 $('AimPeak').onclick=()=>{
  const h=currentHit()
  if(h&&inspected===h)seek(hitFrame(h))
  else inspect(h)
 }
 $('AimPreset').onchange=e=>{
  const h=currentHit(),values=presets[e.target.value]
  if(!h||busy||dirty||playing||performer.recording)return syncAim(h)
  remember()
  delete h.director
  if(values)h.aim=Object.fromEntries(aimKeys.map((key,i)=>[key,values[i]]))
  else delete h.aim
  inspect(h)
 }
 for(const [key,label] of Object.entries({x:'左右',y:'上下',size:'顔の高さ',roll:'傾き'})){
  const row=document.createElement('div')
  row.className='pair'
  row.innerHTML='<label for="tlAim'+key+'">'+label+'</label><input id="tlAim'+key+'" type="range"><output id="tlAimValue'+key+'"></output>'
  $('AimSliders').append(row)
  const input=aimInputs[key]=$('Aim'+key)
  ;[input.min,input.max]=aimRanges[key]
  let editing
  input.oninput=()=>{
   const h=currentHit()
   if(!h?.aim||busy||dirty||playing||performer.recording)return syncAim(h)
   const v=+input.value
   if(editing!==h){remember();editing=h}
   delete h.director
   h.aim[key]=v
   if(inspected!==h)inspect(h)
   else syncAim(h)
  }
  input.onchange=input.onblur=()=>{editing=null}
 }
 let editingHit,lastHit
 const group=$('HitGroup'),buttons=$('HitButtons')
 for(const name of Object.keys(hitGroups))group.add(new Option(name,name))
 function showGroup(){
  for(const b of buttons.children)b.hidden=!Object.hasOwn(hitGroups[group.value],b.dataset.effect)
 }
 group.onchange=showGroup
 function syncHit(){
  const h=currentHit()
  if(playing&&!h&&!lastHit)return
  if(h&&h!==lastHit&&!playing){
   group.value=Object.keys(hitGroups).find(g=>Object.hasOwn(hitGroups[g],h.type))
   showGroup()
  }
  lastHit=h
  syncAim(h)
  $('HitRemove').disabled=$('HitReplay').disabled=!h
  $('HitReverse').disabled=!h||!hitInfo[h.type][3]
  $('HitReverse').checked=!!h?.reverse
  for(const b of buttons.children)b.setAttribute('aria-pressed',String(h?.type===b.dataset.effect))
  $('HitNote').textContent=h?hits[h.type]+' ・ '+hitInfo[h.type][2]+'。ボタンで置換。':'現在位置に追加。水色のバーをドラッグで移動。'
  $('HitPower').disabled=!!h?.aim&&!['bounce','recoil','twist'].includes(h.type)
  if(!h)return
  $('HitPower').value=h.strength;$('HitValue').textContent=h.strength+'%'
  const duration=h.endMs-h.startMs
  const list=$('HitLength')
  if(!Array.from(list.options).some(o=>+o.value===duration))list.add(new Option(duration+' ms',duration))
  list.value=duration
 }
 for(const [type,label] of Object.entries(hits)){
  const b=document.createElement('button')
  b.textContent=label;b.dataset.effect=type;$('HitButtons').append(b)
  b.title=hitInfo[type][2]+' ・ 推奨 '+hitInfo[type][1]/1000+' 秒'
  b.onmouseenter=()=>{$('HitNote').textContent=b.title}
  b.onmouseleave=()=>syncHit()
  b.onclick=()=>{
   if(busy||performer.recording||dirty)return message('収録を止め、仮構図を登録または解除してください')
   if(inspected&&currentHit()===inspected)seek(hitFrame(inspected))
   if(frame>=project.length)return message('終端より前に移動してください')
   const startMs=Math.round(frame*1000/project.fps)
   const list=(project.cameraHits??[]).filter(h=>hitFrame(h)!==frame)
   if(list.length>=1000)return message('カメラ効果は1000件までです')
   remember()
   const duration=$('HitAuto').checked?hitInfo[type][1]:Number($('HitLength').value)
   list.push({type,startMs,endMs:startMs+duration,strength:+$('HitPower').value})
   project.cameraHits=list;draw();message(label+' を配置しました')
  }
 }
 showGroup()
 $('HitReverse').onchange=e=>{
  const h=currentHit()
  if(h&&hitInfo[h.type][3]){remember();delete h.director;h.reverse=e.target.checked;draw()}
 }
 $('HitReplay').onclick=()=>{
  const h=currentHit()
  if(!h||busy||performer.recording||dirty)return message('効果の開始位置を選択し、編集を確定してください')
  const back=hitFrame(h)
  if(back<project.start||back>=project.stop)return message('再生範囲内の効果を選択してください')
  seek(Math.max(project.start,back-Math.round(.25*project.fps)))
  hitReturn=back
  previewEnd=Math.min(project.stop,Math.ceil((h.endMs/1000+.25)*project.fps))
  play()
 }
 $('HitPower').oninput=e=>{
  $('HitValue').textContent=e.target.value+'%'
  const h=currentHit()
  if(!h)return
  if(editingHit!==h)remember()
  editingHit=h;delete h.director;h.strength=+e.target.value
 }
 $('HitPower').onchange=$('HitPower').onblur=()=>{editingHit=null}
 $('HitLength').onchange=e=>{
  $('HitAuto').checked=false
  const h=currentHit()
  if(h){remember();delete h.director;h.endMs=h.startMs+Number(e.target.value);if(inspected===h)inspect(h);draw()}
 }
 $('HitRemove').onclick=()=>{
  const hit=currentHit()
  if(hit){remember();project.cameraHits=project.cameraHits.filter(h=>h!==hit);if(inspected===hit)seek(hitFrame(hit));draw()}
 }
 for(const [move,label] of Object.entries(moves))$('SpotMove').add(new Option(label,move))
 $('SpotInsert').onclick=()=>{
  if(dirty||busy||performer.recording)return message('収録を止め、仮構図を登録または解除してください')
  const move=$('SpotMove').value
  const added=spotKeys(project,frame,+$('SpotLength').value,move)
  if(!added)return message('既存キーに重なるか、尺が足りません。位置か長さを変えてください')
  remember();project.keys.push(...added);project.keys.sort((a,b)=>a.at-b.at)
  seek(frame);draw();message(moves[move]+'を挿入しました。Ctrl+Z でまとめて戻せます')
 }
 $('Curve').onchange=()=>{if(selected()){remember();delete selected().director;selected().mode=$('Curve').value;draw()}}
 $('Preset').onchange=()=>{
  if(!$('Preset').value)return
  const {fov,blur,ev}=artist.frameShot(+$('Preset').value)
  cam.fov=fov;Object.assign(lens,{blur,ev});mark();$('Preset').value=''
 }
 $('Fov').onchange=()=>{cam.fov=clamp(+$('Fov').value,10,100);$('Fov').blur();mark()}
 $('Roll').onchange=()=>{cam.rotation.z=degToRad(clamp(+$('Roll').value,-180,180));$('Roll').blur();mark()}
 $('Aspect').onchange=()=>{
  remember()
  const before=cam.aspect
  project.aspect=$('Aspect').value;resize()
  // Preserve the head's horizontal placement in normalized screen coordinates.
  if(project.actor){
   function reframe(k){
    const rotation=new Quaternion().fromArray(k.rot)
    const v=new Vector3().fromArray(k.pos).applyQuaternion(rotation.clone().invert())
    v.x*=cam.aspect/before
    k.pos=v.applyQuaternion(rotation).toArray()
   }
   const current=capture()
   for(const k of [project.base,...project.keys,current])reframe(k)
   cam.position.fromArray(current.pos).add(anchor);refreshCamera()
  }
 }
 $('Play').onclick=play
 $('Loop').onclick=()=>{loop=!loop;$('Loop').classList.toggle('primary',loop)}
 $('Mute').onclick=()=>{const resume=playing;pause();muted=!muted;$('Mute').classList.toggle('primary',muted);if(resume)play()}
 $('Home').onclick=()=>seek(project.start);$('Last').onclick=()=>seek(project.stop)
 $('Prev').onclick=()=>seek(frame-1);$('Next').onclick=()=>seek(frame+1)
 $('Back').onclick=()=>seek(project.keys.findLast(k=>k.at<frame)?.at??0)
 $('Forward').onclick=()=>seek(project.keys.find(k=>k.at>frame)?.at??project.length)
 function range(start,stop){
  if(start>=stop){message('IN は OUT より前に設定してください');return}
  remember();Object.assign(project,{start,stop});draw()
 }
 $('In').onclick=()=>range(frame,project.stop)
 $('Out').onclick=()=>range(project.start,frame)
 $('Reset').onclick=()=>range(0,project.length)
 $('Length').onchange=()=>{
  const n=Math.round(clamp(+$('Length').value,.1,3600)*project.fps)
  if(project.takes?.some(t=>t.frames.at(-1)[0]>n/project.fps)){message('演技より短い長さにはできません');draw();return}
  if(n<(project.keys.at(-1)?.at??0)){message('末尾のキーを移動または削除してください');draw();return}
  if(project.cameraHits?.some(h=>hitFrame(h)>=n)){message('末尾のカメラ効果を移動または削除してください');draw();return}
  remember();project.length=n;project.start=0;project.stop=n;init()
 }
 $('FPS').onchange=()=>{
  const fps=parseInt($('FPS').value),map=n=>Math.round(n*fps/project.fps)
  const starts=(project.cameraHits??[]).map(h=>map(hitFrame(h)))
  if(new Set(starts).size!==starts.length||starts.some(t=>t>=map(project.length))){
   $('FPS').value=project.fps+' fps';message('変更後にカメラ効果の開始位置が重なるか、尺を超えます');return
  }
  if(map(project.start)===map(project.stop)||project.keys.some((k,i,a)=>i&&map(k.at)===map(a[i-1].at))){
   $('FPS').value=project.fps+' fps';message('変更後にキーまたは IN / OUT が重なるため変更できません');return
  }
  remember()
  frame=map(frame);for(const k of project.keys)k.at=map(k.at)
  for(const [i,h] of (project.cameraHits??[]).entries()){
   const duration=h.endMs-h.startMs
   h.startMs=Math.round(starts[i]*1000/fps);h.endMs=h.startMs+duration
  }
  for(const f of ['length','start','stop'])project[f]=map(project[f])
  project.fps=fps;init()
 }

 // Peaks are cached at import, so seeking does not rescan the recording.
 function wave(){
  if(!clip)return ''
  const {peaks}=clip
  let path=''
  for(let i=0;i<width();i++){
   const index=f=>Math.floor((offset+span()*f/width())/project.length*peaks.length)
   const a=index(i),b=Math.min(peaks.length,Math.max(a+1,index(i+1)))
   let h=0
   for(let j=a;j<b;j++)h=Math.max(h,peaks[j])
   h=Math.max(1,Math.round(h*27))
   path+='M'+(i+16)+' '+(65-h)+'v'+h*2
  }
  return '<path stroke="#72dfc8" d="'+path+'"/>'
 }
 function draw(){
  const {length,start,stop,fps,keys}=project
  const count=project.subtitles?.length??0
  $('SrtBtn').textContent=count?'字幕 SRT ・ '+count+'件':'＋ 字幕 SRT'
  $('SrtOut').hidden=!count
  $('SrtClear').hidden=!count
  offset=clamp(offset,0,length-span())
  const step=[1,2,5,10,15,...[1,2,5,10,15,30,60,120,300,600,1800,3600].map(s=>s*fps)].find(s=>s*width()/span()>=72)??length
  let graph='<rect width="100%" height="34" fill="#1d2934"/><rect y="35" width="100%" height="60" fill="#123139"/><rect y="96" width="100%" height="48" fill="#25262b"/>'
  for(let n=Math.ceil(offset/step)*step;n<=offset+span();n+=step){
   const left=x(n),label=stamp(n)
   const align=left>lane.clientWidth-55?'end':'start'
   graph+='<path stroke="#ffffff22" d="M'+left+' 27V144"/><text text-anchor="'+align+'" x="'+left+'" y="28">'+(step%fps?label:label.slice(0,5))+'</text>'
  }
  if(keys.length)graph+='<path stroke="#df9c57" stroke-width="2" d="M'+x(keys[0].at)+' 120 H'+x(keys.at(-1).at)+'"/>'
  $('Graph').innerHTML=graph+wave()+lips.graph(x,width(),offset,span())
  if(root.hasAttribute('data-motion')){
   let id=project.take
   const segments=[]
   while(id){
    const t=project.takes.find(t=>t.id===id)
    const start=x(t.frames[0][0]*fps),end=x(t.frames.at(-1)[0]*fps)
    segments.unshift('<rect x="'+start+'" y="147" width="'+Math.max(1,end-start)+'" height="28" rx="4" fill="'+(id===project.take?'#694da1':'#403458')+'"/><text x="'+(start+5)+'" y="165">T'+id+'</text>')
    id=t.parent
   }
   $('Graph').insertAdjacentHTML('beforeend',segments.join(''))
  }
  const left=x(start),right=x(stop)
  $('Shade').style.background='linear-gradient(to right,#05090d99 '+left+'px,transparent '+left+'px '+right+'px,#05090d99 '+right+'px)'
  $('Start').style.left=(left-16)+'px';$('Stop').style.left=right-10+'px'
  $('Keys').replaceChildren()
  for(const [i,h] of (project.cameraHits??[]).entries()){
   const left=x(hitFrame(h)),end=x(h.endMs*fps/1000)
   if(end<0||left>lane.clientWidth)continue
   const b=document.createElement('button')
   b.className='hit';b.dataset.hit=i;b.textContent=hits[h.type]
   b.title=stamp(hitFrame(h))+'　'+hits[h.type]+'　'+h.strength+'%　ドラッグで移動'
   b.style.left=left+'px';b.style.width=Math.max(9,end-left)+'px';$('Keys').append(b)
  }
  for(const k of keys){
   if(k.at<offset||k.at>offset+span())continue
   const b=document.createElement('button')
   b.className='key';b.dataset.at=k.at;b.textContent=modes[k.mode];b.title=stamp(k.at)+(k.eyeContact?'　カメラ目線 ON':'')+
    (k.shake===undefined?'':'　手ブレ '+(k.shake?k.shake+'%':'OFF'))+(Object.hasOwn(moves,k.spot)?'　'+moves[k.spot]:'')+'　ドラッグで移動'
   b.style.left=x(k.at)+'px';$('Keys').append(b)
  }
  $('Name').textContent=clip?.name??'♫　音声';$('Name').title=clip?.name??''
  $('Drop').hidden=!!clip;$('Mute').disabled=!clip;$('Mute').classList.toggle('primary',muted)
  $('Length').disabled=!!clip;$('Length').value=+(length/fps).toFixed(3)
  $('From').textContent=stamp(start);$('To').textContent=stamp(stop);$('End').textContent='/ '+stamp(length)
  $('Pan').max=Math.ceil(length-span());$('Pan').value=offset;$('Pan').disabled=zoom===1
  overlays.draw(x)
  mix.draw(x)
  $('Undo').disabled=!undo.length;$('Redo').disabled=!redo.length
  cursor()
 }
 function magnify(factor,pivot=frame){
  const ratio=clamp((pivot-offset)/span(),0,1)
  zoom=clamp(zoom*factor,1,Math.max(1,project.length/8))
  offset=pivot-span()*ratio;draw()
 }
 $('Plus').onclick=()=>magnify(2);$('Minus').onclick=()=>magnify(.5);$('Fit').onclick=()=>magnify(0)
 $('Pan').oninput=()=>{offset=+$('Pan').value;draw()}
 lane.onwheel=e=>{e.preventDefault();magnify(e.deltaY<0?1.5:1/1.5,at(e))}
 lane.onpointerdown=e=>{
  if(e.target===$('Drop')||e.button!==0)return
  pause();lane.setPointerCapture(e.pointerId)
  const hit=project.cameraHits?.[e.target.dataset.hit]
  if(hit){
   gesture={hit,left:e.clientX,initial:hitFrame(hit),changed:false}
   $('Hits').open=true;seek(hitFrame(hit));return
  }
  const key=project.keys.find(k=>k.at===Number(e.target.dataset.at))
  const handle=e.target===$('Start')?'start':e.target===$('Stop')?'stop':null
  gesture={key,handle,left:e.clientX,initial:key?.at??project[handle],changed:false}
  if(key)seek(key.at)
  else if(!handle)seek(at(e))
 }
 lane.onpointermove=e=>{
  if(!gesture||!lane.hasPointerCapture(e.pointerId))return
  const {key,handle,hit,left,initial}=gesture
  if(!key&&!handle&&!hit){seek(at(e));return}
  let n=clamp(initial+Math.round((e.clientX-left)*span()/width()),0,project.length-(hit?1:0))
  if(hit&&project.cameraHits.some(h=>h!==hit&&hitFrame(h)===n))return
  if(key&&project.keys.some(k=>k!==key&&k.at===n))return
  if(!gesture.changed){
   if(n===initial)return
   remember();gesture.changed=true
  }
  if(hit){
   delete hit.director
   const duration=hit.endMs-hit.startMs
   hit.startMs=Math.round(n*1000/project.fps);hit.endMs=hit.startMs+duration
  }else if(key){delete key.director;key.at=n;project.keys.sort((a,b)=>a.at-b.at)}
  else project[handle]=n=handle==='start'?Math.min(n,project.stop-1):Math.max(n,project.start+1)
  seek(n);draw()
 }
 lane.onlostpointercapture=()=>gesture=null
 lane.ondblclick=e=>{const y=e.clientY-lane.getBoundingClientRect().top;if(y>96&&y<144&&!e.target.closest('button'))add()}
 function update(dt){
  // Composing by hand shows the plain lens. The telop correction would pull
  // against a pan to the left; it returns with the registered key.
  guide=dirty==='manual'?Math.max(0,guide-dt*5):1
  lips.restore()
  if(playing){
   const n=origin+Math.floor((clock()-epoch)*project.fps)
   if(n>=previewEnd)seek(hitReturn??previewEnd-1)
   else if(n>=project.stop){frame=project.stop;seek(project.stop);if(loop)play()}
   else if(n!==frame)seek(n,true)
  }else if([...held].some(code=>code.startsWith('Key'))){
   const axis=(a,b)=>Number(held.has(a))-Number(held.has(b))
   const v=new Vector3(axis('KeyD','KeyA'),0,axis('KeyS','KeyW')).applyQuaternion(cam.quaternion)
   v.y+=axis('KeyE','KeyQ')
   cam.position.addScaledVector(v,dt*(held.has('ShiftLeft')?5:held.has('AltLeft')?.22:1.5))
   cam.rotation.z+=axis('KeyZ','KeyX')*dt*.7
   if(dirty!=='manual')mark();else refreshCamera()
  }
  performer.update(dt)
  visitor.materials.flash(project.overlays,frame,project.fps)
  lips.apply()
 }
 // Capture studio shortcuts and camera input only while the editor is open.
 function listen(type,fn){
  window.addEventListener(type,e=>{
   if(!active())return
   if(type==='keydown'&&(e.ctrlKey||e.metaKey)&&e.code==='KeyS')e.preventDefault()
  if($('DirectorBox').open||$('SrtBox').open||exporter.active||$('Fonts').open||$('Register').open||$('ShortBox').open||document.getElementById('spoutBox').open){
    if(type==='keydown'||type==='keyup')e.stopImmediatePropagation()
    if(type==='dragover'||type==='drop')e.preventDefault()
    return
   }
   fn(e)
  },{capture:true,passive:false})
 }
 listen('keydown',e=>{
  e.stopImmediatePropagation()
  if(busy)return
  if(performer.recording){e.preventDefault();if(!e.repeat&&['Escape','Space'].includes(e.code))pause();return}
  if((e.ctrlKey||e.metaKey)&&e.code==='KeyS'){
   e.preventDefault()
   if(!e.repeat){e.target.blur();$(e.shiftKey?'SaveAs':'Save').click()}
   return
  }
  if(e.key==='Escape'&&depth.picking){e.preventDefault();depth.cancel();message(hint);return}
  if(e.key==='Escape'&&!$('Lighting').hidden){e.preventDefault();$('LightDone').click();return}
  if(e.target.matches('input[type=range]')&&/^(Arrow|Home|End|Page)/.test(e.code))return
  if(e.target===$('Words')&&e.code!=='Space'&&!((e.ctrlKey||e.metaKey)&&['KeyZ','KeyY','KeyS'].includes(e.code)))return
  if(e.target.matches('input[type=number],input[type=text],select')){
   if(['Enter','Escape'].includes(e.key))e.target.blur()
   return
  }
  const cmd=e.ctrlKey||e.metaKey
  if(mix.open&&e.code==='Delete'){
   e.preventDefault()
   if(!e.repeat&&!$('MixEdit').hidden)$('MixRemove').click()
   return
  }
  if(!cmd&&!e.altKey&&e.code==='KeyG'){e.preventDefault();if(!e.repeat)finder.toggle();return}
  if(cmd&&e.shiftKey&&e.code==='KeyC'){e.preventDefault();if(!e.repeat)$('Still').click();return}
  if(cmd&&e.code==='KeyC'&&selected()){
   e.preventDefault();copied=structuredClone(selected());message('キーをコピーしました。別の位置で Ctrl+V を押すと貼り付けます。');return
  }
  if(cmd&&e.code==='KeyV'&&copied){e.preventDefault();add(copied);return}
  if(!cmd&&e.code==='KeyF'&&project.actor){e.preventDefault();$('Center').click();return}
  const id=cmd?({KeyZ:e.shiftKey?'Redo':'Undo',KeyY:'Redo',KeyO:'Open'})[e.code]:
   ({Space:'Play',ArrowLeft:e.shiftKey?'Back':'Prev',ArrowRight:e.shiftKey?'Forward':'Next',KeyK:'Add',Delete:'Delete',KeyI:'In',KeyO:'Out',Escape:'Close',Home:'Home',End:'Last'})[e.code]
  if(id){e.preventDefault();if(!e.repeat||e.code.startsWith('Arrow'))$(id).click()}
  else if(!cmd&&/^(Key[WASDQEZX]|AltLeft|ShiftLeft)$/.test(e.code)){
   e.preventDefault();held.add(e.code)
   if(e.code.startsWith('Key'))pause()
  }
 })
 listen('keyup',e=>held.delete(e.code))
 listen('blur',e=>{if(e.target===window){held.clear();turn=null}})
 root.addEventListener('change',e=>{if(e.target.tagName==='SELECT')e.target.blur()})
 let mode='pan'
 function setMode(next){
  mode=next
  for(const b of $('Modes').children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode))
  $('Action').textContent={
   pan:'その場で視線を振る',
   orbit:project.actor?'顔を軸に回り込む':'画面中央を軸に回る',
   roll:'左右に動かして傾ける'
  }[mode]
 }
 for(const b of $('Modes').children)b.onclick=()=>setMode(b.dataset.mode)
 $('Center').onclick=()=>{
  const roll=cam.rotation.z
  if(cam.position.distanceTo(anchor)<.25)cam.position.copy(anchor).addScaledVector(cam.getWorldDirection(new Vector3()),-1)
  cam.lookAt(anchor);cam.rotation.z=roll
  mark()
 }
 listen('contextmenu',e=>{if(e.target===canvas)e.preventDefault()})
 listen('pointerdown',e=>{
  if(performer.recording&&e.target.id!=='mcRecord'){e.preventDefault();e.stopImmediatePropagation();return}
  if(e.target!==canvas)return
  e.preventDefault();e.stopImmediatePropagation()
  if(busy||turn||e.button>2)return
  document.activeElement.blur();pause()
  if(depth.picking&&e.button===0){depth.sample(e);return}
  const action=e.button===1?'slide':e.button===2?(e.altKey?'dolly':'pan'):e.altKey?'orbit':mode
  const pivot=project.actor?anchor:cam.position.clone().addScaledVector(cam.getWorldDirection(new Vector3()),lens.focus)
  canvas.setPointerCapture(e.pointerId)
  turn={id:e.pointerId,x:e.clientX,y:e.clientY,action,pivot}
 })
 listen('pointermove',e=>{
  if(e.target!==canvas||turn?.id!==e.pointerId)return
  e.stopImmediatePropagation()
  const dx=e.clientX-turn.x,dy=e.clientY-turn.y
  if(!dx&&!dy)return
  turn.x=e.clientX;turn.y=e.clientY
  const {action,pivot}=turn
  if(action==='slide'){
   const plane=project.actor?-anchor.clone().applyMatrix4(cam.matrixWorldInverse).z:lens.focus
   const scale=2*Math.max(.2,plane)*Math.tan(degToRad(cam.fov)/2)/canvas.clientHeight
   cam.position.addScaledVector(new Vector3(-dx,dy,0).applyQuaternion(cam.quaternion),scale)
  }else if(action==='dolly'){
   const distance=cam.position.distanceTo(pivot)
   if(distance>.001){
    const next=clamp(distance*Math.exp((dy-dx)*.008),.22,1000)
    cam.position.sub(pivot).multiplyScalar(next/distance).add(pivot)
    if(!project.actor&&!lens.fStop)lens.focus=next
   }
  }else if(action==='roll'){
   cam.rotation.z=MathUtils.euclideanModulo(cam.rotation.z+dx*.004+Math.PI,Math.PI*2)-Math.PI
  }else{
   const orbit=action==='orbit'
   const scale=orbit?.005:cam.fov*.000064
   // Keep the pivot at its original pixel, including off-center and rolled shots.
   const local=orbit?cam.position.clone().sub(pivot).applyQuaternion(cam.quaternion.clone().invert()):null
   cam.rotation.y-=dx*scale
   cam.rotation.x=clamp(cam.rotation.x-dy*scale,-Math.PI/2+.001,Math.PI/2-.001)
   if(orbit)cam.position.copy(local).applyQuaternion(cam.quaternion).add(pivot)
  }
  mark()
 })
 listen('lostpointercapture',e=>{if(turn?.id===e.pointerId)turn=null})
 listen('wheel',e=>{
  if(performer.recording){e.preventDefault();e.stopImmediatePropagation();return}
  if(e.target!==canvas)return
  e.preventDefault();e.stopImmediatePropagation()
  cam.fov=clamp(cam.fov+Math.sign(e.deltaY)*2,10,100);mark()
 })

 async function decode(file){
  const buffer=await context().decodeAudioData(await file.arrayBuffer())
  if(buffer.duration>3600)throw Error('音声は60分以内にしてください')
  const peaks=new Float32Array(Math.ceil(buffer.duration*500))
  let max=.01
  for(let c=0;c<buffer.numberOfChannels;c++){
   const data=buffer.getChannelData(c)
   for(let i=0;i<data.length;i++){
    const j=Math.floor(i*500/buffer.sampleRate),v=Math.abs(data[i])
    if(v>peaks[j])peaks[j]=v
    if(v>max)max=v
   }
  }
  for(let i=0;i<peaks.length;i++)peaks[i]/=max
  return {file,buffer,peaks,name:file.name}
 }
 async function run(task,propagate=false){
  if(busy)return
  pause();busy=true;root.inert=true;message('処理中…')
  try{return await task()}catch(e){message('処理できませんでした　'+e.message);if(propagate)throw e}
  finally{busy=false;root.inert=false}
 }
 function load(file,handle){
  if(!file)return
  if(mediaFile(file.name))return overlays.importFile(file)
  run(async()=>{
   if(/\.srt$/i.test(file.name)){
    const cues=await readSrt(file)
    remember();project.subtitles=cues;project.subtitleDate=episodeDate(file.name)
    const end=Math.ceil(cues.reduce((max,c)=>Math.max(max,c.endMs),0)*project.fps/1000)
    if(!clip&&end>project.length){
     const length=Math.min(end,3600*project.fps)
     if(project.stop===project.length)project.stop=length
     project.length=length
    }
    draw()
    message('字幕を '+cues.length+' 件読み込みました。'+(end>project.length?'尺を超えた字幕は範囲外です。':'')+($('AI').classList.contains('primary')?'AIカメラから読み取り可能です。':''))
   }else if(/\.json$/i.test(file.name)){
    const {timeline:p,audio:a}=JSON.parse(await file.text())
    validate(p)
    if(p.scene.replace(/-astra$/,'')!==scene().replace(/-astra$/,'')||p.actor!==!!visitor.model)throw Error((p.scene==='1'?'オフィス':p.scene==='2'?'冬の朝オフィス':p.scene==='3'?'商店街・年末の朝':p.scene==='4'?'商店街・日常':p.scene==='0'?'勝浦':p.scene)+(p.actor?'・VRMあり':'・VRMなし')+'の撮影画面に戻ってから開いてください')
    let next
    if(a){
     const binary=atob(a.data),bytes=new Uint8Array(binary.length)
     for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i)
     next=await decode(new File([bytes],a.name))
     if(Math.abs(next.buffer.duration*p.fps-p.length)>3)throw Error('音声とタイムラインの長さが一致しません')
    }
    validateLips(p,next)
    await prepareAssets(p)
    await prepareSounds(p,context)
    remember()
    if(p.scene!==scene())switchLook(p.scene)
    project=p;projectSources.set(p,{name:file.name,handle,modified:file.lastModified,size:file.size});clip=next;frame=p.start;init();message('プロジェクトを開きました')
   }else{
    const next=await decode(file)
    const n=Math.max(1,Math.ceil(next.buffer.duration*project.fps))
    if(project.takes?.some(t=>t.frames.at(-1)[0]>n/project.fps))throw Error('音声が収録済みの演技より短いため変更できません')
    if(n<(project.keys.at(-1)?.at??0))throw Error('音声より後のキーを先に移動または削除してください')
    if(project.cameraHits?.some(h=>hitFrame(h)>=n))throw Error('音声より後のカメラ効果を先に移動または削除してください')
    const baked=project.actor?await bakeClip(next,project.lips?.scale??1.1,progress):null
    remember();clip=next;frame=0;project.length=project.stop=n;project.start=0
    if(baked)project.lips=baked
    else delete project.lips
    init()
    if(baked)message('口パクを自動ベイクしました。「口パク」で強さやタイミングを調整できます。')
   }
  })
 }
 function swap(next){
  pause();lips.restore()
  alternate={project,clip,frame,undo,redo,resolution:$('Resolution').value}
  ;({project,clip,frame,undo,redo}=next)
  vertical=!vertical;copied=null
  $('Resolution').value=next.resolution
  init()
 }
 function readyForCut(){
  if(performer.recording||busy||dirty){message('収録を停止し、未登録の構図は K で確定してください');return false}
  pause();if(performer.live)document.getElementById('mcReview').click()
  return true
 }
 async function prepareShort(list,title,style,pictures){
  const saved=frame
  let next
  try{
   const subject={scale:visitor.actorScale,yaw:visitor.root.rotation.y}
   if(style==='pop'&&project.actor&&visitor.model){
    const bone=name=>visitor.model.humanoid.getRawBoneNode(name)?.getWorldPosition(new Vector3())
    const facing=new Vector3()
    subject.track=[]
    // Follow where the performer really stands: sample the recorded take twice a second.
    for(const {from,to} of list)for(let n=from;n<to;n+=Math.max(1,Math.round(project.fps/2))){
     frame=n;restoreView();renderScene(0,n/project.fps)
     const l=bone('leftEye'),r=bone('rightEye')
     if(!l||!r)break
     const eyes=l.clone().lerp(r,.5),axis=l.sub(r)
     const forward=new Vector3(-axis.z,0,axis.x)
     if(forward.dot(eyes.clone().sub(bone('head')))<0)forward.negate()
     if(forward.lengthSq()>1e-6)facing.add(forward.normalize())
     subject.top??=headTop(visitor.model.scene,visitor.model.humanoid.getRawBoneNode('head'),eyes.y)
     subject.track.push([n,eyes.sub(anchor)])
    }
    if(facing.lengthSq()>1e-6)subject.yaw=Math.atan2(facing.x,facing.z)
    if(subject.track.length)subject.eyes=subject.track.reduce((s,[,v])=>s.add(v),new Vector3()).divideScalar(subject.track.length)
    frame=saved;restoreView()
   }
   next=await makeShort(project,clip,list,{context,decode,title,style,subject,pictures,view(n){frame=n;restoreView();return capture()}})
   validate(next.project);validateLips(next.project,next.clip)
  }finally{frame=saved;restoreView()}
  return next
 }
 function finishShort(next,list,summary){
  validate(next.project)
  swap({...next,frame:0,undo:[],redo:[],resolution:'1920'})
  recipe=list
  message(summary?'ショート完成 ・ '+summary:'ショートを作成しました。縦版とマスターは別々に保存できます')
 }
 async function buildShort(list,title,style,pictures){
  finishShort(await prepareShort(list,title,style,pictures),list)
 }
 const shorts=shortEditor($,{build:(list,title,style)=>run(()=>buildShort(list,title,style)),
  prepare:prepareShort,finish:finishShort,voice:()=>clip?.buffer,validate,reviewFrames,paired:()=>!!alternate,
  scale:()=>visitor.actorScale,lenses:()=>!!project.actor&&!!visitor.materials.hasLenses})
 function shortState(){
  return {active:vertical?'short':'master',paired:!!alternate,hasAudio:!!clip,hasTake:!!project.take,
   sourceCuts:recipe?.map(({from,to})=>({from,to}))??[]}
 }
 function editShort(args){
  if(dirty||performer.live)throw Error('構図を確定し、ライブ入力は再生確認に切り替えてください')
  if(args.action==='master'||args.action==='short'){
   if(vertical!==(args.action==='short')){
    if(!alternate)throw Error('切り替え先のタイムラインがありません')
    swap(alternate)
   }
   return {...shortState(),length:project.length,fps:project.fps,aspect:project.aspect}
  }
  if(vertical)throw Error('master に切り替えてから区間を指定してください')
  const list=resolveCuts(project,args.cuts,clip?.buffer)
  const {cuts,length}=segments(list,project)
  const title=args.title??(project.broadcast?.enabled?project.broadcast.title:'')
  const report={title,cuts,length,fps:project.fps,durationMs:Math.round(length*1000/project.fps),
   mediaToReposition:project.overlays?.filter(c=>c.type==='media').length??0}
  if(args.action==='plan')return {...shortState(),...report}
  if(alternate&&!args.overwrite)throw Error('縦版が既にあります。保存後、作り直す場合のみ overwrite を指定してください')
  return run(async()=>{
   await buildShort(list,title,args.style,args.pictures)
   return {...shortState(),...report,aspect:project.aspect,subtitleCount:project.subtitles.length}
  },true)
 }
 $('Short').onclick=()=>{if(readyForCut())shorts.open(project,recipe)}
 $('Swap').onclick=()=>{if(readyForCut()&&alternate)swap(alternate)}
 $('New').onclick=()=>{remember();project=fresh();clip=null;frame=0;init()}
 const projectTypes=[{description:'Morning Studio プロジェクト',accept:{'application/json':['.json']}}]
 $('Open').onclick=async()=>{
  if(!window.showOpenFilePicker)return $('File').click()
  pause()
  try{
   const [handle]=await window.showOpenFilePicker({types:projectTypes,id:'morning-project'})
   load(await handle.getFile(),handle)
  }catch(e){
   message(e.name==='AbortError'?'開く操作をキャンセルしました':'開けませんでした。ファイルをドロップしてお試しください。')
  }
 }
 $('Drop').onclick=$('AudioBtn').onclick=()=>$('Audio').click()
 async function reviewFrames(trial,frames,signal,gradeOnly=false,inspect){
  if(busy||performer.live)throw Error('ライブ入力を再生確認に切り替えてください')
  const saved={project,frame}
  const ratio=trial.aspect==='wide'?16/9:trial.aspect==='portrait'?9/16:original.aspect
  const width=Math.round(720*Math.min(1,ratio)),height=Math.round(720/Math.max(1,ratio))
  const samples=[]
  function at(n){
   frame=n;restoreView()
   const k=trial.keys.findLast(k=>k.at<=n)
   return {...capture(),at:n,mode:k?.mode??'ease',spot:k?.at===n?k.spot:undefined,source:'ai',director:true}
  }
  busy=true;held.clear();outputSize=[width,height];project=trial
  try{
   lighting.sync();color.output(true);resize()
   const maskProject={...project,overlays:project.overlays?.filter(c=>c.type==='media'&&c.anchor==='screen')}
   const tile=document.createElement('canvas')
   tile.width=width;tile.height=height
   const ink=tile.getContext('2d',{willReadFrequently:true})
   for(const [i,n] of frames.entries()){
    signal.throwIfAborted()
    const lo=Math.max(0,n-Math.round(project.fps*1.35),i?Math.ceil((frames[i-1]+n)/2):0)
    const hi=Math.min(project.length,n+Math.round(project.fps*1.35),i+1<frames.length?Math.floor((n+frames[i+1])/2):project.length)
    const prev=trial.keys.findLast(k=>k.at<n),next=trial.keys.find(k=>k.at>n)
    const guards=[],from=trial.keys.findLast(k=>k.at<=n)
    const flow=from?.flow&&from.mode!=='cut'&&next?.flow?[from,next]:undefined
    if(lo<n&&(!prev||prev.at<lo))guards.push(at(lo))
    if(hi>n&&(!next||next.at>hi))guards.push(at(hi))
    const key=at(n)
    captions.show(project.subtitles,n,project.fps,false)
    renderScene(0,n/project.fps)
    if(inspect){
     ink.clearRect(0,0,width,height)
     paintOverlays(ink,maskProject,n,visitor,cam);styles.burn(ink)
     inspect(n,ink.getImageData(0,0,width,height),faceAt(visitor,cam))
     await new Promise(resolve=>setTimeout(resolve,0))
     continue
    }
    if(gradeOnly){
     samples.push({frame:n,face:project.actor?faceAt(visitor,cam):null,...analyze(canvas,true)})
     await new Promise(resolve=>setTimeout(resolve,0))
     continue
    }
    const image=document.createElement('canvas')
    image.width=width;image.height=height
    const g=image.getContext('2d')
    g.drawImage(canvas,0,0,width,height)
    await overlays.burn(g);styles.burn(g)
    ink.clearRect(0,0,width,height)
    paintOverlays(ink,maskProject,n,visitor,cam);styles.burn(ink)
    const mask=ink.getImageData(0,0,width,height),face=faceAt(visitor,cam)
    samples.push({frame:n,key,guards:flow?[]:guards,flow,image,mask,face,risk:risk(mask,face),manual:trial.keys.some(k=>k.at===n&&!k.director)})
    await new Promise(resolve=>setTimeout(resolve,0))
   }
   return samples
  }finally{
   project=saved.project;frame=saved.frame;outputSize=null;busy=false
   lighting.sync();color.output(false);resize();seek(frame);renderScene(0)
  }
 }
 directorEditor($,{reviewFrames,inserts:overlays.inserts,
  episode:()=>episodeDate(project.name,project.subtitleDate,clip?.name,projectFile(project).name),
  current:()=>frame,project:()=>project,pause,message,ready:()=>!busy&&!dirty&&!performer.recording&&!gesture&&!turn&&!mix.busy&&!overlays.busy,
  framing:()=>({scale:visitor.actorScale,aspect:cam.aspect,yaw:visitor.root.rotation.y*180/Math.PI,gaze:visitor.canGaze}),
  lenses:()=>!!project.actor&&!!visitor.materials.hasLenses,
  se:()=>mix.catalog().assets.filter(s=>s.id>=0),
  commit(result){
   const next={...project,...result.patch,keys:result.keys,subtitles:result.subtitles}
   validate(next)
   remember();project.keys=result.keys;project.subtitles=result.subtitles
   Object.assign(project,result.patch)
   if(result.patch.lighting)lighting.sync()
   if(result.patch.grade)color.init(true)
   if(result.patch.sounds)mix.init()
   if(result.patch.overlays||result.patch.broadcast)overlays.init()
   resize()
   draw();seek(frame);message('演出を反映しました。Ctrl+Z で一括取り消しできます')
  }})
 scriptEditor($,{project:()=>project,clip:()=>clip,pause,context,message,
  apply(cues){
   validateSubtitles(cues)
   remember();project.subtitles=cues;draw();seek(frame)
   message('字幕を '+cues.length+' 件反映しました。Ctrl+Z で戻せます。')
  }})
 $('SrtBtn').onclick=()=>$('Srt').click()
 $('SrtClear').onclick=()=>{remember();delete project.subtitles;delete project.subtitleDate;draw();message('字幕を外しました。Ctrl+Z で戻せます')}
 for(const input of [$('File'),$('Audio'),$('Srt')])input.onchange=()=>{load(input.files[0]);input.value=''}
 listen('dragover',e=>e.preventDefault())
 listen('drop',e=>{
  e.preventDefault();e.stopImmediatePropagation()
  const file=e.dataTransfer.files[0]
  if(performer.recording||mix.drop(e,file,at(e)/project.fps))return
  if(mix.open&&file&&(/^(audio\/)/.test(file.type)||/\.(wav|mp3|m4a|ogg|flac)$/i.test(file.name)))
   return message('SE または BGM の行にドロップしてください')
  const item=e.dataTransfer.items[0]
  if(file&&/\.json$/i.test(file.name)&&item?.getAsFileSystemHandle){
   item.getAsFileSystemHandle().then(h=>load(file,h?.kind==='file'?h:null),()=>load(file))
  }else load(file)
 })
 async function projectBlob(){
  const data={timeline:project}
  if(clip){
   const reader=new FileReader()
   const encoded=await new Promise((resolve,reject)=>{
    reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(clip.file)
   })
   data.audio={name:clip.name,data:encoded}
  }
  return new Blob([JSON.stringify(data)],{type:'application/json'})
 }
 // Snapshots share this reference, but it never enters the serialized timeline.
 const projectSources=new WeakMap()
 function projectFile(p){
  if(!projectSources.has(p))projectSources.set(p,{})
  return projectSources.get(p)
 }
 const directSave=typeof window.showSaveFilePicker==='function'
 function updateSaveButton(){
  const dest=projectFile(project)
  $('Save').textContent=!directSave?'ダウンロード':dest.handle?'上書き保存':'保存'
  $('Save').title=(dest.handle?'上書き先　'+dest.name:directSave?'保存先を選択':'コピーをダウンロード')+'（Ctrl+S）'
  $('SaveAs').hidden=$('ProjectCopy').hidden=!directSave
 }
 function saveProject(as=false,download=false){
  return run(async()=>{
   const dest=projectFile(project)
   const name=dest.name||(project.name||'Morning-'+new Date().toISOString().slice(0,19).replaceAll(':','-'))+'.morning.json'
   const note=dirty?'　現在の仮構図は未保存です。K で登録してください。':''
   if(download||!directSave){
    const a=document.createElement('a')
    a.href=URL.createObjectURL(await projectBlob())
    a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    if(!dest.handle)dest.name=name
    message('コピーをダウンロードしました。'+note)
    return
   }
   try{
    const overwrite=!as&&dest.handle
    const handle=overwrite||await window.showSaveFilePicker({types:projectTypes,id:'morning-project',suggestedName:name})
    if(overwrite&&handle.requestPermission&&await handle.requestPermission({mode:'readwrite'})!=='granted'){
     message('書き込みが許可されませんでした。別名保存も利用できます。');return
    }
    const blob=await projectBlob()
    if(overwrite){
     const current=await handle.getFile()
     if(current.lastModified!==dest.modified||current.size!==dest.size){
      message('保存先が外部で変更されました。上書きせずに停止しました。別名保存してください。');return
     }
    }
    const stream=await handle.createWritable({mode:'exclusive'})
    try{await stream.write(blob);await stream.close()}
    catch(e){await stream.abort().catch(()=>{});throw e}
    Object.assign(dest,{handle,name:handle.name,size:blob.size,modified:null})
    updateSaveButton()
    const saved=await handle.getFile()
    dest.modified=saved.lastModified
    message(handle.name+' に保存しました。'+note)
   }catch(e){
    message(e.name==='AbortError'?'保存をキャンセルしました':'保存を確認できません。別名保存をお試しください。　'+e.message)
   }
  })
 }
 $('Save').onclick=()=>saveProject()
 $('SaveAs').onclick=()=>saveProject(true)
 $('ProjectCopy').onclick=()=>saveProject(false,true)
 function publishBoard(){
  const b=overlays.boardCommand('studio_broadcast',{}).content
  return {title:b.title,headlines:b.headlines.map(h=>({...h,startMs:h.startMs-Math.round(project.start*1000/project.fps)}))}
 }
 const exporter=exportDialog($,async(encode,dimensions)=>{
  const saved=frame
  busy=true;outputSize=dimensions;color.output(true);fx.encoding(true)
  try{
   resize()
   return await encode()
  }finally{
   fx.encoding(false);outputSize=null;busy=false;color.output(false)
   resize();seek(saved);renderScene(0)
  }
 })
 $('Still').onclick=()=>{
  if(performer.recording||turn||gesture)return
  held.clear()
  run(async()=>{
   // The current view stays as it is, so an unregistered shot can be copied too.
   const size=stillSize({wide:16/9,portrait:9/16}[project.aspect]??original.aspect)
   let png
   outputSize=size;color.output(true);fx.encoding(true)
   try{
    resize();renderScene(0)
    png=canvasPNG(canvas)
   }finally{
    fx.encoding(false);outputSize=null;color.output(false)
    resize();renderScene(0)
   }
   const copied=await copyStill(png,'3D-'+stamp(frame).replaceAll(':','-')+'.png')
   message((copied?'3Dだけの画像をコピーしました。Ctrl+V で貼り付けできます　':'コピーできなかったため、PNG をダウンロードしました　')+size.join(' × '))
  })
 }
 $('Export').onclick=()=>{
  if(busy||performer.recording||turn||gesture)return
  if(dirty){message('未登録の構図があります。K で登録するか、シークで取り消してから書き出してください');return}
  pause();held.clear()
  if(performer.live){lips.restore();document.getElementById('mcReview').click()}
  const {start,stop,fps,aspect}=project
  const buffer=mixBuffer()
  const ratio=aspect==='wide'?16/9:aspect==='portrait'?9/16:original.aspect
  const name=exportName(ratio,[clip?.name,alternate?.clip?.name,projectFile(project).name],project.name)
  exporter.open({source:projectFile(project).name,board:publishBoard(),name,start,stop,fps,canvas,buffer,mixer:project.mixer??mixerDefaults,hasSrt:!!project.subtitles?.length,paintCaption:styles.burn,paintFX:overlays.burn,
   ratio,
   range:'IN '+stamp(start)+' → OUT '+stamp(stop),
   render(n){
    frame=n;restoreView()
    captions.show(project.subtitles,n,fps,false)
    renderScene(n===start?0:1/fps,n/fps)
   }
  })
 }
 const ai=aiCamera($('AI'),canvas,message,(name,args)=>{
  if(!active()||busy||$('DirectorBox').open||$('SrtBox').open||exporter.active||$('Fonts').open||$('Register').open||$('ShortBox').open||playing||performer.recording||gesture||turn||held.size||overlays.busy||mix.busy)
   throw Error('再生・収録・編集中は操作できません。停止してから再試行してください')
  if(name.startsWith('studio_publish_'))return fetch('youtube/rpc',{method:'POST',headers:{'X-Studio':'youtube','Content-Type':'application/json'},
   body:JSON.stringify({name,args,board:args.action==='save'?publishBoard():undefined})}).then(r=>r.json()).then(r=>{if(r.error&&!r.state)throw Error(r.error);return r})
  if(name==='studio_short')return editShort(args)
  if(name==='studio_preview')return args.overlays?overlays.preview:undefined
  if(name==='studio_design_preview')return async g=>{
   await overlays.designPreview(g,args)
   styles.burn(g)
  }
  if(name==='studio_broadcast'||name==='studio_broadcast_edit'||name==='studio_design_edit'){
   if(name!=='studio_broadcast'&&dirty)throw Error('先に構図を確定してください')
   return overlays.boardCommand(name,args)
  }
  if(name==='studio_se')return mix.catalog()
  if(name==='studio_se_edit'){
   if(dirty)throw Error('仮構図を登録または取り消してから SE を編集してください')
   return mix.apply(args)
  }
 if(name==='studio_inserts'){
   if(args.action!=='list'&&dirty)throw Error('仮構図を登録または取り消してから素材を編集してください')
   return overlays.inserts(args)
  }
  if(name==='studio_overlays')return {frame,fps:project.fps,clips:project.overlays??[],
   assets:(project.assets??[]).map(a=>{const {width,height,duration}=mediaInfo(a);return {id:a.id,name:a.name,width,height,durationMs:duration}})}
  if(name==='studio_overlay_edit'){
   if(dirty)throw Error('仮構図を登録または取り消してから FX を編集してください')
   return overlays.apply(args)
  }
  if(name==='studio_scopes')return ()=>({frame,fps:project.fps,...color.inspect(args)})
  if(name==='studio_material'){
   if(!project.actor)throw Error('アバターを表示してから素材を調整してください')
   const result=visitor.materials.ai(args)
   if(args.undo)message('AI が変えた素材を1つ前に戻しました')
   else if(args.edits)message('AI が素材を調整しました。「素材」の「AI の変更を戻す」で戻せます')
   return result
  }
  if(name==='studio_lighting'){
   if(Object.keys(args).length){
    if(dirty)throw Error('仮構図を登録または取り消してから照明を編集してください')
    pause();lighting.set(args)
    message('AI が照明を調整しました。Ctrl+Z で戻せます')
   }
   return {frame,lighting:lighting.values()}
  }
  if(name==='studio_grade'){
   if(dirty)throw Error('仮構図を登録または取り消してからカラーを編集してください')
   const grade=color.commit(args)
   message('AI カラリストが全カットを補正しました。Ctrl+Z で戻せます')
   return {frame,grade}
  }
  if(name==='studio_fonts'){
   message('AIカメラにおすすめの書体候補を渡しました')
   return fontSheet(styles.style(),args.sample)
  }
  if(name==='studio_subtitles'){
   const page=subtitlePage(project.subtitles,args)
   message('AIカメラに字幕を '+page.cues.length+' 件渡しました')
   return page
  }
  if(name!=='studio_state'&&dirty==='manual')throw Error('手動で変更中の構図があります。先に K で登録してください')
  if(name==='studio_emphasize'){
   if(dirty)throw Error('仮構図を登録または取り消してから字幕を編集してください')
   const {edits=[],baseFont,effects=[]}=args
   if(baseFont)checkFont(baseFont)
   for(const edit of edits)if(edit.font)checkFont(edit.font)
   let next=edits.length?applyAI(project.subtitles,edits):project.subtitles
   if(effects.length)next=applyEffects(next,effects)
   remember();project.subtitles=next
   if(baseFont){project.subtitleStyle={...styles.style(),font:baseFont};styles.init()}
   draw()
   message('AI が字幕を装飾しました。Ctrl+Z でまとめて戻せます')
   return {applied:edits.length,baseFont,effects:effects.length}
  }
  if(name==='studio_seek'){
   if(dirty||args.frame>project.length)throw Error('仮構図があるか、指定フレームが範囲外です')
   seek(args.frame)
  }
  if(name==='studio_camera'){
   if(args.eyeContact&&!visitor.canGaze)throw Error('視線に対応した VRM が必要です')
   adjustCamera(cam,lens,anchor,project.actor,args)
   eyeContact=args.eyeContact??eyeContact
   if(args.blur!==undefined){lens.fStop=0;lens.optical=0}
   mark('ai')
   message('AIの仮構図　K で登録 ／ シークで取り消し')
  }
  if(name==='studio_key'||name==='studio_reset'){
   if(dirty!=='ai')throw Error('AIの仮構図がありません')
   if(name==='studio_reset')seek(frame)
   else{
    if(selected()&&!args.overwrite)throw Error('既存キーの更新には overwrite が必要です')
    add({...capture(),mode:args.mode??selected()?.mode??'ease'})
    message('AIカメラのキーを登録しました　Ctrl+Z で戻せます')
   }
  }
  const {fps,start,stop,length,actor,aspect,keys}=project
  return {frame,fps,start,stop,length,actor,aspect,shortTimeline:shortState(),ratio:cam.aspect,camera:capture(),subtitleCount:project.subtitles?.length??0,
   draft:dirty||null,keyCount:keys.length,keys:keys.slice(0,500).map(({at,mode,eyeContact})=>({at,mode,eyeContact:!!eyeContact})),currentKey:selected()?.mode??null}
 })
 async function prepare(job,template,audio,srt,report){
  if(active()||!visitor.model)throw Error('撮影画面で VRM を読み込んでください')
  const next=audio?await decode(audio):null
  const subtitles=srt?await readSrt(srt):undefined
  anchor.set(0,0,0);visitor.head(anchor)
  const fps=template.fps??30
  const last=subtitles?.reduce((m,c)=>Math.max(m,c.endMs),0)??0
  const length=Math.max(1,Math.ceil((next?.buffer.duration??(last/1000||60))*fps))
  // A template saved with the window's own ratio still starts a new show in 16:9.
  const data={...fresh(),name:job.name,subtitleDate:episodeDate(srt?.name),program:{template:job.template,stage:job.stage,vrm:job.vrm},
   length,stop:length,fps,aspect:template.aspect==='portrait'?'portrait':'wide',tracking:template.tracking??{},
   subtitleStyle:template.subtitleStyle,grade:template.grade??(job.template==='standard'?color.newGrade():undefined),subtitles}
  if(template.base)data.base=template.base
  if(template.logos?.length){
   data.assets=template.assets
   data.overlays=template.logos.map(c=>({...c,startMs:0,endMs:Math.ceil(length*1000/fps),source:'manual'}))
  }
  validate(data);await prepareAssets(data)
  if(next&&job.autoLipSync){
   const l=template.lip??{}
   data.lips=await bakeClip(next,l.scale??1.1,n=>report('口パクをベイク中 ・ '+n+'%'),l)
   validateLips(data,next)
  }
  open({timeline:data,audio:next,resolution:['3840','1280'].includes(template.resolution)?template.resolution:'1920'})
  if(job.openPanel==='recording')document.getElementById('mcTab').click()
  if(job.openPanel==='captions')$('StyleTab').click()
  const note=last>length*1000/fps?' ・ 音声尺を超える字幕があります':''
  message(job.name+' ・ 準備完了　'+(next?'音声あり':'音声なし')+' ・ 字幕 '+(subtitles?.length??0)+' 件'+(data.lips?' ・ 口パク済み':'')+note)
 }
 function program(){
  if(!active()||busy||performer.recording||exporter.active)throw Error('編集を停止してください')
  pause()
  const {fps,aspect,grade,subtitleStyle,tracking,lips}=project
  const lip=lips?{Gain:lips.Gain,Gate:lips.Gate,Offset:lips.Offset,scale:lips.scale}:undefined
  const logos=(project.overlays??[]).filter(c=>c.type==='media'&&c.anchor==='screen'&&c.startMs*fps<=project.start*1000&&c.endMs*fps>=project.stop*1000)
  const assets=project.assets?.filter(a=>logos.some(c=>c.asset===a.id))
  return {base:capture(),fps,aspect,grade,subtitleStyle,tracking,lip,logos,assets,resolution:$('Resolution').value}
 }
 return {prepare,program,get active(){return active()},get eyeContact(){return active()&&eyeContact},get time(){return active()?frame/project.fps:0},get exporting(){return !!outputSize},get driving(){return performer.driving},layout,update,
 beforeRender(){
  const hit=lens.sweep=hitAt(project.cameraHits,Math.round(frame*1000/project.fps))
  const tracked=hit&&(hit.arc||hit.crane||hit.dolly)&&project.actor&&visitor.head(hitPivot)
  if(tracked)hitPivot.y+=.04*visitor.actorScale
  shake.apply(shakeSettings(project.handheld,activeKey().shake),frame/project.fps,hit,tracked?hitPivot:null)
  protectBoard(cam,visitor,project,frame,anchor,hit,outputSize?1:guide)
 },
 restoreCamera(){shake.restore();lens.sweep=null},
 // Captions and broadcast graphics as shown now, for live output.
 paint(g){
  if(!active())return
  if(project.overlays?.length||project.broadcast?.enabled)paintOverlays(g,project,frame,visitor,cam)
  styles.burn(g)
 },
 afterRender(){
  if(active()&&!outputSize)overlays.render()
  ai.afterRender();color.render()
 }}
}

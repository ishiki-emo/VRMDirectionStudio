import {timeOptions,periods} from '../stage/lobby-time.js'
const $=id=>document.getElementById(id)
const environment=['azimuth','altitude','sunPower','penumbra','modelEV','gain','widthR','fill','sunWrap','tint','faceDim','bodyDim','edge','fade','shadeColor','spin','celMode','celAngle','deepDim','deepArea','deepColor']
const wardrobe=['scale','lift']
const values=ids=>Object.fromEntries(ids.map(k=>[k,$(k).value]))
const switches=['lightSwitch','shadeSwitch']
const sceneId=()=>({'0':'katsuura','1':'office','2':'winter','3':'market','4':'street'})[$('locationPick').value]??$('locationPick').value
const fileStem=f=>f?.name.replace(/\.[^.]+$/,'')
const thumbPattern=/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/
function thumbnail(canvas){
 const el=document.createElement('canvas')
 el.width=240;el.height=135
 const scale=Math.max(240/canvas.width,135/canvas.height)
 const w=canvas.width*scale,h=canvas.height*scale
 el.getContext('2d').drawImage(canvas,(240-w)/2,(135-h)/2,w,h)
 return el.toDataURL('image/jpeg',.78)
}
async function request(route,body,replace=false){
 const response=await fetch(route,body?{method:'POST',headers:{'X-Studio':'library','X-Replace':replace?'yes':'no'},body}:{})
 if(!response.ok)throw Error((await response.json().catch(()=>null))?.error||'登録ファイルが見つかりません')
 return response
}
const route=(kind,id)=>'library/'+kind+'/'+encodeURIComponent(id)
const read=async(kind,id)=>(await request(route(kind,id))).json()
const fetchFile=async(path,name)=>new File([await (await request(path)).blob()],name)
const put=(kind,id,obj)=>request(route(kind,id),JSON.stringify(obj),$('regReplace').checked)
function options(id,items,choice){
 const el=$(id)
 el.replaceChildren(...items.map(v=>new Option(v.label?v.label+'  /  '+v.id:v.id,v.id)))
 if(items.some(i=>i.id===choice))el.value=choice
}
function preview(id,item){
 const el=$(id)
 el.textContent=item?.label??item?.id??'未登録'
 if(thumbPattern.test(item?.thumbnail)){
  const image=document.createElement('img');image.alt=item.id;image.src=item.thumbnail;el.replaceChildren(image)
 }
}
export function programs(editor,visitor,artist,canvas,clock,addLocations,changeLocation){
 if(location.hostname!=='127.0.0.1'||!/^\/[a-f0-9]{36}\/$/.test(location.pathname))return
 const dialog=$('program'),save=$('tlRegister')
 let lib,stageId,snapshot,working=false
 const report=s=>$('programStatus').textContent=s
 const status=s=>$('regStatus').textContent=s
 const find=(key,id)=>lib[key].find(e=>e.id===id)
 const refresh=async()=>{lib=await (await request('library')).json();addLocations(lib.stages)}
 timeOptions($('programTime'))
 function cards(){
  $('programTimeRow').hidden=find('stages',$('programStage').value)?.scene!=='lobby-astra'
  preview('stageThumb',find('stages',$('programStage').value))
  preview('vrmThumb',find('vrms',$('programVrm').value))
 }
 function defaults(){
  $('programTime').value=''
  const t=find('templates',$('programTemplate').value)
  options('programStage',lib.stages,t.stage)
  options('programVrm',lib.vrms,t.vrm)
  cards()
 }
 function stageSettings(){
  return {scene:$('locationPick').value,timeOfDay:$('lobbyTime').hidden?undefined:$('lobbyTime').value,decor:$('roomDecor').hidden||$('roomDecor').value==='none'?undefined:$('roomDecor').value,position:visitor.root.position.toArray(),phase:clock.phase,light:values(environment),
   switches:Object.fromEntries(switches.map(k=>[k,$(k).getAttribute('aria-pressed')==='true'])),base:snapshot.base}
 }
 function wardrobeSettings(){
  return {fit:values(wardrobe),materialHash:visitor.materials.hash,materials:visitor.materials.snapshot(),tracking:snapshot.tracking}
 }
 function applyLook(stage,outfit){
  if(stage?.position?.length===3&&stage.position.every(Number.isFinite))visitor.root.position.fromArray(stage.position)
  if(Number.isFinite(stage?.phase))clock.phase=stage.phase
  for(const key of environment)if(stage?.light?.[key]!==undefined)$(key).value=stage.light[key]
  for(const key of wardrobe)if(outfit?.fit?.[key]!==undefined)$(key).value=outfit.fit[key]
  if(stage?.light){
   if(stage.light.celMode===undefined)$('celMode').value='0'
   $('azimuth').dispatchEvent(new Event('change'))
   for(const id of ['modelEV','gain','faceDim'])$(id).dispatchEvent(new Event('input'))
   for(const k of switches)if(typeof stage.switches?.[k]==='boolean'&&stage.switches[k]!==($(k).getAttribute('aria-pressed')==='true'))$(k).click()
  }
  visitor.materials.applyProfile(outfit)
  visitor.settings();visitor.root.updateMatrixWorld(true);visitor.model.springBoneManager?.reset()
 }
 async function start(job,fromCli){
  const vrm=find('vrms',job.vrm),stage=find('stages',job.stage)
  if(!vrm||!stage)throw Error('登録済みのステージと衣装を選んでください')
  if(!job.name.trim()||/[<>:"/\\|?*\x00-\x1f]/.test(job.name))throw Error('出力名を確認してください')
  report('衣装と番組設定を読み込んでいます…')
  await artist.ready
  const [t,s,profile,audio,srt]=await Promise.all([
   read('templates',job.template),read('stages',stage.id),read('profiles',vrm.id),
   fromCli?(job.audio&&fetchFile('input/audio',job.audio)):$('programAudio').files[0],
   fromCli?(job.srt&&fetchFile('input/srt',job.srt)):$('programSrt').files[0]
  ])
  if(visitor.costume!==vrm.id||!visitor.model){
   if(vrm.embedded)throw Error('内蔵衣装に戻すにはスタジオを再起動してください')
   const file=await fetchFile(route('vrms',vrm.id),vrm.id+'.vrm')
   if(!await visitor.open(file))throw Error('VRM を読み込めませんでした')
   visitor.costume=vrm.id
  }
  const template={...t?.settings}
  const sameStage=t?.stage===stage.id,sameCostume=t?.vrm===vrm.id
  const look=sameStage?t?.stageSettings??s:s
  const outfit=profile??(sameCostume?t?.wardrobe:null)
  template.base=sameStage?template.base??s?.base:s?.base
  if(!sameCostume)template.tracking=profile?.tracking
  else if(profile?.tracking){
   const {map,neutral}=profile.tracking
   template.tracking={...profile.tracking,...template.tracking,map,neutral}
  }
  if(!sameStage&&template.tracking)delete template.tracking.yaw
  artist.leave()
  await changeLocation(stage.scene)
  artist.apply(0)
  $('director').hidden=true
  applyLook(look,outfit)
  if(job.timeOfDay&&$('lobbyTime').hidden)throw Error('時間帯はロビーの Astra 版で選択できます')
  if(!$('lobbyTime').hidden){
   const time=job.timeOfDay??look?.timeOfDay
   $('lobbyTime').value=periods.includes(time)?time:'morning'
   $('lobbyTime').dispatchEvent(new Event('change'))
  }
  if(!$('roomDecor').hidden){
   $('roomDecor').value=look?.decor==='newyear'?'newyear':'none'
   $('roomDecor').dispatchEvent(new Event('change'))
  }
  stageId=stage.id
  report('音声・字幕と固定素材を準備しています…')
  await editor.prepare(job,template,audio,srt,report)
  dialog.close()
 }
 async function task(action){
  if(working)return
  working=true;dialog.inert=true
  try{await action()}catch(e){report('準備できませんでした ・ '+e.message)}
  finally{dialog.inert=false;working=false}
 }
 function show(auto=false){
  dialog.showModal()
  task(async()=>{
   await refresh()
   const job=auto&&lib.job
   options('programTemplate',lib.templates,job?.template||lib.defaultTemplate)
   defaults()
   if(job){
    $('programStage').value=job.stage;$('programVrm').value=job.vrm
    $('programName').value=job.name;$('programBake').checked=job.autoLipSync;$('programPanel').value=job.openPanel
    cards();await start(job,true)
   }else{
    $('programName').value='';$('programAudio').value='';$('programSrt').value=''
    report('音声と字幕は任意です。新しいタイムラインを準備します。編集中の作品は先に保存してください。')
   }
  })
 }
 $('programOpen').hidden=$('tlRegisterOpen').hidden=false
 $('programOpen').onclick=()=>show()
 $('programTemplate').onchange=defaults
 $('programStage').onchange=$('programVrm').onchange=cards
 $('programClose').onclick=()=>dialog.close()
 dialog.oncancel=e=>{if(working)e.preventDefault()}
 dialog.onkeydown=e=>e.stopPropagation()
 $('programStart').onclick=()=>task(()=>start({
  name:$('programName').value.trim()||fileStem($('programAudio').files[0])||fileStem($('programSrt').files[0])||'Morning',
  template:$('programTemplate').value,stage:$('programStage').value,vrm:$('programVrm').value,
  timeOfDay:$('programTimeRow').hidden?undefined:$('programTime').value||undefined,
  autoLipSync:$('programBake').checked,openPanel:$('programPanel').value
 },false))
 $('costumeAdd').onclick=()=>task(async()=>{
  const id=$('costumeId').value.trim(),file=$('costumeFile').files[0]
  if(!id||!file||!file.name.toLowerCase().endsWith('.vrm'))throw Error('衣装 ID と .vrm を指定してください')
  report('衣装を登録中…')
  await request(route('vrms',id),file);await refresh()
  options('programVrm',lib.vrms,id);cards();report('登録しました ・ '+id)
 })
 $('locationPick').addEventListener('stagechange',()=>stageId=sceneId())
 function kind(){
  const k=$('regKind').value
  $('regDefaults').hidden=k!=='templates'
  $('regId').disabled=k==='profiles'
  $('regId').value=k==='profiles'?visitor.costume??'':''
  $('regHint').textContent=k==='templates'?'現在の構図・照明・カラー・字幕スタイル・収録設定を保存します。再生区間全体を覆う画面固定素材は次回も表示します。':
   k==='stages'?'今の背景・立ち位置・照明・構図をステージ設定として保存します。':'登録済み衣装の素材調整・身長・表情マッピング・トラッキング設定を保存します。'
  $('regReplace').checked=false;status('')
 }
 $('regKind').onchange=kind
 $('regClose').onclick=()=>save.close()
 $('tlRegisterOpen').onclick=async()=>{
  if(!visitor.model){$('tlStatus').textContent='VRM を読み込んでから登録してください';return}
  try{
   snapshot=editor.program();save.showModal();$('regSave').disabled=true
   await refresh()
   options('regStage',lib.stages,stageId||sceneId())
   options('regVrm',lib.vrms,visitor.costume)
   kind();$('regSave').disabled=false
  }catch(e){if(save.open)status(e.message);else $('tlStatus').textContent=e.message}
 }
 $('regSave').onclick=async()=>{
  const id=$('regId').value.trim(),k=$('regKind').value
  $('regSave').disabled=true
  try{
   if(!id)throw Error('登録 ID を入力してください。衣装は先に番組準備で登録してください')
   const image=thumbnail(canvas)
   if(k==='templates'){
    const stage=$('regStage').value,vrm=$('regVrm').value
    if(!vrm)throw Error('標準衣装を登録してください')
    const record={format:'MorningTemplate/1',settings:{...snapshot},stage,vrm,thumbnail:image}
    if(stage===(stageId||sceneId()))record.stageSettings=stageSettings()
    else delete record.settings.base
    if(vrm===visitor.costume)record.wardrobe=wardrobeSettings()
    else delete record.settings.tracking
    await put(k,id,record)
   }else if(k==='stages'){
    await put(k,id,{format:'MorningStage/1',...stageSettings(),thumbnail:image});stageId=id
   }else await put(k,id,{format:'MorningWardrobe/1',...wardrobeSettings(),thumbnail:image})
   $('tlStatus').textContent='ライブラリに登録しました ・ '+id;save.close()
  }catch(e){status(e.message)}
  finally{$('regSave').disabled=false}
 }
 if(new URLSearchParams(location.search).has('prepare'))show(true)
 else refresh().catch(e=>report(e.message))
}

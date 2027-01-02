import {catalog,anchors,ranges,enters,idles,batch,makeClip,validateOverlays} from './overlay-clips.js'
import {paintOverlays} from './overlay-art.js'
import {broadcastEditor} from './broadcast.js'
import {fitPictures,rhythm} from '../director/director-inserts.js'
import {checkAssets,importMedia,mediaInfo,assetFor,assetTitle,prepareVideos} from './overlay-media.js'
import {planInserts,loadInserts,sticker} from './inserts.js'
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export function overlayEditor($,root,cam,visitor,api){
 const tile=$('Overlay'),ctx=tile.getContext('2d'),grip=$('FxGrip'),rail=$('FxRail'),list=$('FxList')
 const local=location.hostname==='127.0.0.1'&&/^\/[a-f0-9]{36}\/$/.test(location.pathname)
 const p=api.project,clips=()=>p().overlays??[],current=()=>clips()[index]
 const open=()=>root.hasAttribute('data-fx')
 const controls={}
 const board=broadcastEditor($,api)
 const assets=()=>p().assets??[]
 const title=c=>c.type==='media'?assetTitle(p(),c).replace(/^\d{8}_\d*_?|\.webp$/g,''):catalog[c.type][0]
 const laneName=n=>n>2?'素材 '+(n-2):'FX '+n
 let mediaLane=3,lastAssets,chosen
 const selectedAsset=()=>assets().find(a=>a.id===+$('MediaSelect').value)
 function shelf(asset){
  if(lastAssets!==p().assets){
   lastAssets=p().assets
   $('MediaSelect').replaceChildren(...assets().map(a=>new Option(a.name,a.id)))
  }
  if(asset)$('MediaSelect').value=asset.id
  const a=selectedAsset()
  $('MediaItems').hidden=!a;$('MediaHint').hidden=!!a
  $('MediaRemove').disabled=!!a&&clips().some(c=>c.asset===a.id)
  if(chosen===a)return
  chosen=a
  if(!a)return
  const m=mediaInfo(a),g=$('MediaThumb').getContext('2d')
  const k=Math.min(132/m.width,92/m.height)
  g.clearRect(0,0,132,92)
  const image=m.frames?.[0].image??m.players[0].frame
  g.drawImage(image,(132-m.width*k)/2,(92-m.height*k)/2,m.width*k,m.height*k)
  $('MediaDetail').textContent=m.width+' × '+m.height+'　'+(m.duration?(m.duration/1000).toFixed(2)+' 秒':'静止画')
 }
 let index=-1,drag,group,preferred=1,rendered=false
 const length=()=>Math.ceil(p().length*1000/p().fps)
 function tracks(){
  const media=assets().length>0
  const on=open()||!!clips().length||media
  const changed=root.hasAttribute('data-fxtracks')!==on||root.hasAttribute('data-assets')!==media
  root.toggleAttribute('data-assets',media)
  $('MediaRow').hidden=!media
  root.toggleAttribute('data-fxtracks',on)
  $('FxRow').hidden=rail.hidden=!on
  return changed
 }
 function show(on){
  if(on)api.opening()
  root.toggleAttribute('data-fx',on)
  $('FxTab').classList.toggle('primary',on)
  $('FxTab').setAttribute('aria-pressed',String(on))
  tracks();sync();api.resize()
  if(on&&local)listDates()
 }
 $('FxDone').onclick=()=>show(false)
 $('FxTab').onclick=()=>show(!open())
 $('FxOne').onclick=()=>{preferred=1;show(true)}
 $('FxTwo').onclick=()=>{preferred=2;show(true)}
 $('MediaOne').onclick=()=>{mediaLane=3;show(true)}
 $('MediaTwo').onclick=()=>{mediaLane=4;show(true)}
 function sync(){
  if(!open())return
  const c=current()
  list.replaceChildren(new Option('クリップを選択 ・ '+clips().length+' 件','-1'))
  for(const [i,v] of clips().entries())list.add(new Option(laneName(v.lane)+'　'+(v.startMs/1000).toFixed(2)+'s　'+title(v),i))
  const media=c?.type==='media'
  const flash=c?.type==='lensFlash'
  shelf(media?assetFor(p(),c):null)
  $('Builtins').open=!media
  list.value=String(index)
  $('FxFields').hidden=!c
  for(const o of $('FxAnchor').options)o.disabled=!p().actor&&o.value!=='screen'
  if(!c)return
  $('FlashOptions').hidden=$('FlashTint').hidden=$('FlashHelp').hidden=!flash
  $('FxAnchor').hidden=$('FxCenter').hidden=$('FxHelp').hidden=flash
  if(flash){
   $('FlashHold').value=c.hold??42
   $('FlashHoldVal').value=$('FlashHold').value+'%'
   $('FlashBlink').checked=c.closeEyes!==false
   $('FlashHelp').textContent=visitor.materials.hasLenses?
    '顔の角度に関係なく両レンズが発光します。不透明度 100 で瞳を隠します。':'この VRM に対応するレンズ素材が見つかりません。'
  }
  for(const [key,input] of Object.entries(controls))input.parentElement.hidden=flash&&key!=='opacity'
  $('MediaOptions').hidden=!media
  $('FxType').hidden=$('FxColor').hidden=media
  controls.count.parentElement.hidden=media||flash
  controls.size.min=media?1:20
  controls.speed.parentElement.hidden=flash||media&&!mediaInfo(assetFor(p(),c)).duration
  for(const option of $('FxLane').options)option.hidden=option.disabled=(+option.value>2)!==media
  if(media){
   $('MediaLoop').checked=c.loop;$('MediaLoop').disabled=!mediaInfo(assetFor(p(),c)).duration
   $('MediaFade').value=c.fade
   $('MediaEnter').value=c.enter??'none';$('MediaIdle').value=c.idle??'none';$('MediaExit').value=c.exit??'none'
  }
  $('FxStart').value=c.startMs/1000;$('FxEnd').value=c.endMs/1000
  $('FxType').value=c.type;$('FxLane').value=c.lane
  $('FxAnchor').value=c.anchor;$('FxColor').value=c.color
  for(const [key,input] of Object.entries(controls)){
   input.value=c[key];input.nextElementSibling.value=+c[key].toFixed(1)
  }
 }
 function jump(c){
  if(!c||api.dirty())return
  const n=c.type==='lensFlash'?c.startMs+(c.endMs-c.startMs)*.4:Math.min(c.endMs-1,c.startMs+Math.min(c.enter?500:200,(c.endMs-c.startMs)/2))
  api.seek(Math.min(Math.ceil(c.endMs*p().fps/1000)-1,Math.round(n*p().fps/1000)))
 }
 function update(next,i,token,newAssets){
  try{validateOverlays(next)}catch(e){sync();api.message(e.message);return false}
  if(!token||token!==group)api.remember()
  group=token
  if(newAssets)p().assets=newAssets
  p().overlays=next;index=i
  sync()
  if(tracks())api.resize()
  else api.draw()
  return true
 }
 function change(fields,token){
  if(!current())return
  const next=clips().slice()
  next[index]={...current(),...fields,source:'manual'}
  delete next[index].director
  if(next[index].type!=='lensFlash'){delete next[index].hold;delete next[index].closeEyes}
  return update(next,index,token)
 }
 function place(a){
  if(!a)return
  const startMs=Math.floor(api.frame()*1000/p().fps)
  const next=assets().includes(a)?assets():[...assets(),a]
  for(const lane of [mediaLane,7-mediaLane]){
   const endMs=Math.min(startMs+(mediaInfo(a).duration||3000),length(),...clips().filter(c=>c.lane===lane&&c.endMs>startMs).map(c=>c.startMs))
   if(endMs<=startMs)continue
   const c=makeClip({type:'media',asset:a.id,startMs,endMs,lane},'manual',p().actor)
   if(update([...clips(),c],clips().length,null,next)){
    jump(c);api.message('素材を追加しました ・ '+a.name)
   }
   return
  }
  if(next!==assets())update(clips(),-1,null,next)
  shelf(a);api.message('素材を登録しました。空いている時間に移動して「現在位置に追加」を押してください')
 }
 function importFile(file){
  if(!file)return
  api.run(async()=>{
   const asset=await importMedia(p(),file)
   if(root.hasAttribute('data-color'))$('ColorTab').click()
   show(true);place(asset)
   $('FxPanel').scrollTop=0
  })
 }
 $('MediaImport').onclick=()=>$('MediaFile').click()
 $('MediaFile').onchange=e=>{importFile(e.target.files[0]);e.target.value=''}
 $('MediaSelect').onchange=()=>shelf()
 $('MediaAdd').onclick=()=>place(selectedAsset())
 $('MediaRemove').onclick=()=>{
  const a=selectedAsset()
  if(a&&!clips().some(c=>c.asset===a.id))update(clips(),index,null,assets().filter(v=>v!==a))
 }
 $('MediaFade').onchange=e=>change({fade:e.target.valueAsNumber})
 $('MediaLoop').onchange=e=>change({loop:e.target.checked})
 $('MediaEnd').onclick=()=>{
  const endMs=Math.ceil(p().stop*1000/p().fps)
  if(endMs<=current().startMs)return api.message('OUT がクリップの開始位置より前です')
  change({endMs})
 }
 for(const [id,names,key] of [['MediaEnter',enters,'enter'],['MediaIdle',idles,'idle'],['MediaExit',enters,'exit']]){
  $(id).replaceChildren(...Object.entries(names).map(([k,v])=>new Option(v,k)))
  $(id).onchange=e=>change({[key]:e.target.value})
 }
 async function listDates(){
  const {dates}=await loadInserts().then(r=>r.json()).catch(()=>({dates:[]}))
  const own=p().name?.match(/\d{8}/)?.[0],keep=$('InsertDate').value
  $('InsertDate').replaceChildren(...dates.map(d=>new Option(d,d)))
  $('InsertDate').value=[keep,own,dates[0]].find(d=>d&&dates.includes(d))??''
  $('InsertRow').hidden=!dates.length
 }
 $('InsertPlace').onclick=()=>api.run(()=>inserts({action:'place',date:$('InsertDate').value}))
 // The user's own adjustments (source manual) always survive a new placement.
 async function inserts({action,date,items},proposal){
  if(!local)throw Error('Start-MorningStudio.cmd から起動してください')
  if(!date)return loadInserts().then(r=>r.json())
  const project=proposal?.trial??p(),before=project.overlays,track=before??[],shelfNow=project.assets??[]
  const mine=a=>a?.name.startsWith(date+'_')
  const ours=c=>c.type==='media'&&mine(assetFor(project,c))
  if(action==='clear'){
   const next=track.filter(c=>!ours(c)||c.source==='manual'),used=new Set(next.map(c=>c.asset))
   update(next,-1,null,shelfNow.filter(a=>!mine(a)||used.has(a.id)))
   return {removed:track.length-next.length}
  }
  const manifest=await loadInserts('/'+date).then(r=>r.json())
  if(manifest.date!==date)throw Error('素材の日付が一致しません')
  const list=manifest.inserts
  const name=file=>date+'_'+file.replace(/\.png$/i,'.webp')
  for(const i of items??[])if(!list.some(v=>v.file===i.file))throw Error('素材が見つかりません ・ '+i.file)
  const targets=new Set(list.map(i=>name(i.file)))
  const replace=a=>proposal?targets.has(a?.name):mine(a)
  const kept=track.filter(c=>c.type!=='media'||!replace(assetFor(project,c))||c.source==='manual')
  const touched=new Set(kept.filter(ours).map(c=>assetFor(project,c).name))
  const plan=planInserts(list.filter(i=>!touched.has(name(i.file))),project,items)
  if(action==='list')return {date,inserts:list,proposed:plan.clips,missing:plan.missing,kept:[...touched]}
  if(proposal){
   const {style,review,signal}=proposal
   const timed=rhythm(project,plan.clips,style)
   const fitted=await fitPictures({...project,overlays:kept},timed,review,signal)
   plan.missing.push(...plan.clips.filter(c=>!fitted.some(f=>f.file===c.file)).map(c=>c.file))
   plan.clips=fitted
  }
  let shelf=shelfNow.filter(a=>!replace(a)||touched.has(a.name))
  const next=kept.slice(),busy=[]
  for(const {file,startMs,endMs,...look} of plan.clips){
   const lane=[3,4].find(n=>!next.some(c=>c.lane===n&&c.startMs<endMs&&c.endMs>startMs))
   if(!lane){busy.push(file);continue}
   proposal?.signal.throwIfAborted()
   const a=await importMedia({...project,overlays:[],assets:shelf},await sticker(date,file),true)
   if(!shelf.includes(a))shelf=[...shelf,a]
   next.push(makeClip({type:'media',asset:a.id,lane,startMs,endMs,loop:false,...look},'ai',project.actor))
  }
  if(proposal){
   validateOverlays(next);checkAssets({assets:shelf,overlays:next})
   return {placed:plan.clips.filter(c=>!busy.includes(c.file)),skipped:plan.missing.length+busy.length,assets:shelf,overlays:next}
  }
  if(project!==p()||before!==project.overlays)throw Error('読み込み中に編集されたため中止しました。もう一度実行してください')
  if(!update(next,-1,null,shelf))throw Error('素材を配置できませんでした')
  const skipped=[...plan.missing,...busy]
  api.message('挿し込み素材を '+(plan.clips.length-busy.length)+' 点配置しました。Ctrl+Z でまとめて戻せます'+(skipped.length?'　配置できなかった素材 '+skipped.join('、'):''))
  return {placed:plan.clips.filter(c=>!busy.includes(c.file)),missing:plan.missing,busy,kept:[...touched]}
 }
 function logo(side){
  const m=mediaInfo(assetFor(p(),current()))
  const k=Math.min(tile.width/m.width,tile.height/m.height)
  const size=Math.round(Math.min(.2*tile.width/m.width,.16*tile.height/m.height)*100/k)
  const x=side*(47-size*k*m.width/tile.width/2),y=-46+size*k*m.height/tile.height/2
  change({anchor:'screen',rotation:0,x,y,size})
 }
 $('LogoLeft').onclick=()=>logo(-1);$('LogoRight').onclick=()=>logo(1)
 $('MediaFit').onclick=()=>change({anchor:'screen',x:0,y:0,rotation:0,size:100})
 function add(type){
  if(type==='lensFlash'&&!visitor.materials.hasLenses)return api.message('眼鏡キラーンにはレンズ素材のある VRM が必要です')
  const startMs=Math.round(api.frame()*1000/p().fps)
  if(api.frame()>=p().length)return api.message('末尾より前に移動してください')
  for(const lane of [preferred,3-preferred]){
   const endMs=Math.min(startMs+(type==='lensFlash'?800:1500),length(),...clips().filter(c=>c.lane===lane&&c.endMs>startMs).map(c=>c.startMs))
   if(endMs<=startMs)continue
   const c=makeClip({type,lane,startMs,endMs},'manual',p().actor)
   if(update([...clips(),c],clips().length))jump(c)
   return
  }
  api.message('両方の FX トラックが使用中です。空き時間に移動してください')
 }
 const symbols=['✴','≋','Σ','!?','✧','♦','▥','◎','✦','♥','♫','⁂','✧']
 for(const [i,[type,[name,color]]] of Object.entries(catalog).entries()){
  const button=document.createElement('button'),icon=document.createElement('span')
  icon.textContent=symbols[i];icon.style.color=color
  button.dataset.effect=type;button.append(icon,name);button.onclick=()=>add(type)
  $('FxLibrary').append(button);$('FxType').add(new Option(name,type))
 }
 for(const [value,label] of Object.entries(anchors))$('FxAnchor').add(new Option(label,value))
 for(const [key,[min,max,,name]] of Object.entries(ranges)){
  const label=document.createElement('label'),input=document.createElement('input')
  label.className='pair';input.type='range';input.min=min;input.max=max;input.id='tlOverlay'+key
  input.step=key==='x'||key==='y'?.1:1
  label.append(name,input,document.createElement('output'));$('FxParams').append(label)
  controls[key]=input
  input.oninput=()=>change({[key]:+input.value},input)
  input.onchange=input.onblur=()=>group=null
 }
 list.onchange=()=>{index=+list.value;sync();api.draw();jump(current())}
 $('FxDelete').onclick=()=>update(clips().filter((_,i)=>i!==index),-1)
 $('FxCenter').onclick=()=>change({x:0,y:0})
 $('FxPlay').onclick=()=>api.preview(current())
 $('FxType').onchange=e=>{
  const type=e.target.value,[,color,anchor,count]=catalog[type]
  if(type==='lensFlash'&&!visitor.materials.hasLenses){sync();return api.message('対応するレンズ素材がありません')}
  change({type,color,count,anchor:p().actor?anchor:'screen'})
 }
 $('FlashHold').oninput=e=>change({hold:+e.target.value},e.target)
 $('FlashHold').onchange=()=>group=null
 $('FlashBlink').onchange=e=>change({closeEyes:e.target.checked})
 $('FlashSound').onclick=()=>api.flashSound(current())
 $('FxAnchor').onchange=e=>change({anchor:e.target.value})
 $('FxColor').oninput=e=>change({color:e.target.value},e.target)
 $('FxColor').onchange=()=>group=null
 $('FxLane').onchange=e=>change({lane:+e.target.value})
 $('FxStart').onchange=$('FxEnd').onchange=()=>{
  const startMs=Math.round(1000*$('FxStart').valueAsNumber),endMs=Math.round(1000*$('FxEnd').valueAsNumber)
  if(endMs>length()){sync();return api.message('FX がプロジェクトの長さを超えます')}
  if(change({startMs,endMs}))jump(current())
 }
 function draw(x){
  if(rail.hidden)return
  rail.replaceChildren()
  for(const [i,c] of clips().entries()){
   const left=x(c.startMs*p().fps/1000),end=x(c.endMs*p().fps/1000)
   const b=document.createElement('button')
   b.dataset.clip=i;b.dataset.lane=c.lane;b.setAttribute('aria-pressed',String(open()&&i===index))
   b.style.cssText='left:'+left+'px;top:'+(2+27*(c.lane-1))+'px;width:'+Math.max(8,end-left)+'px'
   b.textContent=title(c);b.title=b.textContent+'  '+c.startMs+' – '+c.endMs+' ms'
   for(const side of ['left','right']){
    const handle=document.createElement('b');handle.dataset.side=side;handle.style[side]='0';b.append(handle)
   }
   rail.append(b)
  }
 }
 rail.onpointerdown=e=>{
  const b=e.target.closest('[data-clip]')
  if(!b||e.button!==0)return
  e.stopPropagation();e.preventDefault();api.pause()
  index=+b.dataset.clip;const c=current()
  rail.setPointerCapture(e.pointerId)
  drag={c,x:e.clientX,side:e.target.dataset.side,scale:api.msPerPixel()}
  show(true);jump(c)
 }
 rail.onpointermove=e=>{
  if(!drag||!rail.hasPointerCapture(e.pointerId))return
  const {c,side,scale}=drag
  const delta=Math.round((e.clientX-drag.x)*scale)
  if(!delta&&group!==drag)return
  const min=Math.min(c.endMs-c.startMs,Math.ceil(1000/p().fps))
  let {startMs,endMs}=c
  const lane=clips().filter((v,i)=>i!==index&&v.lane===c.lane)
  const low=Math.max(0,...lane.filter(v=>v.endMs<=startMs).map(v=>v.endMs))
  const high=Math.min(length(),...lane.filter(v=>v.startMs>=endMs).map(v=>v.startMs))
  if(side==='left')startMs=clamp(startMs+delta,low,endMs-min)
  else if(side==='right')endMs=clamp(endMs+delta,startMs+min,high)
  else{
   const d=clamp(delta,low-startMs,high-endMs)
   startMs+=d;endMs+=d
  }
  if(startMs===current().startMs&&endMs===current().endMs)return
  if(change({startMs,endMs},drag))jump(current())
 }
 rail.onlostpointercapture=()=>{drag=group=null}
 grip.onpointerdown=e=>{
  if(e.button!==0||!current())return
  api.pause();grip.setPointerCapture(e.pointerId)
  drag={c:current(),x:e.clientX,y:e.clientY}
 }
 grip.onpointermove=e=>{
  if(!drag||!grip.hasPointerCapture(e.pointerId))return
  const shift=(n,d,size)=>clamp(Math.round((n+d*100/size)*10)/10,-100,100)
  change({x:shift(drag.c.x,e.clientX-drag.x,tile.clientWidth),y:shift(drag.c.y,e.clientY-drag.y,tile.clientHeight)},drag)
 }
 grip.onlostpointercapture=()=>{drag=group=null}
 function render(){
  const time=api.frame()*1000/p().fps
  if(!p().broadcast?.enabled&&!clips().some(c=>c.type!=='lensFlash'&&time>=c.startMs&&time<c.endMs)){
   if(rendered)ctx.clearRect(0,0,tile.width,tile.height)
   rendered=false;tile.hidden=grip.hidden=true;return
  }
  prepareVideos(p(),api.frame(),false,api.message)
  rendered=true;tile.hidden=false
  ctx.clearRect(0,0,tile.width,tile.height)
  const pos=paintOverlays(ctx,p(),api.frame(),visitor,cam,index)
  grip.hidden=!pos||!open()||root.hasAttribute('data-color')||api.playing()
  if(!grip.hidden){
   const asset=assetFor(p(),current())
   const delta=asset?(pos.y>.5?-1:1)*38:0
   const offset=(t,n,d)=>clamp(t*n+d,19,n-19)-n/2
   grip.style.left='calc(50% + '+offset(pos.x,tile.clientWidth,0)+'px)'
   grip.style.top='calc(50% + '+offset(pos.y,tile.clientHeight,delta)+'px)'
  }
 }
 return {
  init(){index=-1;group=drag=null;tracks();board.sync();sync()},
  boardCommand:board.command,
  async designPreview(g,args){
   const project=p(),frame=api.frame(),trial=board.trial(args)
   await prepareVideos(project,frame,true)
   if(project!==p()||frame!==api.frame())throw Error('再生位置が変わりました')
   paintOverlays(g,trial,frame,visitor,cam)
  },
  get busy(){return !!drag},
  layout(w,h){
   const scale=1920/Math.max(w,h)
   tile.width=Math.round(w*scale);tile.height=Math.round(h*scale)
   tile.style.cssText='width:'+w+'px;height:'+h+'px'
  },
  render,draw,importFile,inserts,
  preview(g){
   if(!clips().length&&!p().broadcast?.enabled)return
   const pending=prepareVideos(p(),api.frame(),true)
   if(!pending)return paintOverlays(g,p(),api.frame(),visitor,cam)
   const project=p(),frame=api.frame(),track=clips()
   return pending.then(()=>{
    if(project!==p()||track!==clips()||frame!==api.frame())throw Error('素材の読み込み中に表示が変わりました。もう一度確認してください')
    paintOverlays(g,project,frame,visitor,cam)
   })
  },
  async burn(g){
   if(!clips().length&&!p().broadcast?.enabled)return
   await prepareVideos(p(),api.frame(),true)
   paintOverlays(g,p(),api.frame(),visitor,cam)
  },
  apply(args){
   if(args.clips?.some(c=>c.type==='lensFlash')&&!visitor.materials.hasLenses)throw Error('対応するレンズ素材がありません')
   const next=batch(p(),args)
   update(next,-1)
   api.message('AI が FX を編集しました。Ctrl+Z でまとめて戻せます')
   return {total:next.length}
  }
 }
}

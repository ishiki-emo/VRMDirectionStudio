// The project owns encoded bytes. Undo entries share immutable asset records.
// Browser resources follow the record's lifetime and never enter JSON or MCP.
const cache=new WeakMap()
const formats={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',webm:'video/webm',mp4:'video/mp4'}
const maxBytes=96*1024*1024
export const mediaFile=name=>/\.(png|jpe?g|webp|gif|webm|mp4)$/i.test(name)
const mime=name=>formats[name.split('.').pop().toLowerCase()]
export const mediaInfo=a=>cache.get(a)
export const assetFor=(p,c)=>p.assets?.find(a=>a.id===c.asset)
export const assetTitle=(p,c)=>assetFor(p,c)?.name??'素材'
function checkAsset(a){
 if(!a||!Number.isSafeInteger(a.id)||a.id<1||typeof a.name!=='string'||a.name.length>512||!mediaFile(a.name)||
    typeof a.data!=='string'||!a.data.length||a.data.length>maxBytes*4/3)throw Error('素材の形式またはサイズが不正です')
}
export function checkAssets(p){
 const items=p.assets??[]
 if(!Array.isArray(items)||items.length>100)throw Error('素材は100点までです')
 const ids=new Set()
 let bytes=0
 for(const a of items){
  checkAsset(a)
  if(ids.has(a.id))throw Error('素材番号が重複しています')
  ids.add(a.id);bytes+=a.data.length*.75
 }
 if(bytes>maxBytes)throw Error('素材の合計は96 MB以内にしてください')
 for(const c of p.overlays??[])if(c.type==='media'&&!ids.has(c.asset))throw Error('参照先の素材がありません')
}
function event(video,type,action){
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(failed,12000)
  function clean(){
   clearTimeout(timer);video.removeEventListener(type,ready);video.removeEventListener('error',failed)
  }
  function ready(){clean();resolve()}
  function failed(){clean();reject(Error('動画を読み込めません。Chrome で再生できる WebM または MP4 を選んでください'))}
  video.addEventListener(type,ready);video.addEventListener('error',failed)
  try{action()}catch{failed()}
 })
}
async function videoSource(blob){
 const video=document.createElement('video')
 video.muted=true;video.preload='auto';video.playsInline=true
 const url=URL.createObjectURL(blob)
 try{
  await event(video,'loadeddata',()=>{video.src=url})
  if(!Number.isFinite(video.duration)||!video.duration)throw Error('動画の長さを取得できませんでした。再エンコードした動画を選んでください')
  const frame=document.createElement('canvas')
  frame.width=video.videoWidth;frame.height=video.videoHeight
  const g=frame.getContext('2d')
  function snapshot(){
   g.clearRect(0,0,frame.width,frame.height)
   g.drawImage(video,0,0)
  }
  snapshot()
  return {video,frame,snapshot}
 }finally{URL.revokeObjectURL(url)}
}
function size(w,h,n){
 if(!w||!h||w*h*n>64*1024*1024)throw Error('素材の解像度かアニメーションのフレーム数を減らしてください')
 return w*h*n
}
async function decode(asset){
 const type=mime(asset.name)
 const bytes=Uint8Array.from(atob(asset.data),s=>s.charCodeAt(0))
 const blob=new Blob([bytes],{type})
 if(type.startsWith('video/')){
  const player=await videoSource(blob),v=player.video
  return {blob,players:[player],width:v.videoWidth,height:v.videoHeight,duration:Math.round(v.duration*1000),pixels:size(v.videoWidth,v.videoHeight,1)}
 }
 const frames=[]
 let duration=0
 if(['image/webp','image/gif'].includes(type)&&window.ImageDecoder){
  const decoder=new ImageDecoder({type,data:bytes,preferAnimation:true})
  try{
   await decoder.tracks.ready
   const n=decoder.tracks.selectedTrack.frameCount
   for(let i=0;i<n;i++){
    const {image}=await decoder.decode({frameIndex:i})
    try{
     size(image.displayWidth,image.displayHeight,n)
     if(n>1)duration+=Math.max(1,(image.duration||100000)/1000)
     frames.push({image:await createImageBitmap(image),end:duration})
    }finally{image.close()}
   }
  }finally{decoder.close()}
 }else{
  if(type==='image/gif'||type==='image/webp'&&new TextDecoder().decode(bytes.subarray(0,256)).includes('ANIM'))
   throw Error('アニメ画像は ImageDecoder 対応ブラウザで開いてください')
  frames.push({image:await createImageBitmap(blob)})
 }
 const {width,height}=frames[0].image
 return {frames,width,height,duration:Math.round(duration),pixels:size(width,height,frames.length)}
}
export async function prepareAssets(p){
 checkAssets(p)
 let pixels=0
 for(const a of p.assets??[]){
  if(!cache.has(a)){
   try{cache.set(a,await decode(a))}
   catch(e){throw Error(a.name+' ・ '+e.message)}
  }
  pixels+=cache.get(a).pixels
  if(pixels>128*1024*1024)throw Error('展開後の素材が大きすぎます。解像度か点数を減らしてください')
 }
}
export async function importMedia(p,file,matchName=false){
 if(!mediaFile(file.name)||file.size>maxBytes)throw Error('PNG / JPEG / WebP / GIF / WebM / MP4（96 MB以内）を選んでください')
 const reader=new FileReader()
 const data=await new Promise((resolve,reject)=>{
  reader.onload=()=>resolve(reader.result.split(',')[1])
  reader.onerror=()=>reject(Error('素材を読み込めません'))
  reader.readAsDataURL(file)
 })
 const assets=p.assets??[]
 // Daily placements use the dated name to recognize subsequent manual edits.
 const match=assets.find(a=>a.data===data&&(!matchName||a.name===file.name))
 if(match)return match
 const a={id:Math.max(0,...assets.map(v=>v.id))+1,name:file.name,data}
 await prepareAssets({...p,assets:[...assets,a]})
 return a
}
function elapsed(c,m,ms){
 const t=Math.max(0,(ms-c.startMs)*c.speed/100)
 return !m.duration?0:c.loop?t%m.duration:Math.min(t,m.duration-.01)
}
// A repeated asset can have two simultaneous playheads. Each lane seeks independently.
async function seek(m,lane,ms,wait){
 const i=lane-3
 if(!m.players[i]){
  if(!m.second)m.second=videoSource(m.blob).then(v=>m.players[1]=v)
  await m.second
 }
 const state=m.players[i],v=state.video
 if(state.pending){
  if(!wait)return
  await state.pending
 }
 const target=Math.min(ms/1000,Math.max(0,v.duration-.001))
 if(Math.abs(v.currentTime-target)<.0001)return
 // Retain the last decoded frame while Chrome seeks, avoiding transparent flashes during playback.
 state.pending=event(v,'seeked',()=>{v.currentTime=target}).then(state.snapshot)
 try{await state.pending}finally{state.pending=null}
}
export function prepareVideos(p,frame,wait,message){
 const ms=frame*1000/p.fps,tasks=[]
 for(const c of p.overlays??[]){
  if(c.type!=='media'||ms<c.startMs||ms>=c.endMs)continue
  const m=mediaInfo(assetFor(p,c))
  if(!m?.players)continue
  if(m.error){if(wait)throw m.error;continue}
  const task=seek(m,c.lane,elapsed(c,m,ms),wait)
  if(wait)tasks.push(task)
  else task.catch(e=>{m.error=e;message(e.message)})
 }
 if(tasks.length)return Promise.all(tasks)
}
const TAU=Math.PI*2
const back=t=>1+2.4*(t-1)**3+1.4*(t-1)**2
const bounce=t=>t<.55?(t/.55)**2:1-.16*Math.sin(Math.PI*(t-.55)/.45)**2
// Offsets are fractions of the frame. Depends only on the clip clock, so seeking and export match.
export function mediaMotion(c,ms,side){
 const span=c.endMs-c.startMs,squeeze=Math.min(1,span/900),pose={x:0,y:0,scale:1,turn:0,alpha:1}
 const move=(kind,t,out)=>{
  if(t>=1||!kind||kind==='none')return
  const k=back(Math.max(0,t))
  if(kind==='pop')pose.scale*=Math.max(0,k)
  else if(kind==='slide'){pose.x+=side*.42*(1-k);pose.turn+=side*22*(1-k)}
  else if(kind==='drop'){
   if(out){pose.y+=.75*(1-t)**2;pose.turn+=side*30*(1-t)}
   else pose.y-=.75*(1-bounce(Math.max(0,t)))
  }else{pose.scale*=Math.max(0,k);pose.turn-=200*(1-k)}
  pose.alpha*=Math.min(1,Math.max(0,t)*5)
 }
 move(c.enter,(ms-c.startMs)/(450*squeeze))
 move(c.exit,(c.endMs-ms)/(300*squeeze),true)
 const s=(ms-c.startMs)/1000
 if(c.idle==='float'){pose.y+=.009*Math.sin(s*TAU*.55);pose.turn+=1.5*Math.sin(s*TAU*.4)}
 else if(c.idle==='sway')pose.turn+=5*Math.sin(s*TAU*.7)
 else if(c.idle==='pulse')pose.scale*=1+.035*Math.sin(s*TAU*1.1)
 else if(c.idle==='hop')pose.y-=.022*Math.abs(Math.sin(s*TAU*.8))
 return pose
}
export function drawMedia(g,p,c,x,y,ms){
 const m=mediaInfo(assetFor(p,c))
 if(!m)return
 const t=elapsed(c,m,ms)
 const image=m.players?m.players[c.lane-3]?.frame:(m.frames.find(f=>f.end>t)??m.frames.at(-1)).image
 if(!image)return
 const w=g.canvas.width,h=g.canvas.height
 const k=Math.min(w/m.width,h/m.height)*c.size/100
 const fade=c.fade?Math.min(1,(ms-c.startMs)/c.fade,(c.endMs-ms)/c.fade):1
 const move=mediaMotion(c,ms,x<w/2?-1:1)
 if(!move.scale||!move.alpha)return
 g.save();g.translate(x+move.x*w,y+move.y*h);g.rotate((c.rotation+move.turn)*Math.PI/180);g.scale(move.scale,move.scale)
 g.globalAlpha=fade*c.opacity/100*move.alpha
 g.drawImage(image,-m.width*k/2,-m.height*k/2,m.width*k,m.height*k)
 g.restore()
}

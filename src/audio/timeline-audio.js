import {presets} from './se-catalog.js'
import {mixGain} from './loudness.js'
// Immutable assets are shared with undo history. Only the original bytes go into JSON.
const decoded=new WeakMap()
const clamp=(x,min,max)=>Math.max(min,Math.min(x,max))
const limit=128*1024*1024
const cache=new Map()
let library
function libraryData(){
 if(library)return library
 const source=globalThis.document?.getElementById('seData')
 library=source?JSON.parse(source.textContent):{}
 source?.remove()
 return library
}
export const availableSounds=()=>presets.filter(s=>!s.file||Object.hasOwn(libraryData(),s.id))
export const hasLibrary=()=>availableSounds().length===presets.length
function bytesOf(data){
 const s=atob(data),bytes=new Uint8Array(s.length)
 for(let i=0;i<s.length;i++)bytes[i]=s.charCodeAt(i)
 return bytes
}
const loading=new Map()
// Decode once per output rate. The level of each file is matched here, before clip volume.
export function loadLibrary(ctx){
 const rate=ctx.sampleRate
 if(!loading.has(rate))loading.set(rate,Promise.all(availableSounds().filter(s=>s.file).map(async s=>{
  const b=await ctx.decodeAudioData(bytesOf(libraryData()[s.id]).buffer)
  for(let ch=0;ch<b.numberOfChannels;ch++){
   const samples=b.getChannelData(ch)
   for(let i=0;i<samples.length;i++)samples[i]*=s.gain
  }
  cache.set(rate+'/'+s.id,b)
 })).catch(e=>{loading.delete(rate);throw e}))
 return loading.get(rate)
}
function recorded(id,ctx){
 const b=cache.get(ctx.sampleRate+'/'+id)
 if(b)return b
 const s=presets[-id-1]
 throw Error(Object.hasOwn(libraryData(),id)?'効果音を準備中です。少し待ってからもう一度お試しください':
  '効果音「'+s.name+'」が入っていません。本人用のスタジオか Start-MorningStudio.cmd で開いてください')
}
function sparkle(ctx){
 if(cache.has(ctx.sampleRate))return cache.get(ctx.sampleRate)
 const rate=ctx.sampleRate,b=ctx.createBuffer(2,Math.round(rate*1.15),rate)
 // A quick upward flourish, a glassy chime and two softer echoes.
 for(let ch=0;ch<2;ch++){
  const samples=b.getChannelData(ch)
  for(const [on,hz,level,decay,pan] of [[0,988,.14,.055,-.4],[.034,1480,.12,.068,.35],[.075,1976,.21,.20,0],[.078,2960,.065,.13,-.4],[.127,2489,.085,.14,.55],[.195,3951,.038,.11,-.55],[.27,1976,.036,.17,.45]]){
   for(let i=Math.ceil(on*rate);i<b.length;i++){
    const t=i/rate-on,a=Math.PI*2*hz*t
    samples[i]+=level*(1+(ch?pan:-pan))*(1-Math.exp(-t*750))*Math.exp(-t/decay)*Math.min(1,(b.length-i)/(.04*rate))*(Math.sin(a)+.16*Math.sin(a*2.013))
   }
  }
 }
 cache.set(rate,b)
 return b
}
export async function readSound(file,ctx){
 if(file.size>limit)throw Error('音素材は合計128 MBまでです')
 const buffer=await ctx.decodeAudioData(await file.arrayBuffer())
 if(buffer.duration>3600||buffer.numberOfChannels>2)throw Error('60分以内のモノラルかステレオを選んでください')
 const data=await new Promise((resolve,reject)=>{
  const reader=new FileReader()
  reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(reader.error)
  reader.readAsDataURL(file)
 })
 const asset={name:file.name,data}
 decoded.set(asset,buffer)
 return asset
}
function accent(id,ctx){
 const rate=ctx.sampleRate,key=rate+'/'+id
 if(cache.has(key))return cache.get(key)
 const b=ctx.createBuffer(1,Math.round(rate*presets[-id-1].durationMs/1000),rate)
 const data=b.getChannelData(0),sin=x=>Math.sin(2*Math.PI*x)
 let seed=73,low=0,mid=0
 for(let i=0;i<data.length;i++){
  const t=i/rate
  seed=seed*16807%2147483647
  const noise=seed/1073741824-1
  low+=.05*(noise-low);mid+=.44*(noise-mid)
  let v
  switch(id){
   case -2:v=.45*sin(320*t+9*(1-Math.exp(-60*t)))*Math.exp(-24*t);break
   case -3:v=.44*sin(143*t+4*(1-Math.exp(-85*t)))*Math.exp(-19*t)+.52*(mid-low)*Math.exp(-37*t);break
   case -4:v=.29*sin(1175*t)*Math.exp(-8*t)+(t<.18?0:.31*sin(880*(t-.18))*Math.exp(-7*(t-.18)));break
   case -5:v=.34*sin(540*t-345*t*t+ .11*sin(7*t))*Math.exp(-4*t);break
   case -6:v=.55*(mid-low)*Math.exp(-(((t-.12)/.061)**2));break
  }
  data[i]=v*Math.min(1,t*600,(data.length-i)/(.025*rate))
 }
 cache.set(key,b)
 return b
}
export function soundBuffer(p,id,ctx){
 return id===-1?sparkle(ctx):presets[-id-1]?.file?recorded(id,ctx):id<0?accent(id,ctx):decoded.get(p.soundAssets?.[id])
}
export function checkSize(assets){
 if(assets.reduce((n,a)=>n+a.data.length,0)>Math.ceil(limit/3)*4)throw Error('音素材は合計128 MBまでです')
}
export async function prepareSounds(p,ctx){
 const assets=p.soundAssets??[],clips=p.sounds??[]
 if(!Array.isArray(assets)||!Array.isArray(clips)||assets.some(a=>typeof a?.name!=='string'||typeof a.data!=='string'))throw Error('音素材が不正です')
 checkSize(assets)
 for(const a of assets){
  const b=await ctx().decodeAudioData(bytesOf(a.data).buffer)
  if(b.duration>3600||b.numberOfChannels>2)throw Error('音素材の形式が不正です')
  decoded.set(a,b)
 }
 if(clips.some(c=>presets[-c?.asset-1]?.file))await loadLibrary(ctx())
 for(const c of clips){
  if(!['se','bgm'].includes(c?.track)||!Number.isInteger(c.asset)||c.asset< -presets.length||c.asset>=assets.length||
   (c.source!==undefined&&!['manual','ai'].includes(c.source))||
   ![c.start,c.duration,c.trim,c.fadeIn,c.fadeOut].every(n=>Number.isFinite(n)&&n>=0&&n<=3600)||
   !c.duration||!Number.isFinite(c.volume)||c.volume<0||c.volume>200||typeof c.loop!=='boolean'||
   c.trim>=soundBuffer(p,c.asset,ctx()).duration)throw Error('SE・BGM クリップの設定が不正です')
 }
}
// Use the same sample offsets and gain envelope for playback and MP4 blocks.
export function soundtrack(p,voice,ctx){
 const voiceLevel=mixGain(p.mixer,'voice')
 if(!p.sounds?.length&&(!voice||voiceLevel===1))return voice
 const sampleRate=ctx.sampleRate,samples=t=>Math.round(t*sampleRate)
 const parts=(p.sounds??[]).map(c=>{
  const b=soundBuffer(p,c.asset,ctx),start=samples(c.start),trim=samples(c.trim)
  const length=Math.min(samples(c.duration),c.loop?Infinity:b.length-trim)
  const scale=Math.min(1,length/Math.max(1,samples(c.fadeIn+c.fadeOut)))
  const attack=Math.round(samples(c.fadeIn)*scale),release=Math.min(length-attack,Math.round(samples(c.fadeOut)*scale))
  return {b,start,trim,end:start+length,attack,release,level:c.volume/100*mixGain(p.mixer,c.track),loop:c.loop,track:c.track}
 })
 if(voice)parts.unshift({b:voice,start:0,trim:0,end:voice.length,attack:0,release:0,level:voiceLevel})
 const numberOfChannels=p.sounds?.length?2:Math.min(voice.numberOfChannels,2)
 function gain(part,i){
  const {start,end,attack,release,level}=part
  if(i<start+attack)return level*(i-start)/attack
  if(i>end-release)return level*(end-i)/release
  return level
 }
 function raw(data,first,n){
  for(const part of parts){
   const {b,start,end,trim}=part
   const left=Math.max(first,start),right=Math.min(first+n,end)
   if(left>=right)continue
   const l=b.getChannelData(0),r=b.numberOfChannels>1?b.getChannelData(1):l
   for(let i=left;i<right;i++){
    const j=(i-start+trim)%b.length,g=gain(part,i)
    data[i-first]+=l[j]*g
    if(numberOfChannels===2)data[n+i-first]+=r[j]*g
   }
  }
 }
 function read(data,first,n){
  raw(data,first,n)
  for(let i=0;i<data.length;i++)data[i]=clamp(data[i],-1,1)
 }
 return {sampleRate,numberOfChannels,read,raw,parts,gain}
}
export function startSound(ctx,mix,epoch,from,to,settings){
 const first=Math.round(from*ctx.sampleRate),last=Math.round(to*ctx.sampleRate)
 const nodes=[]
 const buses=new Map()
 for(const part of mix.parts??[{b:mix,start:0,end:mix.length,trim:0}]){
  const {b,start,end,trim,attack,release}=part
  const a=Math.max(start,first),z=Math.min(end,last)
  if(a>=z)continue
  const when=i=>epoch+(i-first)/ctx.sampleRate
  const src=ctx.createBufferSource(),level=ctx.createGain()
  src.buffer=b;src.loop=!!part.loop
  if(mix.gain){
   level.gain.setValueAtTime(mix.gain(part,a),when(a))
   for(const i of [start+attack,end-release,z]){
    if(i>a&&i<=z)level.gain.linearRampToValueAtTime(mix.gain(part,i),when(i))
   }
  }
  const track=part.track??'voice'
  if(!buses.has(track)){
   const bus=ctx.createGain()
   bus.gain.value=mixGain(settings,track)
   bus.connect(ctx.destination);buses.set(track,bus)
  }
  src.connect(level);level.connect(buses.get(track))
  src.start(when(a),((a-start+trim)%b.length)/ctx.sampleRate)
  src.stop(when(z))
  nodes.push([src,level])
 }
 function stop(){
  for(const [src,level] of nodes){src.stop();src.disconnect();level.disconnect()}
  for(const bus of buses.values())bus.disconnect()
 }
 stop.adjust=m=>{for(const [track,bus] of buses)bus.gain.setTargetAtTime(mixGain(m,track),ctx.currentTime,.008)}
 return stop
}

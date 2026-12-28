// Integrated programme loudness, ITU-R BS.1770-5 Annex 1 (mono / stereo).
// The reference shelf and high pass are transformed for the AudioContext rate.
function weighting(rate){
 function filter(freq,q,shelf){
  const k=Math.tan(Math.PI*freq/rate),kk=k*k,a=1+k/q+kk
  const v=shelf?10**(3.999843853973347/20):1,m=v**.4996667741545416
  const b0=shelf?(v+m*k/q+kk)/a:1,b1=shelf?2*(kk-v)/a:-2,b2=shelf?(v-m*k/q+kk)/a:1
  const a1=2*(kk-1)/a,a2=(1-k/q+kk)/a
  let z1=0,z2=0
  return x=>{
   const y=b0*x+z1
   z1=b1*x-a1*y+z2;z2=b2*x-a2*y
   return y
  }
 }
 const hi=filter(1681.974450955533,.7071752369554196,true)
 const hp=filter(38.13547087602444,.5003270373238773,false)
 return x=>hp(hi(x))
}
// Four polyphase FIRs from Annex 2 in units of 1/8192.
const a=[14,90,-161,272,-487,1125,7964,-838,390,-218,122,-68]
const b=[-239,240,-424,730,-1364,3810,6388,-1641,832,-477,271,-155]
const phases=[a,b,b.slice().reverse(),a.slice().reverse()]
function peakMeter(){
 const history=new Float32Array(24)
 let pos=0
 return x=>{
  history[pos]=history[pos+12]=x
  pos=(pos+1)%12
  let max=Math.abs(x)
  for(let j=0;j<4;j++){
   const f=phases[j]
   let sum=0
   for(let i=0;i<12;i++)sum+=history[pos+i]*f[i]
   max=Math.max(max,Math.abs(sum/8192))
  }
  return max
 }
}
const db=n=>20*Math.log10(n)
const amplitude=d=>10**(d/20)
const lufs=e=>-.691+10*Math.log10(e)
function integrated(blocks){
 function gated(threshold){
  let sum=0,n=0
  for(const e of blocks)if(e>threshold){sum+=e;n++}
  return n?sum/n:0
 }
 const abs=10**((-70+.691)/10)
 return lufs(gated(Math.max(abs,gated(abs)/10)))
}
export const defaults={voice:0,bgm:0,se:0,master:0,normalize:false,target:-14,ceiling:-1.5}
export function validateMixer(m){
 if(m===undefined)return
 if(!m||typeof m.normalize!=='boolean'||Object.keys(defaults).some(k=>{
  const v=m[k]
  if(k==='normalize')return false
  return !Number.isFinite(v)||(k==='target'?v< -24||v> -10:k==='ceiling'?v< -6||v> -.5:v< -60||v>12)
 }))throw Error('ミキサーの設定が不正です')
}
export function mixGain(m,k){
 if(!m)return 1
 return m[k]<=-60||m.master<=-60?0:amplitude(m[k]+m.master)
}
function read(buffer,data,first,n){
 if(buffer.raw)buffer.raw(data,first,n)
 else for(let i=0;i<Math.min(2,buffer.numberOfChannels);i++)data.set(buffer.getChannelData(i).subarray(first,first+n),i*n)
}
// Gain points at 5 ms intervals. Each interval is bounded at both endpoints.
function envelope(peaks,rate,step,boost,limit){
 const gain=new Float32Array(peaks.length+1).fill(boost)
 for(let i=0;i<peaks.length;i++){
  const bound=peaks[i]?limit/peaks[i]:boost
  gain[i]=Math.min(gain[i],bound)
  gain[i+1]=Math.min(gain[i+1],bound)
 }
 const release=Math.exp(-step/(rate*.095))
 for(let i=1;i<gain.length;i++)gain[i]=Math.min(gain[i],boost+(gain[i-1]-boost)*release)
 for(let i=gain.length-2;i>=0;i--)gain[i]=Math.min(gain[i],gain[i+1]+boost*.29)
 return gain
}
export async function masterAudio(buffer,{start,stop,fps},settings,progress=()=>{},signal){
 const rate=buffer.sampleRate,channels=Math.min(2,buffer.numberOfChannels)
 const first=Math.round(start*rate/fps),length=Math.round((stop-start)*rate/fps)
 const step=Math.round(.005*rate),hop=Math.round(.1*rate)
 const peaks=new Float32Array(Math.ceil(length/step))
 const data=new Float32Array(hop*channels)
 let gain,trim=1
 function render(dst,at,n){
  read(buffer,dst,at,n)
  if(!gain)return
  for(let i=0;i<n;i++){
   const u=(at-first+i)/step,j=Math.floor(u)
   const g=trim*(gain[j]+(gain[j+1]-gain[j])*(u-j))
   dst[i]*=g
   if(channels===2)dst[i+n]*=g
  }
 }
 async function measure(pass){
  const filters=Array.from({length:channels},()=>weighting(rate))
  const meters=filters.map(()=>peakMeter())
  const energy=[],blocks=[]
  let peak=0,last=performance.now()
  for(let at=0;at<length;at+=hop){
   const n=Math.min(length-at,hop)
   data.fill(0);render(data,first+at,n)
   let sum=0
   for(let c=0;c<channels;c++){
    const filter=filters[c],meter=meters[c]
    for(let i=0;i<n;i++){
     const x=data[c*n+i],y=filter(x),v=meter(x)
     sum+=y*y;peak=Math.max(peak,v)
     if(!pass){
      const j=Math.floor((at+i)/step)
      peaks[j]=Math.max(peaks[j],v)
     }
    }
   }
   if(n===hop){
    energy.push(sum/hop)
    if(energy.length>=4){
     blocks.push((energy[0]+energy[1]+energy[2]+energy[3])/4)
     energy.shift()
    }
   }
   if(performance.now()-last>38){
    progress(pass,Math.round(100*(at+n)/length))
    await new Promise(resolve=>setTimeout(resolve,0))
    signal?.throwIfAborted();last=performance.now()
   }
  }
  for(const meter of meters)for(let i=0;i<12;i++){
   const v=meter(0)
   peak=Math.max(peak,v)
   if(!pass)peaks[peaks.length-1]=Math.max(peaks.at(-1),v)
  }
  return {integrated:integrated(blocks),peak:db(peak)}
 }
 const before=await measure(0)
 if(!Number.isFinite(before.peak))return {buffer,before,after:before,note:'無音区間'}
 const valid=Number.isFinite(before.integrated)
 const limit=amplitude(settings.ceiling)
 let boost=valid?Math.min(24,settings.target-before.integrated):0
 let after
 for(let pass=1;pass<=3;pass++){
  gain=envelope(peaks,rate,step,amplitude(boost),limit)
  after=await measure(pass)
  if(!valid||!Number.isFinite(after.integrated)||Math.abs(settings.target-after.integrated)<.07||boost>=24)break
  boost=Math.min(24,boost+settings.target-after.integrated)
 }
 if(after.peak>settings.ceiling){
  const delta=settings.ceiling-after.peak
  trim=amplitude(delta);after.peak=settings.ceiling;after.integrated+=delta
 }
 const note=!valid?'0.4秒未満または測定下限以下。ピークのみ調整':Math.abs(after.integrated-settings.target)>.25?'ピーク保護・増幅上限を優先':''
 return {buffer:{sampleRate:rate,numberOfChannels:channels,read:render},before,after,note}
}
const fmt=x=>Number.isFinite(x)?x.toFixed(1):'—'
export function report({before,after,note}){
 return '補正前 '+fmt(before.integrated)+' LUFS ／ '+fmt(before.peak)+' dBTP\n補正後 '+fmt(after.integrated)+' LUFS ／ '+fmt(after.peak)+' dBTP'+(note?'\n'+note:'')
}

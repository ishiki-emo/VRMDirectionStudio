/*!
LPC vowel estimation adapted from Keshin2D (https://github.com/ishiki-emo/Keshin2D)
MIT License
Copyright (c) 2026 ろてじん
Copyright (c) 2026 ishiki-emo (changes in this fork)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
// Offline version of Keshin2D's LPC vowel estimator. Each row covers 20 ms.
// Keep analysis independent of timeline FPS and of the audio output device.
export const rate=50
const centers=[[780,1250],[290,2300],[330,1350],[480,1900],[480,850]]
const clamp=x=>Math.max(0,Math.min(1,x))

function predictor(n,fs){
 const order=Math.round(fs/1000)+3
 const r=new Float64Array(order+1),a=r.slice(),prev=r.slice()
 const win=Float64Array.from({length:n},(_,i)=>.54-.46*Math.cos(2*Math.PI*i/(n-1)))
 const x=new Float64Array(n)
 const grid=[]
 for(let f=150;f<=3300;f+=20){
  const angle=2*Math.PI*f/fs
  grid.push({f,cos:Float64Array.from(a,(_,i)=>Math.cos(i*angle)),sin:Float64Array.from(a,(_,i)=>Math.sin(i*angle))})
 }
 return (pcm,start)=>{
  let energy=0,cross=0,last=pcm[start-1]??0
  for(let i=0;i<n;i++){
   const v=pcm[start+i]??0
   energy+=v*v
   if((v>0)!==(last>0))cross++
   x[i]=(v-.97*last)*win[i];last=v
  }
  const rms=Math.sqrt(energy/n)
  if(rms<.00008||cross*fs/(2*n)>2850)return [0,0,0]
  for(let k=0;k<=order;k++){
   let sum=0
   for(let i=k;i<n;i++)sum+=x[i]*x[i-k]
   r[k]=sum
  }
  let error=r[0]*1.0001
  if(error<1e-10)return [0,0,0]
  a[0]=1
  for(let i=1;i<=order;i++){
   let acc=r[i]
   for(let j=1;j<i;j++)acc+=a[j]*r[i-j]
   const k=-acc/error
   prev.set(a)
   for(let j=1;j<i;j++)a[j]=prev[j]+k*prev[i-j]
   a[i]=k;error*=1-k*k
   if(error<=0)return [0,0,0]
  }
  let first=0,second=0,best=0,older=0,previous=0
  for(const {f,cos,sin} of grid){
   let re=1,im=0
   for(let k=1;k<=order;k++){re+=cos[k]*a[k];im+=sin[k]*a[k]}
   const power=1/(re*re+im*im),peak=f-20
   if(previous>older&&previous>=power){
    if(!first&&peak>=210&&peak<=1200)first=peak
    else if(first&&peak>=Math.max(650,first+250)&&peak<=3000&&previous>best){best=previous;second=peak}
   }
   older=previous;previous=power
  }
  // Strongly unvoiced windows (breath, fricatives) should not open a full vowel.
  const confidence=clamp((1-error/r[0]-.18)/.55)
  return [rms*confidence,first,second]
 }
}

export async function bakeVowels(buffer,scale=1.1,progress=()=>{}){
 const step=Math.max(1,Math.round(buffer.sampleRate/11025)),fs=buffer.sampleRate/step
 const n=Math.round(fs*.04),analyze=predictor(n,fs)
 const count=Math.ceil(buffer.duration*rate)
 const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i))
 const levels=new Float32Array(count),weights=new Float32Array(count*5)
 const histogram=new Uint32Array(91)
 let spoken=0,lastYield=performance.now()
 // Bounded working memory for long WAVs. Overlap analysis windows across chunks.
 for(let base=0;base<count;base+=rate){
  const start=Math.round(base*fs/rate)-n
  const pcm=new Float32Array(Math.ceil(fs)+2*n)
  for(const channel of channels){
   for(let j=0;j<pcm.length;j++){
    const k=(start+j)*step
    if(k<0||k+step>channel.length)continue
    let sum=0
    for(let i=0;i<step;i++)sum+=channel[k+i]
    pcm[j]+=sum/(step*channels.length)
   }
  }
  for(let i=base;i<Math.min(count,base+rate);i++){
   const [level,f1,f2]=analyze(pcm,Math.round((i+.5)*fs/rate-start-n/2))
   if(!level)continue
   if(!f1||!f2){
    // Do not fabricate a vowel for a single spectral peak.
    continue
   }
   levels[i]=level
   histogram[Math.min(90,Math.max(0,Math.round(-20*Math.log10(level))))]++;spoken++
   let sum=0
   for(let v=0;v<5;v++){
    const [a,b]=centers[v]
    const distance=Math.log(f1/(a*scale))**2+Math.log(f2/(b*scale))**2
    sum+=weights[i*5+v]=Math.exp(-distance/.058)
   }
   for(let v=0;v<5;v++)weights[i*5+v]/=sum
  }
  if(performance.now()-lastYield>35){
   progress(Math.min(99,Math.round(100*(base+rate)/count)))
   await new Promise(resolve=>setTimeout(resolve,0));lastYield=performance.now()
  }
 }
 // Normalize against a high percentile so a single click won't close the whole take.
 let top=0,seen=0
 while(top<90&&(seen+=histogram[top])<spoken*.08)top++
 const reference=Math.max(.002,10**(-top/20))
 const rows=new Uint8Array(count*6)
 for(let i=0;i<count;i++){
  let sum=0
  const blend=[0,0,0,0,0]
  for(let j=Math.max(0,i-2);j<=Math.min(count-1,i+2);j++){
   const level=clamp(levels[j]/reference)
   const w=level*[1,3,5,3,1][j-i+2]
   sum+=w
   for(let v=0;v<5;v++)blend[v]+=weights[j*5+v]*w
  }
  if(sum>0){
   rows[i*6]=Math.round(255*Math.sqrt(sum/13))
   for(let v=0;v<5;v++)rows[i*6+1+v]=Math.round(255*blend[v]/sum)
  }
 }
 return rows
}

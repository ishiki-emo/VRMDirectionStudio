// Find where a line is actually spoken. Subtitle times often lead or trail the
// voice by a few tenths of a second, which clips words or leaves dead air.
const cache=new WeakMap()
function phrases(buffer){
 if(cache.has(buffer))return cache.get(buffer)
 const step=Math.max(1,Math.round(buffer.sampleRate/100)),count=Math.floor(buffer.length/step)
 const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i))
 const level=new Float32Array(count)
 for(let i=0;i<count;i++){
  let sum=0
  for(const data of channels)for(let j=i*step;j<(i+1)*step;j++)sum+=data[j]*data[j]
  level[i]=10*Math.log10(sum/(step*channels.length)+1e-12)
 }
 const sorted=level.slice().sort(),loud=sorted[Math.floor(count*.95)]??-120,quiet=sorted[Math.floor(count*.05)]??-120
 const found=[]
 // Continuous noise or music has no pauses to measure.
 if(loud>-60&&loud-quiet>20){
  const gate=Math.max(loud-26,quiet+8)
  for(let i=0;i<count;i++){
   if(level[i]<=gate)continue
   let last=i
   for(let j=i;j<count&&j-last<=18;j++)if(level[j]>gate)last=j
   if(last-i>=8)found.push([i/100,(last+1)/100])
   i=last+18
  }
 }
 cache.set(buffer,found)
 return found
}
// Seconds in and out, with a short breath on both sides. Phrases belong to the
// line that contains their centre. Falls back to the subtitle time.
export function voiceRange(buffer,start,end,pad=.08){
 if(!buffer)return [start,end]
 const list=phrases(buffer),mine=list.filter(([a,b])=>(a+b)/2>=start&&(a+b)/2<end)
 if(!mine.length)return [start,end]
 const first=mine[0],last=mine.at(-1)
 if(first[0]<start-1||last[1]>end+1)return [start,end]
 const before=list.findLast(v=>v[1]<=first[0])?.[1]??0,after=list.find(v=>v[0]>=last[1])?.[0]??buffer.duration
 return [Math.max(0,before,first[0]-pad),Math.min(buffer.duration,after,last[1]+pad)]
}

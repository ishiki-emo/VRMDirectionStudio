import {captionRect} from './director-layout.js'

// Never infer an episode from today's date or from the newest available folder.
export function episodeDate(...names){
 const dates=new Set()
 for(const name of names){
  if(typeof name!=='string'||/^Morning-\d{4}-\d\d-\d\dT/.test(name))continue
  for(const m of name.normalize('NFKC').matchAll(/(?<!\d)(20\d\d)[年._-]?(\d\d)[月._-]?(\d\d)(?!\d)/g)){
   const [,y,mo,d]=m,date=new Date(Date.UTC(+y,+mo-1,+d))
   if(date.toISOString().slice(0,10)!==[y,mo,d].join('-'))return ''
   dates.add(y+mo+d)
  }
 }
 return dates.size===1?[...dates][0]:''
}

export function rhythm(p,clips,style){
 const out=[]
 for(const c of clips){
  let t=c.startMs
  if(t<(out.at(-1)?.endMs??0))continue
  // Allow the cut or zoom to land before introducing another focal point.
  for(const k of p.keys){
   const ms=Math.round(k.at*1000/p.fps)
   if((k.spot||k.mode==='cut'||k.director&&!k.flow)&&Math.abs(ms-t)<160)t=ms+230
  }
  for(const h of p.cameraHits??[])if(h.startMs<t+180&&h.endMs>t)t=h.endMs+90
  const se=p.sounds?.find(s=>s.track==='se'&&Math.abs(s.start*1000-t)<160)
  if(se)t=Math.max(t,Math.round(se.start*1000)+90)
  if(c.endMs-t<550||t-c.startMs>950)continue
  const quiet=style==='soft'||!!se||t!==c.startMs
  out.push({...c,startMs:t,rotation:0,enter:quiet?'none':'pop',exit:'none',fade:quiet?160:100,idle:quiet?'none':style==='comic'?'pulse':'float'})
 }
 return out
}

// Intersect the free areas across samples. Keep only candidate coordinates, never video frames.
export async function fitPictures(p,clips,review,signal){
 const samples=new Map()
 for(const c of clips){
  const first=Math.ceil(c.startMs*p.fps/1000),last=Math.ceil(c.endMs*p.fps/1000)-1
  const frames=new Set([first,last])
  for(let n=first;n<last;n+=Math.ceil(p.fps*.4))frames.add(n)
  for(const k of p.keys)if(k.at>first&&k.at<=last)frames.add(k.at)
  for(const h of p.cameraHits??[])for(const t of [h.startMs,(h.startMs+h.endMs)/2,h.endMs]){
   const n=Math.round(t*p.fps/1000)
   if(n>=first&&n<=last)frames.add(n)
  }
  for(const n of frames)samples.set(n,c)
 }
 const options=new Map()
 if(samples.size)await review(p,[...samples.keys()].sort((a,b)=>a-b),signal,false,(n,mask,face)=>{
  const c=samples.get(n),{width:w,height:h,data}=mask
  if(!options.has(c)){
   const avoid=p.subtitles.filter(s=>s.startMs<c.endMs&&s.endMs>c.startMs).map(s=>captionRect(p,s,w/h))
   const slots=[]
   for(const size of [30,26,22,18,15]){
    const r=Math.ceil(Math.min(w,h)*size*.006+4)
    for(let x=10;x<=90;x+=4)for(let y=14;y<=78;y+=4){
     const l=Math.floor(x*w/100)-r,t=Math.floor(y*h/100)-r,b=t+2*r,right=l+2*r
     if(l<4||t<4||right>w-4||b>h-4||avoid.some(([X,Y,R,B])=>l<R*w/100&&right>X*w/100&&t<B*h/100&&b>Y*h/100))continue
     slots.push({x:x-50,y:y-50,size,l,t,b,right,cost:Math.abs(x-50-c.x)+Math.abs(y-50-c.y)-size*4})
    }
   }
   options.set(c,slots.sort((a,b)=>a.cost-b.cost))
  }
  const slots=options.get(c)
  // A summed area table makes checking a whole square independent of its size.
  const stride=w+1,sum=new Uint32Array(stride*(h+1))
  for(let y=0;y<h;y++){
   let row=0
   for(let x=0;x<w;x++){
    if(data[(y*w+x)*4+3]>20)row++
    sum[(y+1)*stride+x+1]=sum[y*stride+x+1]+row
   }
  }
  options.set(c,slots.filter(({l,t,b,right})=>{
   if(p.actor&&(!face||l<(face.x+face.rx*1.35)*w&&right>(face.x-face.rx*1.35)*w&&t<(face.y+face.ry*1.3)*h&&b>(face.y-face.ry*1.3)*h))return false
   return sum[b*stride+right]-sum[b*stride+l]-sum[t*stride+right]+sum[t*stride+l]===0
  }))
 })
 return clips.flatMap(c=>{
  const slot=options.get(c)?.[0]
  return slot?[{...c,x:slot.x,y:slot.y,size:slot.size}]:[]
 })
}

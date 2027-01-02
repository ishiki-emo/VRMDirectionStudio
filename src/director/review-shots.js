import {Vector3,Quaternion} from 'three'

// Review the accent, especially for moves that start at the base pose.
const accent={crash:.16,double:.55,bounce:.18,recoil:.4,creep:.8,deadpan:.45,
 rumble:.29,tremor:.46,hop:.31,dutch:.5,dizzy:.43,whip:.32,whipY:.32,
 twist:.33,arc:.5,crane:.5,dolly:.62}

// Choose settled shots, with priority for the times graphics appear.
export function sampleFrames(p,current,single){
 if(single)return [Math.min(current,p.length-1)]
 const {start,stop,fps}=p
 const chosen=[]
 function add(n){
  n=Math.round(n)
  if(n>=start&&n<stop&&!chosen.some(i=>Math.abs(n-i)<fps*.32)&&chosen.length<12)chosen.push(n)
 }
 const b=p.broadcast
 if(b?.enabled){
  for(const [key,when] of [['title','start'],['one','first'],['two','second'],['three','third'],['cta','end']])
   if(b[key])add((b[when]+.72)*fps)
 }
 for(const h of p.cameraHits??[]){
  const ms=h.startMs+(h.endMs-h.startMs)*(accent[h.type]??0)
  add(ms*fps/1000)
 }
 for(const k of p.keys)if(k.spot)add(k.at)
 const timeline=[]
 for(const c of p.subtitles??[]){
  const lo=Math.max(start,c.startMs*fps/1000),hi=Math.min(stop,c.endMs*fps/1000)
  if(hi>lo)timeline.push(lo+(hi-lo)*.54)
 }
 for(const k of p.keys)if(k.at>=start&&k.at<stop)timeline.push(k.at+fps*.28)
 timeline.sort((a,b)=>a-b)
 const count=Math.min(timeline.length,12-chosen.length)
 for(let i=0;i<count;i++)add(timeline[Math.floor((i+.5)*timeline.length/count)])
 for(const t of timeline)add(t)
 if(!chosen.length)add(start)
 return chosen.sort((x,y)=>x-y)
}
export function faceAt(visitor,cam){
 const pt=new Vector3()
 if(!visitor.head(pt))return null
 pt.applyMatrix4(cam.matrixWorldInverse)
 const depth=-pt.z
 if(depth<=cam.near)return null
 const span=2*depth/cam.projectionMatrix.elements[5]
 pt.applyMatrix4(cam.projectionMatrix)
 return {x:(pt.x+1)/2,y:(1-pt.y)/2-.048/span,rx:.093/(span*cam.aspect),ry:.115/span,
  depth,width:span*cam.aspect,height:span}
}
// The mask contains actual alpha from the subtitle, logo and programme graphics.
export function risk(mask,face){
 if(!face)return 1
 const {x,y,rx,ry}=face
 let sum=0,total=0
 for(let i=-10;i<=10;i++)for(let j=-10;j<=10;j++){
  if(i*i+j*j>100)continue
  const u=Math.floor((x+rx*i/10)*mask.width),v=Math.floor((y+ry*j/10)*mask.height)
  const w=1.5-(i*i+j*j)/100
  const outside=u<0||u>=mask.width||v<0||v>=mask.height
  sum+=w*(outside?1:mask.data[(v*mask.width+u)*4+3]/255)
  total+=w
 }
 return sum/total
}
export function corrected(sample,review){
 const {face:f,mask,key}=sample
 if(!f||['ok','uncertain'].includes(review.issue))return null
 const x=review.dx/100,y=review.dy/100,z=review.pull/100
 let best
 for(const dx of new Set([x,0,-.09,.09,-.18,.18]))
 for(const dy of new Set([y,0,-.08,.08,-.15,.15]))
 for(const pull of new Set([z,0,.14,.24])){
  const scale=1+pull
  const target={x:f.x+dx,y:f.y+dy,rx:f.rx/scale,ry:f.ry/scale}
  if(target.x<.06||target.x>.94||target.y<.06||target.y>.94)continue
  const cover=risk(mask,target)
  const score=cover*4+Math.hypot(dx-x,dy-y,(pull-z)*.45)+.14*Math.hypot(dx,dy,pull*.5)
  if(!best||score<best.score)best={score,dx,dy,pull}
 }
 if(!best||!(best.dx||best.dy||best.pull))return null
 // Translate in the camera basis. Compensate for perspective when pulling back.
 const {dx,dy,pull}=best
 const offset=new Vector3(((.5-f.x)*pull-dx*(1+pull))*f.width,
  ((f.y-.5)*pull+dy*(1+pull))*f.height,pull*f.depth)
 offset.applyQuaternion(new Quaternion().fromArray(key.rot))
 const focus=key.manualFocus?Math.min(1000,key.focus+pull*f.depth):key.focus
 return {...key,focus,pos:new Vector3().fromArray(key.pos).add(offset).toArray(),source:'ai',director:true}
}
export function corrections(samples,reviews){
 const edits=new Map()
 for(const [i,s] of samples.entries()){
  if(s.manual)continue
  const key=corrected(s,reviews[i])
  if(!key)continue
  if(s.flow){
   // Move both ends of a continuous shot, so the correction never adds a jolt.
   const delta=new Vector3().fromArray(key.pos).sub(new Vector3().fromArray(s.key.pos)).applyQuaternion(new Quaternion().fromArray(s.key.rot).invert())
   key.pair=s.flow.map(k=>({...k,pos:delta.clone().applyQuaternion(new Quaternion().fromArray(k.rot)).add(new Vector3().fromArray(k.pos)).toArray()}))
  }
  edits.set(s.frame,key)
 }
 return edits
}
export function mergeKeys(p,edits){
 const next=new Map(p.keys.map(k=>[k.at,k]))
 for(const [at,k] of edits)for(const e of k.pair??[{...k,at:k.at??at}])next.set(e.at,e)
 return [...next.values()].sort((a,b)=>a.at-b.at)
}
export function sheet(samples){
 const first=samples[0].image,portrait=first.width<first.height
 const cols=Math.min(samples.length,portrait?4:samples.length>8?3:2)
 const rows=Math.ceil(samples.length/cols)
 const scale=Math.min(1,2048/(first.width*cols),(2048/rows-32)/first.height)
 const w=Math.floor(first.width*scale),h=Math.floor(first.height*scale)
 const canvas=document.createElement('canvas')
 canvas.width=w*cols;canvas.height=(h+32)*rows
 const g=canvas.getContext('2d')
 g.fillStyle='#101921';g.fillRect(0,0,canvas.width,canvas.height)
 g.fillStyle='white';g.font='bold 21px system-ui'
 samples.forEach(({image},i)=>{
  const x=(i%cols)*w,y=Math.floor(i/cols)*(h+32)
  g.fillText('#'+(i+1),x+8,y+24);g.drawImage(image,x,y+32,w,h)
 })
 return canvas.toDataURL('image/jpeg',.86).split(',')[1]
}

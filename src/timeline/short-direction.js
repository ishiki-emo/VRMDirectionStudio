import {Euler,Quaternion,Vector3} from 'three'
import {plain} from '../text/caption-fx.js'

// Segment original strings at UTF-16 offsets so word styles can be rebased
// without changing graphemes or detaching a ruby-like highlight from its word.
const words=new Intl.Segmenter('ja',{granularity:'word'})
const letters=new Intl.Segmenter('ja',{granularity:'grapheme'})
// Word starts where a caption may break: numbers with units, fixed endings and
// kanji compounds that the segmenter splits (涙|目) stay together.
function breaks(text){
 const boundaries=new Set([...words.segment(text)].map(s=>s.index))
 for(const m of text.matchAll(/ませんでした|(?:てい|て)(?:る|ます|た)んだ(?:な|よ|ね)?|んだ(?:な|よ|ね)|ている|ていま(?:す|した)|に(?:なった|なる|なります)|ように(?:と)?|そう(?:で|です)|(?:の)?かもしれ(?:ません|ない|なかった)|(?:て|で)しま(?:った|う|いました)|(?:あと|約|第)?[0-9０-９]+(?:月[0-9０-９]+日|年|月|日|時間|時|分|秒|回|個|本|歳|人|万|億|円|％|%)?/gu)){
  for(let i=1;i<m[0].length;i++)boundaries.delete(m.index+i)
 }
 // Compound verbs (入り込む) and fixed phrases (裏の顔) read as one word.
 for(const m of text.matchAll(/[いきぎしちにびみり](?:込|出|上|切|続|始|終|合|抜|直|返|付)[ぁ-ん]+|(?:裏|別|本当|心|昔)の\p{Script=Han}{1,2}(?:[はがをにもで](?!\p{Script=Han}))?/gu))
  for(let i=1;i<m[0].length;i++)boundaries.delete(m.index+i)
 for(const at of boundaries)if(/\p{Script=Han}$/u.test(text.slice(0,at))&&/^\p{Script=Han}/u.test(text.slice(at)))boundaries.delete(at)
 return boundaries
}
function awkward(left,right){
 let cost=0
 if(/[、。！？，!?\n]$/.test(left))cost-=3.8
 else if(/(?:は|が|で|を|に|も|と|から|けど|ので|です|ます|って)$/.test(left))cost-=2
 if(/^(?:は|が|を|の(?!かも)|に|も|で|って|です|ます)/.test(right))cost+=4
 // Keep a verb with its ending: 挑んで, 途絶えて, できている.
 if(/^(?:ん|え|っ|け|れ|し(?!か)|り|き(?!な)|て|た(?!く)|まし)/.test(right)&&!/[、。！？!?\n]$/.test(left))cost+=7
 if(/[ぁ-ん]$/.test(left)&&/^[ぁ-ん]/.test(right)&&!/(?:って|は|が|を|から|けど|ので|です|ます)$/.test(left))cost+=2
 return cost
}
const stuck=(left,right)=>!left.trim()||!right.trim()||/^[、。！？!?…ー）」』ぁぃぅぇぉゃゅょっ]/.test(right)||/[（「『]$/.test(left)
// Two short lines keep the letters large on a phone. Marks shift past the break.
function wrap(page){
 const {text}=page,points=[...letters.segment(text)].map(s=>s.index),count=points.length
 if(count<8||count>20||text.includes('\n'))return
 const ok=breaks(text)
 let best=Infinity,at
 for(let i=2;i<count-1;i++){
  const n=points[i],left=text.slice(0,n),right=text.slice(n)
  if(!ok.has(n)||stuck(left,right))continue
  const cost=Math.abs(count/2-i)*1.4+awkward(left,right)+(page.emphasis.some(m=>m.from<n&&n<m.to)?3:0)
  if(cost<best){best=cost;at=n}
 }
 if(!at||best>8)return
 page.text=text.slice(0,at)+'\n'+text.slice(at)
 for(const m of page.emphasis){if(m.from>=at)m.from++;if(m.to>at)m.to++}
}
function pages(c){
 const {text,startMs,endMs,emphasis=[]}=c
 const duration=endMs-startMs
 if(duration<1500||text.length>500||c.fx?.source==='manual')return [0,text.length]
 const points=[...letters.segment(text)].map(s=>s.index)
 points.push(text.length)
 const count=points.length-1
 const wanted=Math.min(Math.floor(duration/750),Math.ceil(count/12))
 if(wanted<2)return [0,text.length]
 const boundaries=breaks(text)
 const result=[0]
 let last=0
 for(let remaining=wanted;remaining>1;remaining--){
  const rest=text.slice(points[last]).trim()
  if(last&&count-last<=16&&!/[、。！？!?\n]./u.test(rest.replace(/[^\p{L}\p{N}]+$/u,'')))break
  const target=last+(count-last)/remaining
  let best=Infinity,choice
  for(let i=last+1;i<count;i++){
   if((i-last)*duration/count<640||(count-i)*duration/count<640)continue
   const at=points[i]
   if(!boundaries.has(at)||emphasis.some(m=>m.from<at&&at<m.to))continue
   const left=text.slice(0,at),right=text.slice(at)
   if(!text.slice(points[last],at).trim()||stuck(left,right))continue
   const cost=Math.abs(target-i)+awkward(left,right)-(/[、。！？!?\n]$/.test(left)?4:0)+(/^ませ/.test(right)?7:0)
   if(cost<best){best=cost;choice=i}
  }
  if(!choice||best>7)break
  result.push(points[choice]);last=choice
 }
 result.push(text.length)
 return result
}
export function shortCaptions(cues){
 const out=[]
 for(const c of cues){
  const cuts=pages(c)
  const length=c.endMs-c.startMs
  const times=cuts.length===2?[c.startMs,c.endMs]:cuts.map(i=>[...letters.segment(c.text.slice(0,i))].length)
  if(cuts.length>2){
   const n=times.at(-1)
   for(let i=0;i<times.length;i++)times[i]=c.startMs+Math.round(length*times[i]/n)
  }
  for(let j=1;j<cuts.length;j++){
   const left=cuts[j-1],right=cuts[j],raw=c.text.slice(left,right)
   const text=raw.trim(),from=left+raw.length-raw.trimStart().length
   const startMs=times[j-1],endMs=times[j]
   const page={...c,startMs,endMs,text}
   const marks=[]
   for(const m of c.emphasis??[]){
    const a=Math.max(0,m.from-from),b=Math.min(text.length,m.to-from)
    if(b<=a||!text.slice(a,b).trim())continue
    const item={...m,from:a,to:b}
    if(m.delay!==undefined)item.delay=Math.max(0,Math.min(endMs-startMs-1,m.delay+c.startMs-startMs))
    marks.push(item)
   }
   if(!marks.length){
    const accent=text.match(/[0-9０-９]+(?:月[0-9０-９]+日|年|日|回|倍|秒|分|円|％|%)?|まさか|実は|なんと|びっくり|意外|逆でした/u)
    if(accent){
     const to=accent.index+accent[0].length,parts=letters.segment(text)
     if(parts.containing(accent.index)?.index===accent.index&&(to===text.length||parts.containing(to)?.index===to))
      marks.push({from:accent.index,to,source:'ai',color:'#ffe25b',size:121})
    }
   }
   page.emphasis=marks
   if(c.fx?.source!=='manual')page.fx={...plain,source:'ai',enter:!out.length||endMs-startMs<450?'none':'pop',duration:145}
   wrap(page)
   out.push(page)
  }
 }
 return out.sort((a,b)=>a.startMs-b.startMs)
}

// Highest point worn on the head, in metres above the eyes. Hair is about .15.
export function headTop(model,head,eyeY){
 const inside=new Set(),pt=new Vector3()
 head.traverse(b=>inside.add(b))
 let top=0
 model.traverse(m=>{
  const g=m.isSkinnedMesh&&m.visible?m.geometry:null,index=g?.attributes.skinIndex,weight=g?.attributes.skinWeight
  if(!index)return
  const step=Math.max(1,Math.floor(index.count/6000))
  for(let i=0;i<index.count;i+=step){
   let slot=0
   for(let j=1;j<4;j++)if(weight.getComponent(i,j)>weight.getComponent(i,slot))slot=j
   if(!inside.has(m.skeleton.bones[index.getComponent(i,slot)]))continue
   m.getVertexPosition(i,pt).applyMatrix4(m.matrixWorld)
   if(Number.isFinite(pt.y))top=Math.max(top,pt.y-eyeY)
  }
 })
 return top
}
// A vertical show is cut independently from the horizontal camera. Keep the
// lens, performance and sound timing, and expose every beat as editable keys.
export function directShort(q,{scale=1,yaw=0,eyes=new Vector3(0,.048*scale,0),track=[],top=0}={}){
 q.subtitles=shortCaptions(q.subtitles)
 Object.assign(q.subtitleStyle,{size:150,weight:800,x:44,y:78,stroke:17,edge:'#241729',fill:'#ffffff',shortSafe:true,shortWide:true})
 if(!q.actor)return
 const fps=q.fps,keys=[],title=!!(q.broadcast?.enabled&&q.broadcast.title)
 const frames=q.subtitles.map(c=>Math.round(c.startMs*fps/1000))
 const shots=[[.59,0,0],[.7,-10,0],[.55,5,-3],[.77,12,0],[.61,-5,2]]
 const pictures=(q.overlays??[]).filter(c=>c.type==='media').map(c=>[c.startMs,c.endMs].map(ms=>Math.round(ms*fps/1000)))
 // A hat needs room under the headline and below the picture.
 const hat=Math.min(.12,Math.max(0,top/scale-.17))
 let beat=0
 for(const cut of q.shortCuts){
  const end=cut.at+cut.to-cut.from
  let start=cut.at
  while(start<end){
   const goal=start+Math.round((beat===0?2.4:3.1)*fps)
   const options=frames.filter(f=>f>=start+2*fps&&f<=start+4*fps&&f<=end-1.25*fps)
   let next=options.sort((a,b)=>Math.abs(a-goal)-Math.abs(b-goal))[0]??goal
   if(next>end-1.25*fps)next=end
   // A picture beat starts and ends with its sticker: subject above, presenter below.
   const picture=pictures.find(([a,b])=>a<=start&&b>start)
   const coming=pictures.find(([a])=>a>start&&a<=next+.8*fps&&a<end)
   if(picture)next=Math.min(end,picture[1])
   else if(coming)next=coming[0]
   const c=q.subtitles.find(s=>Math.round(s.startMs*fps/1000)===start)
   const punch=beat>0&&/まさか|なんと|逆でした|[!?！？]{2}/.test(c?.text??'')
   const reveal=q.subtitles.find(s=>s.startMs>=(start+.65*fps)*1000/fps&&s.startMs<(next-.5*fps)*1000/fps&&/まさか|なんと|逆でした|[!?！？]{2}/.test(s.text))
   const [height,angle,roll]=picture?[1.12,beat%2?-7:7,0]:punch?[.54,0,5]:shots[beat%shots.length]
   const tall=picture?1+hat*2.6:1+hat*1.35
   const prev=q.keys.findLast(k=>k.at<=start)??q.base
   // Average head position over half a beat, so the camera drifts with a lean instead of chasing every nod.
   const middle=(start+next)/2
   function where(at){
    const [a,b]=at<middle?[start,middle]:[middle,next],shift=cut.from-cut.at
    const seen=track.filter(([n])=>n>=a+shift&&n<b+shift)
    return seen.length?seen.reduce((s,[,v])=>s.add(v),new Vector3()).divideScalar(seen.length):eyes
   }
   function key(at,h,deg,mode){
    h*=tall
    const rot=new Quaternion().setFromEuler(new Euler(0,yaw+deg*Math.PI/180,roll*Math.PI/180,'YXZ'))
    const depth=h*scale/(2*Math.tan(Math.PI/12))
    const pos=new Vector3(.017*h*scale,(picture?.048+hat*.65:title?Math.max(.395,Math.min(.47,.18+.155/h))-.5+hat*.35:-.12)*h*scale,depth)
    pos.applyQuaternion(rot).add(where(at))
    keys.push({...prev,at,mode,pos:pos.toArray(),rot:rot.toArray(),fov:30,focus:depth,shake:0,eyeContact:true,flow:true})
   }
   key(start,reveal&&!picture ? .68 : height,angle,'ease')
   if(reveal&&!picture){
    const at=Math.round(reveal.startMs*fps/1000)
    key(at-Math.round(.16*fps),.66,angle,'ease')
    key(at,.525,angle+3,'ease')
    key(next-1,.57,angle,'cut')
   }else if(next-start>fps*.65)key(next-1,height*(picture?.965:height<.58?1.065:.932),angle+(beat%2?-3:3),'cut')
   else keys.at(-1).mode='cut'
   start=next;beat++
  }
 }
 q.keys=keys
 q.cameraHits=[]
}

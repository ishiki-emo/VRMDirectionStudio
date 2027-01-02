export const entrances={none:'なし',type:'タイプライター',rise:'フェードアップ',wave:'順番に浮上',pop:'ポップ',slide:'スライド',impact:'インパクト',fade:'フェード'}
export const exits={none:'なし',fade:'フェード',rise:'上へフェード'}
export const motions={none:'なし',tremble:'ぷるぷる',shake:'ガタガタ',bounce:'バウンド',wave:'ウェーブ',pulse:'ドクン',float:'ふわふわ',spring:'ぶるん',type:'タイプライター'}
export const plain={enter:'none',exit:'none',duration:400,strength:100,stagger:28}
const range=(n,max,min=0)=>Number.isInteger(n)&&n>=min&&n<=max
export function validFx(f){
 return f&&typeof f==='object'&&Object.hasOwn(entrances,f.enter)&&Object.hasOwn(exits,f.exit)&&
  typeof f.enter==='string'&&typeof f.exit==='string'&&range(f.duration,2000,80)&&range(f.strength,150,10)&&range(f.stagger,150)
}
export const validMotion=m=>typeof m==='string'&&Object.hasOwn(motions,m)
export function applyEffects(cues=[],effects){
 const next=cues.slice(),seen=new Set()
 for(const {startMs,...fields} of effects){
  const i=cues.findIndex(c=>c.startMs===startMs)
  if(i<0||seen.has(i)||cues[i+1]?.startMs===startMs)throw Error('字幕の開始時刻を一意に指定してください')
  if(cues[i].fx?.source==='manual')throw Error('手動で演出した字幕です')
  seen.add(i)
  next[i]={...cues[i],fx:{...plain,...fields,source:'ai'}}
 }
 return next
}
const unit=x=>Math.max(0,Math.min(1,x))
const segments=new Intl.Segmenter('ja',{granularity:'grapheme'})
// Compute from absolute cue time. No random state or browser clock during export.
export function animate(ctx,r,c,x,y,stroke){
 const {fx:f,elapsed:t,length:L}=c
 const power=f.strength/100,px=r.px
 const duration=Math.min(f.duration,L*.4),out=Math.min(220,duration*.6)
 const p=unit(t/duration),ease=(1-p)**3
 const end=f.exit==='none'?0:unit(1-(L-t)/out)
 const start=r.delay??0
 const sec=(t-start)/1000
 const motion=sec>=0?r.motion:'none'
 const split=['type','wave'].includes(f.enter)||['wave','bounce','type'].includes(r.motion)
 const parts=split?Array.from(segments.segment(r.str)): [{segment:r.str,index:0}]
 const lag=Math.min(f.stagger,L*.4/Math.max(1,c.count-1))
 const delay=Math.min(f.stagger,(L-start)*.65/parts.length)
 let left=0
 for(let i=0;i<parts.length;i++){
  const {segment,index}=parts[i]
  const right=split?(parts.length>160?left+ctx.measureText(segment).width:ctx.measureText(r.str.slice(0,index+segment.length)).width):r.width
  const mid=(left+right)/2
  left=right
  const n=r.n+i
  if(f.enter==='type'&&t<n*lag||r.motion==='type'&&t<start+i*delay)continue
  let a=1-end,dy=f.exit==='rise'?-.21*end:0,dx=0,z=1,angle=0
  if(f.enter==='fade'||f.enter==='rise'||f.enter==='slide')a*=1-ease
  if(f.enter==='rise')dy+=.28*ease
  if(f.enter==='slide')dx-=.35*ease
  if(f.enter==='wave'){
   const q=unit((t-n*lag)/duration)
   a*=q;dy+=.23*(1-q)**2
  }
  if(f.enter==='pop'){z-=.6*ease-.13*Math.sin(p*Math.PI);a*=unit(p*5)}
  if(f.enter==='impact'){z+=.35*ease;a*=unit(p*8)}
  const beat=Math.max(0,1-sec/1.25)**2
  switch(motion){
   case 'tremble':dx+=.04*Math.sin(55*sec)*beat;break
   case 'shake':dx+=.095*Math.sin(71*sec)*beat;dy+=.07*Math.cos(49*sec)*beat;break
   case 'bounce':dy-=.19*Math.abs(Math.sin(10*sec-i*.36))*beat;break
   case 'wave':dy+=.085*Math.sin(7*sec-i*.75);break
   case 'float':dy-=.07*Math.sin(4*sec);break
   case 'pulse':z+=.19*Math.sin(Math.min(1,sec/.38)*Math.PI);break
   case 'spring':z+=.18*Math.sin(17*sec)*beat;angle=.055*Math.sin(21*sec)*beat;break
  }
  if(!a)continue
  ctx.save()
  ctx.globalAlpha=a
  ctx.translate(x+mid+px*dx*power,y+px*dy*power)
  ctx.rotate(angle*power)
  const scale=1+(z-1)*power
  ctx.scale(Math.min(scale,1+.42*px/r.width),scale)
  const origin=-ctx.measureText(segment).width/2
  if(stroke)ctx.strokeText(segment,origin,0)
  ctx.fillText(segment,origin,0)
  ctx.restore()
 }
}

import {captionLayout} from '../text/subtitle-style.js'
import {boardClose,boardRows,findStyle} from '../text/broadcast-tools.js'

// Measure locally using the same font runs, padding and line fitting as export.
let ctx
export function captionRect(p,c,aspect){
 const s=p.subtitleStyle
 const W=1920*Math.min(aspect,1),H=W/aspect
 const fx=c.fx??s?.fx
 const moving=fx&&(fx.enter!=='none'||fx.exit!=='none')||c.emphasis?.some(m=>m.motion&&m.motion!=='none')
 ctx??=typeof document==='undefined'?{measureText:str=>({width:Array.from(str).length*parseFloat(ctx.font.match(/[\d.]+px/)[0])})}:document.createElement('canvas').getContext('2d')
 const {tw,th}=captionLayout(ctx,c.text,W,H,s,c.emphasis,moving?[{}]:[])
 const x=1+(98-100*tw/W)*(s?.x??50)/100,y=1+(98-100*th/H)*(s?.y??94)/100
 return [x,y,x+100*tw/W,y+100*th/H].map(Math.round)
}
function cards(p){
 const b=p.broadcast
 if(!b?.enabled)return []
 const end=boardClose(b)
 return [...b.title?[[b.title,b.start,end]]:[],...boardRows(b,end)]
}
export function layoutHint(p,c,aspect){
 return [...captionRect(p,c,aspect),cards(p).filter(([,a,b])=>a*1000<c.endMs&&b*1000>c.startMs).length]
}

// Keep one landing over the whole move, even when the subtitle changes.
export function compose(p,aspect,start,end,size,roll=0,x=50,y=39){
 const active=cards(p).filter(([,a,b])=>a*1000<end&&b*1000>start)
 const reading=active.some(([,a])=>a*1000+650>start)
 const obstacles=p.subtitles.filter(c=>c.startMs<end&&c.endMs>start).map(c=>captionRect(p,c,aspect))
 const portrait=aspect<1
 if(active.length&&!portrait){
  const d=findStyle(p)
  const edge=100-100*(d.margin+610*d.scale/100+40)/Math.max(1920,1080*aspect)
  obstacles.push([edge,0,100,100])
  x=Math.round(edge/2)
  size=Math.min(size,Math.floor((edge-6)*aspect*.62))
 }
 if(portrait){
  size=Math.min(size,Math.floor(aspect*82))
  x=48
  if(active.length||p.broadcast?.enabled)obstacles.push([0,0,100,active.length>1?25:20])
 }else if(p.broadcast?.enabled&&p.broadcast.brand)obstacles.push([0,0,24,19])
 // Reserve glasses, mouth and some travel for the performance. Favor the
 // requested eye line over a larger face pushed to the edge of the frame.
 let best,score=Infinity
 for(let h=size;h>=Math.min(size,24);h-=3){
  const w=h*.48/aspect+2
  for(const cx of new Set([x,32,68,50,25,75,40,60])){
   if(cx<w||cx>100-w)continue
   for(let cy=23;cy<=72;cy+=2){
    const top=cy-h*.25-3,bottom=cy+h*.4+4
    if(top<3||bottom>95||obstacles.some(([l,t,r,b])=>cx+w>l&&cx-w<r&&bottom>t&&top<b))continue
    const cost=Math.abs(cx-x)+Math.abs(cy-y)+1.2*(size-h)
    if(cost<score){score=cost;best={x:cx,y:cy,size:h,roll}}
   }
  }
 }
 return {aim:best,reading}
}

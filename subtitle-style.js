const defaults={font:'Yu Gothic',weight:800,size:100,fill:'#ffffff',edge:'#10141b',stroke:13,x:50,y:94}
import {choices,validName,fontSpec,fontPicker} from './font-catalog.js'
import {animate,validFx} from './caption-fx.js'
const glyphs=new Intl.Segmenter('ja',{granularity:'grapheme'})
export function validateStyle(s){
 if(s===undefined)return
 if(s?.shortSafe!==undefined&&typeof s.shortSafe!=='boolean')throw Error('縦版字幕の設定が不正です')
 if(s?.shortWide!==undefined&&typeof s.shortWide!=='boolean')throw Error('縦版字幕の設定が不正です')
 if(s?.fx!==undefined&&!validFx(s.fx))throw Error('字幕の共通演出が不正です')
 const range=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max
 const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)
 if(!s||!validName(s.font)||![400,700,800].includes(s.weight)||!range(s.size,40,220)||
  !color(s.fill)||!color(s.edge)||!range(s.stroke,0,40)||!range(s.x,0,100)||!range(s.y,0,100))
  throw Error('字幕スタイルの設定が不正です')
}

export function captionLayout(ctx,text,W,H,s=defaults,marks=[],timing=[]){
  for(const c of timing)c.count=0
  const lines=text.split('\n'),size=Math.min(H*.054,W*.068)*s.size/100
  let offset=0,width=0,height=0,maxSize=size
  const rows=lines.map(line=>{
   const end=offset+line.length,runs=[]
   const cue=timing.find(c=>offset>=c.from&&offset<c.to)
   let start=offset,rowWidth=0,rowSize=size
   function add(to,m){
    if(to<=start)return
    const px=size*(m?.size??100)/100
    const font=fontSpec(m?.font??s.font,px,s)
    ctx.font=font
    const str=text.slice(start,to)
    const width=ctx.measureText(str).width
    runs.push({str,px,font,x:rowWidth,color:m?.color??s.fill,width,cue,n:cue?.count,motion:m?.motion,delay:m?.delay})
    if(cue)cue.count+=Array.from(glyphs.segment(str)).length
    rowWidth+=width
    rowSize=Math.max(rowSize,px);start=to
   }
   for(const m of marks){
    if(m.to<=offset)continue
    if(m.from>=end)break
    add(m.from);add(Math.min(end,m.to),m)
   }
   add(end);offset=end+1
   width=Math.max(width,rowWidth);maxSize=Math.max(maxSize,rowSize)
   height+=rowSize*1.32
   return {runs,rowWidth,rowSize}
  })
  const pad=maxSize*((timing.length ? .48 : .16)+s.stroke/200)
  // shortWide measures the letters, not the transparent room kept for motion.
  const fit=s.shortSafe&&s.shortWide&&W<H ? W*.76/(width+maxSize*s.stroke/100) : W*(s.shortSafe&&W<H ? .75 : .92)/(width+2*pad)
  const k=Math.min(1,fit,W*.96/(width+2*pad),H*.8/(height+2*pad))
  const tw=Math.ceil((width+2*pad)*k),th=Math.ceil((height+2*pad)*k)
  return {tw,th,rows,k,height}
}

// Static cues reuse their raster. Export rasterizes at the target resolution.
export function styleEditor($,project,remember,pause){
 const tile=$('Caption'),panel=$('Style'),ctx=tile.getContext('2d')
 const inputs={font:$('Font'),weight:$('Weight'),size:$('Size'),fill:$('Fill'),edge:$('Edge'),stroke:$('Stroke'),x:$('X'),y:$('Y')}
 const style=()=>project().subtitleStyle??defaults
 let w,h,output,box,drag,editing,cache='',actual='',sample=false,lastStyle,lastPanel,marks=[],markKey=''
 for(const [font,label] of choices){
  inputs.font.add(new Option(label,font))
  $('WordFont').add(new Option(label,font))
 }
 inputs.font.add(new Option('その他のPC内フォント…',''))
 fontPicker($,style,pause,(target,font)=>{
  if(target==='base')return change({font})
  const select=$('WordFont')
  if(!Array.from(select.options).some(o=>o.value===font))select.add(new Option(font,font))
  select.value=font
 })
 function sync(){
  const s=style()
  for(const [name,input] of Object.entries(inputs)){
   input.value=s[name]
   if(input.type==='range')input.nextElementSibling.value=s[name]+'%'
  }
  $('FontName').hidden=choices.some(([family])=>s.font===family)
  if(!$('FontName').hidden){inputs.font.value='';$('FontName').value=s.font}
 }
 let timing=[]
 function paint(text,W,H,s){
  const {tw,th,rows,k,height}=captionLayout(ctx,text,W,H,s,marks,timing)
  if(tile.width!==tw||tile.height!==th){tile.width=tw;tile.height=th}
  else {ctx.resetTransform();ctx.clearRect(0,0,tw,th)}
  ctx.translate(tile.width/2,tile.height/2);ctx.scale(k,k)
  ctx.textAlign='left';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.strokeStyle=s.edge
  let top=-height/2
  for(const {runs,rowWidth,rowSize} of rows){
   const y=top+rowSize*.66
   for(const r of runs){
    ctx.font=r.font;ctx.lineWidth=r.px*s.stroke/100;ctx.fillStyle=r.color
    if(r.cue){animate(ctx,r,r.cue,r.x-rowWidth/2,y,s.stroke);continue}
    if(s.stroke)ctx.strokeText(r.str,r.x-rowWidth/2,y)
    ctx.fillText(r.str,r.x-rowWidth/2,y)
   }
   top+=rowSize*1.32
  }
 }
 function show(text,allowSample,nextMarks=marks,nextTiming=timing){
  const example=!text&&allowSample&&!panel.hidden
  timing=nextTiming
  const signature=JSON.stringify([nextMarks,timing.map(({count,...cue})=>cue)])
  if(text===actual&&sample===example&&lastStyle===style()&&lastPanel===panel.hidden&&signature===markKey)return
  marks=nextMarks;markKey=signature
  lastStyle=style();lastPanel=panel.hidden
  actual=text;sample=example
  if(!panel.hidden)$('StyleHint').textContent=sample?'見本を表示中 ・ 動画には入りません':'共通スタイルと単語の強調を MP4 に反映'
  text=sample?'字幕のサンプル':actual
  if(!w||!text){tile.hidden=true;tile.textContent='';box=null;return}
  const s=style(),scale=1920/Math.max(w,h),W=output?.[0]??w*scale,H=output?.[1]??h*scale
  const key=JSON.stringify([text,W,H,s.font,s.size,s.weight,s.fill,s.stroke,s.edge,s.shortSafe,s.shortWide,markKey])
  if(cache!==key){paint(text,W,H,s);cache=key}
  if(tile.textContent!==text)tile.textContent=text
  tile.hidden=false
  const tw=tile.width/W,th=tile.height/H
  const dx=.98-tw,dy=.98-th
  const left=.01+dx*s.x/100,top=.01+dy*s.y/100
  box={left,top,tw,th,dx,dy}
  tile.style.cssText='width:'+tw*w+'px;height:'+th*h+'px;left:calc(50% + '+((left-.5)*w)+'px);top:calc(50% + '+((top-.5)*h)+'px)'
 }
 function change(fields,group){
  if(!group||editing!==group)remember()
  editing=group
  project().subtitleStyle={...style(),...fields}
  sync();show(actual,true)
 }
 for(const [key,input] of Object.entries(inputs)){
  input.oninput=()=>{
   if(key==='font'&&!input.value){
    $('FontName').hidden=false;$('FontName').value='';$('FontName').focus();return
   }
   change({[key]:typeof defaults[key]==='number'?+input.value:input.value},input)
  }
  input.onchange=input.onblur=()=>editing=null
 }
 $('FontName').onchange=()=>{
  const name=$('FontName').value.trim()
  if(validName(name))change({font:name})
  else sync()
 }
 $('StyleReset').onclick=()=>change(defaults)
 for(const b of panel.querySelectorAll('[data-y]'))b.onclick=()=>change({x:50,y:+b.dataset.y})
 tile.onpointerdown=e=>{
  if(e.button!==0||!box||panel.hidden)return
  e.preventDefault();pause();tile.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,s:style(),dx:w*box.dx,dy:h*box.dy}
 }
 tile.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return
  const move=(p,d,span)=>Math.max(0,Math.min(100,Math.round(p+d*100/span)))
  const x=move(drag.s.x,e.clientX-drag.x,drag.dx),y=move(drag.s.y,e.clientY-drag.y,drag.dy)
  if(x!==style().x||y!==style().y)change({x,y},drag)
 }
 tile.onlostpointercapture=()=>{drag=null;editing=null}
 function burn(ctx){
  if(!actual||!box||sample)return
  const {width,height}=ctx.canvas
  ctx.drawImage(tile,box.left*width,box.top*height,box.tw*width,box.th*height)
 }
 return {
  init(){drag=editing=null;sync()},
  layout(width,height,target){w=width;h=height;output=target;lastStyle=null},
  show,burn,style
 }
}

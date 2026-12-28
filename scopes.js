// Downsample the displayed 3D canvas only. Caption and comparison guides are DOM overlays.
export function scopes(source,screen,mode){
 const sample=document.createElement('canvas')
 sample.width=256;sample.height=144
 const s=sample.getContext('2d',{willReadFrequently:true}),ctx=screen.getContext('2d')
 let last=-Infinity
 mode.onchange=()=>{last=-Infinity}
 return ()=>{
  const now=performance.now()
  if(now-last<110||!source.width||!screen.clientWidth)return
  last=now
  const W=screen.width=Math.min(800,Math.ceil(screen.clientWidth*1.5))
  screen.height=Math.ceil(screen.clientHeight*W/screen.clientWidth)
  s.drawImage(source,0,0,256,144)
  drawScope(ctx,mode.value,s.getImageData(0,0,256,144).data)
 }
}
export function drawScope(ctx,type,data){
 const rgb=['#ff7583','#64e6a2','#75acff']
 const ink=['#d7e5ed',...rgb]
 const dot=(x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI)}
 const line=(x,y,X,Y)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke()}
 const label=(text,x,y,color='#95aabc')=>{ctx.fillStyle=color;ctx.fillText(text,x,y)}
  const W=ctx.canvas.width,H=ctx.canvas.height
  const vector=type==='vector',hist=type==='hist'
  const L=35,T=14,w=W-L-10,h=H-40,cx=W/2,cy=H/2,r=Math.min(h,w)*.48

  ctx.fillStyle='#09121b';ctx.fillRect(0,0,W,H)
  ctx.font='14px Consolas, monospace';ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.strokeStyle='#32424e';ctx.lineWidth=1
  function uv(R,G,B,Y){return [cx+(B-Y)/1.8556/128*r,cy-(R-Y)/1.5748/128*r]}
  const lum=(R,G,B)=>.2126*R+.7152*G+.0722*B
  if(vector){
   for(const size of [.25,.5,.75,1]){dot(cx,cy,r*size);ctx.stroke()}
   line(cx-r,cy,cx+r,cy);line(cx,cy-r,cx,cy+r)
   const tags=['R','Y','G','C','B','M']
   for(const [i,color] of [[1,0,0],[1,1,0],[0,1,0],[0,1,1],[0,0,1],[1,0,1]].entries()){
    const c=color.map(v=>v*190),[x,y]=uv(...c,lum(...c))
    ctx.strokeRect(x-5,y-5,10,10);label(tags[i],cx+1.16*(x-cx),cy+1.16*(y-cy),'rgb('+color.map(a=>a*122+115)+')')
   }
   ctx.strokeStyle='#c78e65';line(cx,cy,cx-.48*r,cy-.84*r)
  }else{
   for(let i=0;i<=4;i++){
    const y=T+h*i/4
    line(L,y,L+w,y)
    if(!hist)label(Math.round(255*(1-i/4)),16,y)
    else label(Math.round(255*i/4),L+(w-10)*i/4,T+h+14)
   }
   if(type==='rgb')for(let i=0;i<3;i++){
    line(L+w*i/3,T,L+w*i/3,T+h)
    label('RGB'[i],L+w*(i+.5)/3,T+h+14,rgb[i])
   }
   if(type==='wave')label('Y′  ·  Rec.709',cx,T+h+14)
  }
  const bins=[0,1,2].map(()=>new Uint32Array(256))
  const pixels=ctx.getImageData(0,0,W,H),a=pixels.data
  function plot(x,y,c){
   const j=4*(Math.round(y)*W+Math.round(x))
   if(c===0){a[j]+=20;a[j+1]+=34;a[j+2]+=32}
   else {a[j+c-1]+=42;a[j]+=5;a[j+1]+=5;a[j+2]+=5}
  }
  for(let i=0;i<data.length;i+=4){
   const R=data[i],G=data[i+1],B=data[i+2],Y=lum(R,G,B),x=((i/4)%256)/256
   if(vector){const [u,v]=uv(R,G,B,Y);plot(u,v,0)}
   else if(hist){bins[0][R]++;bins[1][G]++;bins[2][B]++}
   else if(type==='wave')plot(L+x*w,T+(1-Y/255)*h,0)
   else for(let c=0;c<3;c++)plot(L+(x+c)*w/3,T+(1-data[i+c]/255)*h,c+1)
  }
  if(!hist){ctx.putImageData(pixels,0,0);return}
  const peak=Math.max(...bins[0],...bins[1],...bins[2])
  ctx.globalCompositeOperation='lighter'
  bins.forEach((bin,c)=>{
   ctx.beginPath();ctx.moveTo(L,T+h)
   bin.forEach((v,i)=>ctx.lineTo(L+w*i/255,T+h*(1-Math.sqrt(v/peak))))
   ctx.lineTo(L+w,T+h);ctx.strokeStyle=ink[c+1];ctx.stroke()
   ctx.fillStyle=rgb[c]+'55';ctx.fill()
  })
}

import {drawScope} from './scopes.js'

function surface(w,h){
 const c=document.createElement('canvas')
 c.width=w;c.height=h
 return c.getContext('2d')
}
const jpeg=ctx=>ctx.canvas.toDataURL('image/jpeg',.9).split(',')[1]
export function settings({lut,...values}){
 return {...values,lutSize:lut?.n??null}
}
function distribution(bins){
 const total=256*144
 let sum=0,n=0,p01,p50,p99
 for(const [i,v] of bins.entries()){
  sum+=i*v;n+=v
  if(n>=total*.01)p01??=i
  if(n>=total*.50)p50??=i
  if(n>=total*.99)p99??=i
 }
 const pct=n=>+(100*n/total).toFixed(3)
 return {mean:+(sum/total).toFixed(2),p01,p50,p99,at0Pct:pct(bins[0]),at255Pct:pct(bins[255])}
}
export function analyze(canvas,local=false){
 const scale=Math.min(1,960/Math.max(canvas.width,canvas.height))
 const image=surface(Math.max(1,Math.round(canvas.width*scale)),Math.max(1,Math.round(canvas.height*scale)))
 image.drawImage(canvas,0,0,image.canvas.width,image.canvas.height)
 const sample=surface(256,144)
 sample.drawImage(canvas,0,0,256,144)
 const pixels=sample.getImageData(0,0,256,144).data
 const bins=Array.from({length:4},()=>new Uint32Array(256))
 for(let i=0;i<pixels.length;i+=4){
  for(let c=0;c<3;c++)bins[c][pixels[i+c]]++
  bins[3][Math.round(.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2])]++
 }
 const sheet=surface(1040,560)
 sheet.fillStyle='#16202a';sheet.fillRect(0,0,1040,560)
 sheet.font='bold 15px system-ui';sheet.fillStyle='#96efdc'
 const names=['RGB Parade','Waveform','RGB Histogram','Vectorscope']
 for(const [i,type] of ['rgb','wave','hist','vector'].entries()){
  const plot=surface(508,244),x=6+i%2*520,y=280*Math.floor(i/2)
  drawScope(plot,type,pixels)
  sheet.fillText(names[i],x+6,y+21)
  sheet.drawImage(plot.canvas,x,y+30)
 }
 return {sample:'sRGB 0-255, 256x144, Yprime Rec.709',stats:Object.fromEntries(['R','G','B','Yprime'].map((k,i)=>[k,distribution(bins[i])])),
  ...(local?{image:image.canvas,scopes:sheet.canvas}:{jpeg:jpeg(image),scopes:jpeg(sheet)})}
}

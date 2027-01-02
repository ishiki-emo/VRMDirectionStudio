import {painted,random,relief} from './winter-kit.js'

// Seamless noise in metres, with independent scales for timber fibres and rain marks.
function grain(rnd){
 const samples=Float32Array.from({length:256*256},()=>rnd()-.5)
 return (x,y,n,m=n)=>{
  const u=x*n,v=y*m,i=u|0,j=v|0
  const a=i%256,b=(i+1)%n%256,c=(j%256)*256,d=((j+1)%m%256)*256
  const s=u-i,t=v-j
  return (samples[a+c]*(1-s)+samples[b+c]*s)*(1-t)+(samples[a+d]*(1-s)+samples[b+d]*s)*t
 }
}

export function surface(standard,type){
 const stone=type==='stone',wood=type==='wood',cloth=type==='canvas'
 const rnd=random(41+type.length),noise=grain(rnd),n=stone?1024:512
 const map=painted(n,n,c=>{
  const im=c.createImageData(n,n)
  const tiles=Array.from({length:128},()=>[rnd()*26,rnd()*12-6])
  for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++,i+=4){
   const u=x/n,v=y/n
   const large=noise(u,v,6),mid=noise(u,v,32),dust=rnd()-.5
   let base=218+large*26+mid*17+dust*23,tint=0
   if(stone){
    const row=y>>6,col=((x+(row%2)*64)&1023)>>7
    const [slab,temp]=tiles[row*8+col]
    const dx=Math.abs(((x+(row%2)*64)&127)-63.5),dy=Math.abs((y&63)-31.5)
    const edge=Math.min(64-dx,32-dy,94-dx-dy)+mid*.9+dust*.92
    base=194+slab+large*24+mid*15+noise(u,v,128)*16+dust*36
    if(edge<1.2)base-=61+20*dust
    else if(edge<2.6)base+=17
    if(rnd()<.019)base-=rnd()*53
    tint=temp+large*9
   }else if(wood){
    const t=(v+.005*noise(u,v,4,8)+1)%1
    const streak=noise(u,t,4,192)+.6*noise(u,t,14,256)
    base+=streak*57+noise(u,t,2,38)*34-9
    if(streak<-.46)base-=28
    tint=streak*16
   }else if(cloth){
    base+=((x%3)+(y%3)-2)*8+noise(u,v,4,48)*13
   }else{
    const runoff=Math.max(0,noise(u,v,86,3)+.5*noise(u,v,203,5))
    base-=runoff*52
    tint=large*10
   }
   im.data[i]=base+tint;im.data[i+1]=base;im.data[i+2]=base-tint;im.data[i+3]=255
  }
  c.putImageData(im,0,0)
 })
 const m=standard({map,normalMap:relief(map,stone?.63:wood?.48:.3),
  roughness:stone?.67:wood?.79:.93,roughnessMap:map})
 m.userData.metres=stone?[3.84,3.84]:cloth?[.86,.86]:[1.45,1.45]
 return m
}

// Oxidised green paint, with the steel showing through along the lip.
export function enamel(standard){
 const rnd=random(889)
 const map=painted(1024,96,c=>{
  c.fillStyle='#41625a';c.fillRect(0,0,1024,96)
  for(let i=0;i<2800;i++){
   const x=rnd()*1024,y=(i%2?0:96)+(i%2?1:-1)*rnd()**3*96
   const r=rnd()**3*5+.3
   c.fillStyle=i%3?'#714a3677':'#d9b790aa'
   c.beginPath();c.ellipse(x,y,r*1.4,r,0,0,7);c.fill()
  }
  c.fillStyle='#cfb79777';c.fillRect(0,0,1024,2)
 })
 const m=standard({map,roughness:.54,metalness:.24,normalMap:relief(map,.35)})
 m.userData.metres=[.82,.086]
 return m
}

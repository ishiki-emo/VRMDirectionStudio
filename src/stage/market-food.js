import * as T from 'three'
import {painted,random} from './winter-kit.js'

const pi=Math.PI
// Cross sections along X. Keep the UV seam underneath, out of sight.
function sections(n,m,profile){
 const xyz=[],uv=[],faces=[]
 for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
  const k=i*(m+1)+j,h=k+m+1
  xyz.push(...profile(i/n,(j/m-.5)*2*pi))
  uv.push(i/n,1-j/m)
  if(i<n&&j<m)faces.push(k,k+1,h,h,k+1,h+1)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(faces);g.computeVertexNormals()
 return g
}
function surface(standard,type){
 const fish=type<3,rnd=random(632+type)
 const map=painted(512,256,c=>{
  const grad=c.createLinearGradient(0,32,0,224)
  const tones=fish?[
   ['#101f2c','#316369','#76a9aa','#d0d8bc','#faf6e9','#7d8998'],
   ['#492129','#bf4338','#ed7859','#ffba87','#fff1db','#b98172'],
   ['#142432','#354453','#91a3ae','#b4b094','#fffefd','#879599']
  ][type]:['#623116','#ffe6ac','#dc8032','#a44512','#da7022','#ffde98']
  const stops=fish?[0,.31,.46,.52,.67,1]:[0,.21,.33,.5,.65,.79]
  tones.forEach((v,i)=>grad.addColorStop(stops[i],v))
  c.fillStyle=grad;c.fillRect(0,0,512,256)
  function oval(x,y,w,h,a,col){
   c.fillStyle=col;c.beginPath();c.ellipse(x,y,w,h,a,0,2*pi);c.fill()
  }
  if(fish){
   if(!type)for(let i=0;i<22;i++){
    c.beginPath()
    for(let j=0;j<52;j++)c.lineTo(118+i*18+5*Math.sin(j*.26+i)+rnd()*2,70+j*(.81+rnd()*.11))
    c.strokeStyle='#061d31bb';c.lineWidth=3+rnd()*5;c.stroke()
   }
   // Gill plate, lips, lateral line and folded pectoral fin.
   c.fillStyle='#222c393f';c.fillRect(0,0,107,256)
   for(let i=0;i<2;i++){
    c.beginPath();c.moveTo(85+i*6,76);c.quadraticCurveTo(142+i*6,125,77+i*6,184)
    c.lineWidth=2.7;c.strokeStyle=i?'#fff7cc96':'#3a15148a';c.stroke()
   }
   c.beginPath();c.moveTo(0,133);c.lineTo(52,153);c.strokeStyle='#281515';c.lineWidth=4;c.stroke()
   c.beginPath();c.moveTo(125,121);c.quadraticCurveTo(228,110,512,128)
   c.strokeStyle='#fffed780';c.lineWidth=2;c.stroke()
   for(let i=0;i<18;i++){
    c.beginPath();c.moveTo(117,129+i);c.lineTo(225-i*3,102+i)
    c.strokeStyle=i%2?'#24222764':'#97794a7b';c.stroke()
   }
   for(let i=0;i<170;i++){
    const x=45+445*rnd(),y=133+6*Math.sin(x*.014)+rnd()**2*24
    oval(x,y,1+rnd()*6,.35+rnd()*1.3,.04,'#ffffff7c')
   }
   if(type===2)oval(122,103,8,10,0,'#162533')
  }else if(type===3){
   for(let i=0;i<5;i++){
    const x=77+i*89
    // Brittle toasted lip, torn crumb and pockets where the dough opened.
    c.save();c.translate(x,128);c.rotate(-.72+.08*rnd())
    for(let j=-46;j<=46;j++){
     const h=(1-(j/47)**2)*(13+6*rnd())
     c.fillStyle='#772909';c.fillRect(j,-h-3*rnd(),1.5,h)
     c.fillStyle='#e8953a';c.fillRect(j,-.7*h,1.5,h*1.8)
     c.fillStyle='#ffda91';c.fillRect(j,-.38*h,1.5,h*1.24)
     oval(j,(rnd()-.42)*h,1+rnd()*2,rnd()*3,0,'#87320070')
     oval(j,h,1.7,rnd()*5,0,'#fff2c194')
    }
    c.restore()
   }
  }else if(type===4){
   for(let i=0;i<8;i++){
    const x=44+i*60
    oval(x,128,14,75,.19,'#60200488')
    for(let j=0;j<6;j++)oval(x+9+j*3,128,1+rnd(),66,.19,'#ffda8477')
   }
  }else for(let i=0;i<55;i++)oval(256+(rnd()+rnd()-1)*48,128+(rnd()+rnd()-1)*19,5,1.2,rnd()*pi,'#21160f')
  if(!fish)for(let i=0;i<1600;i++){
   const x=rnd()*512,y=60+rnd()*136
   oval(x,y,rnd()*3.6,rnd()*1.9,rnd()*pi,i%2?'#6322004a':'#fff8e254')
  }
  for(let i=0;i<12500;i++){
   const r=i<420?12:2
   c.fillStyle=i<420?(i%2?'#ffebb312':'#42130310'):(i%2?'#ffffff58':'#37140542')
   c.fillRect(rnd()*512,rnd()*256,rnd()*r*2,r*rnd())
  }
 })
 return standard({map,bumpMap:map,bumpScale:fish?.00055:.0015,roughness:fish?.21:type===3?.83:.44,metalness:fish?.16:0})
}

export function foodDisplay({b,standard,matt,metal},print){
 const {add,box,ball,soft}=b,rnd=random(8374)
 const skins=Array.from({length:6},(_,i)=>surface(standard,i))
 const shade=new T.MeshBasicMaterial({transparent:true,depthWrite:false,vertexColors:true,map:painted(64,64,c=>{
  const g=c.createRadialGradient(32,32,0,32,32,32)
  g.addColorStop(0,'#180e09fa');g.addColorStop(.56,'#180e09b0');g.addColorStop(1,'#180e0900')
  c.fillStyle=g;c.fillRect(0,0,64,64)
 })})
 function shadow(x,y,z,w,d,a){
  add(new T.PlaneGeometry(w,d),shade,x,y,z,0xffffff,a,-pi/2)
 }
 function whole(x,y,z,L,a,type){
  const width=[.115,.161,.133][type],bend=(rnd()-.5)*.14
  const radius=u=>.025+.975*Math.sin(pi*u)**.69*(1.19-.54*u)
  const body=sections(22,14,(u,t)=>{
   const r=radius(u)
   return [(u*.85-.5)*L,.073*r*Math.cos(t)*L,(width*r*Math.sin(t)+bend*u*u)*L]
  })
  shadow(x,y+.009,z,L*1.38,L*width*3.4,a)
  y+=L*.067
  add(body,skins[type],x,y,z,rnd()<.5?0xffffff:0xe6edfa,a)
  const fin=type===1?0xa25549:type===2?0x86734c:0x485562
  const dorsal=sections(12,4,(u,t)=>[
   (u*.37-.274)*L,.004*Math.cos(t)*L,
   -width*L*(.71+(.14+.34*Math.sin(pi*u)**.7+.057*Math.cos(u*52))*(1+Math.sin(t))*.5)])
  add(dorsal,matt,x,y,z,fin,a)
  for(const sign of [-1,1]){
   const tail=sections(6,6,(u,t)=>[
    (.302+.198*u)*L,.008*Math.cos(t)*L,
    (bend+sign*.115*u*u+.037*Math.sin(t)*(1-u**3))*L])
   add(tail,matt,x,y,z,fin,a)
  }
  const ex=x-L*(.4*Math.cos(a)+.021*Math.sin(a)),ez=z+L*(.4*Math.sin(a)-.021*Math.cos(a))
  ball(ex,y+L*.039,ez,L*.029,matt,0xd5c598,L*.014,10)
  ball(ex,y+L*.046,ez,L*.021,metal,0x10141b,L*.012,10)
  ball(ex+.005,y+L*.056,ez-.002,.002,matt,0xffffff,.002,5)
 }

 function loaf(x,y,z,a,type,far){
  const size=.92+rnd()*.13
  const L=[.47,.195,.124][type-3]*size,R=[.044,.048,.061][type-3]*size
  const phase=rnd()*6
  const g=sections(far?10:type===4?48:24,far?8:16,(u,t)=>{
   const v=2*u-1
   let r=Math.sin(pi*u)**[.28,.68,.5][type-3]
   if(type===4)r*=1+(.096+.033*Math.sin(phase+u*15))*Math.cos((u*7+.46*Math.sin(t)+.26*Math.sin(u*7)+.06*Math.cos(phase))*2*pi)
   if(type===3&&Math.abs(t)<.82){
    const cut=(u*512-77+28*t)/89
    if(cut>-.5&&cut<4.5)r*=1-.21*Math.exp(-45*(cut-Math.round(cut))**2-1.6*t*t)
   }
   r*=1+.035*Math.sin(15*u+phase+3*t)
   const h=R*r*Math.cos(t)*(type===5?.68:.9)
   return [L*v*.5,Math.max(-R*.48,h),R*(r*Math.sin(t)+(type===4?v*v*1.57:.04*Math.sin(u*7+phase)))]
  })
  shadow(x,y+.001,z,L*1.46,R*3.3,a)
  add(g,skins[type],x,y+R*.48,z,[0xfff9ec,0xeab681,0xffe7b7,0xfff5dc][Math.floor(rnd()*4)],a)
 }
 const labels=['真さば/一尾 480円','真鯛/一尾 980円','真あじ/一尾 280円','バゲット/320円','クロワッサン/240円','ごまあんぱん/180円']
 const ice=standard({roughness:.22,flatShading:true})
 return (fish,X,Z,span,d,ry,far)=>{
  box(X(.172),.982,Z,.024,.33,span,fish?metal:matt,fish?0x7d959e:0x704329)
  box(X(.193),1.144,Z,.046,.016,span,metal,0xafa480)
  const step=span/3,w=step-.038
  for(let j=0;j<3;j++){
   const z=Z+(j-1)*step,x=X(.512),type=(j+(d<0?1:0))%3+(fish?0:3)
   if(fish){
    soft(x,.843,z,.639,.046,w,matt,0xe4eef1,.007)
    box(x,.866,z,.603,.003,w-.033,matt,0x9cbbc3)
    for(const sign of [-1,1]){
     box(x+sign*.31,.882,z,.019,.044,w,matt,0xffffff)
     box(x,.882,z+sign*(w/2-.01),.608,.044,.02,matt,0xffffff)
    }
    for(let i=0;i<490;i++){
     const r=.01+rnd()*.018
     add(new T.OctahedronGeometry(r).scale(1,.56,1.2),ice,x+(rnd()-.5)*.565,.872,z+(rnd()-.5)*(w-.081),i%3?0xe2f0f6:0xb1cbd6,rnd()*6,rnd()*.54)
    }
    const count=[6,4,8][type],rows=type===2?2:1
    for(let k=0;k<count;k++)for(let row=0;row<rows;row++){
     const L=[.45,.465,.258][type]*(.885+.18*rnd())
     whole(x+(rows===2?(row-.5)*.27:(rnd()-.5)*.076),.875+(k%2)*.014,
      z+(k-(count-1)/2)*(w-.052)/count+.024*(rnd()-.5),L,.03+.32*rnd(),type)
    }
   }else{
    box(x,.836,z,.633,.032,w,matt,0x81502b)
    for(let i=0;i<24;i++)box(x,.855,z+(i-11.5)*(w-.02)/24,.61,.012,(w-.02)/28,matt,i%2?0xbc8450:0xd49e61)
    for(const side of [-1,1]){
     box(x+side*.31,.861,z,.018,.034,w,matt,0xb97c42)
     box(x,.861,z+side*(w/2-.01),.61,.034,.017,matt,0xba8447)
    }
    const cols=type===3?1:4,rows=Math.floor((w-.03)/[.095,.21,.128][type-3])
    for(let k=0;k<cols;k++)for(let h=0;h<rows;h++){
     if((k||h)&&rnd()<.13)continue
     loaf(x+((k+.5)/cols-.5)*.55+.022*(rnd()-.5),.861,z+((h+.5)/rows-.5)*(w-.036)+.013*(rnd()-.5),
      (cols===1?0:pi/2)+(rnd()-.5)*(cols===1?.135:.53),type,far)
    }
   }
   const u=z+step*.14
   box(X(.925),.858,u,.15,.079,.012,metal,0xb49046,ry,-.36)
   print(labels[type],fish?'#fffceb':'#fff1d2',fish?'#912815':'#452717',X(.935),.862,u,.146,.076,ry,-.36)
  }
 }
}

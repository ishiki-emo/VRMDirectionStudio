import * as T from 'three'
import {painted,random} from './winter-kit.js'

const tau=Math.PI*2
function skin(standard,apple){
 const rnd=random(apple?507:38)
 const map=painted(512,256,c=>{
  const wash=c.createLinearGradient(0,0,0,256)
  const palette=apple?['#704425','#bd6c32','#bc3220','#ac1520','#de4522','#e59b4d','#6a3323']
   :['#958537','#ffbf35','#ffa517','#ff9010','#ff9712','#ffac23','#cc6915']
  palette.forEach((v,i)=>wash.addColorStop([0,.09,.24,.5,.77,.91,1][i],v))
  c.fillStyle=wash;c.fillRect(0,0,512,256)
  for(let j=0;j<160;j++){
   const x=rnd()*512,y=rnd()*256,r=8+rnd()*52
   const g=c.createRadialGradient(x,y,0,x,y,r)
   g.addColorStop(0,j%2?'#ffdf6240':'#76210a33');g.addColorStop(1,'transparent')
   c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
  }
  if(apple)for(let j=0;j<790;j++){
   const x=rnd()*512,y=rnd()*260-25
   c.strokeStyle=j%3?'#680b121a':'#ffb44718';c.lineWidth=.5+rnd()**3*6
   c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+2,y+37,x-2,y+10+rnd()*112);c.stroke()
  }
  for(let i=0;i<(apple?1900:10800);i++){
   const x=rnd()*512,y=rnd()*256,r=.25+rnd()**2*1.12
   c.fillStyle=apple?'#ffe49168':'#9a3d0844'
   c.beginPath();c.arc(x,y,r,0,tau);c.fill()
   if(!apple){c.fillStyle='#ffef9d88';c.fillRect(x,y+r,r,.9)}
  }
 })
 const bumpMap=painted(256,128,c=>{
  c.fillStyle='#aaa';c.fillRect(0,0,256,128)
  for(let i=0;i<6200;i++){
   c.fillStyle=i%3?'#43434399':'#ffffff66'
   c.fillRect(rnd()*256,rnd()*128,1.3,1.3)
  }
 },false)
 const m=standard({map,bumpMap,bumpScale:apple?.00028:.00087,roughness:apple?.34:.54})
 m.userData.fruit=true
 return m
}

// Drop the tilted fruit onto the actual triangles below it. Sample vertical
// intervals on a 2 mm grid local to one basket, including the hollow at the stem.
function pile(){
 const top=new Float32Array(160*160)
 return (g,settle)=>{
  const p=g.attributes.position.array,indices=g.index.array
  const lower=[]
  let lift=0,dx=0,dz=0
  const visit=(write)=>{
   for(let k=0;k<indices.length;k+=3){
    const a=indices[k]*3,b=indices[k+1]*3,c=indices[k+2]*3
    const x=p[a],z=p[a+2],bx=p[b]-x,bz=p[b+2]-z,cx=p[c]-x,cz=p[c+2]-z
    const det=bx*cz-bz*cx
    if(write?det>=0:det<=0)continue
    const right=Math.floor(500*Math.max(x,p[b],p[c])),end=Math.floor(500*Math.max(z,p[b+2],p[c+2]))
    for(let j=Math.ceil(500*Math.min(z,p[b+2],p[c+2]));j<=end;j++)
     for(let i=Math.ceil(500*Math.min(x,p[b],p[c]));i<=right;i++){
      const dx=i*.002-x,dz=j*.002-z
      const u=(dx*cz-dz*cx)/det,v=(dz*bx-dx*bz)/det
      if(u<0||v<0||u+v>1)continue
      const y=p[a+1]*(1-u-v)+u*p[b+1]+v*p[c+1],idx=(j+80)*160+i+80
      if(write)top[idx]=Math.max(top[idx],y+lift)
      else lower.push(idx,y)
     }
   }
  }
  visit(false)
  function clearance(x,z){
   let y=0
   for(let i=0;i<lower.length;i+=2)y=Math.max(y,top[lower[i]+x+160*z]-lower[i+1])
   return y
  }
  lift=clearance(0,0)
  // Settle into the nearby hollow without changing the order of the layers.
  if(settle)for(const step of [3,2,1]){
   const x=dx,z=dz
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const u=x+i*step,v=z+j*step,y=clearance(u,v)
    if(y<lift){lift=y;dx=u;dz=v}
   }
  }
  lift-=.0008
  g.translate(dx*.002,0,dz*.002);visit(true)
  g.translate(0,lift,0)
  return new T.Vector3(dx*.002,lift,dz*.002)
 }
}

// Fit the net to supporting planes around the fruit and the gathered neck.
function wrap(points,neck,lean){
 const n=40,m=26,g=new T.PlaneGeometry(1,1,n,m+5)
 const p=g.attributes.position,uv=g.attributes.uv
 const slopes=[-5,-2.5,-1.5,-1,-.66,-.33,0,.3,.6,.9,1.3,2,3.5]
 const planes=[]
 for(let i=0;i<n;i++){
  const x=Math.sin(i*tau/n),z=Math.cos(i*tau/n)
  const bounds=slopes.map(s=>x*lean+.013+s*neck)
  for(const a of points)for(let k=0;k<a.length;k+=3){
   const d=x*a[k]+z*a[k+2]
   for(let j=0;j<slopes.length;j++)bounds[j]=Math.max(bounds[j],d+slopes[j]*a[k+1]+.002)
  }
  planes.push({x,z,bounds})
 }
 for(let i=0;i<=n;i++){
  const a=i*tau/n,x=Math.sin(a),z=Math.cos(a)
  for(let j=0;j<=m+5;j++){
   const t=Math.min(1,j/m),tail=Math.max(0,(j-m)/5)
   let y=t*neck,r=Infinity
   for(const q of planes){
    const dot=q.x*x+q.z*z
    if(dot<=0)continue
    for(let k=0;k<slopes.length;k++)r=Math.min(r,(q.bounds[k]-y*slopes[k]-q.x*lean*t)/dot)
   }
   if(j>=m)r=.013+tail*(.027+.009*Math.sin(7*a)+.004*Math.sin(11*a))
   const idx=(m+5-j)*(n+1)+i
   p.setXYZ(idx,x*r+lean*(t+tail),y+tail*(.054+.008*Math.cos(5*a)),z*r)
   uv.setXY(idx,i/n,t*.82+tail*.18)
  }
 }
 g.computeVertexNormals()
 return g
}

export function produce({b,matt,metal,standard}){
 const orange=skin(standard,false),red=skin(standard,true),rnd=random(809)
 const net=painted(256,256,c=>{
  c.lineWidth=3.3
  for(let i=-256;i<=512;i+=32)for(const s of [1,-1]){
   c.strokeStyle=s>0?'#dc3016':'#ff5320'
   c.beginPath();c.moveTo(i,0);c.lineTo(i+s*256,256);c.stroke()
  }
 })
 net.repeat.set(5,3)
 const mesh=standard({map:net,transparent:true,depthWrite:false,side:T.DoubleSide,opacity:.91})
 const shadow=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,map:painted(64,64,c=>{
  const g=c.createRadialGradient(32,32,0,32,32,32)
  g.addColorStop(0,'#1d0903f0');g.addColorStop(.6,'#180d06b3');g.addColorStop(1,'#180d0600')
  c.fillStyle=g;c.fillRect(0,0,64,64)
 })})
 return (X,Z,apple,bag,full)=>{
  const drop=pile(),points=[],floor=bag?.792:.84,phase=rnd()*tau
  b.add(new T.PlaneGeometry(bag?.31:.34,bag?.31:.34),shadow,X,.793,Z,0xffffff,0,-Math.PI/2)
  let peak=0,layer=0
  function fruit(x,z){
   const r=apple?.044+.003*rnd():.040+.004*rnd(),h=apple?1.04:.85
   const g=new T.SphereGeometry(r,20,16),p=g.attributes.position
   const rot=new T.Euler((rnd()-.5)*.8,rnd()*tau,(rnd()-.5)*.67,'YXZ')
   for(let i=0;i<p.count;i++){
    const t=p.getY(i)/r,a=Math.atan2(p.getZ(i),p.getX(i))
    const lobes=Math.sin(5*a)*(.009+.028*t*t)
    const width=1+lobes+(apple?.115*t:.015*Math.cos(3*a))
    const dip=t>0?(apple?.29:.14):(apple?.19:.09)
    p.setXYZ(i,p.getX(i)*width,r*h*t*(1-dip*t**12),p.getZ(i)*width)
   }
   g.computeVertexNormals();g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(rot));g.translate(x,0,z)
   const offset=drop(g,layer>0),y=offset.y
   x+=offset.x;z+=offset.z
   if(!layer)b.add(new T.PlaneGeometry(.119,.119),shadow,X+x,floor+.0008,Z+z,0xffffff,0,-Math.PI/2)
   if(bag)points.push(p.array.slice())
   peak=Math.max(peak,y+h*r)
   const shade=new T.Color().setHSL((rnd()-.5)*.05+1,.62,.84+rnd()*.15)
   if(!apple)shade.setRGB(1,.72+rnd()*.28,.88)
   b.add(g,apple?red:orange,X,floor,Z,shade)
   const stem=new T.Vector3(0,r*h*(apple?.67:.85),0).applyEuler(rot)
    .add(new T.Vector3(X+x,floor+y,Z+z))
   if(apple){
    const tip=stem.clone().add(new T.Vector3(.006,(layer===2?.023:.014)+rnd()*.006,.003).applyEuler(rot))
    b.rod(stem,tip,.0017,matt,0x57321a,6)
   }else{
    for(let k=0;k<5;k++){
     const leaf=new T.SphereGeometry(1,6,4).scale(.0018,.0009,.0036)
     leaf.rotateX(-.29).translate(0,.0006,.0025).rotateY(k*tau/5).applyMatrix4(new T.Matrix4().makeRotationFromEuler(rot))
     b.add(leaf,matt,...stem.toArray(),0x747022)
    }
    b.ball(...stem.toArray(),.0023,matt,0x938135,.0023,6)
   }
  }
  function ring(count,radius,offset){
   for(let k=0;k<count;k++){
    const a=phase+offset+tau*k/count+(rnd()-.5)*.055
    fruit(Math.cos(a)*radius,Math.sin(a)*radius)
   }
   layer++
  }
  if(bag){
   ring(4,.061,0);ring(4,.061,tau/8);ring(2,.044,0)
   const neck=peak+.026,lean=(rnd()-.5)*.038
   b.add(wrap(points,neck,lean),mesh,X,floor,Z)
   b.cyl(X+lean,floor+neck,Z,.017,.012,matt,0xffda86)
  }else{
   fruit(0,0)
   ring(6,apple?.095:.089,0)
   ring(3,apple?.056:.052,tau/12)
   if(full)fruit((rnd()-.5)*.013,(rnd()-.5)*.013)
  }
 }
}

// Small CPU path tracer for the winter office. Input comes from winter-bake.py.
import fs from 'node:fs'
import os from 'node:os'
import zlib from 'node:zlib'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {fileURLToPath} from 'node:url'
const RANGE=[2,2]
if(isMainThread){
 const outdoor=process.argv[5]==='outdoor'
 const [,,input,output,rays='450']=process.argv,file=fs.readFileSync(input),head=file.readUInt32LE(0),meta=JSON.parse(file.toString('utf8',4,4+head))
 const share=n=>new Float32Array(new SharedArrayBuffer(n*4))
 let at=4+head
 const take=(n,T,size)=>{const b=file.buffer.slice(file.byteOffset+at,file.byteOffset+at+n*size);at+=n*size;return new T(b)}
 const P=[],N=[],A=[],E=[],R=[],tri=[];let verts=0
 for(const m of meta.meshes){
  const pos=take(m.count*3,Float32Array,4),nor=take(m.count*3,Float32Array,4),col=take(m.count*3,Float32Array,4),idx=take(m.index,Uint32Array,4)
  for(let i=0;i<m.count*3;i++){P.push(pos[i]);N.push(nor[i]);A.push(m.glow?0:Math.min(.9,col[i]*m.tint[i%3]));E.push(m.glow?Math.min(3,col[i]):0)}
  for(let i=0;i<m.count;i++)R.push(m.receive?1:0)
  if(m.occlude)for(const i of idx)tri.push(i+verts)
  verts+=m.count
 }
 const n=tri.length/3,order=new Uint32Array(n).map((_,i)=>i),box=new Float32Array(n*6),mid=new Float32Array(n*3)
 for(let t=0;t<n;t++)for(let k=0;k<3;k++){
  const a=P[tri[t*3]*3+k],b=P[tri[t*3+1]*3+k],c=P[tri[t*3+2]*3+k]
  box[t*6+k]=Math.min(a,b,c)-1e-5;box[t*6+3+k]=Math.max(a,b,c)+1e-5;mid[t*3+k]=(a+b+c)/3
 }
 // Binned surface-area BVH. Nodes: six bounds, then child/first and count.
 const nodes=[]
 const build=(from,to)=>{
  const id=nodes.length,b=[1e9,1e9,1e9,-1e9,-1e9,-1e9],c=[1e9,1e9,1e9,-1e9,-1e9,-1e9]
  for(let i=from;i<to;i++)for(let k=0;k<3;k++){const t=order[i];b[k]=Math.min(b[k],box[t*6+k]);b[k+3]=Math.max(b[k+3],box[t*6+3+k]);c[k]=Math.min(c[k],mid[t*3+k]);c[k+3]=Math.max(c[k+3],mid[t*3+k])}
  const node=[...b,0,0];nodes.push(node)
  const count=to-from
  if(count>4){
   let best=1e30,axis=-1,cut=0
   for(let k=0;k<3;k++){
    const w=c[k+3]-c[k];if(w<1e-6)continue
    const B=16,bins=Array.from({length:B},()=>[0,1e9,1e9,1e9,-1e9,-1e9,-1e9])
    for(let i=from;i<to;i++){const t=order[i],q=bins[Math.min(B-1,Math.floor((mid[t*3+k]-c[k])/w*B))];q[0]++;for(let j=0;j<3;j++){q[1+j]=Math.min(q[1+j],box[t*6+j]);q[4+j]=Math.max(q[4+j],box[t*6+3+j])}}
    const area=q=>{const x=q[4]-q[1],y=q[5]-q[2],z=q[6]-q[3];return q[0]?x*y+y*z+z*x:0},sweep=list=>{const s=[0,1e9,1e9,1e9,-1e9,-1e9,-1e9],out=[];for(const q of list){s[0]+=q[0];for(let j=1;j<4;j++){s[j]=Math.min(s[j],q[j]);s[j+3]=Math.max(s[j+3],q[j+3])}out.push(area(s)*s[0])}return out}
    const l=sweep(bins),r=sweep([...bins].reverse()).reverse()
    for(let i=0;i<B-1;i++)if(l[i]&&r[i+1]&&l[i]+r[i+1]<best){best=l[i]+r[i+1];axis=k;cut=c[k]+w*(i+1)/B}
   }
   if(axis>=0){
    let i=from,j=to-1
    while(i<=j){if(mid[order[i]*3+axis]<cut)i++;else{const t=order[i];order[i]=order[j];order[j--]=t}}
    if(i>from&&i<to){build(from,i);node[6]=build(i,to);return id}
   }
  }
  node[6]=from;node[7]=count;return id
 }
 build(0,n)
 const data={P:share(verts*3),N:share(verts*3),A:share(verts*3),E:share(verts*3),R:share(verts),tri:new Uint32Array(new SharedArrayBuffer(n*12)),nodes:share(nodes.length*8),out:share(verts*7),next:new Int32Array(new SharedArrayBuffer(4)),sun:meta.sun,sunColor:meta.sunColor,rays:+rays,verts}
 data.P.set(P);data.N.set(N);data.A.set(A);data.E.set(E);data.R.set(R);nodes.forEach((a,i)=>data.nodes.set(a,i*8));for(let i=0;i<n;i++)for(let k=0;k<3;k++)data.tri[i*3+k]=tri[order[i]*3+k]
 console.log('verts',verts,'receivers',R.filter(Boolean).length,'triangles',n,'nodes',nodes.length)
 const start=Date.now(),threads=Math.max(1,os.cpus().length-3)
 await Promise.all(Array.from({length:threads},()=>new Promise((ok,bad)=>new Worker(fileURLToPath(import.meta.url),{workerData:data}).on('error',bad).on('exit',ok))))
 console.log('traced',((Date.now()-start)/1000).toFixed(1)+'s')
 // Vertices swallowed by furniture borrow light from valid neighbours.
 let first=0;const raw=[]
 for(const m of meta.meshes){
  if(m.receive){
   const cell=.17,grid=new Map(),key=(x,y,z)=>x+','+y+','+z,bad=[]
   for(let i=first;i<first+m.count;i++){
    const [x,y,z]=[data.P[i*3],data.P[i*3+1],data.P[i*3+2]]
    // Wall ends hidden outside the room would otherwise bleed daylight inwards.
    const ledge=y>.3&&y<.6&&(z<-5.05||x<-6.55),hidden=!outdoor&&!ledge&&(x>6.502||z>5.002||y>3.702||y<-.002||x<-6.57||z<-5.07||z<-5.002&&x>1.96)
    if(hidden||data.out[i*7+6]>.2){bad.push(i);continue}
    const k=key(...[0,1,2].map(j=>Math.floor(data.P[i*3+j]/cell)));grid.has(k)?grid.get(k).push(i):grid.set(k,[i])
   }
   for(const i of bad){
    const g=[0,1,2].map(j=>Math.floor(data.P[i*3+j]/cell)),sum=[0,0,0,0,0,0];let total=0
    for(let r=1;r<4&&!total;r++)for(let x=-r;x<=r;x++)for(let y=-r;y<=r;y++)for(let z=-r;z<=r;z++)for(const j of grid.get(key(g[0]+x,g[1]+y,g[2]+z))||[]){
     const dot=data.N[i*3]*data.N[j*3]+data.N[i*3+1]*data.N[j*3+1]+data.N[i*3+2]*data.N[j*3+2];if(dot<.6)continue
     const w=1/(.001+(data.P[i*3]-data.P[j*3])**2+(data.P[i*3+1]-data.P[j*3+1])**2+(data.P[i*3+2]-data.P[j*3+2])**2);total+=w;for(let c=0;c<6;c++)sum[c]+=w*data.out[j*7+c]
    }
    for(let c=0;c<6;c++)data.out[i*7+c]=total?sum[c]/total:data.out[i*7+c]
   }
   for(const i of bad)grid.get(key(...[0,1,2].map(j=>Math.floor(data.P[i*3+j]/cell))))?.push(i)
   // Smooth residual noise between vertices lying on the same surface.
   for(let pass=0;pass<3;pass++){
    const old=data.out.slice(first*7,(first+m.count)*7)
    for(let i=first;i<first+m.count;i++){
     const g=[0,1,2].map(j=>Math.floor(data.P[i*3+j]/cell)),sum=[0,0,0,0,0,0];let total=0
     for(let x=-2;x<3;x++)for(let y=-2;y<3;y++)for(let z=-2;z<3;z++)for(const j of grid.get(key(g[0]+x,g[1]+y,g[2]+z))||[]){
      const dot=data.N[i*3]*data.N[j*3]+data.N[i*3+1]*data.N[j*3+1]+data.N[i*3+2]*data.N[j*3+2];if(dot<.97)continue
      const a=data.P[j*3]-data.P[i*3],b=data.P[j*3+1]-data.P[i*3+1],c=data.P[j*3+2]-data.P[i*3+2]
      if(Math.abs(a*data.N[i*3]+b*data.N[i*3+1]+c*data.N[i*3+2])>.004)continue
      const w=Math.exp(-(a*a+b*b+c*c)/.03);total+=w;for(let k=0;k<6;k++)sum[k]+=w*old[(j-first)*7+k]
     }
     if(total)for(let k=0;k<6;k++)data.out[i*7+k]=sum[k]/total
    }
   }
   for(let i=first;i<first+m.count;i++)raw.push(i)
  }
  first+=m.count
 }
 const bytes=Buffer.alloc(raw.length*6)
 for(let c=0;c<6;c++)for(let i=0,prev=0;i<raw.length;i++){
  const v=Math.round(Math.sqrt(Math.min(1,data.out[raw[i]*7+c]/RANGE[c<3?0:1]))*255)
  bytes[c*raw.length+i]=v-prev&255;prev=v
 }
 const zip=zlib.gzipSync(bytes,{level:9});fs.writeFileSync(output,zip)
 const mean=[0,1,2,3,4,5].map(c=>(raw.reduce((s,i)=>s+data.out[i*7+c],0)/raw.length).toFixed(3))
 console.log('mean',mean.join(' '),'bytes',zip.length)
}else{
 const {P,N,A,E,R,tri,nodes,out,next,sun,sunColor,rays,verts}=workerData
 const stack=new Int32Array(96);let hitT,hitI,hu,hv,seed=1
 const rnd=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296}
 function trace(ox,oy,oz,dx,dy,dz,any){
  hitT=1e9;hitI=-1;const ix=1/dx,iy=1/dy,iz=1/dz;let top=0;stack[top++]=0
  while(top){
   const node=stack[--top],o=node*8
   let a=(nodes[o]-ox)*ix,b=(nodes[o+3]-ox)*ix,lo=Math.min(a,b),hi=Math.max(a,b)
   a=(nodes[o+1]-oy)*iy;b=(nodes[o+4]-oy)*iy;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b))
   a=(nodes[o+2]-oz)*iz;b=(nodes[o+5]-oz)*iz;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b))
   if(hi<Math.max(0,lo)||lo>hitT)continue
   const count=nodes[o+7],start=nodes[o+6]
   if(!count){stack[top++]=start;stack[top++]=node+1;continue}
   for(let t=start;t<start+count;t++){
    const i=tri[t*3]*3,j=tri[t*3+1]*3,k=tri[t*3+2]*3,e1x=P[j]-P[i],e1y=P[j+1]-P[i+1],e1z=P[j+2]-P[i+2],e2x=P[k]-P[i],e2y=P[k+1]-P[i+1],e2z=P[k+2]-P[i+2]
    const px=dy*e2z-dz*e2y,py=dz*e2x-dx*e2z,pz=dx*e2y-dy*e2x,det=e1x*px+e1y*py+e1z*pz;if(det>-1e-12&&det<1e-12)continue
    const f=1/det,sx=ox-P[i],sy=oy-P[i+1],sz=oz-P[i+2],u=f*(sx*px+sy*py+sz*pz);if(u<0||u>1)continue
    const qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x,v=f*(dx*qx+dy*qy+dz*qz);if(v<0||u+v>1)continue
    const d=f*(e2x*qx+e2y*qy+e2z*qz);if(d>1e-4&&d<hitT){hitT=d;hitI=t;hu=u;hv=v;if(any)return true}
   }
  }
  return hitI>=0
 }
 const D=[0,0,0]
 function cosine(nx,ny,nz,r1,r2){
  const s=nz<0?-1:1,a=-1/(s+nz),b=nx*ny*a,q=Math.sqrt(r1),f=r2*Math.PI*2,x=q*Math.cos(f),y=q*Math.sin(f),z=Math.sqrt(Math.max(0,1-r1))
  D[0]=x*(1+s*nx*nx*a)+y*b+z*nx;D[1]=x*s*b+y*(s+ny*ny*a)+z*ny;D[2]=-x*s*nx-y*ny+z*nz
 }
 for(;;){
  const from=Atomics.add(next,0,512);if(from>=verts)break
  for(let v=from;v<Math.min(verts,from+512);v++){
   if(!R[v])continue
   seed=(v*2654435761>>>0)||1;for(let i=0;i<4;i++)rnd()
   const acc=[0,0,0,0,0,0],jx=rnd(),jy=rnd();let inside=0
   for(let r=0;r<rays;r++){
    let nx=N[v*3],ny=N[v*3+1],nz=N[v*3+2],x=P[v*3]+nx*.003,y=P[v*3+1]+ny*.003,z=P[v*3+2]+nz*.003,wr=1,wg=1,wb=1
    for(let depth=0;depth<6;depth++){
     // Golden-ratio stratification of the first direction keeps gradients clean.
     if(depth)cosine(nx,ny,nz,rnd(),rnd());else cosine(nx,ny,nz,((r+jx)/rays)%1,(r*.6180339887+jy)%1)
     const dx=D[0],dy=D[1],dz=D[2]
     if(!trace(x,y,z,dx,dy,dz)){
      let a,b,c;if(dy>0){const k=Math.sqrt(dy);a=1.02-.66*k;b=1.14-.6*k;c=1.3-.36*k}else{a=.9;b=.96;c=1.06}
      acc[0]+=wr*a;acc[1]+=wg*b;acc[2]+=wb*c;break
     }
     const i=tri[hitI*3]*3,j=tri[hitI*3+1]*3,k=tri[hitI*3+2]*3,w=1-hu-hv
     nx=N[i]*w+N[j]*hu+N[k]*hv;ny=N[i+1]*w+N[j+1]*hu+N[k+1]*hv;nz=N[i+2]*w+N[j+2]*hu+N[k+2]*hv;const l=1/Math.hypot(nx,ny,nz);nx*=l;ny*=l;nz*=l
     x+=dx*hitT;y+=dy*hitT;z+=dz*hitT
     if(nx*dx+ny*dy+nz*dz>0){if(!depth)inside++;break}
     if(E[i]||E[i+1]||E[i+2]){acc[0]+=wr*E[i];acc[1]+=wg*E[i+1];acc[2]+=wb*E[i+2];break}
     wr*=A[i]*w+A[j]*hu+A[k]*hv;wg*=A[i+1]*w+A[j+1]*hu+A[k+1]*hv;wb*=A[i+2]*w+A[j+2]*hu+A[k+2]*hv
     x+=nx*.002;y+=ny*.002;z+=nz*.002
     const c=nx*sun[0]+ny*sun[1]+nz*sun[2]
     if(c>0){const T=hitT,I=hitI;if(!trace(x,y,z,sun[0],sun[1],sun[2],true)){const g=c/Math.PI;acc[3]+=wr*g*sunColor[0];acc[4]+=wg*g*sunColor[1];acc[5]+=wb*g*sunColor[2]}}
     if(depth>1){const p=Math.max(wr,wg,wb);if(rnd()>p)break;wr/=p;wg/=p;wb/=p}
    }
   }
   for(let c=0;c<6;c++)out[v*7+c]=acc[c]/rays
   out[v*7+6]=inside/rays
  }
 }
}

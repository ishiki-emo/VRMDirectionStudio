import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

export const linear=c=>c.isColor?c:new T.Color(c)
export function random(seed){
 return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
export function painted(w,h,draw,srgb=true){
 const c=document.createElement('canvas');c.width=w;c.height=h
 draw(c.getContext('2d',{willReadFrequently:true}),w,h)
 const t=new T.CanvasTexture(c)
 if(srgb)t.colorSpace=T.SRGBColorSpace
 t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8
 return t
}
// Canvas stores premultiplied pixels, so transparent texels lose their hue and
// leave dark fringes in the mip chain. Refill them with a neighbouring colour.
export function cutout(w,h,fill,draw){
 const canvas=painted(w,h,draw).image,data=canvas.getContext('2d').getImageData(0,0,w,h).data
 const flipped=new Uint8Array(data.length)
 for(let y=0;y<h;y++)flipped.set(data.subarray((h-1-y)*w*4,(h-y)*w*4),y*w*4)
 for(let i=0;i<flipped.length;i+=4)if(flipped[i+3]<90)for(let k=0;k<3;k++)flipped[i+k]=fill[k]
 const t=new T.DataTexture(flipped,w,h)
 t.colorSpace=T.SRGBColorSpace;t.generateMipmaps=true;t.anisotropy=8
 t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true
 return t
}

// Tangent-space relief from a painted height map.
export function relief(source,strength=1){
 const {width:w,height:h}=source.image,src=source.image.getContext('2d').getImageData(0,0,w,h).data
 const at=(x,y)=>src[(((y+h)%h)*w+(x+w)%w)*4+1]/255
 const t=painted(w,h,c=>{
  const im=c.createImageData(w,h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const dx=(at(x-1,y)-at(x+1,y))*strength,dy=(at(x,y+1)-at(x,y-1))*strength,l=1/Math.hypot(dx,dy,1),i=(y*w+x)*4
   im.data[i]=(dx*l*.5+.5)*255;im.data[i+1]=(dy*l*.5+.5)*255;im.data[i+2]=(l*.5+.5)*255;im.data[i+3]=255
  }
  c.putImageData(im,0,0)
 },false)
 return t
}
// Box with softened edges that catch light, and enough vertices on its broad
// faces to carry baked lighting. Border vertices share the rounded normals.
export function rounded(w,h,d,r,steps=1,cell=.16){
 const half=[w/2,h/2,d/2],pos=[],nor=[],uv=[],axes=[],index=[],p=new T.Vector3()
 r=Math.min(r,...half.map(v=>v*.98))
 const line=H=>{
  const inner=H-r,n=Math.max(1,Math.ceil(inner*2/cell)),out=[]
  for(let i=steps;i>0;i--)out.push(-inner-r*i/steps)
  for(let i=0;i<=n;i++)out.push(-inner+2*inner*i/n)
  for(let i=1;i<=steps;i++)out.push(inner+r*i/steps)
  return out
 }
 for(let axis=0;axis<3;axis++)for(const s of [-1,1]){
  const u=(axis+1)%3,v=(axis+2)%3,U=line(half[u]),V=line(half[v]),base=pos.length/3
  for(const b of V)for(const a of U){
   const q=[0,0,0];q[axis]=s*half[axis];q[u]=a;q[v]=b
   const inner=q.map((x,k)=>Math.max(-half[k]+r,Math.min(half[k]-r,x)))
   p.set(q[0]-inner[0],q[1]-inner[1],q[2]-inner[2]).normalize()
   pos.push(inner[0]+p.x*r,inner[1]+p.y*r,inner[2]+p.z*r);nor.push(p.x,p.y,p.z);uv.push(a/w+.5,b/h+.5);axes.push(axis)
  }
  const n=U.length
  for(let j=0;j<V.length-1;j++)for(let i=0;i<n-1;i++){const k=base+j*n+i;s>0?index.push(k,k+1,k+n,k+n,k+1,k+n+1):index.push(k,k+n,k+1,k+1,k+n,k+n+1)}
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(index);g.userData.axes=axes
 return g
}

// Remove triangles that face away outside the shell and can never be seen.
function trim(g){
 const p=g.attributes.position,old=g.index.array,index=[]
 const out=i=>p.getX(i)>6.55||p.getZ(i)>5.05||p.getY(i)>3.75||p.getY(i)<-.05||p.getZ(i)<-5.05&&p.getX(i)>2.2
 for(let i=0;i<old.length;i+=3)if(!(out(old[i])&&out(old[i+1])&&out(old[i+2])))index.push(old[i],old[i+1],old[i+2])
 const map=new Int32Array(p.count).fill(-1);let n=0
 for(const i of index)if(map[i]<0)map[i]=n++
 for(const [name,a] of Object.entries(g.attributes)){
  const b=new a.array.constructor(n*a.itemSize)
  for(let i=0;i<p.count;i++)if(map[i]>=0)for(let k=0;k<a.itemSize;k++)b[map[i]*a.itemSize+k]=a.array[i*a.itemSize+k]
  g.setAttribute(name,new T.BufferAttribute(b,a.itemSize))
 }
 g.setIndex(index.map(i=>map[i]))
}

// Everything is merged per material. Colour lives in the vertices, so one
// matte material can cover walls, books and crockery in a single draw call.
export function builder(rnd){
 const batch=new Map(),n=new T.Vector3(),p=new T.Vector3()
 function add(geo,mat,x=0,y=0,z=0,color=0xffffff,ry=0,rx=0,rz=0){
  const count=geo.attributes.position.count
  if(!geo.index)geo.setIndex([...Array(count).keys()])
  const {metres,upright}=mat.userData
  if(metres){
   geo.computeBoundingBox()
   const size=geo.boundingBox.getSize(new T.Vector3()).toArray(),uv=geo.attributes.uv
   const shift=upright?0:rnd()*7
   for(let i=0;i<count;i++){
    n.fromBufferAttribute(geo.attributes.normal,i);p.fromBufferAttribute(geo.attributes.position,i)
    const a=n.toArray().map(Math.abs),axis=geo.userData.axes?.[i]??a.indexOf(Math.max(...a)),q=p.toArray()
    let [u,v]=[0,1,2].filter(k=>k!==axis)
    if(upright){if(axis===0)[u,v]=[2,1]}
    else if(size[v]>size[u])[u,v]=[v,u]
    uv.setXY(i,(q[u]+(upright?size[u]/2:0))/metres[0]+shift,(q[v]+(upright?size[v]/2:0))/metres[1]+shift*1.7)
   }
  }
  const rgb=new Float32Array(count*3),paint=typeof color==='function'?color:null,flat=paint?null:linear(color)
  for(let i=0;i<count;i++)(paint?linear(paint(p.fromBufferAttribute(geo.attributes.position,i))):flat).toArray(rgb,i*3)
  geo.setAttribute('color',new T.BufferAttribute(rgb,3))
  geo.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')).setPosition(x,y,z))
  if(!batch.has(mat))batch.set(mat,[])
  batch.get(mat).push(geo)
 }
 const api={
  add,
  box:(x,y,z,w,h,d,mat,color,ry,rx,rz)=>add(mat.userData.baked&&(Math.min(w,h,d)>.03||Math.max(w,h,d)>.6&&Math.min(w,h,d)>.012)?rounded(w,h,d,Math.min(.005,Math.min(w,h,d)*.22),1,mat.userData.cell):new T.BoxGeometry(w,h,d),mat,x,y,z,color,ry,rx,rz),
  soft:(x,y,z,w,h,d,mat,color,r=.03,ry,rx,rz)=>add(rounded(w,h,d,r,r>.045?3:2,mat.userData.cell),mat,x,y,z,color,ry,rx,rz),
  cyl:(x,y,z,r,h,mat,color,b=r,sides=20)=>add(new T.CylinderGeometry(r,b,h,sides),mat,x,y,z,color),
  ball:(x,y,z,r,mat,color,h=r,s=14)=>add(new T.SphereGeometry(r,s,Math.ceil(s*.7)).scale(1,h/r,1),mat,x,y,z,color),
  ring:(x,y,z,r,t,mat,color,ry=0,rx=0,rz=0)=>add(new T.TorusGeometry(r,t,8,24),mat,x,y,z,color,ry,rx,rz),
  lathe:(x,y,z,profile,mat,color,sides=20)=>add(new T.LatheGeometry(profile.map(a=>new T.Vector2(...a)),sides),mat,x,y,z,color),
  rod(a,b,r,mat,color,sides=7){
   const d=b.clone().sub(a),g=new T.CylinderGeometry(r,r,d.length(),sides)
   g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()))
   const m=a.clone().lerp(b,.5);add(g,mat,m.x,m.y,m.z,color)
  },
  finish(group){
   const made=[]
   for(const [mat,parts] of batch){
    const mesh=new T.Mesh(mergeGeometries(parts),mat)
    if(mat.userData.baked)trim(mesh.geometry)
    parts.forEach(g=>g.dispose())
    const solid=!mat.userData.far&&!mat.transparent&&!mat.isMeshBasicMaterial&&!mat.isShaderMaterial
    mesh.castShadow=solid&&!mat.userData.noCast;mesh.receiveShadow=solid
    group.add(mesh);made.push(mesh)
   }
   batch.clear()
   return made
  }
 }
 return api
}
export function scatter(group,geo,mat,list,shadow=false){
 const mesh=new T.InstancedMesh(geo,mat,list.length),o=new T.Object3D()
 list.forEach((s,i)=>{
  o.position.set(...s.at);o.rotation.set(s.rx||0,s.ry||0,s.rz||0,'YXZ')
  Array.isArray(s.scale)?o.scale.set(...s.scale):o.scale.setScalar(s.scale??1)
  o.updateMatrix();mesh.setMatrixAt(i,o.matrix)
  if(s.color!==undefined)mesh.setColorAt(i,linear(s.color))
 })
 mesh.castShadow=mesh.receiveShadow=shadow
 mesh.computeBoundingSphere();group.add(mesh)
 return mesh
}

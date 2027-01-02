import {BufferAttribute} from 'three'
import {vowels} from './lip-mesh.js'

const smooth=(lo,hi,v)=>{const t=Math.max(0,Math.min(1,(v-lo)/(hi-lo)));return t*t*(3-2*t)}

// The lips are the surface that moves for every vowel. An open jaw moves the
// chin too, but "u" hardly does, so the weakest response separates the two.
// Writes a 0..1 rest-pose weight as the inkMouth attribute.
export function mouthRegion(vrm){
 const em=vrm?.expressionManager,binds=[],meshes=new Set()
 for(const name of vowels){
  const list=(em?.getExpression(name)?.binds??[]).filter(b=>b.primitives?.length&&Number.isInteger(b.index))
  if(!list.length)continue
  binds.push(list)
  for(const b of list)for(const m of b.primitives)if(m.geometry.morphAttributes.position?.[b.index])meshes.add(m)
 }
 const surfaces=new Map()
 for(const mesh of meshes){
  const g=mesh.geometry,p=g.attributes.position
  if(!surfaces.has(p))surfaces.set(p,{p,geometries:[],mesh,moves:binds.map(()=>new Float32Array(p.count))})
  surfaces.get(p).geometries.push(g)
 }
 const peak=binds.map(()=>0)
 for(const s of surfaces.values()){
  const g=s.geometries[0],base=g.morphTargetsRelative?0:1
  binds.forEach((list,k)=>{
   const used=list.filter(b=>b.primitives.some(m=>m.geometry.attributes.position===s.p)&&g.morphAttributes.position[b.index])
   for(let i=0;i<s.p.count;i++){
    let x=0,y=0,z=0
    for(const b of used){
     const d=g.morphAttributes.position[b.index],w=b.weight??1
     x+=w*(d.getX(i)-base*s.p.getX(i));y+=w*(d.getY(i)-base*s.p.getY(i));z+=w*(d.getZ(i)-base*s.p.getZ(i))
    }
    const n=Math.hypot(x,y,z)
    s.moves[k][i]=n;peak[k]=Math.max(peak[k],n)
   }
  })
 }
 const active=peak.flatMap((v,k)=>v>1e-6?[k]:[])
 if(!active.length)return false
 let total=0,strongest=0
 const c=[0,0,0]
 for(const s of surfaces.values()){
  s.lip=new Float32Array(s.p.count)
  for(let i=0;i<s.p.count;i++){
   const w=Math.min(...active.map(k=>s.moves[k][i]/peak[k]))
   s.lip[i]=w;strongest=Math.max(strongest,w);total+=w
   c[0]+=w*s.p.getX(i);c[1]+=w*s.p.getY(i);c[2]+=w*s.p.getZ(i)
  }
 }
 if(!(total>0))return false
 c.forEach((v,i)=>c[i]=v/total)
 let rx=0,ry=0
 for(const s of surfaces.values())for(let i=0;i<s.p.count;i++)if(s.lip[i]>strongest*.35){
  rx=Math.max(rx,Math.abs(s.p.getX(i)-c[0]));ry=Math.max(ry,Math.abs(s.p.getY(i)-c[1]))
 }
 if(!(rx>0))return false
 // Stay above the chin on faces whose whole jaw follows the vowels.
 ry=Math.min(Math.max(ry,rx*.35),rx*.6)
 for(const s of surfaces.values()){
  const out=new Float32Array(s.p.count)
  for(let i=0;i<out.length;i++){
   if(Math.abs(s.p.getZ(i)-c[2])>rx*2)continue
   out[i]=1-smooth(.8,1.15,Math.hypot((s.p.getX(i)-c[0])/rx,(s.p.getY(i)-c[1])/ry))
  }
  const attribute=new BufferAttribute(out,1)
  for(const g of s.geometries)g.setAttribute('inkMouth',attribute)
 }
 return {center:c,rx,ry,meshes}
}

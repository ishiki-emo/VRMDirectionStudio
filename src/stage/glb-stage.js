import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {BakedLighting} from './bakedLighting.ts'
import {remaster} from './remaster.js'
import {placeKotatsu,teaSteam} from './kotatsu.js'
import {placeNewYear} from './new-year.js'

// The lowest vertex may belong to a foundation. Look for a shared walkable
// plane under the centre and around it, ignoring isolated props and ceilings.
function floorOffset(meshes){
 const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,3)
 const levels=new Map(),normal=new T.Vector3()
 for(const [x,z] of [[0,-.33],[-1,0],[1,0],[0,-1],[0,1]]){
  ray.ray.origin.set(x,3,z)
  const seen=new Set()
  for(const hit of ray.intersectObjects(meshes,false)){
   if(!hit.face||normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).y<.95)continue
   const mm=Math.round(hit.point.y*1000)
   if(seen.has(mm))continue
   seen.add(mm)
   if(x===0&&z===-.33)levels.set(mm,1)
   else if(levels.has(mm))levels.set(mm,levels.get(mm)+1)
  }
 }
 for(const [mm,count] of levels)if(count>=4)return -mm/1000
 return 0
}

export async function loadStage(buffer,renderer){
 if(new DataView(buffer).getUint32(0,true)!==0x46546c67)throw Error('GLB 形式のファイルを選んでください')
 const manager=new T.LoadingManager()
 manager.setURLModifier(url=>{
  if(/^(blob:|data:)/i.test(url))return url
  throw Error('外部参照のない GLB を使用してください')
 })
 const {scene:model,parser}=await new GLTFLoader(manager).parseAsync(buffer,'')
 const wrap=new T.Group(),materials=new Set(),geometry=new Set(),textures=new Set(),meshes=[]
 let seat
 wrap.add(model)
 model.traverse(o=>{seat??=o.userData.webvrmtracker?.avatarPosition})
 const kotatsu=placeKotatsu(model,seat),newYear=placeNewYear(model)
 let extra,baked,astra,view,steam
 model.traverse(o=>{
  extra??=o.userData.webvrmtracker
  if(o.isPerspectiveCamera)view??=o
  if(o.isLight)o.visible=false
  if(!o.isMesh)return
  geometry.add(o.geometry);meshes.push(o)
  for(const mat of [o.material].flat()){
   materials.add(mat)
   for(const v of Object.values(mat))if(v?.isTexture)textures.add(v)
  }
 })
 function dispose(){
  wrap.removeFromParent()
  for(const set of [geometry,materials,textures])for(const v of set)v.dispose()
  baked?.dispose();astra?.dispose();steam?.dispose()
 }
 try{
  if(!meshes.length)throw Error('背景のメッシュがありません')
  if(extra?.avatarPosition?.length===3){
   wrap.rotation.y=-T.MathUtils.degToRad(extra.avatarYaw||0)
   wrap.position.fromArray(extra.avatarPosition).applyQuaternion(wrap.quaternion).negate()
  }
  wrap.updateMatrixWorld(true)
  const bounds=new T.Box3().setFromObject(wrap)
  if(!extra?.avatarPosition){
   const offset=bounds.getCenter(new T.Vector3()).negate();offset.y=-bounds.min.y
   // A room's geometric centre can be inside a wall. Prefer an authored
   // eye-level view with a floor underneath and space in front of it.
   if(view){
    const origin=view.getWorldPosition(new T.Vector3())
    const dir=view.getWorldDirection(new T.Vector3())
    const ground=new T.Raycaster(origin,new T.Vector3(0,-1,0),0,2.2).intersectObjects(meshes,false)[0]
    if(ground?.distance>=1&&Math.abs(dir.y)<.5){
     dir.y=0;dir.normalize()
     const mark=origin.clone().addScaledVector(dir,2.4)
     if(bounds.containsPoint(mark)&&!new T.Raycaster(origin,dir,0,2.4).intersectObjects(meshes,false).length){
      wrap.rotation.y=Math.atan2(dir.x,-dir.z)
      mark.applyQuaternion(wrap.quaternion)
      offset.x=-mark.x;offset.z=-mark.z
     }
    }
   }
   wrap.position.copy(offset);wrap.updateMatrixWorld(true);bounds.setFromObject(wrap)
  }
  const autoY=extra?.avatarPosition?0:floorOffset(meshes)
  const baseY=wrap.position.y
  if(extra?.lightmaps||extra?.probes)baked=await BakedLighting.fromGLTF(model,parser,renderer)
  if(baked){
   // Capture only the new environment, independent of the current VRM, sky and grading.
   const isolated=new T.Scene()
   isolated.add(wrap)
   const original=meshes.map(m=>m.material)
   for(let pass=0;pass<2;pass++){
    meshes.forEach((m,i)=>{
     if(pass)for(const v of [m.material].flat()){v.lightMap?.dispose();v.dispose()}
     const make=src=>{
      const mat=baked.makeMaterial(m,src,1)
      if(pass){materials.add(mat);if(mat.lightMap)textures.add(mat.lightMap)}
      return mat
     }
     m.material=Array.isArray(original[i])?original[i].map(make):make(original[i])
    })
    if(!pass)baked.capture(isolated,()=>true)
   }
   isolated.remove(wrap)
  }
  for(const m of meshes){m.receiveShadow=!m.userData.noShadow;m.castShadow=!baked}
  astra=remaster(wrap,meshes,extra)
  if(kotatsu)steam=teaSteam(kotatsu)
  const blocked=[]
  if(astra.lobby)for(const m of meshes){
   const b=new T.Box3().setFromObject(m),size=b.getSize(new T.Vector3())
   if(size.x<3.5&&size.z<3.5)blocked.push(b.expandByScalar(.16))
  }
  let offset=0
  function setY(y){
   bounds.min.y+=y-offset;bounds.max.y+=y-offset
   offset=y;wrap.position.y=baseY+y;wrap.updateMatrixWorld(true)
  }
  function clear(x,z){
   return !blocked.some(b=>b.min.y+offset<1.41&&b.max.y+offset>.06&&x>b.min.x&&x<b.max.x&&z>b.min.z&&z<b.max.z)
  }
  return {wrap,bounds,autoY,setY,clear,dispose,lobby:astra.lobby,setLook:astra.setLook,setDecor:newYear,animate(t){astra.animate(t);steam?.animate(t)}}
 }catch(e){dispose();throw e}
}

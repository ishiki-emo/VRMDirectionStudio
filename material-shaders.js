import * as T from 'three'
import {MToonMaterial} from '@pixiv/three-vrm'

export function shaderName(m){
 return m.isMToonMaterial?(m.isOutline?'MToon ・ 輪郭線':'MToon'):m.isMeshBasicMaterial?'Unlit':
  m.isMeshPhysicalMaterial?'PBR ・ 物理':m.isMeshStandardMaterial?'PBR ・ 標準':m.type
}

export function convert(src,type,attach){
 let m
 if(type==='toon')m=new MToonMaterial({shadeColorFactor:(src.color??new T.Color()).clone().multiply(new T.Color(0xb6aec4)),shadeMultiplyTexture:src.map,ignoreVertexColor:!src.vertexColors})
 else if(type==='standard')m=new T.MeshStandardMaterial()
 else if(type==='physical'||type==='glass')m=new T.MeshPhysicalMaterial()
 else if(type==='unlit')m=new T.MeshBasicMaterial()
 else return src
 for(const key of ['name','map','normalMap','emissiveMap','alphaMap','aoMap','metalnessMap','roughnessMap',
  'vertexColors','side','transparent','depthWrite','depthTest','alphaTest','opacity','roughness','metalness',
  'emissiveIntensity','polygonOffset','polygonOffsetUnits','polygonOffsetFactor','blending','premultipliedAlpha']){
  if(key in m&&key in src)m[key]=src[key]
 }
 for(const key of ['color','emissive','normalScale'])if(m[key]&&src[key])m[key].copy(src[key])
 if(type==='glass'){
  // Leave the transmitted image out of the portrait rim / exposure pass.
  m.color.set(0xf6fcff)
  Object.assign(m,{transparent:true,depthWrite:false,opacity:.42,alphaTest:0,metalness:0,roughness:.05,
   transmission:.97,ior:1.5,thickness:.002,envMapIntensity:.65,clearcoat:.06,clearcoatRoughness:.08})
 }else if(type!=='unlit')attach(m)
 return m
}

import * as T from 'three'
import packed from '../../assets/winter-light.bin'

// Indirect light traced offline by tools/winter-bake.mjs: light from the sky
// and from the default sun's bounces, stored per vertex as sqrt-coded bytes.
export const range=[2,2]
const shared={sunBounce:{value:new T.Vector3()},skyBounce:{value:1}}
export const setBounce=(sky,sun)=>{shared.skyBounce.value=sky;shared.sunBounce.value.set(.84,1.02,1.34).multiplyScalar(sun)}

export async function applyLight(meshes,bytes=packed,lighting=shared){
 const total=meshes.reduce((n,m)=>n+m.geometry.attributes.position.count,0)
 let data=null
 if(bytes.length>64){
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  const raw=new Uint8Array(await new Response(stream).arrayBuffer())
  // Stored as six planes with neighbouring differences, which gzip prefers.
  if(raw.length===total*6){
   data=new Uint8Array(raw.length)
   for(let c=0;c<6;c++)for(let i=0,v=0;i<total;i++)data[i*6+c]=v=v+raw[c*total+i]&255
  }else console.warn('Indirect light bake is out of date',raw.length/6,total)
 }
 if(!data)return false
 let start=0
 for(const mesh of meshes){
  const count=mesh.geometry.attributes.position.count,buffer=new T.InterleavedBuffer(data.slice(start*6,(start+count)*6),6)
  mesh.geometry.setAttribute('skyLight',new T.InterleavedBufferAttribute(buffer,3,0,true))
  mesh.geometry.setAttribute('sunLight',new T.InterleavedBufferAttribute(buffer,3,3,true))
  receive(mesh.material,lighting);start+=count
 }
 return true
}
const done=new WeakSet()
function receive(mat,lighting){
 if(done.has(mat))return
 done.add(mat)
 const prior=mat.onBeforeCompile.bind(mat),key=mat.customProgramCacheKey.bind(mat)
 mat.customProgramCacheKey=()=>key()+'-winter-light'
 mat.onBeforeCompile=(s,r)=>{
  prior(s,r);Object.assign(s.uniforms,lighting)
  s.vertexShader='attribute vec3 skyLight,sunLight;varying vec3 vSkyLight,vSunLight;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vSkyLight=skyLight*skyLight*${range[0].toFixed(1)};vSunLight=sunLight*sunLight*${range[1].toFixed(1)};`)
  s.fragmentShader='uniform vec3 sunBounce;uniform float skyBounce;varying vec3 vSkyLight,vSunLight;\n'+s.fragmentShader.replace('#include <lights_fragment_maps>',`
   vec3 bakedLight=max(vSkyLight,vec3(0.))*skyBounce+max(vSunLight,vec3(0.))*sunBounce;
   irradiance=bakedLight;
   #include <lights_fragment_maps>
   iblIrradiance=vec3(0.);
   // Corners that receive little light should not mirror the bright windows.
   float open=clamp(dot(bakedLight,vec3(.2126,.7152,.0722))*.85,0.,1.);
   radiance*=mix(.12,1.,open);
   #ifdef WINTER_FLOOR
    radiance=floorReflection(material.roughness,open);
   #endif`)
 }
 mat.needsUpdate=true
}

// Planar reflection, rendered at half size and blurred with distance. Handles
// photo mode's jittered projection because it follows whichever camera draws.
export function polishedFloor(mesh){
 const mat=mesh.material,target=new T.WebGLRenderTarget(512,288,{type:T.HalfFloatType,samples:2,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
 const uniforms={mirror:{value:target.texture},mirrorMatrix:{value:new T.Matrix4()},mirrorOn:{value:0},mirrorSize:{value:new T.Vector2(1,1)}}
 const cam=new T.PerspectiveCamera(),size=new T.Vector2(),flip=new T.Matrix4().makeScale(1,-1,1)
 const plane=new T.Plane(),clip=new T.Vector4(),q=new T.Vector4()
 const state={enabled:true}
 let nested=false
 mat.defines={...mat.defines,WINTER_FLOOR:1}
 const prior=mat.onBeforeCompile.bind(mat),key=mat.customProgramCacheKey.bind(mat)
 mat.customProgramCacheKey=()=>key()+'-floor'
 mat.onBeforeCompile=(s,r)=>{
  prior(s,r);Object.assign(s.uniforms,uniforms)
  s.vertexShader='varying vec4 vMirror;varying vec3 vFloorAt;uniform mat4 mirrorMatrix;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n vec4 floorAt=modelMatrix*vec4(transformed,1.);vFloorAt=floorAt.xyz;vMirror=mirrorMatrix*floorAt;')
  s.fragmentShader=s.fragmentShader.replace('void main() {',`varying vec4 vMirror;varying vec3 vFloorAt;uniform sampler2D mirror;uniform float mirrorOn;uniform vec2 mirrorSize;
   vec3 floorReflection(float rough,float open){
    if(mirrorOn<.5)return vec3(.55)*open;
    vec2 uv=vMirror.xy/vMirror.w;
    float lod=clamp(1.2+rough*3.6,0.,5.),spread=exp2(lod)*.62;
    vec3 sum=vec3(0.);
    // A few offset taps hide the square footprint of hardware mip levels.
    for(int i=0;i<8;i++){
     float a=float(i)*2.39996,k=sqrt((float(i)+.5)/8.);
     vec2 o=vec2(cos(a),sin(a)*1.9)*k*spread/mirrorSize;
     sum+=min(textureLod(mirror,uv+o,max(0.,lod-1.)).rgb,vec3(4.));
    }
    return sum*.125;
   }
   void main() {`)
 }
 mesh.onBeforeRender=(renderer,scene,camera)=>{
  if(nested)return
  const at=camera.matrixWorld.elements
  if(!state.enabled||!camera.isPerspectiveCamera||at[13]<.02){uniforms.mirrorOn.value=0;return}
  const main=renderer.getRenderTarget()
  if(main)size.set(main.width,main.height);else renderer.getDrawingBufferSize(size)
  const w=Math.max(64,Math.min(1920,size.x>>1)),h=Math.max(64,Math.round(w*size.y/size.x))
  if(target.width!==w||target.height!==h)target.setSize(w,h)
  uniforms.mirrorSize.value.set(w,h)
  // Mirror the view about y=0, then flip clip-space Y to restore winding.
  cam.matrixAutoUpdate=false;cam.matrixWorldAutoUpdate=false
  cam.matrixWorld.copy(camera.matrixWorld).premultiply(flip).multiply(flip)
  cam.matrixWorldInverse.copy(cam.matrixWorld).invert()
  cam.near=camera.near;cam.far=camera.far
  const m=cam.projectionMatrix.copy(camera.projectionMatrix);m.elements[9]*=-1
  uniforms.mirrorMatrix.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(m).multiply(cam.matrixWorldInverse)
  plane.normal.set(0,1,0);plane.constant=.001;plane.applyMatrix4(cam.matrixWorldInverse)
  clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant)
  const e=m.elements
  q.set((Math.sign(clip.x)+e[8])/e[0],(Math.sign(clip.y)+e[9])/e[5],-1,(1+e[10])/e[14]);clip.multiplyScalar(2/clip.dot(q))
  e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w
  cam.projectionMatrixInverse.copy(m).invert()
  const auto=renderer.shadowMap.autoUpdate,xr=renderer.xr.enabled
  nested=true;mesh.visible=false;renderer.shadowMap.autoUpdate=false;renderer.xr.enabled=false
  try{renderer.setRenderTarget(target);renderer.state.buffers.depth.setMask(true);renderer.clear();renderer.render(scene,cam)}
  finally{mesh.visible=true;nested=false;renderer.shadowMap.autoUpdate=auto;renderer.xr.enabled=xr;renderer.setRenderTarget(main)}
  uniforms.mirrorOn.value=1
 }
 return state
}

// Input for tools/winter-bake.mjs. Only reachable from ?test.
export function dumpRoom(meshes,sun,sunColor){
 const parts=[],info=[]
 for(const {geometry:g,material:m} of meshes){
  const u=m.userData
  if(!u.baked&&!u.lamp&&!u.blocker)continue
  const a=g.attributes,c=m.map&&!u.average?average(m.map):u.average??[1,1,1]
  info.push({count:a.position.count,index:g.index.count,tint:[c[0]*m.color.r,c[1]*m.color.g,c[2]*m.color.b],glow:!!u.lamp,receive:!!u.baked,occlude:!u.open})
  parts.push(new Float32Array(a.position.array),new Float32Array(a.normal.array),new Float32Array(a.color.array),new Uint32Array(g.index.array))
 }
 const text=new TextEncoder().encode(JSON.stringify({meshes:info,sun:sun.toArray(),sunColor}))
 return new Blob([new Uint32Array([text.length]),text,...parts])
}
function average(map){
 const c=document.createElement('canvas');c.width=c.height=16
 const x=c.getContext('2d');x.drawImage(map.image,0,0,16,16)
 const d=x.getImageData(0,0,16,16).data,s=[0,0,0],col=new T.Color()
 for(let i=0;i<1024;i+=4){col.setRGB(d[i]/255,d[i+1]/255,d[i+2]/255,T.SRGBColorSpace);s[0]+=col.r/256;s[1]+=col.g/256;s[2]+=col.b/256}
 return s
}

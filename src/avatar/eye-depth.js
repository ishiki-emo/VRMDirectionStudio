import * as T from 'three'

// Turning an iris about the eye pivot can lift it a few millimetres through a
// half-closed lid. Compare its depth as if the whole eyeball sat deeper in the
// head, without moving a pixel, so lids and lashes always cover it.
const depth=.009
export function eyeDepth(){
 const u={eyeSink:{value:0},eyeFace:{value:new T.Vector3(0,0,1)}}
 const initial=new T.Quaternion(),rot=new T.Quaternion(),size=new T.Vector3()
 let head
 function attach(m){
  // The white sits a little deeper still, so a turned iris isn't cut by it.
  const back=/white|白目/i.test(m.name)?'1.4':'1.'
  const prior=m.onBeforeCompile,key=m.customProgramCacheKey
  m.customProgramCacheKey=function(){return key.call(this)+'-eye-depth-'+back}
  m.onBeforeCompile=function(s,renderer){
   prior.call(this,s,renderer)
   Object.assign(s.uniforms,u)
   // Fade out in profile, where "deeper" would run into the bridge of the nose.
   s.vertexShader='uniform float eyeSink;uniform vec3 eyeFace;\n'+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
    vec3 toLens=projectionMatrix[2][3]<-.5?normalize(-mvPosition.xyz):vec3(0.,0.,1.);
    float sink=eyeSink*${back}*smoothstep(.2,.6,dot(toLens,(viewMatrix*vec4(eyeFace,0.)).xyz));
    vec4 sunk=projectionMatrix*vec4(mvPosition.xy,mvPosition.z-sink,1.);
    gl_Position.z=sunk.z/sunk.w*gl_Position.w;`)
  }
  m.needsUpdate=true
 }
 return {
  attach,
  load(v){
   head=v?.humanoid.getRawBoneNode('head')
   if(!head)return
   head.getWorldQuaternion(initial).invert().multiply(v.scene.parent.getWorldQuaternion(rot))
  },
  // Iris and highlight move together and keep their own order.
  register(item){
   const m=item.original
   if(m.isOutline||!/iris|pupil|eye_?(?:white|highlight)|瞳|虹彩|黒目|白目|ハイライト/i.test(m.name))return
   item.eye=true;attach(m)
  },
  update(){
   if(!head)return
   head.getWorldQuaternion(rot).multiply(initial)
   u.eyeFace.value.set(0,0,1).applyQuaternion(rot)
   u.eyeSink.value=depth*head.getWorldScale(size).x
  }
 }
}

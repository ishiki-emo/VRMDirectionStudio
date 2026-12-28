// Which part of the avatar a surface belongs to. The material name decides
// unless the user picked one, so exporters with opaque names still work.
export const partNames={hair:'髪',face:'顔',body:'体・肌',cloth:'衣装ほか',detail:'小物'}
export const pickedPart=m=>m.userData.part||''
export function namedPart(m){
 const n=m.name
 if(m.isOutline||m.transparent||m.transmission>0||/eye|brow|lash|mouth|teeth|tongue|glass|lens|瞳|眉|まつ|口内|レンズ/i.test(n))return
 if(/hair|髪/i.test(n))return 'hair'
 if(/skin|face|body|肌|顔/i.test(n))return /face|顔/i.test(n)?'face':'body'
 if(m.userData.frame||/frame|accessor|眼鏡/i.test(n))return 'detail'
 return 'cloth'
}
export function partOf(m){
 if(m.isOutline||m.transparent||m.transmission>0)return
 return pickedPart(m)||namedPart(m)
}
export const isHair=m=>!m.isOutline&&(pickedPart(m)?pickedPart(m)==='hair':/hair|髪/i.test(m.name))
// Every change gets its own program key. A cached program would otherwise
// keep the uniforms that belonged to the previous part.
let revision=0
const tagged=new WeakMap()
export function tagPart(m,part){
 m.userData.part=part
 if(!tagged.has(m)){
  const key=m.customProgramCacheKey
  m.customProgramCacheKey=function(){return key.call(this)+':part'+tagged.get(m)}
 }
 tagged.set(m,++revision);m.needsUpdate=true
}

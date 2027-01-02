import {NormalBlending,CustomBlending,OneFactor,ZeroFactor,SrcAlphaFactor,OneMinusSrcAlphaFactor,AddEquation} from 'three'

export const aerialControls={
 backgroundSat:['背景彩度 (%)',0,150,100],distanceFade:['遠景の減彩 (%)',0,100,0],
 fadeStart:['開始距離 (m)',0,50,3,.5],fadeRange:['変化する幅 (m)',1,200,35]
}
export const aerialLooks={
 'OFF':[100,0,3,35],'海岸':[89,38,5,48],'室内':[87,44,2,10],'人物強調':[66,72,2,22]
}

// The opaque HDR scene normally has alpha 1. Store the fraction of background
// still visible after drawing the VRM in that spare channel, including MSAA.
// RGB uses the same blend factors as Three's NormalBlending.
export function actorMask(){
 const saved=new Map()
 const fields=['blending','blendSrc','blendDst','blendEquation','blendSrcAlpha','blendDstAlpha','blendEquationAlpha']
 function mark(m){
  if(!m?.visible||m.blending!==NormalBlending)return
  saved.set(m,fields.map(k=>m[k]))
  m.blending=CustomBlending
  m.blendEquation=m.blendEquationAlpha=AddEquation
  m.blendSrc=m.transparent&&!m.premultipliedAlpha?SrcAlphaFactor:OneFactor
  m.blendDst=m.blendDstAlpha=m.transparent?OneMinusSrcAlphaFactor:ZeroFactor
  m.blendSrcAlpha=ZeroFactor
 }
 function visit(o){
  if(Array.isArray(o.material))o.material.forEach(mark)
  else mark(o.material)
 }
 return function render(renderer,scene,cam,root){
  if(!root)return renderer.render(scene,cam)
  try{
   root.traverseVisible(visit)
   renderer.render(scene,cam)
  }finally{
   for(const [m,values] of saved)for(let i=0;i<fields.length;i++)m[fields[i]]=values[i]
   saved.clear()
  }
 }
}

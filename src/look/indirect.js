import {Color,CubeCamera,HalfFloatType,LinearMipmapLinearFilter,UnsignedByteType,Vector3,Vector4,WebGLCubeRenderTarget} from 'three'

// The first three defaults reproduce the original 14-sample pass.
export const giControls={
 giBounce:['画面内の反射光',0,220,100],giOcclusion:['接触影',0,160,100],giRadius:['反射の範囲',25,200,100],
 giPaint:['人物の反射光',0,100,0],giTint:['影の彩度',0,180,100],
 giCool:['光源の補色',0,100,30],giProtect:['肌色の保護',0,100,70],
 giWorld:['周囲360°の色',0,100,0],giHQ:['高品質GI書き出し',0,1,0]
}
export const giLooks={
 'OFF':[0,0,100,0,100,30,70,0],
 '従来':[100,100,100,0,100,30,70,0],
 '朝アニメ':[115,64,115,56,125,45,76,65],
 '環境色':[128,82,135,72,142,10,52,100]
}
export const giActor={
 giStyle:{value:new Vector4()},giKey:{value:new Color()},giCube:{value:null},giAmount:{value:0}
}
export const giGLSL=`
uniform vec4 giStyle;
uniform vec3 giKey;
uniform float giAmount;
uniform samplerCube giCube;
vec3 indirectPaint(vec3 lit,vec3 tex,vec3 normalV,vec3 lightV){
 if(giStyle.x<=0.||gl_FragCoord.x<actorSplit)return lit;
 #ifdef CEL_EYES
  return lit;
 #endif
 const vec3 Y=vec3(.2126,.7152,.0722);
 vec3 n=normalV*mat3(viewMatrix);
 float down=clamp(.5-.5*n.y,0.,1.);
 vec3 light=mix(vec3(.48,.69,1.),vec3(1.,.68,.54),down);
 if(giAmount>0.){
  // Broad directional lobes from the low-resolution cube, in world space.
  vec3 env=textureLod(giCube,n,3.).rgb*.4;
  env+=textureLod(giCube,n+vec3(.6,.4,.0),4.).rgb*.15;
  env+=textureLod(giCube,n-vec3(.6,.4,.0),4.).rgb*.15;
  env+=textureLod(giCube,n+vec3(.0,-.4,.6),4.).rgb*.15;
  env+=textureLod(giCube,n-vec3(.0,-.4,.6),4.).rgb*.15;
  env=clamp(env/(.16+dot(env,Y)),0.,1.9);
  light=mix(light,env,giAmount);
 }
 vec3 complement=vec3(1.)+dot(giKey,Y)-giKey;
 light=mix(light,complement*max(.32,dot(light,Y)),giStyle.z);
 float skin=smoothstep(.012,.15,tex.r-tex.b)*smoothstep(.09,.42,dot(tex,Y));
 #ifdef CEL_FACE
  skin=max(skin,.85);
 #elif defined(CEL_HAIR)
  skin=0.;
 #endif
 float protect=giStyle.w*skin;
 vec3 tint=mix(vec3(dot(light,Y)),light,giStyle.y*(1.-protect));
 float shade=1.-smoothstep(-.42,.6,dot(normalV,lightV));
 float weight=(.18+.82*shade)*(.48+.75*down)*(1.-.58*protect);
 weight*=1.-smoothstep(.64,1.7,dot(lit,Y));
 return lit+max(tint,vec3(0.))*tex*weight*giStyle.x*.95;
}
`

export function indirectLighting(renderer,scene,key,hdr){
 const pos=new Vector3(),prior=new Vector3(),sun=new Vector3()
 let cube,probe,envId,modelId,strength,dirty=true,actor,world=0
 function set(g={},bypass=false){
  giActor.giStyle.value.set(bypass?0:g.giPaint??0,g.giTint??100,g.giCool??30,g.giProtect??70).multiplyScalar(.01)
  world=(g.giWorld??0)*.01
 }
 function refresh(visitor=actor){
  actor=visitor
  giActor.giKey.value.copy(key.color)
  giActor.giAmount.value=0
  if(!visitor?.model||!giActor.giStyle.value.x||!world)return
  const root=visitor.root
  root.getWorldPosition(pos)
  pos.y+=1.32*visitor.actorScale
  if(dirty||modelId!==visitor.model.scene.id||envId!==scene.environment?.id||prior.distanceToSquared(pos)>.0025||
    !sun.equals(key.position)||strength!==key.intensity){
   if(!cube){
    cube=new WebGLCubeRenderTarget(32,{type:hdr?HalfFloatType:UnsignedByteType,generateMipmaps:true,minFilter:LinearMipmapLinearFilter})
    probe=new CubeCamera(.09,4400,cube)
   }
   const visible=root.visible,auto=renderer.shadowMap.autoUpdate,needs=renderer.shadowMap.needsUpdate
   const target=renderer.getRenderTarget(),xr=renderer.xr.enabled
   try{
    root.visible=false
    renderer.shadowMap.autoUpdate=false
    renderer.shadowMap.needsUpdate=true
    probe.position.copy(pos)
    probe.update(renderer,scene)
   }finally{
    root.visible=visible
    renderer.shadowMap.autoUpdate=auto
    renderer.shadowMap.needsUpdate=needs||!auto
    renderer.xr.enabled=xr
    renderer.setRenderTarget(target)
   }
   envId=scene.environment?.id;modelId=visitor.model.scene.id;prior.copy(pos);sun.copy(key.position);strength=key.intensity;dirty=false
   giActor.giCube.value=cube.texture
  }
  giActor.giAmount.value=world
 }
 return {set,refresh,invalidate(){dirty=true},get world(){return world}}
}

import * as T from 'three'

// A late transparent pass on the actual lenses also covers transparent irises
// when the original glass is in Three's earlier transmission pass.
export function lensFlash(){
 const parts=[]
 let blink=0,star
 const u={phase:{value:0},hold:{value:0},strength:{value:1},tint:{value:new T.Color()}}
 const paint=new T.ShaderMaterial({
  uniforms:u,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  vertexShader:`
   #include <common>
   #include <morphtarget_pars_vertex>
   #include <skinning_pars_vertex>
   attribute vec3 lensPoint;
   varying vec3 coord;
   void main(){
    #include <skinbase_vertex>
    #include <begin_vertex>
    #include <morphtarget_vertex>
    #include <skinning_vertex>
    #include <project_vertex>
    coord=lensPoint;
   }`,
  fragmentShader:`
   uniform float phase,hold,strength;
   uniform vec3 tint;
   varying vec3 coord;
   void main(){
    vec2 p=coord.xy;
    float x=p.x-.48*p.y+.16*coord.z;
    float rise=(1.-hold)*.40;
    float sweep=clamp(phase/rise,0.,1.);
    float tail=clamp((phase-rise-hold)/(1.-hold-rise),0.,1.);
    float a=x-mix(-1.85,1.85,sweep);
    float b=x-mix(-1.85,1.85,tail);
    float cover=(1.-smoothstep(-.19,.19,a))*smoothstep(-.32,.15,b);
    float streak=exp(-abs(a)*7.)+exp(-abs(b)*9.);
    float shine=exp(-abs(x-mix(-2.,2.,phase))*5.);
    float bevel=smoothstep(.55,1.12,length(p));
    vec3 col=tint*(1.45+.24*p.y-.55*bevel)+vec3(.65+2.*streak+.95*shine);
    float opacity=clamp(cover+streak*.8,0.,1.)*strength;
    if(opacity<.001)discard;
    gl_FragColor=vec4(col,opacity);
    #include <colorspace_fragment>
   }`
 })
 // Use two skinned rim vertices to place and size a camera-facing glint.
 function glint(obj,attr){
  let high=-Infinity,low=Infinity,outer,inner
  for(let i=0;i<attr.count;i++){
   if(attr.getZ(i)<=0)continue
   const score=attr.getX(i)+.8*attr.getY(i)
   if(score>high){high=score;outer=i}
   if(score<low){low=score;inner=i}
  }
  if(high<=low)return
  const centre=new T.Vector3(),other=new T.Vector3()
  const radius={value:0}
  const material=new T.ShaderMaterial({
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   uniforms:{...u,centre:{value:centre},radius},
   vertexShader:`
    uniform vec3 centre;
    uniform float radius;
    varying vec2 point;
    void main(){
     point=position.xy*2.;
     vec4 pos=modelViewMatrix*vec4(centre,1.);
     pos.xy+=point*radius*length(modelViewMatrix[0].xyz);
     pos.z+=radius*.28*length(modelViewMatrix[0].xyz);
     gl_Position=projectionMatrix*pos;
    }`,
   fragmentShader:`
    uniform vec3 tint;
    uniform float strength;
    varying vec2 point;
    void main(){
     vec2 p=abs(mat2(.98,-.2,.2,.98)*point);
     float crossBeam=1.-smoothstep(.0,.024,p.x*p.y);
     float shine=crossBeam*pow(max(0.,1.-length(p)),1.35);
     gl_FragColor=vec4(tint+vec3(.55),strength*(2.8*shine+exp(-12.*dot(p,p))));
    }`
  })
  star=new T.Mesh(new T.PlaneGeometry(),material)
  star.userData.lensFX=true;star.visible=false;star.renderOrder=10001
  star.frustumCulled=false;star.raycast=()=>{}
  star.onBeforeRender=()=>{
   obj.getVertexPosition(outer,centre)
   obj.getVertexPosition(inner,other)
   const t=Math.max(0,1-Math.abs(u.phase.value-.30)/.24)
   radius.value=centre.distanceTo(other)*.56*t*(2-t)
  }
  obj.add(star)
 }
 function register(item){
  if(!item.lens)return
  for(const {obj,index} of item.slots){
   if(!obj.geometry.getAttribute('lensPoint'))continue
   const mat=index===null?paint:obj.material.map((_,i)=>i===index?paint:null)
   const mesh=obj.isSkinnedMesh?new T.SkinnedMesh(obj.geometry,mat):new T.Mesh(obj.geometry,mat)
   if(obj.isSkinnedMesh){mesh.bindMode=obj.bindMode;mesh.bind(obj.skeleton,obj.bindMatrix)}
   mesh.morphTargetInfluences=obj.morphTargetInfluences
   mesh.renderOrder=10000;mesh.frustumCulled=false;mesh.raycast=()=>{}
   mesh.visible=false;mesh.userData.lensFX=true
   obj.add(mesh);parts.push(mesh)
   if(!star)glint(obj,obj.geometry.getAttribute('lensPoint'))
  }
 }
 function show(clips,frame,fps){
  blink=0
  if(!parts.length)return
  let clip
  // Snap to the nearest frame so a clip added at 30 fps starts on the
  // selected frame even when its millisecond timestamp rounded upwards.
  const ms=clips?Math.round(frame*1000/fps):0
  for(const c of clips??[])if(c.type==='lensFlash'&&ms>=c.startMs&&ms<c.endMs&&(!clip||c.lane>clip.lane))clip=c
  for(const m of parts)m.visible=!!clip
  if(star)star.visible=false
  if(!clip)return
  const span=clip.endMs-clip.startMs
  u.phase.value=Math.min((ms-clip.startMs+Math.min(500/fps,span*.4))/span,1.)
  u.hold.value=(clip.hold??42)*.01
  u.strength.value=clip.opacity*.01
  u.tint.value.set(clip.color)
  const t=u.phase.value,ramp=1-u.hold.value
  if(star)star.visible=t>.06&&t<.54
  if(clip.closeEyes!==false)blink=T.MathUtils.smoothstep(t,.04*ramp,.37*ramp)*
    (1-T.MathUtils.smoothstep(t,1-.57*ramp,1-.12*ramp))*u.strength.value
 }
 return {register,show,get available(){return parts.length>0},get blink(){return blink},clear(){
  blink=0
  if(star){star.removeFromParent();star.geometry.dispose();star.material.dispose();star=null}
  for(const m of parts)m.removeFromParent()
  parts.length=0
 }}
}

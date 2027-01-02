import * as T from 'three'
import {lobbyTime} from '../stage/lobby-time.js'
import {actorGrade} from './rim.js'
import {orientAir} from './atmosphere.js'
import {actorMask} from './aerial.js'
import {indirectLighting,giActor} from './indirect.js'
import {colorPipeline,gradeShader} from './grading.js'
export function optics(renderer,scene,cam,sun,key){
const hdr=renderer.extensions.has('EXT_color_buffer_float')
const target=new T.WebGLRenderTarget(1,1,{type:hdr?T.HalfFloatType:T.UnsignedByteType,depthTexture:new T.DepthTexture(1,1),generateMipmaps:true,minFilter:T.LinearMipMapLinearFilter})
const lens={enabled:false,focus:3.3,blur:.36,ev:0,lock:false,fixed:false,fStop:0,optical:0,manualFocus:false,trackFocus:null}
const u={head:{value:new T.Vector3(0,0,1e5)},seed:{value:0},grain:{value:0},high:{value:false},focal:{value:3.3},aperture:{value:0},solar:{value:new T.Vector3()},tDiffuse:{value:target.texture},depth:{value:target.depthTexture},clock:{value:0},exposure:{value:1},invP:{value:cam.projectionMatrixInverse},lite:{value:false},px:{value:new T.Vector2()}}
const colors=colorPipeline()
const gi=indirectLighting(renderer,scene,key,hdr),lastStyle=new T.Vector4()
let lastWorld=0
u.giScreen={value:new T.Vector3(1,1,1)}
u.giQuality={value:false}
// Pale rooms with baked contact shading need less of the dithered screen pass.
u.giStage={value:new T.Vector3(1,1,1)}
const renderMasked=actorMask()
let avatarRoot,masked=false
function renderWorld(camera){
 masked=u.depthColor.value
 lastStyle.copy(giActor.giStyle.value);lastWorld=gi.world
 renderMasked(renderer,scene,camera,masked?avatarRoot:null)
}
Object.assign(u,colors.uniforms)
u.coc={value:0}
u.sweepBlur={value:new T.Vector2()}
const post=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,2)
post.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:u,
vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
fragmentShader:gradeShader+`
#include <tonemapping_pars_fragment>
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform float exposure;
uniform int toneProfile;
vec3 studioTone(vec3 c,int profile){
 // Scene metering and camera EV are applied once before this stage.
 // Three's ACES function includes the historical 1/0.6 scale.
 if(profile==0)return ACESFilmicToneMapping(c);
 c=max(c,vec3(0.));
 if(profile==1)return NeutralToneMapping(c);
 if(profile==2)return AgXToneMapping(c);
 if(profile==3)return ReinhardToneMapping(c);
 if(profile==4)return CineonToneMapping(c);
 return LinearToneMapping(c);
}
uniform sampler2D depth;
uniform vec2 px;
uniform vec2 sweepBlur;
uniform vec3 mist;
uniform vec4 aerial;
uniform bool depthColor;
uniform vec3 giScreen;
uniform bool giQuality;
uniform vec3 giStage;
// Gather a soft lobe in linear light. Size follows the short side of the
// frame so previews, portrait output and 4K use the same apparent radius.
vec3 mistLobe(vec2 uv,float radius){
 float lod=max(0.,log2(radius));
 vec2 stepUV=px*radius*.71;
 vec3 sum=vec3(0.);
 for(int i=0;i<4;i++){
  vec2 offset=vec2(i<2?-1.:1.,i%2==0?-1.:1.)*stepUV;
  vec3 c=clamp(textureLod(tDiffuse,uv+offset,lod).rgb,vec3(0.),vec3(3.));
  float y=dot(c,vec3(.2126,.7152,.0722));
  sum+=c*smoothstep(.65*mist.z*mist.z,.65*mist.z*mist.z+.23,y);
 }
 return sum*.25;
}
uniform float coc;
uniform vec3 head;uniform bool high;uniform float seed,grain,clock, focal, aperture;
uniform mat4 invP;
uniform bool lite;uniform vec3 solar;
vec3 positionAt(vec2 p){
 vec4 a=invP*vec4(p*2.-1.,texture2D(depth,p).r*2.-1.,1.);
 return a.xyz/a.w;
}
float noise(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){
 vec2 q=vUv-.5,uv=q*(1.0+.057*dot(q,q))*.974+.5;
 vec4 scenePixel=textureLod(tDiffuse,uv,0.);
 vec3 col=scenePixel.rgb;
 vec3 p=positionAt(uv);
 if((!lite||giQuality)&&p.z> -50.&&(giScreen.x>0.||giScreen.y>0.||(!high&&vUv.x<divider))){
 bool compareGI=!high&&vUv.x<divider;
 vec3 settings=(compareGI?vec3(1.):giScreen)*giStage;
 bool fine=giQuality&&!compareGI;
 vec3 dx=positionAt(uv+vec2(px.x,0.))-p,dy=positionAt(uv+vec2(0.,px.y))-p;
 if(fine){
  vec3 left=p-positionAt(uv-vec2(px.x,0.)),below=p-positionAt(uv-vec2(0.,px.y));
  if(abs(left.z)<abs(dx.z))dx=left;
  if(abs(below.z)<abs(dy.z))dy=below;
 }
 vec3 n=cross(dx,dy);n*=inversesqrt(dot(n,n)+1.e-16);
 float angle=6.28*noise(gl_FragCoord.xy+seed*vec2(2.36,3.732));
 vec3 bounce=vec3(0.);
 float occ=0.;
 int count=fine?42:14;
 for(int i=0;i<count;i++){
 float t=(float(i)+.5)/float(count);
 vec2 off=vec2(cos(angle),sin(angle))*vec2(px.x/px.y,1.)*(.002+t*t*min(.29,1.75/-p.z))*settings.z;
 vec2 s=uv+off;
 angle+=2.39996;
 if(fine&&(any(lessThan(s,vec2(0.)))||any(greaterThan(s,vec2(1.)))))continue;
 vec3 d=positionAt(s)-p;
 float w=max(0.,dot(n,d)*inversesqrt(dot(d,d)+.0001)-.09)/(1.+dot(d,d)*.5);
 occ+=w;
 bounce+=w*min(textureLod(tDiffuse,s,1.).rgb,vec3(3.));
 }
 float indirect=mix(.12,1.,smoothstep(.18,.32,distance(p,head)))*14./float(count);
 col=col*max(.37,1.-settings.y*occ*.155*indirect)+sqrt(max(vec3(.001),col))*bounce*.094*indirect*settings.x;
 }
 // Approximate a circle of confusion from the difference of inverse distances.
 if(aperture>.01||coc>0.){
   float z=max(.11,-p.z);
   float gap=max(0.,abs(focal/z-1.)-.033);
   float rad=min(.045,aperture*min(1.,gap)*.021+coc*abs(focal/z-1.))/px.y;
   if(rad>.52){
    vec3 sum=col;float weights=1.;
    vec2 dir=vec2(cos(seed*2.4+.17),sin(seed*2.4+.17));
    float lod=max(0.,log2(rad*(high?.23:.42)));
    for(int j=0;j<18;j++){
     dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
     vec2 sampleUV=uv+dir*sqrt((float(j)+.5)/18.)*rad*px;
     float sd=-positionAt(sampleUV).z;
     float w=smoothstep(min(z,focal)*.82,min(z,focal)*.99,sd);
     if(z<focal)w=1.;
     sum+=min(vec3(10.),textureLod(tDiffuse,sampleUV,lod).rgb)*w;
     weights+=w;
    }
    col=mix(col,sum/weights,smoothstep(.52,1.85,rad));
   }
 }
 if(!lite&&solar.z>0.){
 vec2 delta=solar.xy-uv;
 float dist=length(delta*vec2(px.y/px.x,1.));
 float beam=0.;
 for(int i=0;i<16;i++){
 float a=(float(i)+noise(gl_FragCoord.xy+seed*vec2(2.36,3.732)))*.0625;
 vec2 s=uv+delta*a;
 beam+=step(.999994,texture2D(depth,s).r)*(1.-a*.45);
 }
 col+=vec3(1.,.52,.185)*beam*.012*exp(-dist*5.);
 }
 vec3 glow=vec3(0.);
 for(int i=2;i<=6;i++)glow+=max(vec3(0.),min(vec3(6.),textureLod(tDiffuse,uv,float(i)+max(0.,log2(1./(px.y*1080.)))).rgb)-.57);
 col+=glow*.047;
 if(dot(sweepBlur,sweepBlur)>1.e-9){
  vec2 span=sweepBlur*px/max(px.x,px.y);
  float lod=max(0.,log2(length(span/px)/10.));
  vec3 streak=vec3(0.);
  for(int j=0;j<12;j++){
   float x=(float(j)+.5)/6.-1.;
   streak+=textureLod(tDiffuse,uv+x*span,lod).rgb*(1.-abs(x));
  }
  col=mix(col,streak/6.,.86*smoothstep(0.,.025,length(sweepBlur)));
 }
 bool adjust=grading&&(high||vUv.x>=divider);
 if(adjust&&mist.x>0.){
  float r=max(1.,(.003+.034*mist.y*mist.y)/max(px.x,px.y));
  vec3 scatter=.6*mistLobe(uv,r)+.4*mistLobe(uv,2.6*r);
  col+=mist.x*(.39*max(scatter-col,vec3(0.))+.105*scatter);
 }
 col*=exposure*(1.-.51*dot(q,q));
 if(adjust)col*=gradeEV;
 col=studioTone(col,(high||vUv.x>=divider)?toneProfile:0);
 if(depthColor&&(high||vUv.x>=divider)){
  float travel=smoothstep(aerial.z,aerial.z+aerial.w,length(p));
  float sat=aerial.x*(1.-aerial.y*travel);
  float background=clamp(scenePixel.a,0.,1.);
  vec3 gray=vec3(dot(col,vec3(.2126,.7152,.0722)));
  col=clamp(mix(gray,col,mix(1.,sat,background)),0.,1.);
 }
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 if(adjust&&!high)gl_FragColor.rgb=graded(gl_FragColor.rgb);
 if(!high&&vUv.x>=divider)gl_FragColor.rgb=airScreen(gl_FragColor.rgb,vUv);
 gl_FragColor.rgb+=(noise(gl_FragCoord.xy+fract(clock)*219.)-.5)*.022*grain;
}` })))
// Meter a low-resolution mip with a single pixel readback.
const meter=new T.WebGLRenderTarget(1,1),probe=new T.Scene(),data=new Uint8Array(4)
probe.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:u,vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`uniform sampler2D tDiffuse; void main(){vec3 c=textureLod(tDiffuse,vec2(.5),8.).rgb;gl_FragColor=vec4(vec3(dot(c,vec3(.21,.72,.07))),1.);}`})))
const point={value:new T.Vector2()}
const focusProbe=new T.Scene()
focusProbe.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:{...u,point},
 vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`uniform sampler2D depth;uniform mat4 invP;uniform vec2 point;
 void main(){
 vec2 q=point-.5;vec2 uv=q*(1.+.057*dot(q,q))*.974+.5;
 vec4 v=invP*vec4(uv*2.-1.,texture2D(depth,uv).r*2.-1.,1.);
 float a=clamp((log2(max(.1,-v.z/v.w))+4.)/14.,0.,1.)*65535.;
 gl_FragColor=vec4(floor(a/256.)/255.,mod(floor(a),256.)/255.,0.,1.);
 }`})))
let aim=1,last=-1,adapt=1
const sheet=post.children[0].material
// Accumulate tone-mapped linear RGB before sRGB conversion. One projection per subpixel.
const stack=new T.ShaderMaterial({vertexShader:sheet.vertexShader,fragmentShader:sheet.fragmentShader})
stack.uniforms=u
stack.transparent=true;stack.depthTest=false;stack.depthWrite=false
stack.blending=T.AdditiveBlending
const resolve=new T.Scene(),resolveMat=new T.ShaderMaterial({
 uniforms:{...colors.uniforms,source:{value:null},divide:{value:1}},
 vertexShader:'varying vec2 tex;void main(){tex=vec2(uv.x,1.-uv.y);gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:gradeShader+`varying vec2 tex;uniform sampler2D source;uniform float divide;
 void main(){
  gl_FragColor=sRGBTransferOETF(vec4(texture2D(source,tex).rgb*divide,1.));
  if(grading)gl_FragColor.rgb=graded(gl_FragColor.rgb);
  gl_FragColor.rgb=airScreen(gl_FragColor.rgb,tex);
 }`
})
resolve.add(new T.Mesh(post.children[0].geometry,resolveMat))
const tick=()=>new Promise(r=>requestAnimationFrame(r))
async function photo(w,h,N,progress){
 if(!hdr)throw Error('HDRに対応するPCブラウザが必要です')
 if(Math.max(w,h)>renderer.capabilities.maxTextureSize)throw Error('GPUの最大解像度を超えています')
 const buffer=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false})
 const result=new T.WebGLRenderTarget(w,h,{depthBuffer:false})
 const old={w:target.width,h:target.height,ms:target.samples,lite:u.lite.value,grain:u.grain.value,proj:cam.projectionMatrix.clone(),solar:u.solar.value.clone(),auto:renderer.autoClear,shadow:renderer.shadowMap.autoUpdate}
 const gl=renderer.getContext()
 function check(){
  if(gl.isContextLost()||gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('GPUのメモリが不足しています。解像度を下げてください')
 }
 try{
  target.dispose();target.samples=0;target.setSize(w,h)
  u.giQuality.value=qualityGI
  u.px.value.set(1/w,1/h);u.lite.value=false;u.high.value=true;u.grain.value=0
  renderer.setRenderTarget(buffer);check();renderer.clear()
  renderer.shadowMap.autoUpdate=false
  renderer.shadowMap.needsUpdate=true
  const side=Math.sqrt(N)
  for(let i=0;i<N;i++){
   progress(i,N);await tick()
   const x=((i%side)+.5)/side-.5,y=(Math.floor(i/side)+.5)/side-.5
   cam.projectionMatrix.copy(old.proj)
   cam.projectionMatrix.elements[8]+=2*x/w;cam.projectionMatrix.elements[9]+=2*y/h
   cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
   u.seed.value=i
   renderer.setRenderTarget(target);check();renderWorld(cam)
   post.children[0].material=stack
   renderer.setRenderTarget(buffer);renderer.autoClear=false;renderer.render(post,ortho)
   renderer.autoClear=true
   // Yield after a completed sample so the queue stays bounded and Cancel works.
   const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
   gl.flush()
   if(!fence)throw Error('GPU との同期に失敗しました')
   try{
    while(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED){
     await tick();progress(i,N)
     if(gl.isContextLost())throw Error('GPU との接続が切れました')
    }
   }finally{gl.deleteSync(fence)}
  }
  progress(N,N);await tick()
  target.dispose()
  resolveMat.uniforms.source.value=buffer.texture;resolveMat.uniforms.divide.value=1/N
  renderer.setRenderTarget(result);check();renderer.render(resolve,ortho)
  const bytes=new Uint8Array(w*h*4)
  renderer.readRenderTargetPixels(result,0,0,w,h,bytes)
  if(gl.isContextLost()||bytes[3]!==255)throw Error('画像を取得できませんでした。解像度を下げてください')
  const out=document.createElement('canvas');out.width=w;out.height=h
  out.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(bytes.buffer),w,h),0,0)
  return await new Promise(r=>out.toBlob(r,'image/png'))
 }finally{
  renderer.autoClear=old.auto;renderer.shadowMap.autoUpdate=old.shadow
  u.giQuality.value=encoding&&qualityGI
  renderer.setRenderTarget(null);buffer.dispose();result.dispose();resolveMat.uniforms.source.value=null
  post.children[0].material=sheet;u.high.value=false;u.seed.value=0;u.grain.value=old.grain
  cam.projectionMatrix.copy(old.proj);cam.projectionMatrixInverse.copy(old.proj).invert()
  target.dispose();target.samples=old.ms;target.setSize(old.w,old.h);u.px.value.set(1/old.w,1/old.h);u.lite.value=old.lite
 }
}
const ink=actorGrade.actorInk.value,lastInk=new T.Vector4()
let lastSplit=0
let qualityGI=false,encoding=false
function grade(g,bypass=false,split=0){
 colors.apply(g,bypass,split)
 gi.set(g,bypass)
 u.giScreen.value.set(bypass?100:g?.giBounce??100,bypass?100:g?.giOcclusion??100,bypass?100:g?.giRadius??100).multiplyScalar(.01)
 qualityGI=!bypass&&g?.giHQ===1
 u.giQuality.value=encoding&&qualityGI
 ink.set(g?.actorFill??0,g?.actorPaint??0,g?.actorColor??0,g?.actorBlush??0).multiplyScalar(bypass?0:.01)
 actorGrade.actorSplit.value=split*target.width
}
function redrawPost(){
 // An actor adjustment is baked into the HDR target. Scopes can request
 // another look after the timeline has already restored the camera pose.
 if(!lastInk.equals(ink)||lastSplit!==actorGrade.actorSplit.value||(!masked&&u.depthColor.value)||!lastStyle.equals(giActor.giStyle.value)||lastWorld!==gi.world){
  gi.refresh()
  const pose=cam.clone()
  cam.matrixWorld.decompose(pose.position,pose.quaternion,pose.scale)
  pose.projectionMatrix.copy(cam.projectionMatrix)
  pose.projectionMatrixInverse.copy(cam.projectionMatrixInverse)
  renderer.setRenderTarget(target)
  try{renderWorld(pose)}finally{renderer.setRenderTarget(null)}
  lastInk.copy(ink);lastSplit=actorGrade.actorSplit.value
 }
 renderer.render(post,ortho)
}
return {lens,photo,stageGI(bounce=1,occlusion=1){u.giStage.value.set(bounce,occlusion,1)},grade,redrawPost,refreshGI:gi.invalidate,
 encoding(value){encoding=value;u.giQuality.value=encoding&&qualityGI},
 grain(v){u.grain.value=v},distance(x,y){
 point.value.set(x,y)
 renderer.setRenderTarget(meter);renderer.render(focusProbe,ortho)
 renderer.readRenderTargetPixels(meter,0,0,1,1,data);renderer.setRenderTarget(null)
 return 2**((data[0]*256+data[1])*14/65535-4)
},resize(w,h,lite){
 if(target.samples!==(lite?0:4)){target.dispose();target.samples=lite?0:4}target.setSize(w,h);u.lite.value=lite;u.px.value.set(1/w,1/h)
},draw(t,dt,visitor){
 avatarRoot=visitor.root
 gi.refresh(visitor)
 u.sweepBlur.value.set(lens.sweep?.blurX??0,lens.sweep?.blurY??0)
 cam.updateMatrixWorld()
 orientAir(u,sun,cam)
 if(visitor.head(u.head.value))u.head.value.applyMatrix4(cam.matrixWorldInverse)
 else u.head.value.set(0,0,1e5)
 const v=u.solar.value.copy(sun).transformDirection(cam.matrixWorldInverse)
 const front=-v.z;v.applyMatrix4(cam.projectionMatrix).multiplyScalar(.5).addScalar(.5);v.z=lobbyTime.value===3?-1:front
 actorGrade.actorSplit.value=u.divider.value*target.width
 lastInk.copy(ink);lastSplit=actorGrade.actorSplit.value
 renderer.setRenderTarget(target);renderWorld(cam)
 // The timeline clock is stopped, so metering would keep whatever was on screen before it opened.
 const held=lens.enabled&&(lens.lock||lens.fixed)
 if(t-last>.32&&!held){
 renderer.setRenderTarget(meter);renderer.render(probe,ortho)
 renderer.readRenderTargetPixels(meter,0,0,1,1,data)
 aim=T.MathUtils.clamp(.57/Math.sqrt(data[0]/255+.025),.76,1.63);last=t
 }
 if(!held)adapt+=(aim-adapt)*(1-Math.exp(-dt*1.8))
 u.exposure.value=(lens.enabled&&lens.fixed?1:adapt)*(lens.enabled?2**lens.ev:1)
 lens.trackFocus?.(-u.head.value.z)
 u.focal.value=lens.focus
 u.aperture.value=lens.enabled?lens.blur*(1-lens.optical):0
 // Thin lens circle of confusion, radius as a fraction of image height.
 const gate=filmHeight(cam.aspect),f=gate/(2*Math.tan(cam.fov*Math.PI/360))
 u.coc.value=lens.enabled&&lens.fStop?lens.optical*f*f/(2*gate*lens.fStop*Math.max(1,1000*lens.focus-f)):0
 u.clock.value=t;renderer.setRenderTarget(null);renderer.render(post,ortho)
}}
}
export const filmHeight=aspect=>aspect>=1?Math.min(24,36/aspect):Math.min(36,24/aspect)

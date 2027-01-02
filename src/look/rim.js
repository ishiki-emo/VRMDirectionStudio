import * as T from 'three'
import {lobbyTime} from '../stage/lobby-time.js'
import {giActor,giGLSL} from './indirect.js'
import {isHair,pickedPart} from './material-part.js'
export const actorGrade={actorInk:{value:new T.Vector4()},actorSplit:{value:0}}

// Shared, linear HDR lighting. This pass runs before fog, bloom, and tone mapping.
const uniformsGLSL=`
uniform vec4 actorInk;
uniform float actorSplit;
${giGLSL}
vec3 paintActor(vec3 lit,vec3 tex){
 if(gl_FragCoord.x<actorSplit||!any(notEqual(actorInk,vec4(0.))))return lit;
 const vec3 Y=vec3(.2126,.7152,.0722);
 float l=max(dot(lit,Y),0.);
 float a=max(dot(tex,Y),0.);
 // Neutralize colored illumination at matching luminance. Keep speculars
 // and fine dark features separate from the broad diffuse fill.
 float mask=smoothstep(.009,.14,a)*(1.-smoothstep(.55,1.95,l));
 float ratio=l/max(a,.001);
 vec3 c=mix(lit,tex*ratio,actorInk.y*mask);
 float shade=1.-smoothstep(.38,1.35,ratio);
 float gain=actorInk.x*mask*(.10+.9*shade);
 float pigment=1.;
 #ifdef CEL_EYES
  gain*=.13;
 #elif defined(CEL_HAIR)
  gain*=.42;
  pigment=.42;
 #endif
 c+=gain*(tex*vec3(.52,.49,.62)+.024*sqrt(max(tex,vec3(0.))));
 float skin=smoothstep(.012,.14,tex.r-tex.b)*smoothstep(.11,.42,a);
 #ifdef CEL_EYES
  skin=0.;
 #elif defined(CEL_HAIR)
  skin=0.;
 #endif
 c*=1.+actorInk.w*skin*vec3(.41,-.18,.08);
 float chroma=actorInk.z*(1.-.65*skin)*pigment;
 c=mix(vec3(dot(c,Y)),c,1.+chroma);
 return max(c,vec3(0.));
}
uniform vec3 coastSun, coastTint;
uniform float portraitEV;
uniform float studioRim;
uniform float coastGain, coastWidth, coastFill, coastMix, coastWrap;
uniform vec4 shadeSettings,headRegion;
uniform vec3 shadeTint;
uniform float shadeEnable;
uniform vec3 celLight,deepTint;
uniform vec3 celSettings,celHips,celNeck;
// Light passing through the sunlit side of the hair. The rounded head volume
// decides where it falls, not single locks, so it never breaks into dotted lines.
vec3 sunThroughHair(vec3 albedo,vec3 N,vec3 V,vec3 eye,vec3 L){
 if(coastWrap<=0.)return vec3(0.);
 vec3 r=-eye-(viewMatrix*vec4(headRegion.xyz,1.)).xyz;
 float dist=length(r),near=1.-smoothstep(.95,1.4,dist/max(.001,headRegion.w));
 vec3 R=r/max(.0001,dist);
 float rv=dot(R,V),back=dot(-V,L);
 vec3 side=L+V*back;
 side*=inversesqrt(dot(side,side)+.018);
 float lit=smoothstep(.12,.95,dot(R,side));
 float edge=smoothstep(.78,.12,rv)*smoothstep(-.7,-.15,rv);
 float relief=.62+.38*smoothstep(-.5,.7,dot(N,side));
 return coastWrap*near*lit*edge*relief*smoothstep(-.55,.45,back)*coastTint*(albedo*3.8+.08);
}
vec3 sunsetPortrait(vec3 base,vec3 albedo,vec3 n,vec3 eye,float visibility){
 vec3 V=normalize(eye),N=normalize(n);
 if(dot(N,V)<0.)N=-N;
 vec3 L=normalize(mat3(viewMatrix)*coastSun);
 float nv=clamp(dot(N,V),0.,1.);
 float back=dot(-V,L);
 if(shadeEnable>.5){
   // Smooth region around the head, independent of VRM mesh/material naming.
   vec3 centre=(viewMatrix*vec4(headRegion.xyz,1.)).xyz;
   float head=1.-smoothstep(.78,1.18,length(centre+eye)/max(.001,headRegion.w));
   float density=mix(shadeSettings.y,shadeSettings.x,head);
   if(celSettings.x>.5){
    // The key rotates with the avatar, independently of stage backlighting.
    vec3 key=normalize(mat3(viewMatrix)*celLight);
    float light=dot(N,key);
    float edge=shadeSettings.z*.94;
    #ifdef CEL_FACE
     light=min(1.,light+.12);
    #elif defined(CEL_HAIR)
     density=mix(shadeSettings.x,shadeSettings.y,.63);
    #elif !defined(CEL_EYES)
     // Blend the local lighting with a cylindrical torso so shallow
     // fabric folds do not split the main shadow into isolated patches.
     vec3 axis=mat3(viewMatrix)*(celNeck-celHips);
     vec3 p=-eye-(viewMatrix*vec4(celHips,1.)).xyz;
     float h=dot(p,axis)/max(dot(axis,axis),.00001);
     vec3 radial=p-h*axis;
     float dist=length(radial);
     float mask=smoothstep(-.1,.25,h)*(1.-smoothstep(.81,1.,h))*
       (1.-smoothstep(.82,1.15,dist/max(.001,headRegion.w)));
     light=mix(light,dot(radial,key)/max(.001,dist),mask*.48);
    #endif
    float deep=mix(-1.,edge,celSettings.z);
    float aa=max(.002,min(.13,fwidth(light)*.63));
    float penumbra=aa+shadeSettings.w*shadeSettings.w*.88;
    float band=1.-smoothstep(edge-penumbra,edge+penumbra,light);
    float core=1.-smoothstep(deep-penumbra,deep+penumbra,light);
    // Keep the texture and selected highlights without baking the original
    // smooth diffuse falloff into all three paint colours.
    vec3 paper=albedo*vec3(1.18,1.085,.98);
    vec3 lit=mix(paper,base,.22)+.56*max(vec3(0.),base-paper);
    #ifdef CEL_EYES
     density=0.;
     lit=base;
    #endif
    vec3 mid=lit*mix(vec3(1.),shadeTint*.69,density);
    vec3 dark=mid*mix(vec3(1.),deepTint*.53,celSettings.y*min(1.,density*1.85));
    base=mix(base,mix(lit,mix(mid,dark,core),band),smoothstep(.0,.18,density));
   }else{
   float soft=.018+.92*shadeSettings.w;
   float edgeAt=shadeSettings.z*.92;
   float ndl=dot(N,L);
   float light=smoothstep(edgeAt-soft,edgeAt+soft,ndl)*visibility;
   float shade=1.-light;
   vec3 floorLight=albedo*vec3(.91,.89,.88);
   vec3 lit=max(base,floorLight*.84);
   vec3 dark=mix(lit,base,.42)*mix(vec3(1.),shadeTint,density*.66)*(1.-.93*density);
   // Retain texture detail and the original highlight response.
   base=mix(max(base,floorLight*.84),dark,shade);
   }
 }
 base*=exp2(portraitEV);
 if(coastMix<.5)return indirectPaint(paintActor(base,albedo),albedo,N,L);
 // Project the sun on the camera-facing plane. Softening at alignment avoids a direction flip.
 vec3 side=L+V*back;
 float sunward=dot(N,side)*inversesqrt(dot(side,side)+.018);
 float arc=smoothstep(-.68,.82,sunward);
 float angle=smoothstep(-.42,.95,back);
 float wrap=mix(.055,.31,smoothstep(.76,1.,back));
 float direct=mix(wrap,1.,arc)*(.19+.81*angle)*smoothstep(-.84,.22,back);
 float power=mix(8.5,1.25,coastWidth);
 float edge=pow(1.-nv,power);
 float feather=smoothstep(.0,.42,1.-nv);
 vec3 rim=studioRim*coastTint*coastGain*direct*(edge+.12*feather*pow(1.-nv,power*.43));
 vec3 bounce=coastFill*albedo*vec3(1.,.89,.79)*(.32+.68*nv)*(.28+.72*angle);
 // The hair glow ignores the actor exposure, so one value looks the same in every room.
 return indirectPaint(paintActor(base+(bounce+rim)*exp2(portraitEV*.66)+sunThroughHair(albedo,N,V,eye,L)*1.6,albedo),albedo,N,L);
}
`
function attach(mat,u){
 if(!mat||mat.isOutline)return
 const toon=mat.isMToonMaterial,basic=mat.isMeshBasicMaterial
 if(!toon&&!basic&&!mat.isMeshStandardMaterial)return
 const mask=()=>{
  const part=pickedPart(mat)
  if(!part&&/eye|brow|mouth|まつ|眉|瞳|口内/i.test(mat.name))return 'CEL_EYES'
  if(isHair(mat))return 'CEL_HAIR'
  return (part?part==='face':/face|顔/i.test(mat.name))?'CEL_FACE':''
 }
 const share={value:1}
 if(!mat.userData.frame)Object.defineProperty(mat,'studioRim',{get:()=>share.value,set:v=>share.value=Math.max(0,Math.min(1,v))})
 const prior=mat.onBeforeCompile.bind(mat),key=mat.customProgramCacheKey.bind(mat)
 mat.customProgramCacheKey=()=>key()+(mat.userData.frame?'-mahogany':'-coastal-sunset-v1')+mask()
 mat.onBeforeCompile=(s,renderer)=>{
  prior(s,renderer)
  Object.assign(s.uniforms,u,actorGrade,giActor,{studioRim:share})
  const define=mask()
  let frag=s.fragmentShader
  // Look up actual shadow-map visibility on lit materials, including occlusion by the scene.
  const visibility=basic?'float sunMask=1.;':`
    float sunMask=1.;
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
     if(shadeEnable>.5 && celSettings.x<.5 && receiveShadow){
      DirectionalLightShadow coastShadow=directionalLightShadows[0];
      sunMask=getShadow(directionalShadowMap[0],coastShadow.shadowMapSize,coastShadow.shadowIntensity,coastShadow.shadowBias,coastShadow.shadowRadius,vDirectionalShadowCoord[0]);
     }
    #endif
  `
  if(toon){
   frag=frag.replace('col += totalEmissiveRadiance;',`col += totalEmissiveRadiance;
    #ifndef OUTLINE
      ${visibility}
      ${mat.userData.frame?`float edge=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),4.);
      vec3 lacquer=mix(shadeColorFactor,diffuseColor.rgb,.46+.38*sunMask);
      col=lacquer*(.92+.23*edge)*exp2(.16*portraitEV)+.048*min(col,vec3(.23));`:'col=sunsetPortrait(col,diffuseColor.rgb,normal,vViewPosition,sunMask);'}
    #endif`)
  }else{
   let args='normal,vViewPosition'
   if(basic){
    const vary='varying vec3 coastN,coastV;\n'
    s.vertexShader=vary+s.vertexShader.replace('#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )','#if 1')
     .replace('#include <project_vertex>','#include <project_vertex>\n coastV=-mvPosition.xyz;coastN=transformedNormal;')
    frag=vary+frag;args='coastN,coastV'
   }
   frag=frag.replace('#include <opaque_fragment>',`${visibility}
    outgoingLight=sunsetPortrait(outgoingLight,diffuseColor.rgb,${args},sunMask);
   #include <opaque_fragment>`)
  }
  s.fragmentShader=(define?'#define '+define+'\n':'')+uniformsGLSL+frag
 }
 mat.needsUpdate=true
}
export function portrait(sun){
 const el=id=>document.getElementById(id)
 const u={portraitEV:{value:0},shadeEnable:{value:0},shadeSettings:{value:new T.Vector4()},headRegion:{value:new T.Vector4()},shadeTint:{value:new T.Color()},coastSun:{value:sun},coastTint:{value:new T.Color()},coastGain:{value:0},coastWidth:{value:0},coastFill:{value:0},coastWrap:{value:0},coastMix:{value:1}}
 const styles={soft:[38,32,19,'#ffdbaf'],gold:[83,50,24,'#ffb769'],film:[134,63,10,'#ff994e']}
 const inputs=['gain','widthR','fill','tint'].map(el)
 const wrap=el('sunWrap')
 const looks=[...document.querySelectorAll('[data-look]')]
 function sync(){
  const [gain,width,fill,tint]=inputs.map(i=>i.value)
  u.coastGain.value=+gain*.023;u.coastWidth.value=+width/100;u.coastFill.value=+fill*.012
  u.coastTint.value.set(tint)
  u.coastWrap.value=+wrap.value*.01;el('sunWrapValue').textContent=wrap.value+'%'
  inputs.slice(0,3).forEach(i=>el(i.id+'Value').textContent=i.value+'%')
  const on=u.coastMix.value>0
  el('lightSwitch').textContent=on?'効果 ON':'効果 OFF'
  el('lightSwitch').setAttribute('aria-pressed',String(on))
  el('lightSwitch').classList.toggle('on',on)
  for(const b of looks)b.classList.toggle('on',on&&styles[b.dataset.look].every((v,i)=>String(v)===inputs[i].value))
 }
 for(const i of [...inputs,wrap])i.oninput=()=>{u.coastMix.value=1;sync()}
 for(const b of looks)b.onclick=()=>{styles[b.dataset.look].forEach((v,i)=>inputs[i].value=v);u.coastMix.value=1;sync()}
 el('lightSwitch').onclick=()=>{u.coastMix.value=1-u.coastMix.value;sync()}
 u.celSettings={value:new T.Vector3()}
 u.celLight={value:new T.Vector3()}
 u.deepTint={value:new T.Color()}
 let keyAngle=0
 const shadeFields=['faceDim','bodyDim','edge','fade','shadeColor','celMode','celAngle','deepDim','deepArea','deepColor'].map(el)
 const legacy=[0,-52,0,51,'#8c79bb']
 const grades={
  gentle:[23,48,0,82,'#c3c9f2',...legacy],cel:[36,65,-18,5,'#b2b8f5',...legacy],dark:[62,84,14,38,'#aeabd6',...legacy],
  flat:[32,62,0,0,'#bdb5eb',1,-51,0,65,'#8c79bb'],
  double:[34,55,-5,2,'#c4b7ea',1,-56,58,65,'#947cbc']
 }
 const gradeButtons=[...document.querySelectorAll('[data-shade]')]
 function syncShade(on){
  u.shadeEnable.value=on?1:0
  const [face,body,edge,soft,color,mode,angle,second,area,deep]=shadeFields.map(f=>f.value)
  u.celSettings.value.set(+(mode==='1'),second/100,area/100)
  keyAngle=T.MathUtils.degToRad(+angle)
  u.deepTint.value.set(deep)
  el('celFields').hidden=mode!=='1'
  u.shadeSettings.value.set(face/100,body/100,edge/100,soft/100)
  u.shadeTint.value.set(color)
  for(const f of shadeFields)if(f.type==='range')el(f.id+'Val').textContent=f.value+(f.id==='celAngle'?'°':'%')
  el('shadeSwitch').textContent=on?'調整 ON':'調整 OFF'
  el('shadeSwitch').classList.toggle('on',on)
  el('shadeSwitch').setAttribute('aria-pressed',String(on))
  for(const b of gradeButtons)b.classList.toggle('on',on&&grades[b.dataset.shade].every((v,i)=>String(v)===shadeFields[i].value))
 }
 for(const b of gradeButtons)b.onclick=()=>{grades[b.dataset.shade].forEach((v,i)=>shadeFields[i].value=v);syncShade(true)}
 for(const f of shadeFields)f.oninput=()=>syncShade(true)
 el('shadeSwitch').onclick=()=>syncShade(!u.shadeEnable.value)
 gradeButtons[0].click();syncShade(false)
 const tabs=['showPosition','showLight','showShade','showSun','showMat','showInk']
 function tab(which){
  ;['positionControls','lightingControls','shadeControls','sunControls','materialControls','inkHome'].forEach((name,i)=>{
    el(name).hidden=i!==which;el(tabs[i]).classList.toggle('on',i===which)
  })
  el('solar').classList.toggle('on',which===3)
  el('panel').scrollTop=0
 }
 tabs.forEach((id,i)=>el(id).onclick=()=>tab(i))
 el('gold').click()
 const head=new T.Vector3(),hips=new T.Vector3(),neck=new T.Vector3()
 u.celHips={value:hips};u.celNeck={value:neck}
 return {tab,attachMaterial:m=>attach(m,u),track(v,root){
   u.celLight.value.set(Math.sin(keyAngle),.35,Math.cos(keyAngle)).applyQuaternion(root.quaternion)
   const fill=lobbyTime.value===3?.54:lobbyTime.value===2?.21:0
   u.portraitEV.value=+el("modelEV").value+fill
   const bone=name=>v.humanoid.getRawBoneNode(name)
   bone('head').getWorldPosition(head)
   bone('hips').getWorldPosition(hips)
   const size=Math.max(.01,head.distanceTo(hips))
   const neckBone=bone('neck')
   if(neckBone){neckBone.getWorldPosition(neck);head.y+=Math.max(0,size*.133-(head.y-neck.y)*.5)}
   else{neck.copy(head);head.y+=size*.09}
   u.headRegion.value.set(head.x,head.y,head.z,size*.365)
  },apply(scene){
   const materials=new Set()
   scene.traverse(m=>{if(m.isMesh)for(const mat of [m.material].flat())materials.add(mat)})
   for(const m of materials)attach(m,u)
   tab(2)
  }}
}

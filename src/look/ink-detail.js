// Detect the centre of a dark trough in filtered albedo, before lighting.
// The steepest principal curvature gives a direction across the fold, so
// the pen can taper along it without tracing both sides of every shadow.
const functions=`
uniform float strokeAmount,strokePressure,strokeTooth,strokeTint;
uniform vec3 strokeColor;
varying vec3 strokeRest,strokeNormal,strokeView;
#if defined(USE_MAP) && !defined(INK_LOCKS)
float paperTone(vec2 p,float level){
 vec3 c=textureLod(map,p,level).rgb;
 return sqrt(dot(c,vec3(.28,.57,.15))+.0001);
}
float inkValley(vec2 p,float nib){
 vec2 size=vec2(textureSize(map,0));
 float scale=max(size.x,size.y);
 float stepUV=scale*STROKE_STEP;
 float lod=max(0.,log2(stepUV*.86));
 vec2 x=vec2(stepUV/size.x,0.),y=vec2(0.,stepUV/size.y);
 // Binomial prefilter suppresses individual stitches along the crease.
 vec3 rows[5];
 for(int i=0;i<5;i++){
  vec2 q=p+y*float(i-2);
  float a=paperTone(q-2.*x,lod),b=paperTone(q-x,lod),c=paperTone(q,lod);
  float d=paperTone(q+x,lod),e=paperTone(q+2.*x,lod);
  rows[i]=vec3(a+2.*b+c,b+2.*c+d,c+2.*d+e)*.25;
 }
 vec3 lo=(rows[0]+2.*rows[1]+rows[2])*.25;
 vec3 mid=(rows[1]+2.*rows[2]+rows[3])*.25;
 vec3 hi=(rows[2]+2.*rows[3]+rows[4])*.25;
 float xx=mid.x+mid.z-2.*mid.y,yy=lo.y+hi.y-2.*mid.y;
 float xy=.25*(hi.z+lo.x-hi.x-lo.z);
 float disc=length(vec2(xx-yy,2.*xy));
 float peak=.5*(xx+yy+disc);
 vec2 axis=xx>yy?vec2(peak-yy,xy):vec2(xy,peak-xx);
 axis*=inversesqrt(dot(axis,axis)+1.e-10);
 float offset=dot(.5*vec2(mid.z-mid.x,hi.y-lo.y),axis)/max(.001,peak);
 float aa=clamp(length(fwidth(p)*size)/stepUV*.48,.025,2.);
 float w=nib*mix(.065,.145,smoothstep(.006,.052,peak));
 float line=1.-smoothstep(max(0.,w-aa),w+aa,abs(offset));
 return line*min(1.,w/aa)*smoothstep(.006,.031,peak)*smoothstep(.003,.015,disc);
}
#endif
vec3 inkSurface(vec3 lit,vec3 base,vec3 n,vec3 v,vec2 p){
 if(strokeAmount<=0.)return lit;
 float wave=sin(dot(strokeRest,vec3(59.,81.,-45.))+sin(dot(strokeRest,vec3(29.,-13.,35.))));
 float grain=sin(dot(strokeRest,vec3(287.,132.,-323.)));
 float nib=1.+strokePressure*.34*wave+strokeTooth*.17*grain;
 float facing=abs(dot(normalize(n),normalize(v)));
 float line=0.;
 #ifdef INK_LOCKS
 // Draw into grazing surfaces where adjacent locks turn away from view.
 float edge=1.-smoothstep(.045*nib,.24*nib,facing);
 float bend=abs(facing-.62);
 float fw=max(.001,fwidth(facing));
 float curvature=fw/max(.00001,length(fwidth(strokeRest)));
 float accent=(1.-smoothstep(.0,.045*nib+fw,bend))*smoothstep(6.,24.,curvature)*.74;
 line=max(line,max(edge*.85,accent));
 #else
 #ifdef USE_MAP
 line=inkValley(p,nib);
 #endif
 line=max(line,.48*(1.-smoothstep(.025,.15*nib,facing)));
 #endif
 vec3 ink=strokeColor+sqrt(max(base,vec3(0.)))*strokeTint*.073;
 return mix(lit,min(lit,ink),clamp(line*strokeAmount*(.83+.15*nib),0.,.96));
}`

export function detailPen(m,part,u){
 const toon=m.isMToonMaterial,basic=m.isMeshBasicMaterial
 if(!toon&&!basic&&!m.isMeshStandardMaterial)return
 const compile=m.onBeforeCompile,key=m.customProgramCacheKey
 const hair=part==='hair'
 m.customProgramCacheKey=function(){return key.call(this)+'-ink-'+part}
 m.onBeforeCompile=function(s,renderer){
  compile.call(this,s,renderer)
  Object.assign(s.uniforms,{strokeAmount:hair?u.locks:u.folds,strokePressure:u.pressure,
   strokeTooth:u.tooth,strokeTint:u.tint,strokeColor:u.pigment})
  // Use skinned geometry rather than normal-map strands to keep accents continuous.
  if(basic)s.vertexShader=s.vertexShader.replace('#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )','#if 1')
  s.vertexShader='varying vec3 strokeRest,strokeNormal,strokeView;\n'+s.vertexShader.replace('#include <project_vertex>',
   `#include <project_vertex>
    strokeRest=position*length(modelMatrix[0].xyz);
    strokeNormal=normalize(transformedNormal);
    strokeView=-mvPosition.xyz;`)
  const define=hair?'#define INK_LOCKS\n':'#define STROKE_STEP .0045\n'
  const target=toon?'gl_FragColor = vec4( col, diffuseColor.a );':'#include <opaque_fragment>'
  const color=toon?'col':'outgoingLight'
  const uv=!hair&&m.map?(toon?'mapUv':'vMapUv'):'vec2(0.)'
  s.fragmentShader=s.fragmentShader.replace('void main()',define+functions+'\nvoid main()')
  // MToon emits the same assignment in its diagnostic branch.
  const i=s.fragmentShader.lastIndexOf(target)
  if(i>=0)s.fragmentShader=s.fragmentShader.slice(0,i)+
   `${color}=inkSurface(${color},diffuseColor.rgb,strokeNormal,strokeView,${uv});\n`+s.fragmentShader.slice(i)
 }
 m.needsUpdate=true
 return ()=>{m.onBeforeCompile=compile;m.customProgramCacheKey=key;m.needsUpdate=true}
}

import * as T from 'three'
import {isHair} from './material-part.js'

// Map the band in the head's rest frame. The lock pattern stays attached
// to the mesh while the reflection responds to the viewing direction.
const varyings=`
varying vec3 haloPos,haloView,haloNormal;
varying float haloU;
`
const fragment=`
uniform vec4 haloShape;
uniform vec3 haloTint;
uniform vec3 haloUp;
vec3 hairGlint(vec3 base,vec3 albedo){
 if(haloShape.x<=0.)return base;
 vec3 V=normalize(haloView),N=normalize(haloNormal);
 vec3 up=normalize(mat3(viewMatrix)*haloUp);
 float facing=abs(dot(N,V));
 float tilt=dot(V,up);
 float slope=dot(N,up);
 float u=haloU*6.2831853;
 float strand=sin(5.*u+1.4*sin(2.*u))+ .52*sin(11.*u+.8);
 float fine=sin(27.*u+sin(8.*u))*(1.-smoothstep(.07,.21,fwidth(u)));
 float split=haloShape.w;
 float center=haloShape.y+.058*tilt+.026*(slope-.5)+split*(.009*strand+.003*fine);
 float d=haloPos.y-center;
 float width=haloShape.z*max(.08,1.+split*(.60*strand+.19*fine));
 float aa=max(.001,.64*fwidth(d));
 float edge=max(aa,width*.16);
 float band=1.-smoothstep(width-edge,width+edge,abs(d));
 float shine=smoothstep(.19,.84,facing)*(.35+.65*smoothstep(.28,.9,facing+.27*slope));
 float cut=smoothstep(-.92,-.1,strand+.24*fine+1.6*(1.-split));
 float glint=1.-smoothstep(.0,.009+aa,abs(d+.006));
 float soft=exp(-abs(d)*1.35/max(.005,haloShape.z));
 float strength=shine*(band*(.33+.67*cut)*(.65+.21*strand*split)+.16*soft+.26*glint*cut);
 vec3 dye=mix(haloTint,haloTint*sqrt(max(vec3(0.),albedo)),.48);
 return base+haloShape.x*strength*dye;
}`
const presets={
 satin:[36,69,8,34,'#ffdbb6'],
 anime:[70,69,6,85,'#ffd0a0'],
 jewel:[104,69,4,100,'#ffe7d8']
}
export function hairEditor(changed,flush){
 const el=id=>document.getElementById(id)
 const fields=['haloPower','haloHeight','haloWidth','haloSplit','haloColor'].map(el)
 const button=el('haloSwitch'),looks=[...document.querySelectorAll('[data-halo]')]
 const frame=new T.Matrix4(),rest=new T.Matrix4(),origin=new T.Vector3(),up=new T.Vector3()
 const u={haloFrame:{value:frame},haloUp:{value:up},haloShape:{value:new T.Vector4()},haloTint:{value:new T.Color()}}
 const strands=new Set(),attached=new WeakSet(),dark={value:new T.Vector4()}
 let head,on=false
 function sync(active){
  on=active
  const [power,height,width,split,color]=fields.map(f=>f.value)
  u.haloShape.value.set(on?power*.01:0,height*.01,width*.005,split*.01)
  u.haloTint.value.set(color)
  for(const f of fields.slice(0,4))el(f.id+'Val').textContent=f.value+'%'
  button.setAttribute('aria-pressed',String(on))
  button.classList.toggle('on',on)
  button.textContent=on?'効果 ON':'効果 OFF'
  for(const b of looks)b.classList.toggle('on',on&&presets[b.dataset.halo].every((n,i)=>String(n)===fields[i].value))
 }
 function apply(values,enabled){
  fields.forEach((f,i)=>f.value=values[i])
  sync(enabled)
 }
 for(const f of fields){
  f.oninput=()=>{sync(true);changed()}
  f.onchange=flush
 }
 for(const b of looks)b.onclick=()=>{apply(presets[b.dataset.halo],true);changed();flush()}
 button.onclick=()=>{sync(!on);changed();flush()}
 function note(){
  el('haloNote').textContent=strands.size?'髪の素材に適用します。全カット共通・VRM ごとに保存。':'髪の素材を検出できませんでした。「素材」の「部位」で髪を選ぶと使えます。'
 }
 function attach(m){
  if(attached.has(m))return
  attached.add(m)
  const toon=m.isMToonMaterial
  if(!toon&&!m.isMeshStandardMaterial&&!m.isMeshBasicMaterial)return
  const prior=m.onBeforeCompile,key=m.customProgramCacheKey
  m.customProgramCacheKey=function(){return key.call(this)+'-angel-ring'}
  m.onBeforeCompile=function(s,renderer){
   prior.call(this,s,renderer)
   Object.assign(s.uniforms,u)
   if(!isHair(m))s.uniforms.haloShape=dark
   if(m.isMeshBasicMaterial)s.vertexShader=s.vertexShader.replace('#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )','#if 1')
   s.vertexShader='uniform mat4 haloFrame;\n'+varyings+s.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    haloPos=(haloFrame*modelMatrix*vec4(transformed,1.)).xyz;
    haloNormal=normalize(transformedNormal);
    haloView=-mvPosition.xyz;
    haloU=uv.x;`)
   const target=toon?'gl_FragColor = vec4( col, diffuseColor.a );':'#include <opaque_fragment>'
   const i=s.fragmentShader.lastIndexOf(target),color=toon?'col':'outgoingLight'
   if(i>=0)s.fragmentShader=varyings+fragment+'\n'+s.fragmentShader.slice(0,i)+
    `${color}=hairGlint(${color},diffuseColor.rgb);\n`+s.fragmentShader.slice(i)
  }
  m.needsUpdate=true
 }
 return {
  load(v,top){
   strands.clear();head=v?.humanoid.getRawBoneNode('head')
   if(!head)return
   head.getWorldPosition(origin)
   const height=Math.max(.001,top-origin.y)
   rest.copy(head.matrixWorld).setPosition(0,0,0).scale(new T.Vector3().setScalar(1/height))
  },
  register(m){
   const hair=isHair(m)
   if(hair){strands.add(m);attach(m)}else strands.delete(m)
   note()
   return hair
  },
  attach,
  update(){
   if(!head||!on)return
   frame.copy(head.matrixWorld).invert().premultiply(rest)
   const e=frame.elements
   up.set(e[1],e[5],e[9]).normalize()
  },
  restore(data){
   note()
   const valid=Array.isArray(data?.values)&&data.values.length===5&&data.values.every((v,i)=>
    i===4?/^#[0-9a-f]{6}$/i.test(v):Number.isFinite(v)&&v>=+fields[i].min&&v<=+fields[i].max)
   apply(valid?data.values:presets.anime,valid&&data.on===true)
  },
  snapshot(){
   const values=fields.map(f=>f.type==='color'?f.value:+f.value)
   return !on&&values.every((v,i)=>v===presets.anime[i])?[]:[['halo',{on,values}]]
  }
 }
}

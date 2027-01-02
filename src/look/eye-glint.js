import * as T from 'three'

// Normalize the two iris or lens islands separately. VRoid often shares a position
// buffer with the entire face, so only count indices used by this material.
function mapPair(obj,index,worldToRig,lens){
 const g=obj.geometry,pos=g.attributes.position
 if(!pos)return false
 const transform=new T.Matrix4().multiplyMatrices(worldToRig,obj.matrixWorld)
 const name=lens?'lensPoint':'irisPoint',size=lens?3:2
 const coords=g.getAttribute(name)??new T.BufferAttribute(new Float32Array(pos.count*size),size)
 const points=new Map(),bounds=[new T.Box3(),new T.Box3()]
 const ranges=index===null?[{start:0,count:g.index?.count??pos.count}]:g.groups.filter(r=>r.materialIndex===index)
 for(const {start,count} of ranges)for(let i=start;i<start+count;i++){
  const j=g.index?g.index.getX(i):i
  if(points.has(j))continue
  const p=new T.Vector3().fromBufferAttribute(pos,j).applyMatrix4(transform)
  points.set(j,p);bounds[+(p.x>0)].expandByPoint(p)
 }
 if(!points.size)return false
 for(const [j,p] of points){
  const {min,max}=bounds[+(p.x>0)]
  const coord=k=>(2*p[k]-min[k]-max[k])/Math.max(.00001,max[k]-min[k])
  if(lens)coords.setXYZ(j,coord('x'),coord('y'),p.x>0?1:-1)
  else coords.setXY(j,coord('x'),coord('y'))
 }
 g.setAttribute(name,coords)
 return true
}

const fragment=`
varying vec2 irisCoord;
uniform vec4 eyeShape;
uniform vec3 eyeTint,eyeRight,eyeUp,eyeOrigin;
uniform vec2 eyePlacement;
float irisSpot(vec2 q,float radius,float aa){
 return 1.-smoothstep(radius-aa,radius+aa,length(q));
}
vec3 catchLight(vec3 base){
 if(eyeShape.x<=0.)return base;
 vec3 V=normalize(cameraPosition-eyeOrigin);
 vec2 gaze=vec2(dot(V,eyeRight),dot(V,eyeUp));
 vec2 shift=eyeShape.z*(vec2(.43,.34)*gaze+vec2(.22*eyeRight.y,0.));
 float align=gaze.x+.55*gaze.y+.36*eyeRight.y;
 float flash=exp(-27.*pow(abs(align-.08),2.));
 vec2 p=irisCoord;
 float aa=clamp(length(fwidth(p))*.38,.002,.25);
 float scale=eyeShape.y*(.88+.24*flash);
 vec2 q=(p-eyePlacement-shift)*vec2(1.,1.18);
 float r=.133*scale;
 float gleam=irisSpot(q,r,aa);
 float star=eyeShape.w;
 float rays=sqrt(abs(q.x))+sqrt(abs(q.y));
 float sparkle=1.-smoothstep(.63*sqrt(scale)-aa,.63*sqrt(scale)+aa,rays);
 float key=mix(gleam,max(sparkle,irisSpot(q,.65*r,aa)),star);
 float dot2=irisSpot(q-vec2(.195,.155)*scale,.048*scale,aa);
 float halo=exp(-dot(q,q)/(.05*scale*scale));
 // A reflected sliver in the lower iris leaves the pupil clear.
 vec2 lower=p+vec2(.08,.02)-.33*shift;
 float arc=(1.-smoothstep(.035,.105+aa,abs(length(lower)-.71)))*
           smoothstep(.32,.71,-lower.y)*smoothstep(.0,.42,-lower.x+.28);
 float power=eyeShape.x*(.45+.85*flash);
 vec3 color=mix(eyeTint,vec3(1.),.62);
 return base+power*(color*(1.9*key+.95*dot2)+eyeTint*(.26*halo+.40*arc));
}
`
const presets={soft:[56,75,55,0,32,-25,'#ffdbb9'],anime:[96,100,85,38,28,-29,'#ffe1af'],star:[130,107,100,100,24,-30,'#b7eaff']}
const reflections={soft:[30,24,21,24,0,'#fff0d5'],anime:[54,15,22,28,37,'#cdeaff'],flash:[86,10,24,36,65,'#f2ecff']}
const lensFragment=`
varying vec3 lensCoord;
uniform vec4 sweepShape;
uniform float sweepEcho;
uniform vec3 sweepTint,eyeRight,eyeUp,eyeOrigin;
vec4 lensSweep(vec4 base){
 if(sweepShape.x<=0.||base.a<=0.)return base;
 vec3 V=normalize(cameraPosition-eyeOrigin);
 float front=dot(V,cross(eyeRight,eyeUp));
 float yaw=atan(dot(V,eyeRight),max(.001,front));
 float pitch=asin(clamp(dot(V,eyeUp),-1.,1.));
 float angle=yaw+.30*pitch+.13*eyeRight.y;
 // Two narrow angular windows, with a clear zone around the front.
 float phase=sign(angle)*(abs(angle)-sweepShape.z)/.119;
 float gate=smoothstep(.55*sweepShape.z,.83*sweepShape.z,abs(angle))*smoothstep(.32,.68,front);
 if(gate<=0.)return base;
 float x=lensCoord.x,y=lensCoord.y;
 float d=x-y*tan(sweepShape.w)+.12*y*y+.51*lensCoord.z-phase;
 float w=sweepShape.y;
 float aa=max(.008,.65*fwidth(d));
 float stripe=1.-smoothstep(.42*w-aa,w+aa,abs(d));
 float echo=1.-smoothstep(0.,.32*w+aa,abs(d-1.52*w-.09));
 float glow=exp(-abs(d)*2.2/(w+.16));
 float edge=1.-.55*smoothstep(.62,1.1,length(lensCoord.xy));
 float a=min(.72,sweepShape.x*gate*edge*(.65*stripe+.22*glow+sweepEcho*echo));
 if(a<.0001)return base;
 // Composite only inside the streak. Respect the existing lens opacity
 // and MeshPhysicalMaterial's transmission elsewhere.
 float alpha=a+base.a*(1.-a);
 vec3 color=sweepTint*(1.1+.65*stripe);
 return vec4((color*a+base.rgb*base.a*(1.-a))/alpha,alpha);
}
`
export function eyeEditor(changed,flush,lens=false){
 const el=id=>document.getElementById(id)
 const kind=lens?'sweep':'eye',styles=lens?reflections:presets
 const fields=(lens?['sweepPower','sweepWidth','sweepAngle','sweepTilt','sweepEcho','sweepColor']:
  ['eyePower','eyeSize','eyeTravel','eyeStar','eyeX','eyeY','eyeColor']).map(el)
 const button=el(kind+'Switch'),looks=[...document.querySelectorAll('[data-'+kind+']')]
 const initial=new T.Quaternion(),rot=new T.Quaternion(),rig=new T.Matrix4()
 const u={eyeShape:{value:new T.Vector4()},eyePlacement:{value:new T.Vector2()},eyeTint:{value:new T.Color()},
  eyeRight:{value:new T.Vector3()},eyeUp:{value:new T.Vector3()},eyeOrigin:{value:new T.Vector3()}}
 if(lens)Object.assign(u,{sweepShape:{value:new T.Vector4()},sweepEcho:{value:0},sweepTint:{value:new T.Color()}})
 let head,on=false,found=false
 function sync(enabled){
  on=enabled
  const values=fields.map(f=>f.value)
  if(lens){
   const [power,width,angle,tilt,echo,color]=values
   u.sweepShape.value.set(on?power/100:0,width/100,T.MathUtils.degToRad(angle),T.MathUtils.degToRad(tilt))
   u.sweepEcho.value=echo/100
   u.sweepTint.value.set(color)
  }else{
   const [power,size,travel,star,x,y,color]=values
   u.eyeShape.value.set(on?power/100:0,size/100,travel/100,star/100)
   u.eyePlacement.value.set(x/100,y/100)
   u.eyeTint.value.set(color)
  }
  for(const f of fields.slice(0,-1))el(f.id+'Val').textContent=f.value+(f.dataset.unit||'%')
  button.setAttribute('aria-pressed',String(on))
  button.classList.toggle('on',on)
  button.textContent=on?'効果 ON':'効果 OFF'
  for(const b of looks)b.classList.toggle('on',on&&styles[b.dataset[kind]].every((n,i)=>String(n)===fields[i].value))
 }
 function apply(values,enabled){
  fields.forEach((f,i)=>f.value=values[i])
  sync(enabled)
 }
 for(const f of fields){
  f.oninput=()=>{sync(true);changed()}
  f.onchange=flush
 }
 for(const b of looks)b.onclick=()=>{apply(styles[b.dataset[kind]],true);changed();flush()}
 button.onclick=()=>{sync(!on);changed();flush()}
 function attach(m){
  const toon=m.isMToonMaterial,prior=m.onBeforeCompile,key=m.customProgramCacheKey
  m.customProgramCacheKey=function(){return key.call(this)+'-glint-'+kind}
  m.onBeforeCompile=function(s,renderer){
   prior.call(this,s,renderer)
   Object.assign(s.uniforms,u)
   const type=lens?'vec3':'vec2',attr=lens?'lens':'iris'
   s.vertexShader=`attribute ${type} ${attr}Point; varying ${type} ${attr}Coord;\n`+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\n ${attr}Coord=${attr}Point;`)
   const target=toon?'gl_FragColor = vec4( col, diffuseColor.a );':'#include <opaque_fragment>'
   const i=s.fragmentShader.lastIndexOf(target),color=toon?'col':'outgoingLight'
   if(i<0)return
   if(lens)s.fragmentShader=lensFragment+s.fragmentShader.slice(0,i+target.length)+
    '\n gl_FragColor=lensSweep(gl_FragColor);\n'+s.fragmentShader.slice(i+target.length)
   else s.fragmentShader=fragment+s.fragmentShader.slice(0,i)+
     `${color}=catchLight(${color});\n`+s.fragmentShader.slice(i)
  }
  m.needsUpdate=true
 }
 return {
  load(v){
   found=false;head=v?.humanoid.getRawBoneNode('head')
   if(!head)return
   const parent=v.scene.parent
   rig.copy(parent.matrixWorld).invert()
   head.getWorldQuaternion(initial).invert().multiply(parent.getWorldQuaternion(rot))
  },
  register(item){
   const m=item.original
   if(m.isOutline)return
   if(lens){
    if(!m.transparent||!/lens|レンズ|glass|^grass(?:$|[ ._])/i.test(m.name)||/frame|フレーム/i.test(m.name))return
   }else if(!/iris|pupil|瞳|虹彩|黒目/i.test(m.name)||/white|highlight|ハイライト/i.test(m.name))return
   const flag=lens?'lens':'iris'
   for(const {obj,index} of item.slots)if(mapPair(obj,index,rig,lens))item[flag]=true
   if(item[flag]){attach(m);found=true}
  },
  attach,
  update(){
   if(!head||!on)return
   head.getWorldPosition(u.eyeOrigin.value)
   head.getWorldQuaternion(rot).multiply(initial)
   u.eyeRight.value.set(1,0,0).applyQuaternion(rot)
   u.eyeUp.value.set(0,1,0).applyQuaternion(rot)
  },
  restore(data){
   el(kind+'Note').textContent=lens?(found?'正面では控えめに、顔を左右に振ると光ります。VRM ごとに保存。':'半透明のレンズ素材を検出できませんでした。'):
    (found?'瞳の上に光を追加します。全カット共通・VRM ごとに保存。':'瞳の素材名を検出できませんでした。')
   const valid=Array.isArray(data?.values)&&data.values.length===fields.length&&data.values.every((v,i)=>
    fields[i].type==='color'?/^#[0-9a-f]{6}$/i.test(v):Number.isFinite(v)&&v>=+fields[i].min&&v<=+fields[i].max)
   apply(valid?data.values:styles.anime,valid&&data.on===true)
  },
  snapshot(){
   const values=fields.map(f=>f.type==='color'?f.value:+f.value)
   return !on&&values.every((v,i)=>v===styles.anime[i])?[]:[[lens?'sweep':'eyes',{on,values}]]
  }
 }
}

import * as T from 'three'

// Shoreline coverage in world space, shared with the wave shader.
export function shoreline(){
 const c=document.createElement('canvas');c.width=2048;c.height=1536
 const ctx=c.getContext('2d')
 ctx.fillStyle='#000';ctx.fillRect(0,0,c.width,c.height)
 ctx.setTransform(8,0,0,8,1024,1600)
 const map=new T.CanvasTexture(c);map.flipY=false
 return {ctx,map}
}
export function bedrock(scene,shore){
 let seed=984
 const rnd=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296
 const texels=new Uint8Array(256*256)
 for(let i=0;i<texels.length;i++)texels[i]=rnd()*256
 const grain=new T.DataTexture(texels,256,256,T.RedFormat)
 grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.generateMipmaps=true
 grain.minFilter=T.LinearMipmapLinearFilter;grain.magFilter=T.LinearFilter;grain.needsUpdate=true
 const xyz=[],rgb=[],idx=[]
 const {sin,cos,abs,pow,PI}=Math
 const sq=v=>Math.sign(v)*pow(abs(v),.76)
 function stone(x,y,z,w,h,d,color,angle=0){
  const detail=(abs(x)<63&&z>-105)||w>17
  const n=detail?(w>5?38:22):13
  let rows=detail?(w>5?19:10):7
  const a=rnd()*6,b=rnd()*6,k=rnd()*6
  const dx=cos(angle),dz=sin(angle),lean=(rnd()-.5)*.36
  const col=new T.Color(color).multiplyScalar(.81+.44*rnd())
  const start=xyz.length/3
  const shoreRow=Math.max(0,Math.min(rows-1,Math.round(((-2.8-y)/h+.35)*rows/1.35)))
  // Layers of alternating hardness cut back at different rates.
  for(let j=0;j<=rows;j++){
   let t=-.35+1.35*j/rows
   if(j===0)t=-1.15
   const line=shoreRow===j&&y+h> -2.9&&z<-10
   if(line)shore.ctx.beginPath()
   let step=(j%3===1?.043:-.013)+.026*sin(31*t+k)
   let base=pow(Math.max(.0001,1-pow(abs(t)*.999,2.65)),.46)
   if(j===0)base=.79
   if(j===rows)base=0
   if(h>7&&j===rows-1)t=.985
   const ledge=1-.093*Math.exp(-(((y+h*t+2.39)/.38)**2))
   for(let i=0;i<n;i++){
    let u=2*PI*i/n
    let joint=pow(Math.max(0,cos(7*u+a+t*.53)),18)
    let fac=base*(1+(ledge-1)*Math.min(1,3/w))*(1+.103*sin(3*u+a)+.092*sin(5*u+b)+.042*sin(12*u+k+t*3)+step*Math.min(1,4/w)-.109*joint+.051*(rnd()-.5))
    let X=w*(sq(cos(u))*fac+lean*t),Z=d*(sq(sin(u))*fac+.053*sin(t*3+a))
    let xx=x+X*dx+Z*dz,zz=z+Z*dx-X*dz
    if(abs(x)>60&&z<-10&&w>4){
      const limit=94-30*Math.min(1,Math.max(0,(-zz-18)/26))
      if(abs(xx)<limit)xx=Math.sign(x)*(limit+(abs(xx)-limit)*.075)
    }
    let yy=y+h*(t+.072*sin(u*2+k)*fac+.028*sin(5*u+a)*fac)+Math.min(w*.07,.7)*fac*cos(u+b)
    xyz.push(xx,yy,zz)
    let ao=(.81+.19*t)*(1-.36*joint+step*2.6)*(.93+.14*rnd())
    rgb.push(col.r*ao,col.g*ao,col.b*ao)
    if(line){if(i===0)shore.ctx.moveTo(xx,zz);else shore.ctx.lineTo(xx,zz)}
    if(j<rows){
     let p=start+j*n+i,q=start+j*n+(i+1)%n
     idx.push(p,p+n,q,q,p+n,q+n)
    }
   }
   if(line){shore.ctx.closePath();shore.ctx.fillStyle='#fff';shore.ctx.fill()}
  }
 }
 function finish(){
  shore.map.needsUpdate=true
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setIndex(idx);g.computeVertexNormals()
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.88})
  material.onBeforeCompile=s=>{
   s.uniforms.silt={value:grain}
   s.vertexShader='varying vec3 rockPos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n rockPos=position;')
   s.fragmentShader=`varying vec3 rockPos;
    uniform sampler2D silt;
    float grit(vec2 p){return texture2D(silt,p/256.).r-.5;}
    float layers(vec3 p){
     vec2 xy=vec2(p.x*.85+p.z*.61,p.y);
     float f=p.y+.081*p.x-.033*p.z+.12*sin(p.x*.52+p.z*.22)+.063*grit(xy*1.46)+.073*sin(p.z*2.8+p.x*1.55);
     float line=fract(f*1.64+.24*grit(vec2(f*1.8,.3)));
     float edge=smoothstep(.05,.21,line)*(1.-smoothstep(.8,1.,line));
     return .45*edge+.35*grit(xy*vec2(2.9,18.))+.27*grit(xy*vec2(9.,58.))+.35*grit(xy*3.6);
    }
   `+s.fragmentShader
   s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 P=rockPos;
    vec2 q=vec2(P.x*.9+P.z*.55,P.y)+vec2(grit(P.xz*1.26),grit(P.zy*1.62))*.26;
    float stoneH=layers(P);
    float salt=grit(q*4.)+.65*grit(P.xz*7.1)+.62*grit(q*28.)+.46*grit(P.yz*52.);
    float wet=1.-smoothstep(-2.63,-1.81,P.y+salt*.25);
    float stain=grit(q*vec2(6.3,.68))+.64*grit(q*vec2(13.,2.3));
    float crack=1.-smoothstep(.008,.066,abs(grit(q*vec2(1.15,.36))+.06*salt));
    float fleck=grit(q*1.5)+.3*grit(q*25.)+.52*grit(P.xz*2.);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.25,.222,.194),smoothstep(.03,.68,fleck)*.34);
    diffuseColor.rgb*=clamp(.91+stoneH*.95+salt*.47+stain*.25-crack*.36,.21,2.25);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.37,.45,.5),wet);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.58,.74,.37),smoothstep(.04,.48,stain+salt*.33)*(1.-smoothstep(.0,1.05,abs(P.y+1.9))));
   `).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(.92,.29,wet);')
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec3 tx=dFdx(-vViewPosition),ty=dFdy(-vViewPosition);
    vec3 bx=cross(ty,normal),by=cross(normal,tx);
    float det=dot(tx,bx);
    vec2 dh=vec2(dFdx(stoneH+.25*salt),dFdy(stoneH+.25*salt));
    normal=normalize(normal-.046*sign(det)*(dh.x*bx+dh.y*by)/max(.000001,abs(det)));
   `).replace('#include <opaque_fragment>',`
    outgoingLight*=.86+.14*smoothstep(-2.72,-1.15,P.y);
    #include <opaque_fragment>`)
  }
  // Keep eroded edges sharp while allowing smooth transitions across strata.
  const m=new T.Mesh(g,material);m.name='Wave cut platforms';m.receiveShadow=true;scene.add(m)
 }
 return {stone,finish,rnd}
}

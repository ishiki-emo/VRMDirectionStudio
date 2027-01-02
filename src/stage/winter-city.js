import * as T from 'three'
import {builder,random,painted,cutout,scatter,linear} from './winter-kit.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import skyFile from '../../assets/winter-sky.webp'

// The studio is on the third floor. Street level is 12 m below its floor.
const ground=-12
// Sun direction inside the source panorama, in equirectangular azimuth.
const panoramaSun=(.5947-.5)*Math.PI*2

// Upper hemisphere of a CC0 HDRI (Poly Haven, kloofendal_48d_partly_cloudy_puresky), stored as sqrt(c/(1+c)). This keeps values
// far above white for lighting while the file stays small enough to embed.
export async function winterSky(sun){
 const image=new Image()
 image.src=skyFile;await image.decode()
 const map=new T.Texture(image)
 map.wrapS=T.RepeatWrapping;map.minFilter=map.magFilter=T.LinearFilter;map.generateMipmaps=false;map.needsUpdate=true
 const mat=new T.ShaderMaterial({
  uniforms:{map:{value:map},turn:{value:0}},side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec3 ray;
   void main(){ray=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}`,
  fragmentShader:`uniform sampler2D map;uniform float turn;varying vec3 ray;
   void main(){
    vec3 d=normalize(ray);
    float alt=asin(clamp(d.y,-1.,1.));
    // 1024 rows span the full sphere; only the first 528 are stored.
    float row=(1.5707963-max(alt,-.045))/3.1415927*1024.;
    vec2 uv=vec2((atan(d.z,d.x)+turn)/6.2831853+.5,1.-row/528.);
    vec3 e=textureLod(map,uv,0.).rgb;e*=e;
    vec3 c=min(e/(1.002-e),vec3(60.));
    // Cold, thin air: slightly lifted blue and pale haze over the skyline.
    float y=dot(c,vec3(.2126,.7152,.0722));
    c=mix(c,vec3(y)*vec3(.93,1.,1.1),.1)*vec3(1.5,1.66,1.68);
    c=mix(c,vec3(.80,.93,1.08),.62*exp(-max(alt,0.)*13.));
    if(alt<0.)c=mix(c,vec3(.70,.77,.86),smoothstep(0.,-.12,alt));
    gl_FragColor=vec4(c,1.);
   }`
 })
 const mesh=new T.Mesh(new T.BoxGeometry(2,2,2),mat)
 mesh.frustumCulled=false;mesh.renderOrder=900
 mesh.onBeforeRender=()=>{mat.uniforms.turn.value=panoramaSun-Math.atan2(sun.z,sun.x)}
 return mesh
}

// Outdoor light: a private sun shadow map, blue skylight, and haze that glows
// towards the sun. The room's own shadow map and probe never reach the street.
const extent=330,centre=new T.Vector3(-75,ground,-150)
const depth=new T.WebGLRenderTarget(2048,2048,{depthTexture:new T.DepthTexture(2048,2048,T.UnsignedIntType)})
const day={shade:{value:depth.depthTexture},shadeMatrix:{value:new T.Matrix4()},daySun:{value:new T.Vector3(0,1,0)}}
function outdoor(mat,{glass,snow}={}){
 mat.userData.far=true
 if(glass)mat.userData.uniforms={glassMap:{value:glass}}
 const prior=mat.onBeforeCompile.bind(mat),key=mat.customProgramCacheKey.bind(mat)
 mat.customProgramCacheKey=()=>'winter-day'+!!glass+!!snow+(mat.userData.cards?'c':'')+(mat.alphaTest?key():'')
 mat.onBeforeCompile=(s,r)=>{
  prior(s,r);Object.assign(s.uniforms,day,mat.userData.uniforms)
  s.vertexShader='varying vec3 vDayAt,vDayN;\n'+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
   vec4 dayAt=vec4(transformed,1.);vec3 dayN=objectNormal;
   #ifdef USE_INSTANCING
    dayAt=instanceMatrix*dayAt;dayN=mat3(instanceMatrix)*dayN;
   #endif
   vDayAt=(modelMatrix*dayAt).xyz;vDayN=dayN;`)
  s.fragmentShader=`varying vec3 vDayAt,vDayN;uniform sampler2D shade;uniform mat4 shadeMatrix;uniform vec3 daySun;
   ${glass?'uniform sampler2D glassMap;':''}
   float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   float soft2(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(hash2(i),hash2(i+vec2(1.,0.)),f.x),mix(hash2(i+vec2(0.,1.)),hash2(i+1.),f.x),f.y);}
   float dayShadow(vec3 at){
    vec4 q=shadeMatrix*vec4(at,1.);vec3 p=q.xyz*.5+.5;
    if(any(lessThan(p,vec3(0.)))||any(greaterThan(p,vec3(1.))))return 1.;
    float sum=0.;
    for(int i=0;i<9;i++){vec2 o=vec2(float(i%3)-1.,float(i/3)-1.)*1.3/2048.;sum+=step(p.z-.0016,textureLod(shade,p.xy+o,0.).r);}
    return sum/9.;
   }
   vec3 daySky(vec3 d){
    float cloud=soft2(d.xz/(abs(d.y)+.25)*2.1)*.65+soft2(d.xz/(abs(d.y)+.25)*5.)*.35;
    vec3 c=mix(vec3(.92,1.02,1.14),vec3(.34,.55,.95),sqrt(clamp(d.y,0.,1.)));
    return mix(c,vec3(1.15),smoothstep(.45,.8,cloud)*.6)+vec3(1.,.72,.42)*pow(max(dot(d,daySun),0.),24.)*2.;
   }
   `+s.fragmentShader
   .replace('#include <lights_fragment_maps>',`
    vec3 dayNormal=normalize(vDayN);
    float skyward=dayNormal.y*.5+.5;
    irradiance=mix(vec3(.62,.70,.86),vec3(1.16,1.36,1.72),skyward)*2.5;
    irradiance*=mix(.5,1.,smoothstep(-13.,10.,vDayAt.y+dayNormal.y*22.));
    iblIrradiance=vec3(0.);`)
   .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    reflectedLight.directDiffuse*=dayShadow(vDayAt+dayNormal*.35);`)
   .replace('#include <fog_fragment>',`
    vec3 toward=vDayAt-cameraPosition;float far=length(toward);toward/=far;
    ${glass?`vec4 pane=texture2D(glassMap,vMapUv);
     if(pane.r>.02){
      vec3 dn=normalize(vDayN+(vec3(hash2(floor(vMapUv*8.)),hash2(floor(vMapUv*8.)+7.),0.)-.5)*.05);
      vec3 rd=reflect(toward,dn);float f=.16+.84*pow(1.-clamp(dot(-toward,dn),0.,1.),4.);
      gl_FragColor.rgb=mix(gl_FragColor.rgb,daySky(vec3(rd.x,abs(rd.y)+.04,rd.z))*.9,pane.r*f);
     }`:''}
    float thick=.8-.8*exp(-far*.00115*exp(-max(0.,(vDayAt.y+12.)*.5)*.0035));
    vec3 air=mix(vec3(.66,.82,1.04),vec3(1.16,1.08,.99),pow(max(dot(toward,daySun)*.5+.5,0.),7.));
    gl_FragColor.rgb=mix(gl_FragColor.rgb,air,thick);`)
  if(snow)s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float drift=soft2(vDayAt.xz*.09)*.55+soft2(vDayAt.xz*.41)*.3+soft2(vDayAt.xz*2.3)*.15;
    diffuseColor.rgb*=mix(vec3(.80,.84,.90),vec3(1.),smoothstep(.2,.7,drift));`)
 }
 return mat
}

const shift=(hex,k)=>'#'+new T.Color(hex).multiplyScalar(k).getHexString()
// One tile is always 16 x 16 m, painted with recesses, blinds and snowy sills.
// A second map marks the glass, which reflects the sky in the shader.
function facade(seed,{wall,cols,rows,kind='window',lit=.05,frame='#d8d6d0'}){
 const paint=mask=>painted(1024,1024,(c,w,h)=>{
  const r=random(seed),a=w/cols,b=h/rows
  c.fillStyle=mask?'#000':wall;c.fillRect(0,0,w,h)
  if(!mask){
   for(let i=0;i<2600;i++){c.fillStyle=r()<.5?'rgba(20,24,34,.035)':'rgba(255,255,255,.04)';c.fillRect(r()*w,r()*h,4+r()*70,2+r()*16)}
   if(kind==='brick'){c.fillStyle='rgba(240,225,210,.09)';for(let y=0;y<h;y+=8)c.fillRect(0,y,w,1.4)}
   if(kind==='panel'){c.fillStyle='rgba(20,28,40,.24)';for(let i=0;i<cols;i++)c.fillRect(i*a,0,2.5,h);for(let j=0;j<rows;j++)c.fillRect(0,j*b,w,2.5)}
  }
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const curtain=kind==='curtain',x=i*a+(curtain?3:a*.19),y=j*b+(curtain?b*.02:b*.2),W=a-(curtain?6:a*.38),H=b*(curtain?.76:.58)
   const q=[r(),r(),r(),r()]
   if(mask){c.fillStyle='#fff';c.fillRect(x,y,W,H)}
   else{
    const warm=q[0]<lit,g=c.createLinearGradient(0,y,0,y+H)
    g.addColorStop(0,warm?'#a87a45':'#1c2530');g.addColorStop(1,warm?'#f0c98c':'#3a4756');c.fillStyle=g;c.fillRect(x,y,W,H)
    if(q[1]<.5){c.fillStyle='rgba(222,220,212,'+(.3+q[2]*.4)+')';c.fillRect(x,y,W,H*(.15+q[3]*.55))}
    else if(q[1]<.72){c.fillStyle='rgba(214,208,196,.5)';c.fillRect(x,y,W*.2,H);c.fillRect(x+W*.8,y,W*.2,H)}
    // Reveal shadow under the lintel and along one jamb.
    c.fillStyle='rgba(6,10,18,.5)';c.fillRect(x,y,W,curtain?3:H*.07);c.fillRect(x,y,curtain?2:W*.05,H)
   }
   c.fillStyle=mask?'#000':frame
   if(!curtain){c.fillRect(x+W/2-2,y,4,H);c.fillRect(x,y+H*.3,W,3);c.lineWidth=5;c.strokeStyle=mask?'#000':frame;c.strokeRect(x,y,W,H)}
   if(!mask&&!curtain){c.fillStyle=shift(wall,.62);c.fillRect(x-6,y+H+9,W+12,5);c.fillStyle='#eef3fb';c.fillRect(x-7,y+H+2,W+14,8)}
   if(!mask&&kind==='balcony'&&(i+j)%2){
    c.fillStyle='rgba(12,16,24,.42)';c.fillRect(i*a+a*.05,j*b+b*.9,a*.9,b*.09)
    c.fillStyle='rgba(196,210,222,.85)';c.fillRect(i*a+a*.05,j*b+b*.6,a*.9,b*.28);c.fillStyle='#e9eef5';c.fillRect(i*a+a*.05,j*b+b*.585,a*.9,5)
   }
  }
  if(!mask&&kind==='curtain')for(let j=0;j<rows;j++){c.fillStyle=shift(wall,1.12);c.fillRect(0,j*b+b*.8,w,b*.18);c.fillStyle='rgba(10,16,26,.4)';c.fillRect(0,j*b,w,5)}
 },!mask)
 return {map:paint(false),glass:paint(true)}
}

export function winterCity(room,sun){
 const group=new T.Group();room.add(group)
 const rnd=random(2512),pick=a=>a[Math.floor(rnd()*a.length)],V=T.Vector3
 const {box,cyl,ball,add,rod,finish}=builder(rnd)
 const far=(o={},extra)=>outdoor(new T.MeshLambertMaterial({vertexColors:true,...o}),extra)
 const plain=far(),field=far({},{snow:true}),snow=0xf0f4fb
 const styles=[
  {wall:'#cfc6b8',cols:5,rows:5,kind:'balcony'},
  {wall:'#5d6e7e',cols:10,rows:4,kind:'curtain',lit:.03},
  {wall:'#8d5f4d',cols:5,rows:5,kind:'brick',lit:.08,frame:'#e6dfd4'},
  {wall:'#a9b0b6',cols:6,rows:4,kind:'panel',frame:'#3d454d'},
  {wall:'#b89f7c',cols:4,rows:5,kind:'window',lit:.07,frame:'#f0e8da'},
  {wall:'#39444e',cols:8,rows:5,kind:'curtain',lit:.05}
 ].map((s,i)=>{const f=facade(40+i,s),m=far({map:f.map},{glass:f.glass});Object.assign(m.userData,{metres:[16,16],upright:true});return m})
 const bright=x=>new T.Color(x,x,x*1.02)

 // Snow field, a boulevard running away from the studio and one cross street.
 box(0,ground-.5,-300,3200,1,3200,field,0xf1f5fb)
 const road=0x4a525c,walk=0xa3abb6
 box(17,ground+.03,-250,15,.06,470,plain,road);box(17,ground+.02,-250,23,.05,470,plain,walk)
 box(-150,ground+.04,-112,480,.06,11,plain,road);box(-150,ground+.03,-112,480,.05,18,plain,walk)
 for(let z=-30;z>-450;z-=9)if(Math.abs(z+112)>8)box(17,ground+.08,z,.24,.03,4,plain,0xf0f2f4)
 for(let x=-330;x<70;x+=9)if(Math.abs(x-17)>12)box(x,ground+.09,-112,4,.03,.24,plain,0xf0f2f4)
 for(let i=0;i<7;i++)for(const z of [-101,-123])box(12+i*1.7,ground+.09,z,.8,.03,3.4,plain,0xf2f4f6)
 // Trodden paths in the park.
 for(const [x,z,w,r] of [[-28,-62,96,.42],[-34,-66,88,-.5],[-60,-40,110,.05]])box(x,ground+.03,z,w,.05,2.6,plain,0xd3dbe6,r)

 for(const e of [-5.2,-1.7,1.7,5.2])box(17+e,ground+.075,-250,.9,.02,470,plain,0x3b434d)
 for(const e of [-7.2,7.2])box(17+e,ground+.14,-250,1.1,.24,470,field,0xdde3ec)
 function block(x,z,w,d,h,style,ry,near){
  const tint=bright(.86+rnd()*.26),c=Math.cos(ry),s=Math.sin(ry),at=(a,b)=>[x+a*c+b*s,z-a*s+b*c]
  // Upper floors step back on some buildings, so roofs overlap in layers.
  const step=h>20&&rnd()<.55?.74+rnd()*.12:0,body=step?h*(.66+rnd()*.14):h
  box(x,ground+body/2,z,w,body,d,styles[style],tint,ry)
  const top=(y,W,D)=>{
   for(const [a,b,p,q] of [[0,D/2,W+.5,.45],[0,-D/2,W+.5,.45],[W/2,0,.45,D+.5],[-W/2,0,.45,D+.5]]){const [i,j]=at(a,b);box(i,ground+y+.35,j,p,1.1,q,plain,0x8d959e,ry);box(i,ground+y+.98,j,p+.12,.2,q+.12,plain,snow,ry)}
   box(x,ground+y+.12,z,W,.3,D,plain,snow,ry)
  }
  top(body,w,d);if(step){box(x,ground+(body+h)/2,z,w*step,h-body,d*step,styles[style],tint,ry);top(h,w*step,d*step)}
  const W=step?w*step:w,D=step?d*step:d
  if(h<40){
   box(x,ground+2.1,z,w+.4,4.2,d+.4,plain,pick([0x4c4540,0x39434c,0x5d5349,0x434c45]),ry)
   const n=Math.floor(w/4)
   for(let i=0;i<n;i++){const [a,b]=at((i+.5-n/2)*w/n,d/2+.24);box(a,ground+1.9,b,w/n*.78,2.9,.1,plain,rnd()<.45?new T.Color(1.5,1.08,.62):0x2a343e,ry)}
   const [a,b]=at(0,d/2+.8);box(a,ground+4.1,b,w+.6,.24,1.7,plain,0x5b636b,ry);box(a,ground+4.3,b,w+.7,.18,1.8,plain,snow,ry)
  }
  // Real slab edges and piers on the first streets give a sharp silhouette.
  if(near){
   for(let y=7.4;y<body-1;y+=3.2)box(x,ground+y,z,w+.44,.26,d+.44,plain,0xc3c7ca,ry)
   for(const e of [-1,1]){const [a,b]=at(e*w/2,d/2);box(a,ground+body/2,b,.7,body,.7,plain,0xb4b6b6,ry)}
  }
  for(let i=0;i<3+rnd()*3;i++){
   const [a,b]=at((rnd()-.5)*W*.66,(rnd()-.5)*D*.66),s=1.2+rnd()*2.6,t=1+rnd()*1.8
   box(a,ground+h+.3+t/2,b,s,t,s*.8,plain,pick([0x7e8790,0x99a1a8,0x5f6972]),ry);box(a,ground+h+.4+t,b,s+.2,.22,s*.8+.2,plain,snow,ry)
  }
  if(rnd()<.3)cyl(x,ground+h+4.4,z,.09,8,plain,0x59636d,.12,5)
 }
 const open=(x,z,r)=>Math.abs(x-17)>12+r&&Math.abs(z+112)>10+r
 // Low streets, mid-rises and a few towers fading into the air.
 for(const [r0,r1,step,lo,hi] of [[126,150,25,11,20],[178,212,29,15,27],[248,300,33,19,37],[340,410,42,24,50]])
  for(let s=-2.05*r0;s<.95*r0;s+=step){
   const a=s/r0,r=r0+rnd()*(r1-r0),x=r*Math.sin(a),z=-r*Math.cos(a),w=step*(.6+rnd()*.22),d=13+rnd()*9
   if(open(x,z,w*.62))block(x,z,w,d,lo+rnd()*(hi-lo),Math.floor(rnd()*6),-a+(rnd()-.5)*.1,r0<200)
  }
 for(const [a,r,h,w,s] of [[-1.62,560,98,34,1],[-1.18,620,121,30,3],[-.86,520,80,38,1],[-.57,700,144,34,1],[-.44,590,92,28,3],[-.2,760,115,36,1],[.19,640,130,32,3],[.36,560,85,36,1],[.55,700,123,30,1]]){
  const x=r*Math.sin(a),z=-r*Math.cos(a)
  box(x,ground+h/2,z,w,h,w*.8,styles[s===3&&h>90?5:s],bright(1),-a+.2);box(x,ground+h+.4,z,w+.6,1.4,w*.8+.6,plain,0x9aa4ae,-a+.2)
  box(x,ground+h+7,z,w*.34,11,w*.3,plain,0xb9c5d2,-a+.2);cyl(x,ground+h+22,z,.4,22,plain,0xa4b0bd,.4,5)
 }
 // A little clock tower closes the park and gives the skyline a landmark.
 {
  const x=-58,z=-136
  box(x,ground+13,z,7,26,7,styles[4],bright(1.15));box(x,ground+26.3,z,8.2,.8,8.2,plain,0xf5efe4)
  box(x,ground+29.5,z,6,6,6,plain,0xe9dcc6);box(x,ground+32.8,z,7.2,.6,7.2,plain,snow)
  add(new T.ConeGeometry(4.9,10,4),plain,x,ground+38,z,p=>p.y>-1.5&&p.y<9?0xe3ebf5:0x587068,Math.PI/4)
  ball(x,ground+43.5,z,.45,plain,0xdca94c)
  for(const [dx,dz,ry] of [[0,3.06,0],[3.06,0,Math.PI/2]]){
   add(new T.CircleGeometry(2.1,28),plain,x+dx,ground+29.6,z+dz,0xffffff,ry)
   add(new T.RingGeometry(2.05,2.4,28),plain,x+dx*1.004,ground+29.6,z+dz*1.004,0xb98a3c,ry)
   add(new T.PlaneGeometry(.2,1.5),plain,x+dx*1.01+(ry?0:.25),ground+30.1,z+dz*1.01-(ry?.25:0),0x2b3440,ry,0,-.45)
   add(new T.PlaneGeometry(.26,1.1),plain,x+dx*1.01-(ry?0:.45),ground+29.8,z+dz*1.01+(ry?.45:0),0x2b3440,ry,0,1.15)
  }
 }
 // Boulevard lamps, benches and parked snow.
 for(let z=-24;z>-330;z-=26)for(const x of [6.6,27.4]){
  if(Math.abs(z+112)<9)continue
  cyl(x,ground+3,z,.07,6,plain,0x4d5b63,.1,6);box(x+(x<17?.6:-.6),ground+5.95,z,1.4,.09,.1,plain,0x4d5b63)
  ball(x+(x<17?1.2:-1.2),ground+5.75,z,.26,plain,0xfff2d4,.26,8);box(x,ground+6.08,z,1.4,.09,.24,plain,snow)
 }
 for(let i=0;i<9;i++)box(-8-i*8,ground+.5,-45-rnd()*2,2,.12,.6,plain,0x8b6b51),box(-8-i*8,ground+.62,-45.4,2,.16,.6,plain,snow)

 // Firs are three crossed cards, painted branch by branch with snow on top.
 const needles=cutout(512,1024,[60,84,76],c=>{
  const r2=random(77);c.lineCap='round'
  c.strokeStyle='#4b4038';c.lineWidth=13;c.beginPath();c.moveTo(256,1016);c.lineTo(256,60);c.stroke()
  for(let k=0;k<62;k++){
   const t=k/62,y=944-t*886,reach=196*(1-t)**.8*(k%5?1:1.16)+3
   for(const e of [-1,1]){
    const l=reach*(.68+r2()*.4),drop=l*(.32-.3*t)+r2()*10,n=Math.ceil(l/3.6)
    for(let pass=0;pass<2;pass++)for(let i=0;i<n;i++){
     const u=i/n,x=256+e*l*u,yy=y+drop*u*u-(1-u)*6,len=(17+r2()*15)*(1-.35*u)*(.3+.7*Math.min(1,(1-t)*3))
     if(!pass){c.strokeStyle=['#1c352c','#28483b','#345848','#223f35'][Math.floor(r2()*4)];c.lineWidth=2.8;for(const s of [.7,1.7]){c.beginPath();c.moveTo(x,yy);c.lineTo(x+e*Math.sin(s)*len,yy+Math.cos(s)*len);c.stroke()}}
     else if(u>.1&&r2()<.3+.55*u){c.strokeStyle=['#f4f8fd','#dfe8f3','#c6d4e4'][Math.floor(r2()*3)];c.lineWidth=(2.5+r2()*4.4)*(.4+.6*Math.min(1,(1-t)*3));c.beginPath();c.moveTo(x-e*3,yy-3);c.lineTo(x+e*(5+r2()*9),yy-2+r2()*4);c.stroke()}
    }
   }
  }
 })
 const card=new T.PlaneGeometry(4.4,8.8).translate(0,4.3,0)
 {const n=card.attributes.normal,p=card.attributes.position;for(let i=0;i<n.count;i++){const q=new V(p.getX(i)*.4,.62,.35).normalize();n.setXYZ(i,q.x,q.y,q.z)}}
 const fir=mergeGeometries([0,1,2].map(i=>card.clone().rotateY(i*Math.PI/3)))
 const firs=[],bare=[]
 const inPark=(x,z)=>x<3.5&&z>-100&&!(Math.hypot(x+20,z+56)<11)
 for(let i=0;i<340;i++){
  const a=-1.95+rnd()*2.05,r=24+rnd()*92,x=r*Math.sin(a),z=-r*Math.cos(a)
  if(!inPark(x,z)||r<33&&rnd()<.5)continue
  if(rnd()<.42)firs.push({at:[x,ground-.2,z],ry:rnd()*6,scale:.72+rnd()*.72})
  else bare.push({at:[x,ground,z],ry:rnd()*3,scale:.75+rnd()*.5})
 }
 for(let z=-34;z>-330;z-=13)for(const x of [4.4,30])if(Math.abs(z+112)>10)bare.push({at:[x,ground,z],ry:rnd()*3,scale:.72+rnd()*.2})
 const cards=o=>{const m=new T.MeshLambertMaterial({alphaTest:.34,side:T.DoubleSide,...o});steady(m);return outdoor(m)}
 const firMat=cards({map:needles});scatter(group,fir,firMat,firs.map(f=>({...f,color:bright(.82+rnd()*.3)})))
 const branches=cutout(1024,1024,[134,132,132],c=>{
  c.scale(2,2)
  const r2=random(9);c.lineCap='round'
  const grow=(x,y,a,l,w)=>{
   if(w<.34)return
   const X=x+Math.sin(a)*l,Y=y-Math.cos(a)*l
   c.strokeStyle=w>7?'#4c4541':w>2?'#625c59':r2()<.42?'#e6ebf1':'#7a7672';c.lineWidth=w*.8
   c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+Math.sin(a+.15)*l*.5,y-Math.cos(a+.15)*l*.5,X,Y);c.stroke()
   if(w>2){c.strokeStyle='#eef3fa';c.lineWidth=w*.28;c.beginPath();c.moveTo(x-w*.25,y);c.lineTo(X-w*.25,Y);c.stroke()}
   const n=w>5?3:2+(r2()<.6)
   for(let i=0;i<n;i++)grow(X,Y,a+(i-(n-1)/2)*(.52+r2()*.2)+(r2()-.5)*.26,l*(.7+r2()*.15),w*.6)
  }
  grow(256,510,0,106,16)
 })
 const cross=new T.PlaneGeometry(9.4,9.4).translate(0,4.65,0)
 const crossed=mergeGeometries([0,1,2].map(i=>cross.clone().rotateY(i*Math.PI/3)))
 for(let i=0,a=crossed.attributes.normal;i<a.count;i++)a.setXYZ(i,0,1,0)
 const bareMat=cards({map:branches,alphaTest:.26})
 scatter(group,crossed,bareMat,bare.map(f=>({...f,color:bright(.85+rnd()*.35)})))

 // The town's own Christmas tree on the plaza.
 cyl(-20,ground+.12,-56,9,.24,plain,0xd9dfe8,9,32);cyl(-20,ground+.6,-56,2.4,.9,plain,0xa33a35,2.4,16)
 const plaza=scatter(group,mergeGeometries([fir,fir.clone().rotateY(.5)]),firMat,[{at:[-20,ground+.4,-56],scale:[1.72,1.66,1.72]}])
 plaza.renderOrder=1
 const beads=[],colors=[0xd43a37,0xf4c45d,0xffffff,0xe8a33b]
 for(let i=0;i<320;i++){
  const t=i/320,a=i*2.39996,r=3.3*(1-t)+.2
  beads.push({at:[-20+r*Math.cos(a),ground+2.9+t*11.4,-56+r*Math.sin(a)],scale:.09+rnd()*.07,color:colors[i%4]})
 }
 scatter(group,new T.IcosahedronGeometry(1,1),new T.MeshBasicMaterial({color:new T.Color(1.7,1.45,1.15)}),beads)
 add(new T.OctahedronGeometry(.7),plain,-20,ground+15.2,-56,new T.Color(3,2.1,.8))

 // Alpine range: ridged noise with real normals, rock showing on steep faces.
 {
  const hash=(x,y)=>{const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s)}
  const noise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y);let u=x-i,v=y-j;u*=u*(3-2*u);v*=v*(3-2*v);return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v}
  const ridge=(x,y)=>{let h=0,k=.5,f=1,w=1;for(let i=0;i<6;i++){let n=1-Math.abs(noise(x*f+i*17,y*f+i*9)*2-1);n*=n*w;w=Math.min(1,n*1.7);h+=n*k;k*=.52;f*=2.07}return h}
  const N=200,M=16,pos=[],index=[]
  for(let i=0;i<=N;i++)for(let j=0;j<=M;j++){
   const a=-2.3+i/N*3.7,t=j/M,r=1900+t*1900,x=r*Math.sin(a),z=-r*Math.cos(a)
   pos.push(x,ground+T.MathUtils.smoothstep(t,0,.72)*(90+ridge(x*.00105+5,z*.00105)*820)*(1-.35*T.MathUtils.smoothstep(t,.8,1)),z)
   if(i<N&&j<M){const k=i*(M+1)+j;index.push(k,k+M+1,k+1,k+1,k+M+1,k+M+2)}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(index);g.computeVertexNormals()
  const n=g.attributes.normal,rgb=[]
  if(n.getY(200)<0){g.setIndex(index.map((_,i)=>index[i-i%3+[0,2,1][i%3]]));g.computeVertexNormals()}
  for(let i=0;i<n.count;i++)linear(0x59697f).clone().lerp(linear(0xf6f9ff),T.MathUtils.smoothstep(n.getY(i)+.1*hash(i,3),.62,.82)).toArray(rgb,i*3)
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  const m=new T.Mesh(g,far({side:T.DoubleSide}));m.frustumCulled=false;m.userData.noShade=true;group.add(m)
 }
 finish(group)

 // Cars follow the time value, so export and seeking show the same traffic.
 const part=(g,c)=>{g.setAttribute('color',new T.Float32BufferAttribute(Array(g.attributes.position.count).fill([c,c,c]).flat(),3));return g}
 const body=mergeGeometries([part(new T.BoxGeometry(1.8,.62,4.4).translate(0,.72,0),1),part(new T.BoxGeometry(1.6,.5,2.3).translate(0,1.26,-.1),.07),part(new T.BoxGeometry(1.5,.08,1.9).translate(0,1.54,-.1),1),...[-1.35,1.35].map(z=>part(new T.BoxGeometry(1.84,.6,.66).translate(0,.32,z),.03))])
 const paint=[0xd8dde3,0x9f3b38,0x49647f,0xf3f4f5,0x5b646d,0xc9b488,0x3f5f58]
 const cars=Array.from({length:16},(_,i)=>({at:[0,ground+.05,0],color:paint[i%7],lane:i%4,start:rnd()*400,speed:7.4+(i%4)*.8}))
 const traffic=scatter(group,body,far(),cars);traffic.frustumCulled=false
 const roofs=scatter(group,new T.BoxGeometry(1.45,.12,2).translate(0,1.66,-.1),far(),cars.map(c=>({...c,color:snow})));roofs.frustumCulled=false
 const car=new T.Object3D()

 // Sparse flakes catching the sun. Quads use metres, independent of resolution.
 const quad=new T.InstancedBufferGeometry();quad.index=new T.PlaneGeometry(1,1).index
 quad.setAttribute('position',new T.PlaneGeometry(1,1).attributes.position)
 const flakes=[]
 while(flakes.length<620*4){
  const near=rnd()<.45,x=near?-24+rnd()*36:-60+rnd()*90,z=near?-5.9-rnd()*13:-20-rnd()*46
  if(x<-7.4||z<-5.8)flakes.push(x,rnd()*22,z,rnd())
 }
 for(let i=0;i<160;i++)flakes.push(-7.5-rnd()*14,rnd()*22,-5+rnd()*9,rnd())
 quad.setAttribute('flake',new T.InstancedBufferAttribute(new Float32Array(flakes),4));quad.instanceCount=flakes.length/4
 const seconds={value:0}
 const snowfall=new T.Mesh(quad,new T.ShaderMaterial({
  uniforms:{seconds},transparent:true,depthWrite:false,
  vertexShader:`attribute vec4 flake;uniform float seconds;varying vec2 q;varying float a;
   void main(){
    q=position.xy*2.;float s=flake.w;vec3 p=flake.xyz;
    p.y=mod(flake.y-seconds*(.42+.34*s),22.)-9.;
    float sway=seconds*(.35+.4*s)+s*61.;
    p.x-=.32+.3*sin(sway);p.z-=.3+.28*cos(sway*.83);
    vec4 v=viewMatrix*vec4(p,1.);
    a=(.35+.5*fract(s*17.))*smoothstep(-9.,-6.5,p.y)*(1.-smoothstep(10.,13.,p.y));
    v.xy+=position.xy*(.024+.026*fract(s*7.))*(1.+max(0.,-v.z-14.)*.03);
    gl_Position=projectionMatrix*v;
   }`,
  fragmentShader:`varying vec2 q;varying float a;void main(){float r=dot(q,q);if(r>1.)discard;gl_FragColor=vec4(vec3(1.5,1.56,1.65),a*(1.-r));}`
 }))
 snowfall.frustumCulled=false;group.add(snowfall)
 const sunCam=new T.OrthographicCamera(-extent,extent,extent,-extent,1,1700),solid=new T.MeshBasicMaterial({side:T.DoubleSide}),old=new T.Color()
 function shade(renderer){
  day.daySun.value.copy(sun);sunCam.position.copy(centre).addScaledVector(sun,850);sunCam.lookAt(centre);sunCam.updateMatrixWorld()
  day.shadeMatrix.value.multiplyMatrices(sunCam.projectionMatrix,sunCam.matrixWorldInverse)
  const swap=[],hide=[]
  group.traverse(o=>{if(!o.isMesh||!o.visible)return;if(!o.material.userData.far||o.userData.noShade||o===traffic||o===roofs){hide.push(o);o.visible=false}else{swap.push([o,o.material]);o.material=o.material.alphaTest?o.material.userData.flat??=new T.MeshBasicMaterial({map:o.material.map,alphaTest:.3,side:T.DoubleSide}):solid}})
  const target=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate,parent=group.visible
  group.visible=true;renderer.shadowMap.autoUpdate=false
  renderer.setRenderTarget(depth);renderer.clear();renderer.render(group,sunCam);renderer.setRenderTarget(target)
  renderer.shadowMap.autoUpdate=auto;group.visible=parent
  swap.forEach(([o,m])=>o.material=m);hide.forEach(o=>o.visible=true)
 }
 return {shade,animate:t=>{
  seconds.value=t
  cars.forEach((c,i)=>{
   const way=c.lane%2?1:-1,s=((c.start+t*c.speed)%420+420)%420
   if(c.lane<2){car.position.set(17+way*3.4,ground+.05,way>0?-25-s:-445+s);car.rotation.y=0}
   else{car.position.set(way>0?-350+s:70-s,ground+.05,-112+way*2.6);car.rotation.y=Math.PI/2}
   car.updateMatrix();traffic.setMatrixAt(i,car.matrix);roofs.setMatrixAt(i,car.matrix)
  })
  traffic.instanceMatrix.needsUpdate=roofs.instanceMatrix.needsUpdate=true
 }}
}

// Preserve the coverage of alpha-tested foliage in smaller mip levels, and
// keep authored normals on back faces instead of flipping them.
export function steady(mat){
 mat.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader
   .replace('#include <alphatest_fragment>',`
    vec2 texel=vMapUv*vec2(textureSize(map,0));
    vec2 ax=dFdx(texel),ay=dFdy(texel);
    diffuseColor.a*=1.+.28*max(0.,.5*log2(max(dot(ax,ax),dot(ay,ay))));
    #include <alphatest_fragment>`)
   .replace('#include <normal_fragment_begin>',`vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;`)
 }
 mat.customProgramCacheKey=()=>'winter-foliage'
}

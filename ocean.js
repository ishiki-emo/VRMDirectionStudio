import * as T from 'three'
import {lobbyTime} from './lobby-time.js';

// A periodic wind-wave spectrum. RG store the height derivatives, B the
// actual surface, and alpha an independent noise field for cloud density.
function spectrum(){
  let state=439295;
  const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  const n=256, pixels=new Uint8Array(n*n*4), waves=[];
  for(let w=0;w<50;w++){
    const f=4+14*random()**2, angle=(random()-.5)*2.25+.2;
    waves.push([Math.round(Math.sin(angle)*f),Math.round(Math.cos(angle)*f),random()*6.283185,1/f]);
  }
  const sin=new Float32Array(n),cos=new Float32Array(n);
  for(let i=0;i<n;i++){sin[i]=Math.sin(i*2*Math.PI/n);cos[i]=Math.cos(i*2*Math.PI/n)}
  const sat=x=>Math.min(255,Math.max(0,128+x));
  for(let j=0,p=0;j<n;j++)for(let i=0;i<n;i++){
    let a=0,b=0,h=0;
    for(let k=0;k<waves.length;k++){
      const wave=waves[k],u=wave[0],v=wave[1],l=(i*u+j*v+wave[2]*40.74)&255;
      const slope=cos[l]*wave[3];
      a+=slope*u;b+=slope*v;h+=sin[l]*wave[3];
    }
    pixels[p++]=sat(11*a);pixels[p++]=sat(10*b);pixels[p++]=sat(47*h);pixels[p++]=random()*256;
  }
  const tex=new T.DataTexture(pixels,n,n);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.anisotropy=4; tex.generateMipmaps=true; tex.needsUpdate=true;
  return tex;
}

const atmosphere=`
  uniform sampler2D field;
  uniform float seconds;
  uniform vec3 sunDir, mist;
  float noise2(vec2 p){return texture2D(field,p/256.).a;}
  float density(vec2 q){
    mat2 rot=mat2(1.57,1.34,-1.34,1.57);
    float f=0.;
    float scale=.52;
    for(int i=0;i<6;i++){
      f+=noise2(q)*scale;
      q=rot*q+17.63;
      scale*=.5;
    }
    return f;
  }
  vec3 air(vec3 d){
    float y=max(d.y,0.);
    float m=max(dot(sunDir,d),0.);
    float dist=length(sunDir-d);
    float day=smoothstep(.13,.73,sunDir.y);vec3 zenith=mix(vec3(.019,.093,.27),vec3(.032,.205,.49),day);
    vec3 middle=mix(vec3(.115,.252,.438),vec3(.26,.51,.88),day);
    vec3 horizon=mix(mist,mix(vec3(1.36,.423,.095),vec3(.81,.92,1.),day),pow(m,7.));
    vec3 blue=mix(middle,zenith,smoothstep(.16,.89,y));
    vec3 c=mix(blue,horizon,exp(-6.35*y));
    c+=mix(vec3(.64,.223,.028),vec3(.28,.33,.39),day)*pow(m,12.)+mix(vec3(.82,.25,.05),vec3(.62,.71,.79),day)*pow(m,62.);
    c+=mix(vec3(1.,.5,.117),vec3(1.),day)*.0014/(.00045+dist*dist);
    return c;
  }
`;

export function ocean(scene,sun,shore){
  const uniforms={
    lobbyTime,shelf:{value:shore.map},seconds:{value:0}, field:{value:spectrum()}, sunDir:{value:sun},
    mist:{value:scene.fog?.color||new T.Color(0xffc698)}
  };
  const sky=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
      }`,
    fragmentShader:atmosphere+`
      uniform int lobbyTime;
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float h=max(.012,d.y), r=length(d-sunDir);
        vec2 p=d.xz/(h+.015);
        vec2 wind=vec2(seconds*.008,seconds*.002);
        vec2 q=p*vec2(1.12,1.49)+vec2(7.,23.)+wind;
        float vapor=density(q*.29);
        float cloud=density(q+vapor*.79);
        float cover=smoothstep(.483,.699,cloud+.19*(vapor-.5))*smoothstep(.016,.105,h);
        float edge=noise2(q-vec2(.15,.27))-noise2(q);
        vec3 c=air(d);
        float glow=exp(-r*3.25);
        float cirrus=density(p*vec2(.8,4.6)+1.5*wind+vapor*1.25);
        c+=vec3(1.,.78,.56)*smoothstep(.46,.76,cirrus)*smoothstep(.045,.25,h)*.14;
        vec3 shadow=mix(vec3(.165,.151,.175),vec3(.45,.175,.08),glow);
        vec3 light=vec3(1.43,1.04,.71)+vec3(2.,1.,.33)*glow;
        float day=smoothstep(.13,.73,sunDir.y);light=mix(light,vec3(1.65,1.76,1.98),day);shadow=mix(shadow,vec3(.35,.46,.61),day);vec3 scatter=mix(shadow,light,clamp(.29+edge*2.6+( .63-cloud)*3.8,0.,1.));
        c=mix(c,scatter,cover*.86);
        c+=vec3(1.,.49,.12)*glow*cover*(1.-cover)*4.;
        c+=mix(vec3(1.,.69,.31),vec3(1.),day)*28.*(1.-smoothstep(.0089,.0109,r))*(1.-cover*.89);
        if(lobbyTime==2){
          c=mix(c*vec3(1.2,.56,.52),vec3(.17,.085,.26),smoothstep(.015,.48,h)*.78);
          c+=vec3(1.05,.23,.055)*exp(-h*10.);
        }else if(lobbyTime==3){
          c=mix(vec3(.054,.063,.155),vec3(.002,.005,.026),smoothstep(.0,.36,h));
          c+=cover*vec3(.026,.025,.055);
          float moon=length(d-normalize(vec3(1.,.16,-.26)));
          c+=vec3(.53,.68,1.)*(.14*exp(-moon*14.)+2.5*(1.-smoothstep(.015,.016,moon)));
        }
        gl_FragColor=vec4(c,1.);
      }`
  }));
  sky.frustumCulled=false; sky.renderOrder=900; scene.add(sky);

  // Concentrate vertices where the swells meet the seawall.
  const geo=new T.PlaneGeometry(2,1,224,144),pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),t=pos.getY(i)+.5;
    pos.setXYZ(i,20*Math.sinh(6.2*x),-2.8,-15-11*(Math.exp(t*6)-1));
  }
  const water=new T.Mesh(geo,new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,
    vertexShader:`
      uniform float seconds;
      varying vec3 world;
      varying vec2 slope;
      void swell(vec2 dir,float k,float amp){
        float a=k*dot(dir,position.xz)-seconds*sqrt(9.81*k);
        world.y+=amp*sin(a);
        slope+=dir*amp*k*cos(a);
      }
      void main(){
        world=position;
        slope=vec2(0.);
        swell(vec2(.36,.933),.514,.113);
        swell(vec2(-.72,.694),.78,.068);
        swell(vec2(.91,.42),1.23,.037);
        swell(vec2(-.17,.986),1.87,.023);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:atmosphere+`
      varying vec3 world;
      varying vec2 slope;
      uniform sampler2D shelf;
      vec3 ripple(vec2 p){return texture2D(field,p).rgb*2.-1.;}
      void main(){
        vec3 v=normalize(cameraPosition-world);
        float depth=distance(cameraPosition,world);
        vec2 p=world.xz;
        vec2 wind=vec2(.27,.84)*seconds;
        vec3 a=ripple((p-wind*2.4)*.044);
        vec3 b=ripple((p+wind*1.76+a.b*.07)*.108);
        vec3 c=ripple((p-wind*1.1+b.b*.048)*.242);
        vec3 e=ripple((p+wind*.57+c.b*.023)*.83);
        vec3 n=normalize(vec3(0.,1.,0.)-vec3(slope+.18*a.rg+.185*b.rg+.15*c.rg+.16*e.rg,0.).xzy);
        float nv=clamp(dot(n,v),.018,1.);
        vec3 ref=reflect(-v,n);
        float fres=.022+.975*pow(1.-nv,5.);
        vec3 sea=mix(vec3(.007,.029,.049),vec3(.024,.099,.135),clamp(.6+a.b*.69+b.b*.28,0.,1.));
        vec3 sky=air(normalize(vec3(ref.x,abs(ref.y)+.052,ref.z)));
        vec3 color=mix(sea,sky,fres*.54);
        float mistiness=1.-exp(-pow(depth*.0034,1.52));
        color=mix(color,mix(mist,air(normalize(vec3(-v.x,0.,-v.z))),.59)*.78,mistiness);
        vec3 halfDir=normalize(v+sunDir);
        float err=length(halfDir-n);
        float width=clamp(.029+.00044*depth,.03,.137);
        float shine=exp(-err*err/(width*width))*.033/(width*width);
        float gleam=exp(-err*err*41.)*.34;
        color+=mix(vec3(1.,.45,.1),vec3(.93,.97,1.),smoothstep(.13,.73,sunDir.y))*(shine+gleam)*(1.-mistiness*.89);
        float coast=abs(world.z+15.);
        float surge=world.y+2.8+.08*a.b;
        float froth=smoothstep(.07,.35,surge+.19*b.b+.17*e.b+.15)*exp(-.56*coast);
        vec2 uvR=(p+vec2(128.,200.)+a.rg*.28+b.rg*.13)/vec2(256.,192.);
        if(p.y>-193. && abs(p.x)<122.){
          float contact=textureLod(shelf,uvR,3.45).r;
          float zone=textureLod(shelf,uvR,5.35).r;
          float wash=smoothstep(.023,.32,contact+zone*.16);
          color*=1.-.45*smoothstep(.01,.53,zone);
          float foam=smoothstep(-.03,.38,surge+.26*e.b+.36*c.b+.18*b.b+.28*wash);
          froth=max(froth,foam*wash*(.55+.32*c.b+.22*e.b));
        }
        color=mix(color,vec3(.84,.81,.74),froth);
        gl_FragColor=vec4(color,1.);
      }`
  }));
  water.frustumCulled=false;
  scene.add(water);
  return t=>{uniforms.seconds.value=t;};
}

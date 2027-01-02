import * as T from 'three'
import {surface} from './market-surfaces.js'
import {builder,painted,random} from './winter-kit.js'
import {neighbours} from './market-neighbours.js'
import {marketStalls} from './market-stalls.js'

import {applyLight,dumpRoom} from './winter-light.js'
import daylightData from '../../assets/market-light.bin'

const V=T.Vector3,pi=Math.PI
export async function market(sun){
 const group=new T.Group(),holiday=new T.Group(),rnd=random(3012),actions=[]
 group.add(holiday)
 const sky=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms:{sun:{value:sun}},
  vertexShader:`varying vec3 ray;
  void main(){ray=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}`,
  fragmentShader:`varying vec3 ray;uniform vec3 sun;
  void main(){
   vec3 d=normalize(ray);
   float r=length(d-sun);
   vec3 air=mix(vec3(.91,1.31,1.77),vec3(.012,.38,1.14),smoothstep(.0,.53,d.y));
   air+=vec3(1.,.72,.42)*(.9*exp(-r*11.)+6.*exp(-r*80.)+19.*(1.-smoothstep(.009,.013,r)));
   gl_FragColor=vec4(air,1.);
  }`
 }))
 sky.frustumCulled=false;sky.renderOrder=900;group.add(sky)
 const b=builder(rnd),fest=builder(rnd)
 const standard=options=>new T.MeshStandardMaterial({vertexColors:true,roughness:.78,...options})
 const matt=standard(),metal=standard({metalness:.48,roughness:.35})
 const facade=surface(standard,'wall')
 facade.userData.upright=true
 const glow=new T.MeshBasicMaterial({vertexColors:true})
 const glass=standard({roughness:.16,metalness:.32})
 const fabric=surface(standard,'canvas')
 fabric.side=T.DoubleSide;fabric.emissive.setHex(0x642015);fabric.emissiveIntensity=.49
 const pick=a=>a[Math.floor(rnd()*a.length)]
 const wood=surface(standard,'wood'),plaster=surface(standard,'wall'),paving=surface(standard,'stone')
 const {ball,cyl,add}=b
 // Subdivide surfaces near the camera for gradients of indirect light.
 function box(x,y,z,w,h,d,m,c,ry,rx,rz){
  if([paving,wood,plaster,fabric].includes(m)&&x*x<21&&z>-23&&z<9&&Math.max(w,h,d)>.32){
   const step=y<3?.18:.32
   add(new T.BoxGeometry(w,h,d,...[w,h,d].map(n=>Math.ceil(n/step))),m,x,y,z,c,ry,rx,rz)
  }else b.box(x,y,z,w,h,d,m,c,ry,rx,rz)
 }
 function rod(a,d,r,col,mat=metal){b.rod(new V(...a),new V(...d),r,mat,col)}
 function curve(points,r,color,mat=metal,steps=16){
  add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new V(...p))),steps,r,6),mat,0,0,0,color)
 }
 function sign(lines,bg,ink,vertical=false){
  const map=painted(vertical?160:512,vertical?640:256,(c,w,h)=>{
   c.fillStyle=bg;c.fillRect(0,0,w,h);c.textAlign='center';c.textBaseline='middle'
   if(vertical)lines=[...lines]
   lines.forEach((l,i)=>{
    c.fillStyle=Array.isArray(ink)?ink[i]:ink
    c.font='bold '+Math.floor(Math.min(w*.9/l.length,h*.88/lines.length))+'px "Yu Gothic", sans-serif'
    c.fillText(l,w*.5,h*(i+.52)/lines.length,w*.97)
   })
  })
  return standard({map,side:T.DoubleSide,emissiveMap:map,emissive:0xa3a3a3})
 }
 const halo=painted(128,128,c=>{
  const g=c.createRadialGradient(64,64,0,64,64,64)
  for(const [p,a] of [[0,1],[.13,.58],[.4,.14],[1,0]])g.addColorStop(p,'rgba(255,255,255,'+a+')')
  c.fillStyle=g;c.fillRect(0,0,128,128)
 })
 const shine=new T.SpriteMaterial({map:halo,transparent:true,depthWrite:false,blending:T.AdditiveBlending,color:0xff982e,opacity:.66})
 function bulb(x,y,z,r){
  ball(x,y,z,r,glow,0xfff7d3,r*1.22)
  const s=new T.Sprite(shine);s.position.set(x,y,z);s.scale.setScalar(r*16);group.add(s)
 }
 const shade=new T.MeshBasicMaterial({map:halo,transparent:true,depthWrite:false,color:0x241711,opacity:.94,vertexColors:true})
 function shadow(x,z,w,d){add(new T.PlaneGeometry(w,d),shade,x,.006,z,0xffffff,0,-pi/2)}
 // Stone pavers and recessed rain channels
 add(new T.PlaneGeometry(8,93,76,690).rotateX(-pi/2),paving,0,0,-24,0xc4bfbb)
 for(const s of [-1,1]){
  box(s*2.59,.001,-24,.24,.006,93,plaster,0x99989a)
  for(let i=-17;i<51;i++){
   box(s*2.59,.005,-i,.235,.005,.991,plaster,0xb8b8b4)
   if(i%4===0)for(let k=0;k<13;k++)box(s*2.59,.009,-i+k*.029,.177,.003,.014,matt,0x534f4c)
  }
 }
 const indigo=standard({map:painted(256,256,c=>{
  const g=c.createLinearGradient(0,0,256,0)
  for(const [u,v] of [[0,'#868597'],[.12,'#f9f9ff'],[.27,'#dad9de'],[.55,'#fff'],[.81,'#d7d4e0'],[.96,'#fff'],[1,'#a09da4']])g.addColorStop(u,v)
  c.fillStyle=g;c.fillRect(0,0,256,256)
  c.fillStyle='#eeeeeeaa';c.fillRect(0,241,256,2);c.fillRect(0,247,256,1)
 })})
 const trim=0x51443e,slate=0x42444d
 const reflection=standard({transparent:true,opacity:.23,depthWrite:false,metalness:.45,roughness:.1,
  map:painted(512,256,c=>{
   const g=c.createLinearGradient(0,0,0,256)
   g.addColorStop(0,'#bddef9');g.addColorStop(.65,'#64819a');g.addColorStop(1,'#ffe6b7')
   c.fillStyle=g;c.fillRect(0,0,512,256)
   c.fillStyle='#302b32'
   for(let i=0;i<5;i++)c.fillRect(i*114,30+(i%3)*14,111,146)
   c.fillStyle='#ecd8bb'
   for(let i=0;i<18;i++)c.fillRect(i*29,83,18,26)
  })})
 const stock=random(772)
 const labels=['青 果','特 選','産地直送','旬 の 味'].map((v,i)=>sign([v,'───'],['#f6e1b8','#af4527','#fff9d2','#354834'][i],i%2?'#fbddac':'#642810'))
 function awning(s,x,z,width,color,near){
  const y=2.79,span=1.42
  box(x-s*.68,y,z,span,.032,width,fabric,color,0,0,s*.32)
  box(x-s*1.35,y-.32,z,.035,.21,width,fabric,color)
  box(x-s*1.35,y-.414,z,.043,.018,width,matt,0x9b7259)
  if(!near)return
  for(let i=-2;i<=2;i++){
   const Z=z+i*(width-.12)/4
   rod([x,y+.175,Z],[x-s*1.34,y-.26,Z],.016,trim)
   rod([x,y-.64,Z],[x-s*1.25,y-.26,Z],.013,trim)
   box(x-s*.68,y+.018,Z,span,.01,.013,matt,0xac5636,0,0,s*.32)
  }
  rod([x-s*1.31,y-.255,z-width/2],[x-s*1.31,y-.255,z+width/2],.019,trim)
  for(let i=-1;i<=1;i++){
   const Z=z+i*width*.31,X=x-s*.91
   cyl(X,2.55,Z,.007,.28,matt,trim);cyl(X,2.414,Z,.039,.08,metal,0x80573c)
   bulb(X,2.32,Z,.049)
  }
 }
 const fronts=[]
 function shop(s,z,w,i){
  const near=Math.abs(z)<16,x=s*3.55,X=u=>x-s*u
  const height=i===0?5.85:5.25+rnd()*1.5+(i%5===3?2.8:0)
  const h=s===1&&i>0&&i<=3?3.33:height
  const wall=pick([0xe3dcce,0xb6abaa,0xddd5c2,0xcbbaa4,0xe7e6e0,0xacc0c7])
  const frame=pick([0x594235,0x484544,0x715849])
  const paint=i===0?0xce3722:pick([0x296959,0x9b4033,0xc58a48,0x31567c,0xe1cbaa])
  box(X(-2.5),h/2,z,4,h,w-.035,plaster,wall)
  box(X(-.24),(h+2.95)/2,z,.53,h-2.95,w-.035,plaster,wall)
  if(h>4&&i%3!==1){
   // Painted timber battens, mortar joints and flashings under eaves.
   const siding=i%3===0
   const step=siding?.164:.42
   for(let y=3.34;y<h-.05;y+=step)box(X(.046),y,z,.035,siding?.026:.012,w-.08,facade,siding?0xb1a79c:0x8e8780)
   for(let j=-1;j<=1;j++)box(X(.057),h/2+1.62,z+j*(w/2-.15),.09,h-3.24,.092,wood,frame)
  }
  if(near){
   const Z=z+w/2-.23
   cyl(X(.39),h*.5,Z,.052,h,metal,0x675853)
   for(let y=.35;y<h;y+=1.02){
    cyl(X(.39),y,Z,.064,.047,metal,0x474344)
    box(X(.21),y,Z,.33,.036,.035,metal,0x57473d)
   }
   for(let j=0;j<2;j++){
    const d=(j-.5)*w*.48
    box(X(.51),.14,z+d,.12,.28,w*.465,plaster,0x958a7f)
    box(X(.54),.292,z+d,.18,.034,w*.465,plaster,0xd2caba)
   }
  }
  for(const a of [-1,1]){
   box(x,1.51,z+a*(w/2-.095),1.05,3.02,.17,wood,frame)
   box(X(.11),h/2,z+a*(w/2-.095),.1,h,.085,metal,frame)
  }
  for(const [y,d] of [[3.1,.72],[h,.39]]){
   box(x,y,z,d*2,.13,w+.01,wood,frame)
   box(X(d),y+.06,z,.12,.16,w,metal,slate)
   box(x,y+.17,z,d*2+.1,.08,w,metal,0x65646a)
   if(near){
    for(let q=-w/2+.1;q<w/2;q+=.205){
     rod([x+s*d,y+.22,z+q],[X(d+.09),y+.22,z+q],.044,slate)
     add(new T.CylinderGeometry(.052,.052,.052,10),metal,X(d+.09),y+.22,z+q,0x78787a,0,0,pi/2)
    }
    for(let q=-w/2+.27;q<w/2;q+=.48)box(X(d*.53),y-.092,z+q,d*1.2,.09,.08,wood,frame)
   }
  }
  const roof=new T.CylinderGeometry(.03,1,1,4,1,true).rotateY(pi/4).scale(4,.99,w*.73)
  if(h>4)add(roof,plaster,X(-2.04),h+.65,z,slate)
  for(let y=4.36;y<h-.43;y+=2.75){
   for(let j of [-1,1]){
    const Z=z+j*w*.226,W=w*.34
    box(X(.06),y,Z,.11,1.42,W+.12,metal,frame)
    box(X(.13),y,Z,.05,1.28,W,glass,pick([0x617380,0x9b9592,0x514b48,0x7c8e9e]))
    if(near){
     add(new T.PlaneGeometry(W,1.28),reflection,X(.161),y,Z,0xffffff,-s*pi/2)
     box(X(.17),y-.587,Z,.17,.05,W+.05,metal,frame)
     box(X(.169),y+.32,Z,.043,.033,W,metal,frame)
     for(const d of [-1,1])box(X(.18),y,Z+d*(W*.5-.038),.055,1.32,.033,metal,frame)
    }
    box(X(.18),y,Z,.055,1.32,.052,metal,frame)
    box(X(.19),y+.76,Z,.46,.052,W+.3,metal,slate)
    if(near||i%2) {
     box(X(.31),y-.34,Z,.05,.043,W+.14,metal,frame)
     box(X(.31),y-.7,Z,.06,.045,W+.14,metal,frame)
     for(let k=0;k<=10;k++)box(X(.31),y-.52,Z-W/2+k*W/10,.025,.37,.024,metal,frame)
    }
   }
  }
  if(i>0&&z>-57)fronts.push({s,z,w,i,h,frame})
  if(i===3||i===-2){
   box(X(.08),1.96,z,.12,2.04,w-.34,metal,0xa5a298)
   for(let j=0;j<33;j++)box(X(.15),1+j*.061,z,.02,.012,w-.34,matt,0x605c56)
   box(x,.47,z,.1,.94,w-.36,matt,0x352923)
   return
  }
  box(X(-.42),1.5,z,.08,2.96,w-.25,wood,0x67493b)
  for(let k=0;k<4;k++){
   const Z=z+(k-1.5)*(w-.32)/4
   box(X(.01),1.38,Z,.07,2.7,.078,wood,frame)
   box(X(-.28),2.52,Z,.09,.04,w*.19,glow,0xffe3a8)
  }
  if(near&&i<2){
   add(new T.PlaneGeometry(w-.33,1.99),reflection,X(.049),1.637,z,0xffffff,-s*pi/2)
   for(let j=0;j<4;j++){
    const y=.59+j*.46
    box(X(-.18),y,z,.43,.047,w-.36,wood,0xb68a5a)
    for(let k=-w/2+.26;k<w/2-.4;k+=.17){
     const H=.1+rnd()*.21
     const tint=pick([0x996444,0xd8c58a,0x917248,0x924637,0xb3ae93,0x657759])
     if(Math.abs(k)<.63||stock()<.18)continue
     if(s===1&&i===0){
      if(j===3)continue
      cyl(X(-.16),y+H/2,k+z,.064,H,glass,0x562b10)
      cyl(X(-.16),y+H,k+z,.068,.026,metal,0xc28a41)
      cyl(X(-.16),y+H/2,k+z,.065,H*.56,matt,tint)
     }else{
      box(X(-.17),y+H/2,k+z,.18,H,.145,matt,tint)
      add(new T.PlaneGeometry(.12,H*.54),labels[Math.floor(stock()*4)],X(-.078),y+H*.5,k+z,0xffffff,-s*pi/2)
     }
    }
   }
   box(X(.07),1.31,z,.08,2.58,1.22,glass,0x464042)
   for(const d of [-.62,0,.62])box(X(.14),1.3,z+d,.065,2.6,.058,wood,frame)
   box(X(.18),1.15,z+.1,.035,.34,.035,metal,0xb59a77)
  }else if(i<=0||z<=-57)box(x,1.38,z,.1,2.26,w-.36,glass,0x676066)
  box(X(.04),.32,z,.15,.64,w-.31,wood,frame)
  if(i>=2&&z>-57){shadow(X(.18),z,3,w*1.65);return}
  if(s===1&&i===0){
   for(let j=0;j<8;j++)box(X(.84),2.28,z+(j-3.5)*w/8,.033,.68+rnd()*.035,w/8-.019,indigo,0x676684)
   box(X(.81),2.65,z,.06,.06,w+.07,wood,trim)
  }else if(s===1&&i===1){
   box(X(.16),2.63,z,.36,.38,w-.18,wood,0x4f6442)
  }else if(i%3===2||i===-1){
   box(X(.17),2.69,z,.36,.62,w-.14,matt,paint)
   for(let j=0;j<6;j++)box(X(.49),2.11,z+(j-2.5)*w/6,.025,.49,w/6-.02,matt,paint)
  }else awning(s,x,z,w-.12,paint,near)
  shadow(X(.18),z,3,w*1.65)
 }
 for(const s of [-1,1]){
  let edge=s<0?3.12:-3.05
  for(let i=0;i<12&&edge>-54;i++){
   const w=i===0?5.75:4.3+rnd()*2.7
   shop(s,edge-w/2,w,i);edge-=w
  }
  edge=s<0?3.12:4.1
  for(let i=-1;i>=-4;i--){shop(s,edge+2.6,5.2,i);edge+=5.2}
 }
 // Across the side lane behind the camera, leave an opening for the morning sun.
 box(12,2.6,1,4,5.2,9,plaster,0xe3d2b9)
 box(10,3,1,.9,.21,9.3,metal,slate)
 box(7,-.084,1,7,.16,9,paving,0xa69d90)
 for(let i=0;i<4;i++)box(10,4.2,4-i*2,.18,1.25,1.26,glass,0x596067)
 for(const z of [21]){
  box(0,4,z,14,8,4,plaster,0xbbab95)
  for(let j=0;j<3;j++)box(0,2.54+j*2.48,z-Math.sign(z)*2,14,.19,1.4,metal,0x534c4a)
  box(-1,8.6,z,3,1.2,2,plaster,0xe6ddc9)
  for(let j=0;j<3;j++)for(let k=-3;k<=3;k++)box(k*1.72,1.4+j*2.48,z-Math.sign(z)*2,1.2,1.48,.28,glass,0x6c7580)
 }
 // Keep outdoor units off balcony rails and support them above the tiles.
 for(const {s,z:centre,i,w,h} of [{s:1,z:-5,i:0,w:5.75,h:6},...fronts]){
  if(h<4||![0,2,4,6,8].includes(i))continue
  const z=i===0?centre:centre-s*w*.23
  for(const d of [-.34,.34]){
   box(s*3.12,3.429,z+d,.74,.046,.061,metal,0x595451)
   box(s*3.45,3.555,z+d,.1,.29,.061,metal,0x595451)
  }
  box(s*3.015,3.76,z,.44,.62,.96,matt,0xccc7b5)
  for(let j=0;j<11;j++)box(s*2.79,3.53+.046*j,z,.026,.019,.78,metal,0x756c5d)
 }
 const kit={b:{...b,box},fest,group,holiday,actions,pick,rnd,standard,sign,shadow,rod,curve,bulb,halo,wood,matt,metal,glow,glass,plaster}
 // A branch over the near shop breaks up the silhouette of the awning.
 const twig=random(155)
 for(const [X,Y,Z] of [[-3.02,3.57,.05],[3.34,3.77,-18.9],[-3.05,3.55,-26.2]]){
  const dir=-Math.sign(X),ledge=Y-.205
  box(X,ledge,Z,.395,.035,.54,metal,trim)
  cyl(X,ledge+.11,Z,.165,.204,matt,0x996345,.121,12)
  cyl(X,ledge+.215,Z,.176,.044,matt,0xaa7152,.176,12)
  cyl(X,ledge+.238,Z,.149,.009,matt,0x473325,.149,12)
  rod([X,Y,Z],[X+dir*.18,Y+.13,Z],.032,0x644932,matt)
  curve([[X,Y,Z],[X+dir*.72,Y+.47,Z],[X+dir*1.55,Y+.65,Z-.18],[X+dir*2.02,Y+.83,Z-.38]],.021,0x644932,wood)
  for(let j=0;j<11;j++){
   const u=j/11,base=[X+dir*(.72+1.29*u),Y+.46+u*.34,Z-.33*u]
   const end=[base[0]+dir*twig()*.51,base[1]+(twig()-.51)*.52,base[2]+(twig()-.58)*.74]
   rod([base[0],base[1],Z-.18*u],base,.008,0x725435,matt)
   rod(base,end,.008,0x725435,wood)
   for(let k=0;k<12;k++){
    const a=twig()*pi*2
    const leaf=[end[0]+.1*Math.sin(a),end[1]+twig()*.12,end[2]+.13*Math.cos(a)]
    rod(end,leaf,.003,0x59452c,matt)
    add(new T.OctahedronGeometry(1).scale(.029,.009,.085),matt,...leaf,[0x6e772f,0x9b8831,0x455428][k%3],a,twig()-.5,twig()-.6)
   }
  }
 }
 streetFurniture(kit)
 marketStalls(kit)
 neighbours({...kit,reflection,shade,facade},fronts)
 const meshes=b.finish(group);fest.finish(holiday)
 // Mark only after merging: the indoor builder trims its own light receivers to the office.
 for(const {material:m} of meshes){
  if([wood,plaster,paving,fabric].includes(m)||m.userData.fruit)m.userData.baked=true
  else if(m===glow)m.userData.lamp=true
  else if(!m.transparent&&!m.alphaTest)m.userData.blocker=true
 }
 const lighting={sunBounce:{value:new V()},skyBounce:{value:5.5}}
 const az=23*pi/180,alt=27*pi/180
 const bakedSun=new V(Math.sin(az)*Math.cos(alt),Math.sin(alt),-Math.cos(az)*Math.cos(alt))
 await applyLight(meshes.filter(o=>o.material.userData.baked),daylightData,lighting)
 function tone({key,hemi,scene}){
  scene.fog.color.setHex(0xf9e0c9)
  hemi.color.setHex(0xaeccff);hemi.groundColor.setHex(0xffc489)
  const exposure=key.intensity/7.34
  lighting.sunBounce.value.set(1,.94,.89).multiplyScalar(3.3*exposure*Math.max(.08,1-sun.distanceTo(bakedSun)*1.65))
 }
 const api={group,contact:footContact(group),daylight:{tone},dump:()=>dumpRoom(meshes,bakedSun,[7.34,5.25,3.51]),views:[[-1.86,3.35,-.119,-.103],[.15,3.22,.72,-.22],[.31,-2.53,-.53,-.12]],
  names:['朝の通り','青果店','惣菜屋'],light:[23,27,119,38],fog:.0108,
  clear:(x,z)=>Math.abs(x)<1.97&&z>-39&&z<13&&!(x>1.79&&z<-4.6&&z>-6.5)&&!(x>1.62&&utilityPoles.some(p=>Math.abs(p-z)<.4)),
  season(on){
   holiday.visible=on
   api.tag='<small>SHOPPING STREET　 /　 MORNING</small>商店街 ・ '+(on?'年末の朝':'日常')
  },
  animate:t=>actions.forEach(fn=>fn(t))}
 return api
}

// The sky still casts a soft local shadow when a shop blocks the sun.
// World-space foot/toe positions avoid assumptions about the VRM's forward axis.
function footContact(group){
 const map=painted(64,64,c=>{
  const g=c.createRadialGradient(32,32,0,32,32,32)
  g.addColorStop(0,'white');g.addColorStop(.41,'rgba(255,255,255,.58)');g.addColorStop(1,'rgba(255,255,255,0)')
  c.fillStyle=g;c.fillRect(0,0,64,64)
 })
 const plane=new T.PlaneGeometry(1,1).rotateX(-pi/2)
 const foot=new V(),toe=new V()
 const feet=['left','right'].map(side=>{
  const mesh=new T.Mesh(plane,new T.MeshBasicMaterial({map,transparent:true,color:0x201925,depthWrite:false}))
  mesh.visible=false;group.add(mesh)
  return {mesh,side}
 })
 return visitor=>{
  const rig=visitor.model?.humanoid
  for(const {mesh,side} of feet){
   const ankle=rig?.getRawBoneNode(side+'Foot')
   mesh.visible=!!ankle&&visitor.root.visible
   if(!mesh.visible)continue
   ankle.getWorldPosition(foot)
   const tip=rig.getRawBoneNode(side+'Toes')
   if(tip)tip.getWorldPosition(toe)
   else toe.copy(foot)
   const scale=visitor.actorScale
   const height=Math.max(0,Math.min(foot.y-.08*scale,toe.y-.025*scale))
   mesh.material.opacity=.69*(1-T.MathUtils.smoothstep(height,0,.23*scale))
   mesh.position.lerpVectors(foot,toe,.43);mesh.position.y=.003
   mesh.rotation.y=Math.atan2(toe.x-foot.x,toe.z-foot.z)
   mesh.scale.set(.28*scale+height,1,.46*scale+height)
  }
 }
}

const utilityPoles=[6.4,-8.96,-25.2,-42.3,-61.6]
function streetFurniture({b,metal,matt,glow,bulb,rod,curve,shadow}){
 const {box,cyl,ball}=b,green=0x354f4b,wire=0x292a32
 for(let i=-1;i<6;i++){
  const z=[4.56,-7.92,-16.25,-27.68,-37.68,-47.68,-57.68][i+1],x=i%2?-2.13:2.13
  cyl(x,1.95,z,.049,3.9,metal,green,.066)
  cyl(x,.33,z,.1,.66,metal,green,.134)
  for(const y of [.12,.62,3.56,3.86])cyl(x,y,z,.105,.072,metal,green)
  ball(x,3.944,z,.07,metal,green)
  for(const s of [-1,1]){
   const X=x+s*.34
   curve([[x,3.6,z],[x+s*.18,3.84,z],[X,3.855,z],[X,3.66,z]],.026,green)
   cyl(X,3.64,z,.065,.115,metal,green,.224,8)
   cyl(X,3.43,z,.171,.305,glow,0xffdf9b,.106,8)
   cyl(X,3.26,z,.132,.065,metal,green,.06,8)
   for(let j=0;j<4;j++){
    const a=Math.PI*(.25+j*.5),u=Math.cos(a),v=Math.sin(a)
    rod([X+u*.17,3.59,z+v*.17],[X+u*.11,3.27,z+v*.11],.011,green)
   }
  }
  shadow(x,z,.78,.78)
 }
 for(const [i,z] of utilityPoles.entries()){
  const x=1.94,next=utilityPoles[i+1]
  cyl(x,4.84,z,.115,9.68,matt,0x96918c,.174)
  for(const h of [5.84,7.4,8.95]) {
   box(x,h,z,1.59,.081,.08,metal,0x6b6869)
   for(const k of [-.71,0,.71]){
    cyl(x+k,h+.117,z,.055,.16,matt,0xc0bab0)
    if(next!==undefined)curve([[x+k,h+.18,z],[x+k,h-.41,(z+next)/2],[x+k,h+.18,next]],h<6?.023:.012,wire)
   }
  }
  box(x,6.198,z,1.32,.07,.318,metal,0x615f56)
  for(const d of [-.42,.42]){
   cyl(x+d,6.64,z,.245,.82,metal,0x959ba3)
   for(const y of [6.27,6.94,7.06])cyl(x+d,y,z,.26,.044,metal,0x5f6266)
   curve([[x+d,7,z],[x+d,7.37,z+.2],[x,7.6,z]],.019,wire)
  }
  if(next!==undefined)for(let k=0;k<3;k++){
   const y=5.52+k*.19
   box(-3.46,y,z-6,.24,.065,.08,metal,0x594639)
   curve([[x,5.32+k*.15,z],[-.1,4.98+k*.18,z-3],[-3.36,y,z-6]],.012,wire)
  }
 }
 // Step-through city bicycle, on its kickstand
 const x=2.18,z=-5.84
 const P=(u,h,d=0)=>[x+d,h,z+u]
 const R=(a,d,r=.018,c=green)=>rod(P(...a),P(...d),r,c)
 for(const u of [-.55,.55]){
  for(const [r,t,c] of [[.315,.024,0x302d2a],[.288,.013,0xccccbb]])b.ring(x,.34,z+u,r,t,metal,c,pi/2)
  for(let j=0;j<24;j++)R([u,.34,(j%2-.5)*.06],[u+.29*Math.cos(j*pi/12),.34+.29*Math.sin(j*pi/12)],.0025,0xb5b2a5)
  R([u,.34,-.08],[u,.34,.08],.035)
  const arc=Array.from({length:17},(_,i)=>{
   const a=-.13+3.41*i/16
   return P(u+.36*Math.cos(a),.34+.36*Math.sin(a))
  })
  curve(arc,.021,0x59605c)
  for(const d of [-.036,.036])R([u,.34,d],[u+Math.sign(u)*.349,.41,d],.004,0xa99885)
  shadow(x,z+u,.35,.64)
 }
 for(const d of [-.046,.046]){
  R([-.55,.34,d],[-.2,.81,d]);R([-.55,.34,d],[0,.29,d])
  R([.55,.34,d],[.37,.88,d])
 }
 R([0,.29],[-.25,.93],.028);R([0,.29],[.404,.76],.037)
 R([.37,.86],[.31,1.13],.02,0xc1bcb2)
 R([.31,1.13,-.20],[.31,1.13,.20],.018)
 for(const d of [-.2,.2])R([.31,1.13,d],[.17,1.13,d],.023,0x42281e)
 b.soft(x,.96,z-.25,.19,.079,.257,matt,0x4c3022,.038)
 b.ring(x-.082,.29,z,.096,.011,metal,0xa6a090,pi/2)
 for(const s of [-1,1]){
  R([0,.29,s*.08],[s*.102,.29+s*.105,s*.08],.012,0xc1b196)
  box(x+s*.116,.29+s*.105,z+s*.102,.106,.022,.072,matt,wire)
  R([0,.29+s*.088,-.079],[-.55,.34+s*.033,-.079],.006,wire)
 }
 for(const d of [-.066,.066]){
  R([-.88,.75,d],[-.31,.75,d],.009,0xbab6ac)
  R([-.55,.34,d],[-.8,.75,d],.009,0xbab6ac)
 }
 for(let j=0;j<6;j++)R([-.87+.1*j,.75,-.066],[-.87+.1*j,.75,.066],.007,0xbab6ac)
 ball(x,.69,z-.92,.036,matt,0xab190d)
 R([-.52,.34],[-.58,.01,-.139])
 for(let j=0;j<6;j++){
  const y=.76+j*.056
  for(const s of [-1,1]){
   R([.49,y,s*.187],[.82,y,s*.187],.006,0x847767)
   R([.655+s*.165,y,-.187],[.655+s*.165,y,.187],.006,0x847767)
  }
 }
 for(let j=0;j<=10;j++)for(const s of [-1,1]){
  const d=j/10-.5
  R([.655+d*.33,.76,s*.187],[.655+d*.33,1.04,s*.187],.005)
  R([.655+s*.165,.76,d*.374],[.655+s*.165,1.04,d*.374],.005)
 }
}


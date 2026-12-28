import * as T from 'three'
import {lobbyPlants} from './lobby-plants.js'

import {lobbyTime} from './lobby-time.js'

// Project the window mullions onto the baked
// room in world space, so the stripes remain attached through camera cuts.
function roomLight(m,enabled){
 const compile=m.onBeforeCompile,key=m.customProgramCacheKey()
 m.customProgramCacheKey=()=>key+':morning'
 m.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer)
  shader.uniforms.uAstra=enabled
  shader.uniforms.uTime=lobbyTime
  shader.uniforms.uLamp={value:/LightEM|LightMat/i.test(m.name)}
  shader.vertexShader='varying vec3 vLobby;\n'+shader.vertexShader.replace('#include <project_vertex>',
   '#include <project_vertex>\nvLobby=(modelMatrix*vec4(transformed,1.)).xyz;')
  shader.fragmentShader='varying vec3 vLobby;uniform bool uAstra,uLamp;uniform int uTime;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   if(uAstra){
    vec3 p=vLobby;
    float travel=6.1-p.x;
    bool noon=uTime==1, dusk=uTime==2, night=uTime==3;
    vec2 slope=noon?vec2(1.43,-.12):dusk?vec2(.155,.71):vec2(.316,-.65);
    float y=p.y+slope.x*travel;
    float z=p.z+slope.y*travel;
    float pen=.035+max(travel,0.)*.019;
    float bars=smoothstep(.044,.054+pen,abs(fract(z/2.56+.1)-.5)*2.56);
    float pillar=smoothstep(.34,.48+pen,abs(fract((z+.9)/9.12+.5)-.5)*9.12);
    float top=1.-smoothstep(4.4-pen,4.65+pen,y);
    float masks=bars*pillar*top*smoothstep(-13.,-10.,z)*(1.-smoothstep(8.,10.,z));
    vec3 N=normalize((vec4(normal,0.)*viewMatrix).xyz);
    float facing=max(dot(N,normalize(vec3(1.,slope))),0.);
    float shaft=masks*smoothstep(-.8,1.,travel)*facing;
    vec3 airColor=vec3(.95,.79,.65);
    vec3 direct=vec3(2.9,1.63,.65);
    vec3 ambient=mix(vec3(.54,.61,.75),vec3(.96,.85,.75),smoothstep(.1,3.5,p.y));
    if(noon){
     ambient=vec3(1.11,1.19,1.3);direct=vec3(1.74,1.72,1.56);
     airColor=vec3(.85,.98,1.2);
    }else if(dusk){
     ambient=vec3(.59,.31,.29);direct=vec3(4.6,1.31,.34);
     airColor=vec3(1.,.36,.25);
    }else if(night){
     ambient=vec3(.067,.088,.176);direct=vec3(0.);
     airColor=vec3(.05,.065,.17);
    }
    outgoingLight*=ambient;
    outgoingLight+=diffuseColor.rgb*direct*shaft;
    if(night||dusk){
     // Pools of tungsten light on the art wall, aisle and low tables.
     vec2 gallery=vec2(p.x+5.32,mod(p.z+4.68,2.6)-1.3);
     float cone=exp(-dot(gallery,gallery)*1.55/(.24+max(0.,3.95-p.y)*.51));
     cone*=smoothstep(-11.,-9.,p.z)*(1.-smoothstep(-2.,-.6,p.z));
     vec2 aisle=vec2(p.x+2.44,mod(p.z+2.5,3.)-1.5);
     vec2 table=p.xz-vec2(-.26,-3.93);
     float floorLight=(.38*exp(-dot(aisle,aisle)*.65)+1.35*exp(-dot(table,table)*.55))*max(0.,N.y);
     float glow=cone*.91+floorLight+.042;
     outgoingLight+=vec3(1.,.523,.209)*diffuseColor.rgb*glow*(night?1.:.38);
     if(uLamp)outgoingLight+=vec3(1.85,.94,.37);
    }
    float haze=1.-exp(-length(cameraPosition-p)*.009);
    outgoingLight=mix(outgoingLight,airColor,haze);
   }
   #include <opaque_fragment>`)
 }
}

function lobbyDetails(){
 const group=new T.Group()
 let seed=715
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const skyline=new T.InstancedMesh(new T.BoxGeometry(),new T.ShaderMaterial({
  vertexShader:`varying vec3 wp;varying float face;void main(){
   wp=(instanceMatrix*vec4(position,1.)).xyz;face=normal.x*.2+normal.z*.4;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(wp,1.);}`,
  uniforms:{lobbyTime},
  fragmentShader:`varying vec3 wp;varying float face;uniform int lobbyTime;void main(){
   vec2 cell=vec2((wp.x+wp.z)/1.25,wp.y/2.95);
   vec2 tile=fract(cell);
   float h=fract(sin(dot(floor(cell),vec2(9.73,68.21)))*347.2);
   float glass=step(.072,tile.x)*step(.18,tile.y);
   vec3 col=mix(vec3(.48,.47,.51),mix(vec3(.18,.28,.38),vec3(.83,.67,.44),pow(h,6.)),glass);
   col*=.92+face;col=mix(col,vec3(1.1,.93,.8),.23+smoothstep(18.,165.,length(wp))*.61);
   if(lobbyTime==1)col*=vec3(.93,1.09,1.37);
   if(lobbyTime>=2){
    bool night=lobbyTime==3;
    col*=night?vec3(.024,.043,.12):vec3(.69,.32,.34);
    vec2 pane=fract(cell*vec2(1.55,1.15));
    float room=fract(sin(dot(floor(cell*vec2(1.55,1.15)),vec2(3.71,7.37)))*937.19);
    float lit=step(night?.62:.9,room)*step(.14,pane.x)*step(.27,pane.y);
    col+=lit*mix(vec3(1.65,.83,.33),vec3(.46,.66,1.),step(.91,room))*(.15+.69*h);
   }
   gl_FragColor=vec4(col,1.);}`
 }),110)
 const obj=new T.Object3D()
 for(let i=0;i<110;i++){
  const angle=rand()*Math.PI*2,r=55+rand()*110,h=24+rand()*21+rand()**5*13
  obj.position.set(Math.cos(angle)*r,h/2-40,Math.sin(angle)*r)
  obj.scale.set(5+rand()*10,h,5+rand()*10);obj.updateMatrix()
  skyline.setMatrixAt(i,obj.matrix)
 }
 group.add(skyline)
 const disposePlants=lobbyPlants(group)
 // A staggered pendant cluster above the existing lounge table.
 const sphere=new T.SphereGeometry(1,24,16),wire=new T.CylinderGeometry(.005,.005,1,8)
 const cable=new T.MeshStandardMaterial({color:0x60412b,metalness:.62,roughness:.38})
 const opal=new T.ShaderMaterial({
  vertexShader:'varying float edge;void main(){vec4 p=modelViewMatrix*vec4(position,1.);edge=dot(normalMatrix*normal,normalize(-p.xyz));gl_Position=projectionMatrix*p;}',
  fragmentShader:'varying float edge;void main(){gl_FragColor=vec4(mix(vec3(1.4,.55,.13),vec3(6.,3.25,1.22),smoothstep(.0,6.,edge)),1.);}'})
 for(const [x,y,z,r] of [[-.33,2.16,-3.9,.123],[.04,2.4,-4.13,.167],[.18,1.98,-3.63,.105],[-.63,2.54,-3.64,.083],[-.45,2.78,-4.28,.142]]){
  const bulb=new T.Mesh(sphere,opal);bulb.scale.setScalar(r);bulb.position.set(x,y,z)
  const line=new T.Mesh(wire,cable);line.scale.y=5.2-y;line.position.set(x,y+line.scale.y/2,z)
  const cap=new T.Mesh(sphere,cable);cap.scale.set(.046,.064,.046);cap.position.set(x,y+r,z)
  group.add(line,bulb,cap)
 }

 const dust=new T.BufferGeometry(),p=[]
 for(let i=0;i<480;i++)p.push(rand()*9-5,rand()*4,rand()*12-9)
 dust.setAttribute('position',new T.Float32BufferAttribute(p,3))
 const motes=new T.Points(dust,new T.PointsMaterial({color:0xffdfa5,size:.009,transparent:true,opacity:.42,depthWrite:false,blending:T.AdditiveBlending}))
 group.add(motes)
 return {group,animate(t){
  motes.position.set(.2*Math.sin(t*.27),.15*Math.sin(.31*t),.09*Math.cos(t*.4))
 },dispose(){
  disposePlants();skyline.dispose()
  group.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
 }}
}

export function remaster(root,meshes,extra){
 const items=new Map()
 for(const mesh of meshes)for(const m of [mesh.material].flat()){
  if(!items.has(m))items.set(m,{color:m.color.clone(),roughness:m.roughness,envMapIntensity:m.envMapIntensity,emissiveIntensity:m.emissiveIntensity})
 }
 const enabled={value:false}
 const lobby=meshes.some(m=>m.material.name==='WoodenCeilingPlank')&&extra?.lightmaps?.length===10&&extra?.avatarPosition?.length===3
 const detail=lobby?lobbyDetails():null
 if(detail){
  root.updateMatrix();detail.group.matrix.copy(root.matrix).invert();detail.group.matrixAutoUpdate=false
  root.add(detail.group)
  for(const m of items.keys())if(m.userData.bakedLighting)roomLight(m,enabled)
 }
 function setLook(on){
  enabled.value=on
  if(detail)detail.group.visible=on
  for(const [m,base] of items){
   m.color.copy(base.color);m.roughness=base.roughness;m.envMapIntensity=base.envMapIntensity;m.emissiveIntensity=base.emissiveIntensity
   if(!on)continue
   if(!lobby){
    m.color.multiply(new T.Color(1.08,1.01,.93))
    if(Number.isFinite(m.roughness))m.roughness=Math.max(.06,m.roughness*.82)
    if(Number.isFinite(m.envMapIntensity))m.envMapIntensity*=1.32
   }
   if(/Marble|Floor|Tiles|Terror/i.test(m.name)){m.roughness=.265;m.envMapIntensity=1.24}
   if(/Glass/i.test(m.name)){m.roughness=.12;m.envMapIntensity=1.42}
   if(/WhiteMullions|Steel|Metal/i.test(m.name)){m.color.multiply(new T.Color(0xffd89a));m.roughness=.34}
   if(/Chair|Sofa/i.test(m.name))m.color.multiply(new T.Color(0x9bffee))
   if(/Wood|Plank|Bench/i.test(m.name)){m.color.multiplyScalar(1.15);m.roughness=.46}
   if(/Light|Lamp/i.test(m.name))m.emissiveIntensity=3
  }
 }
 return {lobby,setLook,animate(t){if(enabled.value)detail?.animate(t)},dispose(){detail?.dispose()}}
}

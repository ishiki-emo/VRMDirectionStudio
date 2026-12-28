import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

export function office(){
 const room=new T.Group(),PI=Math.PI,V=T.Vector3
 let seed=142
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const pick=a=>a[Math.floor(rnd()*a.length)]
 function tex(w,h,paint){
  const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'))
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;t.wrapS=t.wrapT=T.RepeatWrapping;return t
 }
 const std=(color,roughness=.7,metalness=0,map=null)=>new T.MeshStandardMaterial({color,roughness,metalness,map})
 const glow=(r,g,b)=>new T.MeshBasicMaterial({color:new T.Color(r,g,b)})
 const iron=std(0x25272a,.32,.52),gold=std(0xb88146,.29,.68),cream=std(0xf2e6ce),ink=std(0x1a2930),clay=std(0xa8492d),stone=std(0xb1a99d),light=glow(5,2.45,.92),edge=glow(2.7,1.42,.59)
 const oak=tex(1024,512,c=>{
  c.fillStyle='#966545';c.fillRect(0,0,1024,512)
  for(let i=0;i<7600;i++){
   const x=rnd()*1024,y=rnd()*512
   c.fillStyle=rnd()<.48?'#391e0d12':'#ffd69514'
   c.fillRect(x,y,12+rnd()*350,.4+2*rnd())
  }
 })
 const wood=std(0xf1d7c1,.43,0,oak),dark=std(0x916859,.49,0,oak)
 const planks=tex(2048,2048,c=>{
  for(let r=0;r<20;r++)for(let j=-1;j<3;j++){
   const x=j*1024+(r%3)*340,y=r*102.4
   c.drawImage(oak.image,x,y,1024,103)
   c.fillStyle='rgba(47,23,13,'+(rnd()*.24)+')';c.fillRect(x,y,1024,103)
   c.strokeStyle='#482919aa';c.lineWidth=2;c.strokeRect(x,y,1024,103)
  }
 })
 planks.repeat.set(3,2.5)
 const boards=std(0xffecd0,.39,0,planks);boards.bumpMap=planks;boards.bumpScale=.002
 const batch=new Map()
 function add(geo,mat,x,y,z,ry=0,rx=0,rz=0){
  if(geo.index){const old=geo;geo=geo.toNonIndexed();old.dispose()}
  geo.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')));geo.translate(x,y,z)
  if(!batch.has(mat))batch.set(mat,[])
  batch.get(mat).push(geo)
 }
 const box=(x,y,z,w,h,d,m,ry=0,rx=0,rz=0)=>add(new T.BoxGeometry(w,h,d),m,x,y,z,ry,rx,rz)
 const soft=(x,y,z,w,h,d,m,r=.035,ry=0,rx=0,rz=0)=>add(new RoundedBoxGeometry(w,h,d,2,r),m,x,y,z,ry,rx,rz)
 const cyl=(x,y,z,r,h,m,b=r)=>add(new T.CylinderGeometry(r,b,h,24),m,x,y,z)
 function rod(a,b,r,m){
  const d=b.clone().sub(a)
  const g=new T.CylinderGeometry(r,r,d.length(),9)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),d.normalize()))
  add(g,m,...a.clone().lerp(b,.5).toArray())
 }
 function bulb(x,y,z,r,m,h=r){add(new T.SphereGeometry(r,20,12).scale(1,h/r,1),m,x,y,z)}
 function lit(x,y,z,i,dist){const l=new T.PointLight(0xffc487,i,dist);l.position.set(x,y,z);room.add(l)}
 // Three layers of towers with illuminated rooms, aluminum fins and rooftop mechanicals.
 const facades=Array.from({length:8},(_,k)=>{
  const t=tex(512,1024,c=>{
   c.fillStyle=pick(['#27333e','#453d41','#2a3137','#485565']);c.fillRect(0,0,512,1024)
   const cols=8+(k%3)*4,rows=22+k*2,w=512/cols,h=1024/rows
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const x=i*w,y=j*h
    c.fillStyle=rnd()<.13?pick(['#ffda8c','#ffedc7','#e69b60','#bedafa']):pick(['#6e7889','#545c70','#57697b','#8b8996','#526275'])
    c.fillRect(x+3,y+3,w-5,h*(k%2?.69:.82))
    c.fillStyle='#20233944';c.fillRect(x+4,y+4,w-6,rnd()*h*.55)
    if(k%3===1){c.fillStyle='#9e9a9e';c.fillRect(x,y,4,h)}
   }
  })
  const m=new T.MeshBasicMaterial({map:t,color:new T.Color(.94,.89,.88)});m.userData.far=true;return m
 })
 const top=std(0x454650);top.userData.far=true
 const red=glow(5,.15,.04);red.userData.far=true
 box(0,-96,0,1600,1,1600,top)
 for(let row=0;row<5;row++){
  const dist=85+row*79
  for(let a=-1.63;a<2.95;a+=35/dist){
   const angle=a+.05*rnd(),d=dist+rnd()*25,x=d*Math.sin(angle),z=-d*Math.cos(angle)
   let y=-44+rnd()*64+row*3
   if(Math.abs(angle+.23)<.19)y=-9-rnd()*23
   if(Math.abs(angle-.43)<.13&&row===1)y=47
   const w=16+rnd()*16,h=y+96
   box(x,y-h/2,z,w,h,w*.84,pick(facades))
   box(x,y+.8,z,w*.59,2,w*.53,top)
   if(rnd()<.38){cyl(x,y+6,z,.28,11,top);bulb(x,y+11.6,z,.48,red)}
  }
 }
 // Corner glazing and architectural shell.
 box(0,-.08,0,13,.16,10,boards);box(0,3.86,0,13,.16,10,cream)
 box(-6.52,1.9,0,.1,3.8,10,cream);box(0,1.9,5,13,3.8,.14,ink)
 for(let i=0;i<=6;i++){
  const x=-3.5+i*1.66
  box(x,1.9,-4.96,.075,3.8,.15,iron);box(x+.033,1.9,-4.875,.009,3.8,.012,gold)
  box(6.46,1.9,-5+i*1.66,.15,3.8,.075,iron)
 }
 for(let y of [.1,.23,3.23,3.68]){
  const h=y===.1||y===3.68?.2:.05
  box(1.5,y,-4.95,10,h,.16,iron);box(6.46,y,0,.16,h,10,iron)
 }
 for(let k=0;k<9;k++){
  box(1.48,3.56-k*.069,-4.8,10,.021,.095,dark,0,-.49)
  box(6.29,3.56-k*.069,0,10,.021,.095,dark,PI/2,-.49)
 }
 for(let i=0;i<42;i++)box(-6.35,3.65,-4.92+i*.239,3.45,.24,.068,wood)
 for(let x of [-4.5,0,4.5]){box(x,3.74,0,.09,.08,9.8,iron);box(x,3.695,0,.046,.01,8.6,light)}
 for(let x of [-5.6,-1.8,1.8,5.6]){box(x,1.85,4.86,.055,3.7,.04,gold)}
 const bookM=[ink,clay,cream,stone,wood,std(0x415b58)]
 const green=[0x365430,0x657837,0x405f43,0x899440].map(c=>{let m=std(c);m.side=T.DoubleSide;return m})
 function plant(x,y,z,h){
  const pot=h*.23
  cyl(x,y+pot*.5,z,h*.133,pot,cream,h*.098);cyl(x,y+pot,z,h*.131,.02,dark)
  for(let i=0;i<36;i++){
   let a=2.4*i,b=rnd(),r=h*(.045+b*.17),v=new V(x+r*Math.cos(a),y+h*(.92-b*.52),z+r*Math.sin(a))
   rod(new V(x,y+pot,z),v,h*.003,green[0])
   const leaf=new T.PlaneGeometry(1,1,4,8),p=leaf.attributes.position
   for(let j=0;j<p.count;j++){const u=p.getX(j),t=p.getY(j)+.5
    p.setXYZ(j,u*h*.103*Math.pow(Math.sin(t*PI),.72),h*(.45*t-.48*t*t-(.06+.027*Math.sin(12*t))*Math.abs(u)),h*.19*t)}
   leaf.computeVertexNormals();add(leaf,pick(green),...v.toArray(),PI/2-a,rnd()*.98-.66)
  }
 }
 function cabinet(x,z,w){
  box(x,1.88,z,w,3.76,.33,dark)
  for(let u of [-.5,0,.5])box(x+w*u,1.88,z+.25,.05,3.76,.52,wood)
  for(let j=0;j<6;j++){
   const y=.67+j*.5
   box(x,y,z+.25,w,.045,.52,wood);box(x,y-.03,z+.239,w-.05,.02,.07,light)
   for(const s of [-1,1]){
    const cx=x+s*w*.25
    if(j>3)continue
    if((j+(s+1)/2)%3===1){plant(cx,y+.02,z+.34,.41);continue}
    if((j===2&&s===1)||(j===0&&s===-1)){
     bulb(cx,y+.165,z+.33,.115,stone,.14);cyl(cx,y+.315,z+.33,.057,.09,stone);continue
    }
    for(let k=0;k<10;k++){
     const bx=cx-.46+k*.073,bh=.19+rnd()*.18
     box(bx,y+.023+bh/2,z+.34,.068,bh,.215,pick(bookM))
     box(bx,y+.084,z+.45,.063,.012,.005,gold)
     box(bx,y+bh-.027,z+.45,.039,.016,.005,stone)
     for(let r=0;r<3;r++)box(bx,y+bh-.061-r*.009,z+.45,.034,.003,.005,cream)
    }
   }
  }
  box(x,.32,z+.32,w,.64,.4,wood)
  for(let s of [-1,1])box(x+s*.075,.4,z+.535,.08,.016,.036,gold)
 }
 cabinet(-5,-4.84,2.98)
 for(let i=0;i<55;i++)box(-6.41,1.89,-4.6+i*.17,.14,3.78,.084,wood)
 plant(-3.04,0,-4.13,2.06);plant(5.45,0,-3.94,2.53);plant(-5.66,0,3.65,1.97)
 // Editorial desk, monitor, drawing tablet and a warm pendant.
 const screen=tex(1024,560,c=>{
  c.fillStyle='#102731';c.fillRect(0,0,1024,560)
  c.fillStyle='#f6dfbd';c.font='bold 35px serif';c.fillText('S T U D I O    /    27',40,65)
  for(let i=0;i<4;i++){
   let x=40+i*238
   c.fillStyle=['#df885c','#f5d3a1','#699797','#c75830'][i];c.fillRect(x,102,211,290)
   c.fillStyle='#fbefd8';c.beginPath();c.arc(x+110,194,61,0,PI*2);c.fill()
   for(let j=0;j<5;j++){c.fillStyle=['#a4553e','#df8859','#794338','#325864','#183743'][j];c.beginPath();c.moveTo(x,392);for(let k=0;k<=211;k++)c.lineTo(x+k,253+j*24+Math.sin(k*.021+j+i)*36);c.lineTo(x+211,392);c.fill()}
   for(let j=0;j<4;j++){c.fillStyle='#a2b6ac';c.fillRect(x,422+j*20,70+rnd()*140,5)}
  }
 })
 const wallpaper=new T.MeshBasicMaterial({map:screen})
 function pendant(x,z,h,r){
  cyl(x,3.74,z,.085,.075,iron);cyl(x,(3.74+h)/2,z,.006,3.74-h,iron)
  cyl(x,h+.12,z,.046,.22,gold);cyl(x,h,z,.065,r*.55,iron,r)
  cyl(x,h-r*.275,z,r*.99,.02,gold);cyl(x,h-r*.3,z,r*.94,.02,light)
  bulb(x,h-r*.33,z,.073,light)
 }
 function desk(x,z){
  soft(x,.756,z,3.02,.074,1.1,wood,.017)
  for(let s of [-1,1]){
   box(x+s*1.32,.37,z,.082,.71,.73,iron)
   box(x+s*1.32,.032,z,.15,.064,.95,iron)
  }
  box(x,.61,z-.3,2.65,.2,.05,dark)
  const a=x-.38
  soft(a,.809,z-.12,.35,.03,.24,iron,.01);box(a,1,z-.16,.085,.42,.054,iron)
  soft(a,1.24,z-.11,1.05,.59,.046,iron,.025);box(a,1.24,z-.084,1.025,.56,.009,wallpaper)
  soft(a,.803,z+.31,.54,.023,.175,stone,.01)
  for(let i=0;i<16;i++)for(let j=0;j<5;j++)box(a-.24+.032*i,.818,z+.255+.03*j,.029,.01,.025,ink)
  bulb(a+.39,.81,z+.34,.054,cream,.028)
  for(let i=0;i<3;i++)soft(x+.96,.814+.042*i,z-.19,.42,.041,.31,[ink,cream,clay][i],.007,.1*i)
  cyl(x+.53,.855,z+.24,.056,.124,cream,.047);cyl(x+.53,.918,z+.24,.05,.004,dark)
  add(new T.TorusGeometry(.034,.008,8,24),cream,x+.584,.858,z+.24)
  plant(x-1.2,.795,z-.2,.52)
  const u=x+1.08
  cyl(u,.807,z+.25,.123,.028,gold);cyl(u,1.015,z+.25,.012,.42,gold)
  bulb(u,1.195,z+.25,.142,glow(3,1.84,.93),.117)
  lit(u,1.19,z+.25,.67,1.25)
  pendant(x,z,2.52,.29)
  const cz=z+.95
  cyl(a,.24,cz,.042,.43,iron)
  for(let i=0;i<5;i++){const q=i*1.257,p=new V(a+.33*Math.sin(q),.061,cz+.33*Math.cos(q));rod(new V(a,.15,cz),p,.024,iron);bulb(...p.toArray(),.043,iron)}
  soft(a,.473,cz,.64,.13,.58,ink,.06);soft(a,.82,cz+.27,.63,.75,.114,ink,.053,0,.13)
  for(let s of [-1,1]){box(a+s*.308,.58,cz,.03,.21,.04,iron);soft(a+s*.308,.682,cz,.065,.044,.36,wood,.019)}
 }
 desk(-3.44,-1.33)
 lit(-4.98,1.85,-3.86,2.4,3.6)
 // Lounge and woven rug.
 const weave=tex(512,512,c=>{
  c.fillStyle='#e5d8c3';c.fillRect(0,0,512,512)
  for(let i=0;i<52000;i++){c.fillStyle=rnd()<.53?'#533c2a21':'#ffffff4c';c.fillRect(rnd()*512,rnd()*512,2,4)}
 });weave.repeat.set(4,3)
 const linen=std(0xfff9ed,.98,0,weave),moss=std(0x30595d,.95,0,weave)
 box(3.65,.009,.12,4.24,.018,3.82,moss)
 for(let s of [-1,1])for(let j=0;j<2;j++)box(3.65,.021,.12+s*(1.81-.045*j),4.15,.003,.012,cream)
 for(let x of [2.59,4.76])for(let z of [-.94,-.31])cyl(x,.13,z,.036,.23,gold)
 soft(3.68,.272,-.65,2.71,.21,.97,wood,.06)
 soft(3.68,.59,-1.04,2.7,.77,.21,linen,.09)
 for(let x of [2.42,4.94])soft(x,.52,-.64,.22,.59,1.02,linen,.081)
 for(let i=0;i<3;i++){soft(2.93+.75*i,.46,-.58,.746,.19,.84,linen,.078);soft(2.93+.75*i,.77,-.84,.746,.57,.25,linen,.093,0,-.18)}
 soft(2.89,.756,-.5,.48,.51,.21,clay,.089,-.29,-.27,.14);soft(4.56,.76,-.47,.49,.5,.19,moss,.085,.38,-.28,-.14)
 cyl(3.62,.439,.82,.668,.055,wood);cyl(3.62,.217,.82,.34,.41,dark,.24)
 for(let i=0;i<2;i++)box(3.46,.49+.046*i,.91,.39,.045,.29,i?cream:clay,.24*i)
 plant(3.91,.469,.72,.43)
 for(let i=0;i<3;i++)pendant(4.53+i*.46,-1.87,2.18+i*.34,.16)
 lit(4.85,2.04,-1.7,2.8,4)
 // Wall graphics and console opposite the glass.
 const sign=tex(1536,768,c=>{
  c.fillStyle='#163138';c.fillRect(0,0,1536,768)
  c.fillStyle='#e8ae67';c.beginPath();c.arc(768,225,97,0,PI*2);c.fill()
  c.fillStyle='#163138';for(let i=0;i<9;i++)c.fillRect(640,212+14*i,256,3+i)
  c.textAlign='center';c.fillStyle='#fff1d7';c.font='86px serif';c.fillText('S T U D I O    /    2 7',768,480)
  c.font='24px sans-serif';c.fillText('D E S I G N     &     D I R E C T I O N',768,577)
 })
 box(-1.45,2.08,4.82,3.25,1.66,.073,gold);box(-1.45,2.08,4.774,3.2,1.61,.035,new T.MeshBasicMaterial({map:sign}))
 box(-1.45,.51,4.59,4.05,.82,.51,dark);box(-1.45,.95,4.59,4.18,.069,.57,wood)
 for(let x of [-3.22,.33])box(x,.058,4.59,.09,.11,.5,iron)
 plant(-2.95,.99,4.59,.69)
 for(let i=0;i<3;i++)box(-.12,1.02+i*.06,4.55,.51,.058,.31,pick(bookM),.12*i)
 lit(-1.45,2.74,3.89,1.3,2.6)
 for(const [mat,parts] of batch){
  const mesh=new T.Mesh(mergeGeometries(parts),mat)
  mesh.receiveShadow=mesh.castShadow=!mat.userData.far&&!mat.isMeshBasicMaterial
  room.add(mesh)
 }
 return room
}

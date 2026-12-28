import * as T from 'three'
import {builder,random,painted,relief,rounded,linear} from './winter-kit.js'
import {winterCity,winterSky} from './winter-city.js'
import {applyLight,dumpRoom,polishedFloor,setBounce} from './winter-light.js'
import {decorations,palette} from './winter-decor.js'

// Furniture footprints. The avatar and the walking camera stay outside them.
const solids=[
 [-5.35,-1.75,-2.75,-.62],[1.02,2.9,-4.55,-2.55],[2.9,6.4,-4.95,-2.95],[3.55,5.35,-2.75,-1.35],
 [5.75,6.5,-2.95,4.5],[-6.5,-5.75,1.95,4.0],[-3.35,.75,4.25,5]
]
const radians=a=>a*Math.PI/180,bakedSun=[Math.sin(radians(-58))*Math.cos(radians(14)),Math.sin(radians(14)),-Math.cos(radians(-58))*Math.cos(radians(14))]
export async function winterOffice(sun){
 const room=new T.Group(),rnd=random(1224),pick=a=>a[Math.floor(rnd()*a.length)],V=T.Vector3,PI=Math.PI
 const kit=builder(rnd),{box,soft,cyl,ball,ring,lathe,rod,add}=kit
 // Everything marked as baked receives its indirect light from winter-light.bin.
 const std=o=>{const m=new T.MeshStandardMaterial({vertexColors:true,...o});m.userData.baked=true;return m}
 const grain=painted(1024,512,(c,w,h)=>{
  c.fillStyle='#e0cdb0';c.fillRect(0,0,w,h)
  for(let i=0;i<3400;i++){c.fillStyle=rnd()<.55?'rgba(134,98,62,.045)':'rgba(255,243,220,.07)';c.fillRect(rnd()*w-90,rnd()*h,60+rnd()*420,.5+rnd()*1.8)}
  c.lineWidth=1.2
  for(let i=0;i<20;i++){const y=rnd()*h,m=rnd()*w;c.strokeStyle='rgba(128,84,46,.13)';c.beginPath();for(let x=0;x<=w;x+=16)c.lineTo(x,y+Math.exp(-(((x-m)/150)**2))*20*Math.sin(i)+Math.sin(x*.006+i)*4);c.stroke()}
 })
 const planks=painted(2048,2048,(c,w)=>{
  // Tile covers 3.2 m. Boards are 16 cm wide and never line up end to end.
  for(let r=0;r<20;r++)for(let j=-1;j<3;j++){
   const x=j*1024+(r*397)%1024,y=r*102.4,k=rnd()
   c.save();c.beginPath();c.rect(x,y,1024,102.4);c.clip();c.drawImage(grain.image,x-rnd()*30,y-rnd()*300,1060,512)
   c.fillStyle=k<.5?'rgba(120,84,50,'+k*.2+')':'rgba(255,246,230,'+(k-.5)*.36+')';c.fillRect(x,y,1024,103);c.restore()
   c.fillStyle='rgba(84,56,32,.42)';c.fillRect(x,y,1024,1.5);c.fillRect(x,y,2,102)
  }
 })
 const weave=painted(512,512,(c,w,h)=>{
  c.fillStyle='#f4f1ec';c.fillRect(0,0,w,h)
  for(let y=0;y<h;y+=4)for(let x=0;x<w;x+=4){const k=(x/4+y/4)%2;c.fillStyle='rgba('+(k?'92,80,70':'255,255,255')+','+(.05+rnd()*.13)+')';c.fillRect(x,y,4,4)}
 })
 const plaid=painted(512,512,(c,w,h)=>{
  c.fillStyle='#a72d2d';c.fillRect(0,0,w,h)
  for(const [pos,size,col] of [[0,120,'rgba(28,48,38,.62)'],[256,120,'rgba(28,48,38,.62)'],[180,9,'rgba(250,238,214,.8)'],[436,9,'rgba(250,238,214,.8)'],[208,5,'rgba(224,176,86,.8)'],[464,5,'rgba(224,176,86,.8)']]){c.fillStyle=col;c.fillRect(pos,0,size,h);c.fillRect(0,pos,w,size)}
  for(let i=0;i<512;i+=3){c.fillStyle='rgba(255,255,255,.05)';c.fillRect(0,i,w,1)}
 })
 const half=(t,n)=>painted(n,n,c=>c.drawImage(t.image,0,0,n,n),false),bump=(t,k,s=1)=>({normalMap:relief(t,k),normalScale:new T.Vector2(s,s)})
 const mapped=(o,m)=>{const a=std(o);a.userData.metres=m;return a}
 const matte=std({roughness:.86}),satin=std({roughness:.36}),metal=std({roughness:.27,metalness:.92}),iron=std({roughness:.45,metalness:.35})
 const wood=mapped({map:grain,roughness:.46,...bump(half(grain,512),1.1)},[1.7,.85]),floor=mapped({map:planks,roughness:.34,...bump(half(planks,1024),.9)},[3.2,3.2])
 const linen=mapped({map:weave,roughness:.95,...bump(weave,2.2)},[.34,.34]),tartan=mapped({map:plaid,roughness:.92,...bump(weave,2)},[.3,.3])
 const petal=std({roughness:.62,side:T.DoubleSide}),star=std({roughness:.24,metalness:.85,emissive:0x8a5a18,emissiveIntensity:.9})
 const glow=new T.MeshBasicMaterial({vertexColors:true}),picture=map=>std({map,roughness:.72})
 const foliage=std({roughness:.33,side:T.DoubleSide})
 glow.userData.lamp=petal.userData.open=foliage.userData.open=true
 const mats={matte,satin,metal,glow,petal,star}
 const deco=decorations(room,kit,mats,rnd)
 const wall=0xf3f3f1,frame=0xfbfbf9,oak=0xffffff,sage=0x8aa593,brass=0xd6a95c,charcoal=0x33393d
 const H=3.7,sillY=.44,head=3.42

 // Shell. The floor is a single slab with planks running into the room.
 add(new T.PlaneGeometry(13,10,112,86),floor,0,0,0,0xffffff,0,-PI/2)
 box(0,-.11,0,13.3,.2,10.3,matte,0xc9c2b6);box(0,H+.1,0,13.3,.2,10.3,matte,0xf1f6fb)
 box(6.58,H/2,0,.16,H+.16,10.3,matte,wall);box(0,H/2,5.08,13.3,H+.16,.16,matte,sage)
 box(4.25,H/2,-5.08,4.7,H+.16,.16,matte,wall);box(-6.58,H/2,3.4,.16,H+.16,3.2,matte,wall)
 for(const x of [-4.4,-1.45,1.5,4.45])box(x,H-.05,0,.16,.3,10,wood,oak)
 for(const x of [-2.92,.02,2.97]){box(x,H-.01,0,.1,.09,8.4,satin,0xffffff);box(x,H-.058,0,.07,.01,8.3,glow,new T.Color(1.35,1.25,1.1))}
 for(const [x,z,w,d] of [[6.485,0,.03,10],[0,4.985,13,.03],[4.2,-4.985,4.5,.03],[-6.485,3.4,.03,3.1]])box(x,.06,z,w,.12,d,satin,frame)

 // Window walls: x runs along -z, z along -x. Solid breast, oak ledge, slim white bars.
 const backL=-6.5,backR=1.92,leftF=1.84
 box((backL+backR)/2,sillY/2-.05,-5.02,backR-backL,sillY+.1,.2,matte,wall);box(-6.52,sillY/2-.05,(leftF-5)/2,.2,sillY+.1,leftF+5,matte,wall)
 box((backL+backR)/2,(head+H)/2+.05,-5.02,backR-backL,H-head+.1,.2,matte,wall);box(-6.52,(head+H)/2+.05,(leftF-5)/2,.2,H-head+.1,leftF+5,matte,wall)
 soft((backL+backR)/2,sillY+.02,-4.82,backR-backL,.045,.42,wood,oak,.012);soft(-6.32,sillY+.02,(leftF-5)/2,.42,.045,leftF+5,wood,oak,.012)
 const bays=5,bw=(backR-backL)/bays,bays2=4,lw=(leftF+5)/bays2
 for(let i=0;i<=bays;i++)box(backL+i*bw,(sillY+head)/2,-5,i%bays?.055:.12,head-sillY,.13,satin,frame)
 for(let i=0;i<=bays2;i++)box(-6.5,(sillY+head)/2,-5+i*lw,.13,head-sillY,i%bays2?.055:.12,satin,frame)
 for(const [y,t] of [[sillY+.055,.06],[2.74,.045],[head-.03,.06]]){box((backL+backR)/2,y,-5,backR-backL,t,.11,satin,frame);box(-6.5,y,(leftF-5)/2,.11,t,leftF+5,satin,frame)}

 // A trace of frost gathers in the pane corners; the view itself stays clear.
 const frost=painted(256,512,(c,w,h)=>{
  const im=c.createImageData(w,h),r=random(5),blob=Array.from({length:44},()=>[r()*w,r()*h,8+r()*34,r()])
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const u=Math.min(x,w-1-x)/w,v=(h-1-y)/h,t=y/h
   let k=Math.exp(-(u*8+v*9))*1.25+Math.exp(-(u*13+t*16))*.6;k*=.72+.28*Math.sin(x*.21+Math.sin(y*.13)*3)*Math.sin(y*.17+Math.sin(x*.11)*3)
   for(const b of blob)if(b[3]>.7&&Math.hypot(x-b[0],y-b[1])<b[2]*.2)k*=1.1
   const i=(y*w+x)*4;im.data[i]=im.data[i+1]=im.data[i+2]=255;im.data[i+3]=Math.min(1,Math.max(0,k*(.85+r()*.3)))*165
  }
  c.putImageData(im,0,0)
 })
 const ice=new T.MeshBasicMaterial({map:frost,color:0xeaf3ff,transparent:true,depthWrite:false,fog:false})
 const pane=(x,y,z,w,h,ry)=>{const m=new T.PlaneGeometry(w,h);m.rotateY(ry).translate(x,y,z);return m}
 for(let i=0;i<bays;i++)add(pane(backL+(i+.5)*bw,(sillY+2.74)/2,-5,bw,2.74-sillY,0),ice)
 for(let i=0;i<bays2;i++)add(pane(-6.5,(sillY+2.74)/2,-5+(i+.5)*lw,lw,2.74-sillY,PI/2),ice)
 // Snow resting on the ledges outside.
 for(const [cx,cz,len,ry] of [[(backL+backR)/2,-5.27,backR-backL,0],[-6.77,(leftF-5)/2,leftF+5,PI/2]]){
  box(cx,sillY-.08,cz,ry?.4:len,.05,ry?len:.4,matte,0xdfe2e4)
  const g=new T.PlaneGeometry(len,.44,150,8).rotateX(-PI/2),p=g.attributes.position
  for(let i=0;i<p.count;i++){const x=p.getX(i),v=p.getZ(i)/.22,e=Math.max(0,1-v*v);p.setY(i,(.085+.03*Math.sin(x*2.1)+.02*Math.sin(x*5.7+1)+.01*Math.sin(x*13))*e**.6)}
  g.computeVertexNormals();add(g,matte,cx,sillY-.055,cz,0xfafcff,ry)
 }
 // Sheer curtains drawn back at the corner and beside the solid wall.
 const sheer=new T.MeshStandardMaterial({vertexColors:true,roughness:.95,side:T.DoubleSide,transparent:true,opacity:.8});sheer.userData.noCast=true
 function curtain(x,z,w,ry){
  const g=new T.PlaneGeometry(w,3.1,72,8),p=g.attributes.position
  for(let i=0;i<p.count;i++){const u=p.getX(i)/w,y=p.getY(i)/3.1+.5;p.setZ(i,Math.sin(u*62+Math.sin(u*9)*1.4)*(.05-.016*y));p.setX(i,p.getX(i)*(.88+.12*Math.abs(y-.35)))}
  g.computeVertexNormals();add(g,sheer,x,1.79,z,0xffffff,ry)
 }
 curtain(-6.02,-4.68,.72,0);curtain(-6.24,1.5,.62,PI/2)
 rod(new V(backL,3.37,-4.7),new V(backR,3.37,-4.7),.012,metal,0xd9dbdc);rod(new V(-6.24,3.37,-4.8),new V(-6.24,3.37,leftF),.012,metal,0xd9dbdc)

 const books=[0xe8dfd0,0x7c8f82,0xb5533f,0x34495a,0xd8b26e,0xf5f2ea,0x8d3a36,0xa9b7b9]
 function shelfBooks(x,y,z,n,depth=.2,along='x'){
  let q=0
  for(let i=0;i<n;i++){
   const t=.024+rnd()*.026,h=.19+rnd()*.1,c=pick(books),lean=i===n-1?.14:0
   if(along==='x'){box(x+q+t/2,y+h/2,z,t,h,depth,matte,c,0,0,-lean);box(x+q+t/2,y+h*.78,z+depth/2+.001,t*.7,.012,.002,matte,0xf2e2be)}
   else{box(x,y+h/2,z+q+t/2,depth,h,t,matte,c,0,lean);box(x-depth/2-.001,y+h*.78,z+q+t/2,.002,.012,t*.7,matte,0xf2e2be)}
   q+=t+.003
  }
 }
 function mug(x,y,z,c,r=.042){lathe(x,y,z,[[0,.004],[r*.9,0],[r,.02],[r,.092],[r*.88,.092],[r*.86,.07],[0,.07]],satin,c,18);ring(x+r*1.15,y+.048,z,.026,.006,satin,c);cyl(x,y+.074,z,r*.86,.003,matte,0x5a3a28)}
 function leafy(x,y,z,h,pot=0xf4f1ea){
  lathe(x,y,z,[[0,0],[h*.1,0],[h*.128,h*.2],[h*.112,h*.2],[h*.105,h*.17],[0,h*.17]],satin,pot)
  for(let i=0;i<30;i++){
   const a=i*2.4,t=(i+.5)/30,l=h*(.2+.1*rnd()),o=new V(x,y+h*(.19+.42*t),z),d=new V(Math.cos(a)*(1-.45*t),.55+t*.75,Math.sin(a)*(1-.45*t)).normalize(),e=o.clone().addScaledVector(d,h*(.16+.14*rnd()))
   rod(o,e,h*.0036,matte,0x55703f,5)
   const g=new T.PlaneGeometry(1,1,4,6).translate(0,.5,0),p=g.attributes.position
   for(let j=0;j<p.count;j++){const v=p.getY(j),w=p.getX(j);p.setXYZ(j,w*l*.62*Math.sin(Math.min(1,v*.94+.06)*PI)**.8,l*v,-l*.42*v*v+Math.abs(w)*l*.12)}
   const tone=linear(pick([0x47703f,0x5a8449,0x3b613a,0x6f9458])),vein=tone.clone().lerp(linear(0xc3d59a),.45),tip=tone.clone().multiplyScalar(1.25)
   g.computeVertexNormals();add(g,foliage,e.x,e.y,e.z,p=>Math.abs(p.x)<l*.02?vein:p.y>l*.5?tip:tone,PI/2-a,.62+rnd()*.5)
  }
 }

 // Work island facing the window light.
 const screen=painted(1024,576,(c,w,h)=>{
  const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#8fbfe4');g.addColorStop(.62,'#e4f0f8');c.fillStyle=g;c.fillRect(0,0,w,h)
  for(let k=0;k<4;k++){c.fillStyle=['#c3d9ea','#a3c1d8','#e9f2f9','#ffffff'][k];c.beginPath();c.moveTo(0,h);for(let x=0;x<=w;x+=8)c.lineTo(x,h*(.55+k*.09)-Math.abs(Math.sin(x*.004*(1+k*.4)+k*1.9))*h*(.2-k*.04));c.lineTo(w,h);c.fill()}
  c.fillStyle='#2f5b49';for(let i=0;i<13;i++){const x=40+i*80+rnd()*30,s=30+rnd()*38,y=h*.95;for(let k=0;k<3;k++){c.beginPath();c.moveTo(x,y-s*(2.1-k*.3));c.lineTo(x-s*(.35+k*.17),y-s*(1.25-k*.55));c.lineTo(x+s*(.35+k*.17),y-s*(1.25-k*.55));c.fill()}}
  c.fillStyle='rgba(255,255,255,.92)';c.textAlign='center';c.font='300 118px Georgia,serif';c.fillText('8:30',w/2,h*.33);c.font='26px Georgia,serif';c.fillText('Good morning, December.',w/2,h*.42)
 })
 const panel=new T.MeshBasicMaterial({map:screen});panel.color.setScalar(.92)
 function monitor(x,y,z,ry,w=.82){
  const h=w*.5625,c=Math.cos(ry),s=Math.sin(ry)
  soft(x-s*.1,y+.008,z-c*.1,.26,.014,.19,metal,0xdadcde,.006,ry);box(x-s*.12,y+.17,z-c*.12,.045,.33,.016,metal,0xdadcde,ry)
  soft(x,y+.14+h/2,z,w+.02,h+.02,.026,satin,0xf0f1f2,.01,ry);const g=new T.PlaneGeometry(w,h);add(g,panel,x+s*.0145,y+.14+h/2,z+c*.0145,0xffffff,ry)
 }
 const dx=-3.55,dz=-1.95,top=.742
 soft(dx,top-.018,dz,3.3,.036,1.12,wood,oak,.01)
 for(const e of [-1,1]){for(const q of [-.44,.44])rod(new V(dx+e*1.5,0,dz+q),new V(dx+e*1.42,.71,dz+q*.86),.022,satin,frame,8);box(dx+e*1.42,.69,dz,.04,.04,.8,satin,frame)}
 box(dx,.69,dz-.36,2.84,.04,.03,satin,frame)
 monitor(dx-.72,top,dz-.2,.16);monitor(dx+.98,top,dz-.24,-.1,.72)
 soft(dx-.62,top+.009,dz+.26,.43,.016,.13,satin,0xfafafa,.005,.05);for(let r=0;r<4;r++)for(let i=0;i<13;i++)box(dx-.62-.186+i*.031,top+.02,dz+.215+r*.029,.026,.005,.023,satin,0xe3e6e8)
 soft(dx-.27,top+.012,dz+.27,.058,.022,.1,satin,0xffffff,.01);mug(dx-.08,top,dz+.16,palette.red)
 soft(dx+.94,top+.01,dz+.24,.32,.014,.225,metal,0xcfd2d4,.005,-.1)
 for(let i=0;i<3;i++)soft(dx+.32,top+.014+i*.024,dz-.08,.25,.022,.18,matte,[0x34495a,0xe8dfd0,0xb5533f][i],.004,.12*i-.1)
 cyl(dx-1.42,top+.05,dz-.18,.038,.1,satin,0xf2eee6);for(let i=0;i<6;i++)rod(new V(dx-1.42,top+.04,dz-.18),new V(dx-1.42+.035*Math.cos(i*1.05),top+.19+.02*rnd(),dz-.18+.035*Math.sin(i*1.05)),.0035,matte,pick([0xc23b34,0xe5b254,0x3f6b57]),5)
 deco.tree(dx+.28,dz-.36,.42,{lights:34,balls:13,floor:top});cyl(dx+.28,top+.035,dz-.36,.05,.07,matte,0xb98d5d,.043)
 deco.present(dx+1.42,top,dz-.3,.17,.11,.13,palette.pearl,palette.red,.3)
 function chair(x,z,ry,c){
  const m=(a,b)=>[x+a*Math.cos(ry)+b*Math.sin(ry),z-a*Math.sin(ry)+b*Math.cos(ry)]
  for(let i=0;i<5;i++){const a=i*1.2566,p=new V(x+.28*Math.cos(a),.055,z+.28*Math.sin(a));rod(new V(x,.1,z),p,.016,metal,0xd8dadc,6);ball(p.x,.032,p.z,.032,satin,0x54595d,.032,8)}
  cyl(x,.27,z,.024,.36,metal,0xd8dadc);soft(x,.475,z,.5,.075,.48,linen,c,.035,ry)
  const [a,b]=m(0,.24);soft(a,.8,b,.47,.52,.055,linen,c,.028,ry,.14);const [d,e]=m(0,.27);box(d,.55,e,.06,.24,.02,metal,0xd8dadc,ry,.1)
  for(const s of [-1,1]){const [u,v]=m(s*.275,.03);soft(u,.665,v,.045,.025,.26,satin,0x6a7074,.01,ry);box(u,.56,v,.02,.2,.03,satin,0x6a7074,ry)}
 }
 chair(dx-.62,dz+.94,.12,0xdfe3e2);chair(dx+.95,dz+.98,-.28,0xc9d3cb)
 // Slim oak pendant above the island.
 soft(dx,2.36,dz,2.3,.05,.075,wood,oak,.012);box(dx,2.332,dz,2.2,.008,.05,glow,new T.Color(1.7,1.42,1.06));for(const e of [-1,1])rod(new V(dx+e*.95,2.38,dz),new V(dx+e*.95,H,dz),.003,matte,0x9a9a96,5)

 // Lounge: sofa, plaid cushions and a round table with this morning's cocoa.
 const sx=4.62,sz=-4.12
 for(const a of [-1.3,1.3])for(const b of [-.32,.34])cyl(sx+a,.07,sz+b,.02,.14,wood,oak,.015,8)
 soft(sx,.235,sz,2.9,.2,.92,linen,0xe4e2dc,.05);soft(sx,.6,sz-.37,2.9,.66,.2,linen,0xe4e2dc,.075)
 for(const e of [-1,1]){soft(sx+e*1.4,.43,sz+.02,.19,.46,.92,linen,0xe4e2dc,.07);soft(sx+e*.655,.41,sz+.07,1.29,.18,.76,linen,0xf0eee8,.06);soft(sx+e*.655,.68,sz-.22,1.27,.44,.2,linen,0xf0eee8,.08,0,-.17)}
 soft(sx-1.02,.7,sz+.02,.46,.46,.16,tartan,0xffffff,.075,.22,-.26,.08);soft(sx-.6,.68,sz+.06,.4,.4,.15,linen,0xfffdf8,.07,-.12,-.3,-.1);soft(sx+1.03,.7,sz+.02,.45,.45,.16,linen,0x6d8a76,.075,-.24,-.26,-.06)
 // Folded throw over the arm.
 soft(sx+1.4,.672,sz+.1,.25,.03,.56,tartan,0xffffff,.012);soft(sx+1.51,.46,sz+.1,.02,.42,.56,tartan,0xffffff,.008)
 add(new T.RingGeometry(.001,1.62,96,11),linen,4.42,.016,-2.35,0xf0ebe2,0,-PI/2);cyl(4.42,.008,-2.35,1.62,.015,matte,0xe2dccf,1.625,96)
 for(const [r,t] of [[1.54,.007],[1.49,.003]])add(new T.TorusGeometry(r,t,6,128).scale(1,1,.5),matte,4.42,.016,-2.35,palette.red,0,PI/2)
 const tx=4.45,tz=-2.05
 cyl(tx,.4,tz,.56,.035,wood,oak,.55,40);for(let i=0;i<3;i++)rod(new V(tx+.17*Math.cos(i*2.094),.39,tz+.17*Math.sin(i*2.094)),new V(tx+.42*Math.cos(i*2.094),0,tz+.42*Math.sin(i*2.094)),.017,wood,oak,8)
 mug(tx-.26,.418,tz+.17,0xfaf7f0);mug(tx+.05,.418,tz+.3,palette.red);lathe(tx+.24,.418,tz-.02,[[0,.004],[.08,0],[.135,.016],[.13,.02],[.08,.008],[0,.01]],satin,0xffffff,28)
 for(let i=0;i<7;i++)cyl(tx+.24+.062*Math.cos(i),.434+(i%3)*.009,tz-.02+.062*Math.sin(i*1.7),.031,.011,matte,pick([0xc98f55,0xd9a56a,0xb97e47]),.031,12)
 for(let i=0;i<3;i++)deco.candle(tx-.18+i*.075,.418,tz-.17-(i%2)*.06,.07+i*.035,.026)
 for(let i=0;i<2;i++)soft(tx-.02,.428+i*.014,tz+.02,.24,.013,.31,matte,[0xe6dccb,0x4e6b5c][i],.003,.3+i*.2)
 soft(5.72,.21,-2.35,.56,.42,.56,linen,0xd7a79a,.1)

 // Prints and the wreath give the solid wall one clear focal point.
 function print(x,y,z,w,h,ry,draw){
  const m=picture(painted(384,Math.round(384*h/w),draw)),c=Math.cos(ry),s=Math.sin(ry)
  box(x,y,z,w+.05,h+.05,.026,wood,oak,ry);add(new T.PlaneGeometry(w,h),m,x+s*.0145,y,z+c*.0145,0xffffff,ry)
 }
 const paper=c=>{c.fillStyle='#fbf8f1';c.fillRect(0,0,999,999)}
 print(5.56,2.18,-4.98,.62,.82,0,(c,w,h)=>{paper(c);c.fillStyle='#9fb9b0';c.fillRect(w*.14,h*.12,w*.72,h*.64);c.fillStyle='#f3e3bb';c.beginPath();c.arc(w*.62,h*.3,34,0,7);c.fill();for(let k=0;k<3;k++){c.fillStyle=['#dfe9e8','#7e9c92','#48695d'][k];c.beginPath();c.moveTo(w*.14,h*.76);for(let x=0;x<=1;x+=.05)c.lineTo(w*(.14+.72*x),h*(.5+k*.08)-Math.sin(x*5+k*2)*h*.05);c.lineTo(w*.86,h*.76);c.fill()}c.fillStyle='#46584f';c.textAlign='center';c.font='26px Georgia,serif';c.fillText('winter  /  morning',w/2,h*.88)})
 print(3.56,2.18,-4.98,.62,.82,0,(c,w,h)=>{paper(c);c.strokeStyle='#ad3a34';c.lineWidth=5;c.lineCap='round';for(const [x,y,r] of [[.5,.4,105],[.26,.68,38],[.76,.7,48]])for(let k=0;k<6;k++){const a=k*PI/3,X=w*x,Y=h*y;c.beginPath();c.moveTo(X,Y);c.lineTo(X+Math.cos(a)*r,Y+Math.sin(a)*r);for(const t of [.45,.7])for(const e of [-.75,.75]){c.moveTo(X+Math.cos(a)*r*t,Y+Math.sin(a)*r*t);c.lineTo(X+Math.cos(a)*r*t+Math.cos(a+e)*r*.26,Y+Math.sin(a)*r*t+Math.sin(a+e)*r*.26)}c.stroke()}})
 deco.wreath(4.56,2.2,-4.95,.36,new V(0,0,1))

 // Tall birch shelves on the right wall.
 const bx=6.32
 for(const z of [-2.9,-1.6,-.3])box(bx,1.3,z,.34,2.6,.035,wood,oak)
 for(let j=0;j<7;j++)box(bx,.05+j*.425,-1.6,.34,.03,2.6,wood,oak);box(6.485,1.3,-1.6,.01,2.6,2.6,matte,0xf8f6f1)
 const cell=(i,j)=>[-2.84+i*1.3,.067+j*.425]
 for(let i=0;i<2;i++)for(let j=0;j<6;j++){
  const [z,y]=cell(i,j),k=(i*3+j*2)%5
  if(k===0){shelfBooks(bx,y,z,18,.21,'z');cyl(bx,y+.09,z+1,.055,.18,satin,0xb5533f,.04)}
  else if(k===1){soft(bx,y+.13,z+.28,.27,.26,.38,linen,0xd9cbb5,.02);soft(bx,y+.13,z+.8,.27,.26,.38,linen,0xd9cbb5,.02)}
  else if(k===2){leafy(bx,y,z+.28,.36);shelfBooks(bx,y,z+.58,15,.2,'z')}
  else if(k===3){for(let q=0;q<4;q++)deco.cottage(bx-.06,y,z+.2+q*.25,1.15+.35*(q%2),-PI/2,q===2);for(let q=0;q<3;q++)deco.light(bx-.12,y+.014,z+.32+q*.25)}
  else{shelfBooks(bx,y,z+.03,9,.2,'z');deco.present(bx,y,z+.8,.2,.16,.24,i?0x6d8a76:palette.pearl,palette.gold,.1);ball(bx,y+.06,z+.56,.06,metal,brass)}
 }
 // Coffee bar.
 soft(6.14,.44,2.4,.6,.88,3.1,satin,0xf3f2ee,.012);soft(6.12,.9,2.4,.68,.04,3.2,wood,oak,.01)
 for(let i=0;i<5;i++){box(5.836,.46,1.01+i*.62+.31,.006,.76,.6,satin,0xe9e8e3);cyl(5.82,.7,1.01+i*.62+.31,.012,.02,metal,brass,.012,8)}
 // Oak slats and concealed light turn the bar into the room's second focus.
 box(6.488,2.31,2.4,.016,2.78,3.22,matte,0x5c4a3b)
 for(let i=0;i<54;i++)add(rounded(.03,2.78,.034,.003,1,.3),wood,6.468,2.31,.81+i*.06,oak)
 for(const y of [1.62,2.06]){box(6.36,y,2.4,.24,.03,2.7,wood,oak);box(6.43,y-.021,2.4,.03,.01,2.6,glow,new T.Color(2.6,1.95,1.25))}
 soft(6.18,1.1,1.45,.42,.36,.36,satin,0xf7f6f2,.03);box(5.99,1.1,1.45,.05,.2,.24,metal,0xc4c8ca);cyl(5.98,.95,1.45,.09,.02,metal,0x9da2a5);cyl(5.95,1.13,1.45,.02,.07,metal,0x9da2a5);mug(5.98,.96,1.45,0xffffff,.036)
 for(let i=0;i<3;i++){cyl(6.24,1.01,2+i*.17,.062,.18,satin,[0xe7d6bb,0x8e5a3c,0xf4efe6][i],.062,18);cyl(6.24,1.112,2+i*.17,.064,.025,wood,oak,.064,18)}
 for(let i=0;i<6;i++)mug(6.36,1.636,1.4+i*.16,[0xffffff,palette.red,0x5e7d6b][i%3],.04);shelfBooks(6.38,2.077,1.2,10,.17,'z');leafy(6.36,2.075,2.9,.34);leafy(6.36,1.635,3.2,.27,0xb5533f)
 deco.poinsettia(6.16,.92,2.9,1.45);for(let i=0;i<4;i++)deco.cottage(6.38,1.635,2.42+i*.17,1.25+(i%2)*.35,-PI/2,i===1)
 // Candy canes in a jar.
 cyl(6.05,.99,3.45,.055,.13,satin,0xdfe9ea,.05);for(let i=0;i<6;i++){const a=i*1.05,x=6.05+.028*Math.cos(a),z=3.45+.028*Math.sin(a);for(let q=0;q<9;q++)cyl(x+.0015*q*Math.cos(a),1.03+q*.02,z+.0015*q*Math.sin(a),.0065,.02,satin,q%2?0xffffff:palette.berry,.0065,7);const g=new T.TorusGeometry(.021,.0065,6,10,PI);add(g,satin,x+.034*Math.cos(a),1.2,z+.034*Math.sin(a),palette.berry,-a)}
 deco.swag(new V(6.24,2.04,1.1),new V(6.24,2.04,3.7),.12,{lights:16,size:.15})

 // Green reception wall: brass lettering, console, and gifts waiting for the team.
 const sign=painted(1536,640,(c,w,h)=>{
  c.textAlign='center';c.fillStyle='#fffaf0'
  c.font='104px Georgia,serif';c.fillText('S T U D I O   2 7',w/2,280);c.font='italic 62px Georgia,serif';c.fillText('Merry Christmas & good morning',w/2,410)
  c.strokeStyle='#fff0cf';c.lineWidth=3;for(const e of [-1,1]){c.beginPath();c.moveTo(w/2+e*70,480);c.lineTo(w/2+e*360,480);c.stroke()}
  for(let k=0;k<6;k++){const a=k*PI/3;c.beginPath();c.moveTo(w/2,480);c.lineTo(w/2+26*Math.cos(a),480+26*Math.sin(a));c.stroke()}
 })
 const letters=Object.assign(picture(sign),{transparent:true,depthWrite:false,roughness:.4});letters.userData.open=true
 add(new T.PlaneGeometry(4.3,1.79,26,11),letters,-1.3,2.42,4.992,0xffffff,PI)
 for(let i=0;i<34;i++)if(i<8||i>21)box(-6.3+i*.385,H/2,4.98,.035,H,.04,matte,0x7f9b88)
 soft(-1.3,.79,4.7,3.9,.045,.46,wood,oak,.012);for(const x of [-3.05,-1.3,.45])box(x,.385,4.7,.04,.77,.4,satin,frame);box(-1.3,.3,4.7,3.5,.03,.4,wood,oak)
 deco.swag(new V(-3.3,1.8,4.95),new V(.7,1.8,4.95),.22,{lights:26,size:.2})
 leafy(-2.86,.812,4.66,.62);deco.tree(.24,4.66,.74,{lights:60,balls:22,floor:.812});cyl(.24,.86,4.66,.075,.1,matte,0xb98d5d,.062)
 deco.present(-.45,.812,4.66,.26,.17,.2,palette.red,palette.pearl,.2);deco.present(-.44,.982,4.66,.18,.1,.15,palette.pearl,palette.gold,-.1);shelfBooks(-2.35,.812,4.68,14,.2)
 for(let i=0;i<3;i++)deco.candle(-1.62+i*.12,.812,4.6,.1+(i%2)*.06)
 for(let i=0;i<3;i++)soft(-2.4+i*.95,.43,4.7,.5,.23,.32,linen,0xdccdb6,.02)

 // The hero tree, half against the sky and half against the quiet wall.
 const hx=1.98,hz=-3.62
 lathe(hx,0,hz,[[0,.012],[.25,0],[.31,.12],[.335,.33],[.315,.34],[.3,.27],[0,.27]],linen,0xd2b48c,30);for(let i=0;i<5;i++)ring(hx,.05+i*.062,hz,.268+.03*Math.min(2,i)*.8,.012,matte,i%2?0xc7a679:0xb8956a,0,PI/2)
 deco.tree(hx,hz,2.5,{lights:260,balls:68})
 for(const a of [[1.38,-2.92,.4,.24,.34,palette.pearl,palette.red,.3],[1.42,-2.9,.22,.14,.2,0x5e7d6b,palette.gold,-.4,.24],[2.02,-2.78,.32,.32,.3,palette.red,palette.pearl,-.24],[2.5,-2.98,.46,.16,.3,0xdcc394,0x2f5a42,.42],[2.52,-2.97,.24,.13,.19,palette.pearl,palette.gold,.06,.16],[1.72,-2.6,.19,.12,.16,0xd8b16a,palette.pearl,.7]])
  deco.present(a[0],a[8]||0,a[1],a[2],a[3],a[4],a[5],a[6],a[7])

 // Garlands follow the window heads. Each bay gets its own shallow curve.
 for(let i=0;i<bays;i++)deco.swag(new V(backL+i*bw+.03,3.2,-4.88),new V(backL+(i+1)*bw-.03,3.2,-4.88),.15,{lights:11})
 for(let i=0;i<bays2;i++)deco.swag(new V(-6.38,3.2,-5+i*lw+.03),new V(-6.38,3.2,-5+(i+1)*lw-.03),.15,{lights:10})
 for(let i=1;i<bays;i++)deco.bow(backL+i*bw,3.16,-4.8,.13,palette.red)
 for(const [x,y,z,r] of [[-1.62,2.74,-4.25,.2],[-2.12,2.42,-4.42,.145],[-1.2,2.36,-4.5,.115]])deco.lantern(x,y,z,r,H)
 // Window ledge: a small white village, candles and a red poinsettia.
 const sy=sillY+.043
 for(const [x,s,ry,st] of [[-.98,1.7,.1],[-.72,1.35,-.16],[-.45,2.05,.04,true],[-.14,1.45,.2],[.1,1.8,-.1]])deco.cottage(x,sy,-4.84,s,ry,st)
 for(let i=0;i<8;i++)deco.light(-1.05+i*.17,sy+.012,-4.7+(i%2)*.03)
 for(const [x,h] of [[-2.72,.2],[-2.6,.13],[.62,.17],[.75,.1]])deco.candle(x,sy,-4.8,h,.034)
 deco.poinsettia(-1.78,sy,-4.82,1.5);deco.poinsettia(-6.3,sy,-2.6,1.4);leafy(-4.9,sy,-4.8,.55);leafy(-6.3,sy,.4,.6)
 for(let i=0;i<9;i++){const x=-3.6+rnd()*.7;lathe(x,sy,-4.84+rnd()*.16,[[0,0],[.022,.008],[.026,.025],[.016,.052],[0,.062]],matte,0x86623f,8)}
 leafy(-6.05,0,2.7,1.9);deco.present(-6.02,0,3.55,.42,.3,.4,0xdcc394,palette.red,.2)

 // Soft contact shading under furniture and along the room edges.
 const blob=painted(128,128,(c,w)=>{const g=c.createRadialGradient(w/2,w/2,0,w/2,w/2,w/2);for(let i=0;i<=8;i++)g.addColorStop(i/8,'rgba(255,255,255,'+(1-T.MathUtils.smoothstep(i/8,.1,1))+')');c.fillStyle=g;c.fillRect(0,0,w,w)})
 const ramp=painted(8,128,(c,w,h)=>{const g=c.createLinearGradient(0,h,0,0);for(let i=0;i<=8;i++)g.addColorStop(i/8,'rgba(255,255,255,'+(1-i/8)**2.2+')');c.fillStyle=g;c.fillRect(0,0,w,h)})
 ramp.wrapT=blob.wrapS=blob.wrapT=T.ClampToEdgeWrapping
 const shade=(map,opacity)=>new T.MeshBasicMaterial({map,color:0x2a1f18,transparent:true,opacity,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
 const under=shade(blob,.26),edge=shade(ramp,.05)
 const pool=(x,z,w,d,y=.004)=>add(new T.PlaneGeometry(w,d),under,x,y,z,0xffffff,0,-PI/2)
 pool(hx,hz,2.3,2.1);pool(hx,hz,.95,.95,.005);pool(sx,sz,3.7,1.7);pool(dx,dz,3.9,1.9);pool(tx,tz,1.4,1.4,.017);pool(5.72,-2.35,.85,.85,.017);pool(-6.05,2.7,1,1);pool(-6.02,3.55,.8,.8)
 pool(dx-.62,dz+.94,.95,.95,.005);pool(dx+.95,dz+.98,.95,.95,.005);pool(6.1,2.4,1.5,3.9);pool(6.2,-1.6,1,3.3);pool(-1.3,4.7,4.6,1.1)
 for(const [x,z,w] of [[1.4,-2.92,.62],[2.02,-2.78,.52],[2.5,-2.98,.68],[1.72,-2.6,.32]])pool(x,z,w,w*.9,.006)
 const strip=(w,x,y,z,ry,rx,h=.7)=>{const g=new T.PlaneGeometry(w,h).translate(0,h/2,0);add(g,edge,x,y,z,0xffffff,ry,rx)}
 strip(10,6.494,0,0,-PI/2,0);strip(4.5,4.2,0,-4.994,0,0);strip(13,0,0,4.988,PI,0)
 strip(13,0,.003,-4.95,0,-PI/2,.9);strip(10,6.45,.003,0,-PI/2,-PI/2,.9);strip(13,0,.003,4.95,PI,-PI/2,.8);strip(10,-6.45,.003,0,PI/2,-PI/2,.8)
 for(const [w,x,z,ry] of [[10,6.494,0,-PI/2],[4.5,4.2,-4.994,0],[13,0,4.988,PI]]){const g=new T.PlaneGeometry(w,.5).translate(0,.25,0).rotateZ(PI);add(g,edge,x,H,z,0xffffff,ry)}

 deco.finish()
 // Shadow-only sheets outside the solid walls stop sun leaking past thin edges.
 const veil=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:T.DoubleSide})
 for(const [w,h,x,y,z,ry] of [[4.9,4.3,4.33,1.85,-5.15,0],[8.7,.66,-2.3,.11,-5.15,0],[8.7,.6,-2.3,3.74,-5.15,0],[7.1,.66,-6.63,.11,-1.6,PI/2],[7.1,.6,-6.63,3.74,-1.6,PI/2],[3.4,4.3,-6.63,1.85,3.5,PI/2]]){
  const m=new T.Mesh(new T.PlaneGeometry(w,h),veil);m.position.set(x,y,z);m.rotation.y=ry;m.castShadow=true;room.add(m)
 }
 {const m=new T.Mesh(new T.PlaneGeometry(13.4,10.4),veil);m.position.y=H+.14;m.rotation.x=-PI/2;m.castShadow=true;room.add(m)}
 const meshes=kit.finish(room),lit=meshes.filter(m=>m.material.userData.baked)
 await applyLight(lit)
 const mirror=polishedFloor(meshes.find(m=>m.material===floor))
 const city=winterCity(room,sun),sky=await winterSky(sun)
 const outdoors=new T.Scene();outdoors.add(sky.clone())
 outdoors.children[0].onBeforeRender=sky.onBeforeRender
 room.add(sky)

 // Two bounces from the middle of the room: the first sees only sky-lit
 // surfaces, the second sees their colour too. Costs nothing per frame.
 function probe(pm,scene,hidden,renderer){
  city.shade(renderer);mirror.enabled=false
  const position=new V(-.3,1.75,-.5),visible=hidden.map(o=>o.visible),old=scene.environment,power=scene.environmentIntensity
  hidden.forEach(o=>o.visible=false)
  let last=pm.fromScene(outdoors,0,.1,4200,{size:128})
  try{
   for(const k of [.34,.9]){
    scene.environment=last.texture;scene.environmentIntensity=k
    const next=pm.fromScene(scene,0,.06,4200,{position,size:128});last.dispose();last=next
   }
  }finally{hidden.forEach((o,i)=>o.visible=visible[i]);scene.environment=old;scene.environmentIntensity=power;mirror.enabled=true}
  return last
 }
 // Winter sun: cream key, blue sky fill, and light returned by snow below.
 function tone({key,hemi,scene,altitude}){
  const k=T.MathUtils.smoothstep(altitude,.05,.6)
  key.color.setHex(0xffe8cc).lerp(linear(0xfff8ef),k)
  hemi.color.setHex(0xd3e5ff);hemi.groundColor.setHex(0xf4eee6);hemi.intensity=.86;key.intensity*=1.25
  scene.fog.color.setHex(0xc4dcf4);scene.environmentIntensity=1.2
  // The bake holds one sun angle. Scale it by how much sun meets the windows.
  const enters=(x,y,z)=>8.4*Math.max(0,-z)+6.8*Math.max(0,-x)+.4*y
  setBounce(PI*3.1,PI*key.intensity/6.72*Math.min(1.3,enters(sun.x,sun.y,sun.z)/enters(...bakedSun)))
 }
 return {group:room,probe,tone,fog:.00115,gi:[.2,.14],
  views:[[.1,3.3,.02,-.03],[-1.1,1.5,.62,-.08],[1.1,.9,-.62,-.08]],names:['窓際','デスク','ラウンジ'],
  tag:'<small>STUDIO 27　 /　 WINTER MORNING</small>冬の朝のオフィス',light:[-58,14,96,30],
  clear:(x,z)=>!solids.some(([a,b,c,d])=>x>a&&x<b&&z>c&&z<d),
  animate(t){deco.animate(t);city.animate(t)},
  dump:()=>dumpRoom(meshes,new V(...bakedSun),[6.72,5.75,4.55])}
}

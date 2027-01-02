import {produce} from './market-fruit.js'
import * as T from 'three'
import {enamel} from './market-surfaces.js'
import {painted,random} from './winter-kit.js'

const pi=Math.PI
export function marketStalls(kit){
 const {group,b,metal,wood,matt,glow,standard,shadow,pick,sign,rnd,actions}=kit
 const {box,ball,add,cyl}=b
 const bounce=new T.PointLight(0xffd19a,2.3,3.1)
 bounce.position.set(-2.06,2.12,1.44);group.add(bounce)
 const carton=sign(['●  みかん','愛 媛 産'],'#d5a46c',['#bc521e','#51402c'])
 const x=-2.61,wear=enamel(standard),detail=random(38)
 box(x,.76,.25,.91,.064,4.02,wood,0xd6b48a)
 for(const u of [-3,-2.22]){
  box(u,.704,.25,.073,.086,4,wear,0xffffff)
  for(const z of [-1.68,.25,2.18]){
   box(u,.36,z,.066,.72,.06,wear,0xffffff)
   ball(u+.037,.7,z,.011,metal,0xa49c8d)
   box(u,.029,z,.072,.057,.071,matt,0x392f2c)
  }
 }
 const blue=0x46739a
 for(let j=0;j<6;j++){
  const z=1.87-j*.63
  shadow(x,z,2,1.76)
  for(let k=0;k<2;k++){
   const y=.159+k*.319
   if(j===1||j===4){
    box(x,y,z,.56,.306,.56,matt,0x234a70)
    for(let i=0;i<5;i++)box(x,y-.147+i*.071,z,.593,.024,.583,matt,blue)
    for(let i=0;i<10;i++)box(x+.292,y,z-.27+i*.06,.018,.301,.02,matt,blue)
   }else{
    b.soft(x,y,z,.61,.309,.604,matt,0xc89b63,.009)
    for(const d of [-1,1])box(x+.311,y+.076,z+d*.21,.006,.03,.076,matt,0x63442c)
    if(j%2===0){
     box(x+.312,y-.082,z-.167,.01,.07,.163,matt,0xe7dfc6)
     for(let i=0;i<18;i++)box(x+.318,y-.081,z-.23+.007*i,.005,.045,.001+detail()*.004,matt,0x463c34)
    }
    box(x,y,z,.615,.322,.063,matt,0xad835d)
    add(new T.PlaneGeometry(.57,.298),carton,x+.309,y,z,0xffffff,pi/2)
    add(new T.PlaneGeometry(.55,.285),carton,x,y,z+.305)
   }
  }
 }
 const fill=produce(kit)
 for(let j=0;j<10;j++){
  const z=2.017-j*.385,apple=j>=6
  for(const X of [-2.36,-2.81]){
   const bag=X< -2.5&&!apple
   if(!bag){
    cyl(X,.816,z,.138,.048,matt,0x382e29,.113)
    b.lathe(X,.84,z,[[.138,0],[.149,.026],[.144,.026],[.134,0]],matt,0x382e29,32)
    b.ring(X,.866,z,.149,.007,metal,0x332928,0,pi/2)
    for(let k=0;k<32;k++){
     const a=k*pi/16
     box(X+.136*Math.sin(a),.837,z+.136*Math.cos(a),.004,.069,.009,matt,0x251e17,a,.42)
    }
   }
   fill(X,z,apple,bag,j%3!==1)
  }
 }
 for(const [z,title,price] of [[1.52,'みかん','398円'],[-.55,'りんご','498円']]){
  const map=painted(320,320,c=>{
   c.fillStyle='#ffe071';c.fillRect(0,0,320,320)
   c.textAlign='center';c.fillStyle='#2e2218'
   c.font='900 80px "Yu Gothic"';c.fillText(title,160,90)
   c.font='bold 53px "Yu Gothic"';c.fillText('一盛',160,159)
   c.fillStyle='#c43116';c.fillRect(93,171,137,5)
   c.font='bold 128px Arial';c.fillText(price.slice(0,3),133,285)
   c.font='bold 50px "Yu Gothic"';c.fillText('円',273,280)
  })
  const m=standard({map,emissiveMap:map,emissive:0x7a7252})
  // Pivot the entire card around the lower clamp. The post ends inside it.
  const yaw=1.04,tilt=-.15,height=.247,base=.946,post=-2.19
  const pivot=new T.Vector3(post,base,z)
  const at=(up,depth)=>new T.Vector3(0,up,depth)
   .applyEuler(new T.Euler(tilt,yaw,0,'YXZ')).add(pivot).toArray()
  cyl(post,(base+.792)/2,z,.006,base-.792,metal,0x68594b)
  box(...at(height/2,0),.245,height,.002,matt,0xffdf78,yaw,tilt)
  add(new T.PlaneGeometry(.245,height),m,...at(height/2,.0015),0xffffff,yaw,tilt)
  box(...at(-.005,0),.054,.012,.018,metal,0x68594b,yaw,tilt)
  for(const side of [-1,1])box(...at(.003,side*.005),.054,.014,.006,metal,0x898785,yaw,tilt)
 }
 // Hot deli counter
 box(2.89,.41,-5.41,.99,.82,4.28,wood,0x996d4b)
 for(let i=0;i<26;i++)box(2.386,.39,-3.39-i*.16,.026,.73,.014,wood,0x53311e)
 box(2.89,.83,-5.41,1.04,.064,4.33,metal,0xa6957f)
 box(2.88,1.4,-5.41,.88,.07,4.33,metal,0x574333)
 const pane=standard({color:0xd6ecff,roughness:.12,metalness:.25,opacity:.13,transparent:true,depthWrite:false})
 box(2.461,1.107,-5.41,.009,.51,4.25,pane,0xffffff)
 box(2.52,1.35,-5.41,.052,.045,4.2,glow,0xffedb4)
 for(const z of [-3.28,-5.41,-7.54])box(2.46,1.13,z,.032,.55,.032,metal,0x605040)
 for(let j=0;j<8;j++){
  const z=-3.61-j*.516
  box(2.78,.888,z,.65,.046,.47,metal,0xc7b495)
  for(let k=0;k<12;k++){
   const patty=new T.SphereGeometry(1,10,7).scale(.083,.036,.051)
   add(patty,matt,2.59+.18*(k%3),.948+detail()*.018,z-.162+.111*Math.floor(k/3),pick([0xcc6c1f,0xe6a33d,0xb85813]),detail()*.42-.21,.06,detail()*.28)
  }
  box(2.368,.844,z,.02,.08,.195,matt,0xffebcd)
  add(new T.PlaneGeometry(.176,.063),sign([['コロッケ','メンチ','唐揚げ','串カツ'][j%4]],'#fff6d8','#582f1e'),2.355,.844,z,0xffffff,-pi/2)
 }
 const light=new T.PointLight(0xffbf80,1.8,2.8)
 light.position.set(2.44,1.29,-5.44);group.add(light)
 const mist=painted(128,128,c=>{
  const g=c.createRadialGradient(64,64,0,64,64,64)
  for(const [u,a] of [[0,.68],[.38,.45],[.73,.13],[1,0]])g.addColorStop(u,'rgba(255,255,255,'+a+')')
  c.fillStyle=g;c.fillRect(0,0,128,128)
 })
 for(let j=0;j<24;j++){
  const s=new T.Sprite(new T.SpriteMaterial({map:mist,transparent:true,depthWrite:false,color:0xfff7e8}))
  group.add(s)
  actions.push(t=>{
   const u=(j/24+t*.51)%1
   s.position.set(2.28-u*.12+Math.sin(8*u+j)*.061,1.02+u*1.08,-5.12+Math.cos(9*u+j*3)*.16)
   s.scale.set(.16+u*.33,.33+u*.64,1);s.material.opacity=.58*(1-u)*Math.sin(pi*u)
  })
 }
 shadow(2.54,-5.41,2.72,7)
 flowers(kit)
 newYear(kit)
}
function flowers({b,fest,metal,matt,rnd,pick,shadow}){
 for(let j=0;j<7;j++){
  const x=2.62+rnd()*.23,z=-9.34-j*.46
  b.cyl(x,.217,z,.18,.428,metal,0x908981,.127)
  b.ring(x,.43,z,.18,.014,metal,0xe3dcd4,0,pi/2)
  shadow(x,z,1.22,1.18)
  for(let k=0;k<29;k++){
   const pine=j<2&&k%2===0,kit=pine?fest:b
   const X=x+rnd()*.4-.2,Z=z+rnd()*.4-.2,Y=.66+rnd()*.31+(pine?.54:0)
   kit.rod(new T.Vector3(x,.36,z),new T.Vector3(X,Y,Z),.007,matt,0x486032,4)
   for(let i=0;i<(pine?17:4);i++){
    const a=i*2.4+k,leaf=new T.OctahedronGeometry(1).scale(pine?.012:.026,pine?.146:.083,.009)
    kit.add(leaf,matt,X+.048*Math.sin(a),Y-.052-i*(pine?.021:.048),Z+.048*Math.cos(a),
     pick(pine?[0x345025,0x506829,0x243e23]:[0x4c7829,0x386732,0x769544]),a,pine?.4:.77)
   }
   if(!pine){
    const tint=[0xc92a13,0xc53812,0xffc828,0xfce4c6,0xf0ad91,0xffecbd,0xb73736][j]
    kit.ball(X,Y,Z,.029,matt,0xe9992c,.03,6)
    for(let i=0;i<8;i++){
     const a=i*pi/4
     kit.add(new T.OctahedronGeometry(1).scale(.022,.019,.032),matt,X+.032*Math.sin(a),Y+.011,Z+.032*Math.cos(a),tint,a,-.43)
    }
   }
  }
 }
}
// The seasonal layer has its own geometry and can be hidden without rebuilding the street.
function newYear({fest:f,matt,metal,sign,holiday,actions}){
 function wreath(x,y,z,s){
  const at=(u,v,d=0)=>[x-s*d,y+v,z+s*u]
  for(let i=0;i<3;i++)f.ring(...at(0,0,.013*i),.119+i*.013,.016,matt,0xd6ab60,pi/2)
  for(let i=0;i<36;i++){
   const a=i*pi/18
   f.add(new T.SphereGeometry(.019,6,5).scale(1,1,2.3),matt,...at(.132*Math.sin(a),.132*Math.cos(a),.032),i%2?0xab7136:0xeac57a,pi/2,a,.6)
  }
  for(let i=-7;i<=7;i++){
   const p=at(i*.009,-.17,.041)
   f.rod(new T.Vector3(...p),new T.Vector3(...at(i*.016,-.36+Math.abs(i)*.006,.05)),.009,matt,0xe3be74)
   f.box(...at(i*.011,.204,.04),.019,.219,.014,matt,i%2?0x436025:0x708631,pi/2,0,-i*.076)
  }
  for(const k of [-1,1]){
   for(let j=0;j<3;j++)f.ring(...at(k*.086,.147,.061+j*.005),.05+j*.008,.005,matt,j%2?0xfff2d1:0xe83014,pi/2)
   for(let j=0;j<4;j++)f.box(...at(k*(.033+j*.013),.059-j*.076,.064),.055,.091,.009,matt,0xfffbe8,pi/2,0,k*(j%2?.49:-.51))
  }
  f.ball(...at(0,.135,.087),.05,matt,0xe8710e)
 }
 wreath(-2.965,1.86,-2.53,-1)
 for(const z of [-9.69,-10.45])wreath(3.33,1.87,z,1)
 f.cyl(-2.67,1.23,-5.72,.017,2.46,metal,0xeee9db)
 f.box(-2.67,.065,-5.72,.43,.13,.4,matt,0xb1aaa2)
 f.box(-2.416,2.387,-5.72,.55,.016,.014,matt,0xeee9db)
 const flag=new T.Mesh(new T.PlaneGeometry(.496,1.59,12,22),sign('歳末大売出し','#ce2713','#fff8d4',true))
 flag.position.set(-2.411,1.558,-5.72);flag.castShadow=true
 holiday.add(flag)
 const a=flag.geometry.attributes.position
 actions.push(t=>{
  if(!holiday.visible)return
  for(let i=0;i<a.count;i++){
   const u=a.getX(i)+.25,v=.8-a.getY(i)
   a.setZ(i,u*v*.137*Math.sin(13*u+5*v-3*t))
  }
  a.needsUpdate=true;flag.geometry.computeVertexNormals()
 })
}


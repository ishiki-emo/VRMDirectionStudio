import * as T from 'three'
import {builder,painted,random} from './winter-kit.js'

// New Year decorations for EmoRoom: kagami mochi on the manga shelf, small
// kadomatsu beside the TV and a shimekazari on the wall by the window. They are
// built with the room and only shown while the decor menu says so. The source
// GLB stays as it is.
const PI=Math.PI,V=T.Vector3,smooth=T.MathUtils.smoothstep,mix=T.MathUtils.lerp
const white=0xf7f4ec,red=0xc4262b,gold=0xd8ab4a,leaf=0x3c6b35

function materials(rnd){
 const std=o=>new T.MeshStandardMaterial({vertexColors:true,...o})
 const grain=painted(512,256,(c,w,h)=>{
  c.fillStyle='#ead0a4';c.fillRect(0,0,w,h)
  for(let i=0;i<900;i++){c.fillStyle=rnd()<.5?'rgba(150,100,52,.07)':'rgba(255,240,208,.1)';c.fillRect(rnd()*w-60,rnd()*h,60+rnd()*260,.6+rnd()*1.3)}
 })
 const wood=std({map:grain,roughness:.62});wood.userData.metres=[.5,.25]
 const spot=painted(128,128,(c,w)=>{
  const g=c.createRadialGradient(w/2,w/2,0,w/2,w/2,w/2);g.addColorStop(0,'#fff');g.addColorStop(.5,'#ccc');g.addColorStop(.75,'#555');g.addColorStop(1,'#000')
  c.fillStyle=g;c.fillRect(0,0,w,w)
 },false)
 const touch=new T.MeshStandardMaterial({color:0x1b0d05,alphaMap:spot,transparent:true,opacity:.55,roughness:1,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
 return {wood,touch,matte:std({roughness:.88}),satin:std({roughness:.42}),sheet:std({roughness:.8,side:T.DoubleSide})}
}

// A flat polygon given as [x,y] points, fanned from the first one.
function poly(points,z=0){
 const g=new T.BufferGeometry(),pos=points.flatMap(([x,y])=>[x,y,z]),index=[]
 for(let i=1;i<points.length-1;i++)index.push(0,i,i+1)
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(points.flat(),2))
 g.setIndex(index);g.computeVertexNormals()
 return g
}
// Shide: a zigzag of folded white paper hanging from its top edge.
function shide(kit,m,x,y,z,s=1,ry=0,side=1){
 for(let i=0;i<4;i++){
  const w=.02*s,h=.024*s,dx=side*i*.0095*s
  const g=poly([[-w/2,0],[w/2,0],[w/2+side*.004*s,-h],[-w/2+side*.004*s,-h]]).rotateY(i%2?.3:-.3).translate(dx,-i*h*.86,.0012*i)
  kit.add(g,m.sheet,x,y,z,i%2?0xe9e5da:white,ry)
 }
}
// Urajiro fern: paired leaflets along a drooping stem, running along +x.
function fern(kit,m,at,len,turn,droop,color=0x55783f){
 const local=new T.Matrix4().makeRotationFromEuler(new T.Euler(0,0,turn)).setPosition(at)
 const point=t=>new V(t*len,-droop*t*t,0)
 for(let i=0;i<8;i++)kit.rod(point(i/8).applyMatrix4(local),point((i+1)/8).applyMatrix4(local),.0011,m.matte,0x7a5a34,5)
 for(let i=1;i<=17;i++){
  const t=i/17,p=point(t),l=len*.34*Math.sin(PI*Math.min(1,.2+t*.8))**.7+.004
  for(const s of [-1,1]){
   const g=poly([[0,-.0026],[l*.45,-.0046],[l,0],[l*.45,.0046],[0,.0026]]).rotateX(s*.25).rotateZ(s*(1.15-.35*t)).translate(p.x,p.y,.001)
   kit.add(g.applyMatrix4(local),m.sheet,0,0,0,i%2?color:new T.Color(color).multiplyScalar(.86))
  }
 }
}
function daidai(kit,m,x,y,z,r){
 const g=new T.SphereGeometry(r,32,22),p=g.attributes.position
 for(let i=0;i<p.count;i++){const d=Math.hypot(p.getX(i),p.getZ(i))/r;p.setY(i,p.getY(i)*.88-(p.getY(i)>0?r*.12*Math.exp(-d*d*16):0))}
 g.computeVertexNormals()
 const c=new T.Color()
 kit.add(g,m.satin,x,y,z,q=>c.set(0xf0861a).multiplyScalar(mix(.66,1,smooth(q.y/r,-.8,.2))))
 const top=new V(x,y+r*.8,z)
 kit.rod(top,top.clone().add(new V(r*.1,r*.4,0)),r*.055,m.matte,0x6f6a35,6)
 for(const [ry,tilt] of [[.5,.35],[2.9,.2]]){
  const b=new T.PlaneGeometry(1,1,6,10).translate(0,.5,0),v=b.attributes.position
  for(let i=0;i<v.count;i++){const u=v.getX(i),t=v.getY(i);v.setXYZ(i,u*Math.sin(PI*Math.min(1,t*.94+.06))**.8*r*.8,r*(.25*Math.sin(t*2.6)+Math.abs(u)*.25),t*r*1.65)}
  b.computeVertexNormals()
  kit.add(b,m.sheet,top.x,top.y+r*.16,top.z,q=>c.set(Math.abs(q.x)<r*.04?0x86a558:leaf),ry,tilt*-.5)
 }
}
// Pine sprig: needles fan out around a short twig.
function pine(kit,m,rnd,from,dir,len,count=70,needle=.05){
 const d=dir.clone().normalize(),end=from.clone().addScaledVector(d,len)
 kit.rod(from,end,.0026,m.matte,0x6b4a2c,6)
 const up=Math.abs(d.y)>.9?new V(1,0,0):new V(0,1,0),a=d.clone().cross(up).normalize(),b=d.clone().cross(a)
 for(let i=0;i<count;i++){
  const t=.25+.75*rnd(),q=rnd()*2*PI,open=mix(1.05,.35,t)+rnd()*.25
  const n=d.clone().multiplyScalar(Math.cos(open)).addScaledVector(a,Math.sin(open)*Math.cos(q)).addScaledVector(b,Math.sin(open)*Math.sin(q))
  const s=from.clone().lerp(end,t)
  kit.rod(s,s.clone().addScaledVector(n,needle*(.75+rnd()*.4)),.00085,m.matte,[0x2f5f34,0x3f7440,0x54853f][Math.floor(rnd()*3)],4)
 }
}

function kagami(kit,m){
 // Sanbo: a tray on a box with a round opening, in pale cypress.
 kit.add(new T.PlaneGeometry(.3,.3),m.touch,0,.001,0,0xffffff,0,-PI/2)
 kit.soft(0,.042,0,.132,.084,.132,m.wood,0xffffff,.003)
 kit.add(new T.CircleGeometry(.024,28),m.matte,0,.045,.0666,0x6d5030)
 kit.add(new T.RingGeometry(.0235,.027,28),m.matte,0,.045,.0668,0xb98e5a)
 kit.soft(0,.088,0,.2,.008,.2,m.wood,0xffffff,.002)
 for(const s of [-1,1]){kit.soft(0,.1,s*.098,.204,.022,.006,m.wood,0xffffff,.002);kit.soft(s*.098,.1,0,.006,.022,.204,m.wood,0xffffff,.002)}
 // Shihobeni: white paper with a red border, its corners over the tray edges.
 kit.add(new T.PlaneGeometry(.19,.19),m.sheet,0,.1125,0,white,0,-PI/2)
 for(let i=0;i<4;i++){
  const ry=i*PI/2
  for(const [w,h,z,color] of [[.092,.084,-.0008,white],[.092,.084,0,red],[.078,.071,.0008,white]])
   kit.add(poly([[-w,0],[0,-h],[w,0]]).translate(0,.1135,.1022+z),m.sheet,0,0,0,color,ry)
 }
 // Two rice cakes, soft and slightly settled.
 const c=new T.Color()
 const cake=(y,r,h)=>{
  const pts=[]
  for(let i=0;i<=26;i++){const a=-PI/2+PI*i/26,k=Math.sin(a);pts.push([r*Math.cos(a)**.62,h/2*(1+Math.sign(k)*Math.abs(k)**(k<0?.72:.95))])}
  pts[0][0]=pts[26][0]=0
  const g=new T.LatheGeometry(pts.map(p=>new T.Vector2(...p)),56),p=g.attributes.position
  for(let i=0;i<p.count;i++){const a=Math.atan2(p.getZ(i),p.getX(i)),s=1+.012*Math.sin(a*2+r*90)+.007*Math.sin(a*3+1);p.setX(i,p.getX(i)*s);p.setZ(i,p.getZ(i)*s)}
  g.computeVertexNormals()
  kit.add(g,m.satin,0,y,0,q=>c.set(0xfbf7ee).multiplyScalar(mix(.7,1,smooth(q.y/h,0,.42))))
 }
 cake(.1135,.083,.062);cake(.169,.061,.05)
 // Fern under the cakes.
 for(const s of [-1,1])fern(kit,m,new V(s*.03,.118,.07),.1,s>0?-.12:PI+.12,s>0?.02:-.02)
 daidai(kit,m,0,.243,0,.031)
}

function kadomatsu(kit,m,rnd){
 kit.add(new T.PlaneGeometry(.24,.24),m.touch,0,.001,0,0xffffff,0,-PI/2)
 const c=new T.Color()
 // Straw-wrapped base with three bands of rope.
 const straw=new T.CylinderGeometry(.052,.056,.105,72,6),p=straw.attributes.position
 for(let i=0;i<p.count;i++){const a=Math.atan2(p.getZ(i),p.getX(i)),s=1+.02*Math.sin(a*36);p.setX(i,p.getX(i)*s);p.setZ(i,p.getZ(i)*s)}
 straw.computeVertexNormals()
 kit.add(straw,m.matte,0,.053,0,q=>c.set(0xd3ad68).multiplyScalar(.8+.2*Math.sin(Math.atan2(q.z,q.x)*36)))
 for(const y of [.024,.053,.082])for(const d of [-.0035,.0035])kit.ring(0,y+d,0,.0555,.0038,m.matte,0xa87f42,0,PI/2)
 // Green bamboo cut on the slant, tallest in the middle.
 for(const [x,z,h,r,ry] of [[0,-.008,.385,.0175,0],[-.031,.012,.315,.0165,.25],[.031,.014,.265,.0165,-.25]]){
  const slope=2.1,tilt=(X,Z)=>-Z*slope
  const tube=new T.CylinderGeometry(r,r,h-.06,28,1,true),t=tube.attributes.position
  for(let i=0;i<t.count;i++)if(t.getY(i)>0)t.setY(i,t.getY(i)+tilt(t.getX(i),t.getZ(i)))
  kit.add(tube,m.satin,x,.06+(h-.06)/2,z,0x6f9a45,ry)
  const cut=new T.RingGeometry(r*.68,r,28).rotateX(-PI/2),q=cut.attributes.position
  for(let i=0;i<q.count;i++)q.setY(i,tilt(q.getX(i),q.getZ(i)))
  cut.computeVertexNormals();kit.add(cut,m.sheet,x,h,z,0xf0e3b4,ry)
  const hollow=new T.CircleGeometry(r*.7,24).rotateX(-PI/2),s=hollow.attributes.position
  for(let i=0;i<s.count;i++)s.setY(i,tilt(s.getX(i),s.getZ(i))-.003)
  hollow.computeVertexNormals();kit.add(hollow,m.sheet,x,h,z,0xd2c187,ry)
  for(let y=.155;y<h-.05;y+=.085){kit.ring(x,y,z,r,.0016,m.satin,0x8fb463,0,PI/2);kit.ring(x,y-.005,z,r*.995,.0012,m.satin,0xd9dfb4,0,PI/2)}
 }
 // Pine around the foot, nandina berries and a red and gold cord.
 for(const [x,z,dx,dy,dz,l] of [[-.03,.02,-.75,.8,.35,.06],[.03,.02,.75,.8,.35,.06],[0,.035,0,.75,.8,.05],[-.035,-.02,-.7,1,-.5,.07],[.035,-.02,.7,1,-.5,.07],[-.015,.03,-.4,1,.6,.055],[.018,.03,.4,1,.6,.055]])
  pine(kit,m,rnd,new V(x,.1,z),new V(dx,dy,dz),l,60,.042)
 for(let i=0;i<15;i++)kit.ball(.03+rnd()*.032,.125+rnd()*.04,.045+rnd()*.022,.0056,m.satin,i%4?0xc92a24:0xa81d1d,.0056,10)
 kit.ring(0,.068,0,.0605,.0026,m.satin,red,0,PI/2);kit.ring(0,.0735,0,.06,.0022,m.satin,gold,0,PI/2)
 for(const s of [-1,1]){
  kit.add(new T.TorusGeometry(.014,.0024,8,22).scale(1,.62,1).rotateZ(s*.35),m.satin,s*.0145,.073,.0635,s>0?red:gold)
  kit.rod(new V(0,.07,.064),new V(s*.021,.034,.066),.0022,m.satin,s>0?red:gold,6)
 }
 kit.ball(0,.071,.065,.0052,m.satin,red)
}

// Faces +z, its back against the wall at z = 0.
function shimekazari(kit,m,rnd){
 const R=.105,c=new T.Color()
 // Three twisted strands, thicker at the bottom of the ring.
 for(let k=0;k<3;k++){
  const pts=[]
  for(let i=0;i<150;i++){
   const a=i/150*2*PI,w=mix(.0085,.0145,(1-Math.sin(a))/2),q=a*13+k*2*PI/3
   pts.push(new V((R+w*Math.cos(q))*Math.cos(a),(R+w*Math.cos(q))*Math.sin(a),.026+w*Math.sin(q)))
  }
  const g=new T.TubeGeometry(new T.CatmullRomCurve3(pts,true),420,.0112,8,true)
  kit.add(g,m.matte,0,0,0,q=>c.set(0xd8b872).multiplyScalar(.84+.16*Math.sin(Math.atan2(q.y,q.x)*190+q.z*900)))
 }
 // Loose straw hangs below the knot.
 for(let i=0;i<90;i++){
  const s=rnd()*2-1,l=.1+rnd()*.045
  kit.rod(new V(s*.018,-R-.004,.022+rnd()*.016),new V(s*.058,-R-l,.014+rnd()*.03),.0012,m.matte,[0xd8b872,0xc7a35c,0xe6cb8c][i%3],4)
 }
 kit.ring(0,-R-.03,.028,.0235,.0034,m.matte,0xb18a4a,0,PI/2)
 for(const s of [-1,1])fern(kit,m,new V(s*.01,-R+.022,.046),.125,s>0?-.5:PI+.5,s>0?.022:-.022)
 for(const s of [-1,1])shide(kit,m,s*.05,-R+.012,.054,1.25,0,s)
 for(const s of [-1,1])pine(kit,m,rnd,new V(s*.012,-R+.03,.046),new V(s*.9,.75,.35),.05,55,.036)
 // Mizuhiki bow in red and gold behind the bitter orange.
 for(const s of [-1,1])for(let k=0;k<3;k++){
  kit.add(new T.TorusGeometry(.021+k*.0045,.0017,8,28).scale(1,.58,1).rotateZ(s*.3),m.satin,s*(.027+k*.003),-R+.03,.058,k===1?gold:red)
  kit.rod(new V(0,-R+.02,.06),new V(s*(.03+k*.007),-R-.055+k*.006,.056),.0016,m.satin,k===1?gold:red,6)
 }
 daidai(kit,m,0,-R+.03,.07,.025)
 // The hanging loop and its nail.
 for(const s of [-1,1])kit.rod(new V(s*.014,R+.01,.02),new V(0,R+.05,.008),.0016,m.matte,0xb18a4a,5)
 kit.ball(0,R+.05,.008,.004,m.satin,0x9a8a70)
}

export function placeNewYear(model){
 model.updateMatrixWorld(true)
 const found={}
 model.traverse(o=>{
  if(/^bookshelf_with_manga/i.test(o.name))found.shelf??=o
  else if(/^pothos_plant/i.test(o.name))found.pothos??=o
  else if(o.name==='TV_Table')found.board??=o
  else if(o.name==='Walls')found.walls??=o
 })
 if(!found.shelf||!found.board)return
 const local=new T.Matrix4().copy(model.matrixWorld).invert(),rnd=random(2027),m=materials(rnd)
 const box=o=>new T.Box3().setFromObject(o,true).applyMatrix4(local)
 const shelf=box(found.shelf),board=box(found.board)
 const group=new T.Group();group.name='New Year';group.visible=false
 const put=(x,y,z,ry,make)=>{
  const g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry
  const kit=builder(rnd);make(kit,m,rnd)
  for(const mesh of kit.finish(g)){mesh.material.name='New Year';mesh.userData.noShadow=true}
  group.add(g)
 }
 // The shelf stands against the window wall and faces the room along +x.
 const sx=(shelf.min.x+shelf.max.x)/2+.03
 put(sx,shelf.max.y,shelf.max.z-.3,PI/2+.2,kagami)
 for(const x of [board.min.x+.15,board.max.x-.16])put(x,board.max.y,board.min.z+.2,PI,kadomatsu)
 // Hang the wreath on the actual wall surface between the corner and the window.
 const from=new V(-1,1.36,3.34).applyMatrix4(model.matrixWorld),along=new V(-1,0,0).transformDirection(model.matrixWorld)
 const hit=found.walls&&new T.Raycaster(from,along,0,4).intersectObject(found.walls,true)[0]
 if(hit)put(hit.point.applyMatrix4(local).x+.002,1.36,3.34,PI/2,shimekazari)
 model.add(group)
 // The plant makes room at the other end of the shelf.
 const pot=found.pothos,home=pot?.position.clone(),away=home?.clone()
 if(pot){
  const shift=new V(0,0,shelf.min.z+.2-box(pot).getCenter(new V()).z).applyMatrix4(new T.Matrix4().copy(pot.parent.matrixWorld).invert().multiply(model.matrixWorld).setPosition(0,0,0))
  away.add(shift)
 }
 return on=>{
  group.visible=on
  if(pot){pot.position.copy(on?away:home);pot.updateMatrixWorld(true)}
 }
}

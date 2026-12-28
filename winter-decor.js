import * as T from 'three'
import {cutout,scatter,linear,random} from './winter-kit.js'
import {steady} from './winter-city.js'

const V=T.Vector3,up=new V(0,1,0)
export const palette={red:0xa82a2b,gold:0xdba84c,pearl:0xf5efe6,green:0x2f5a42,berry:0xc22e2c}

// Alpha cards for every evergreen in the room: tree, garlands and wreaths.
export function evergreen(){
 const map=cutout(256,512,[62,104,72],c=>{
  const r=random(31);c.lineCap='round'
  const twig=(x,y,a,l)=>{
   const X=x+Math.sin(a)*l,Y=y-Math.cos(a)*l
   for(let pass=0;pass<2;pass++)for(let d=0;d<l;d+=2.5){
    const t=d/l,px=x+(X-x)*t,py=y+(Y-y)*t
    for(const s of [-1,1]){
     const b=a+s*(.62+r()*.5-.25*t),n=(22+r()*13)*(1-.45*t)
     const tone=pass?['#5f9468','#74a878','#8fbb8b','#4e8560'][Math.floor(r()*4)]:['#2f5b40','#3a6b4a','#2a5140'][Math.floor(r()*3)]
     c.strokeStyle=tone;c.lineWidth=pass?1.9:2.8
     c.beginPath();c.moveTo(px,py);c.lineTo(px+Math.sin(b)*n,py-Math.cos(b)*n);c.stroke()
    }
   }
   c.strokeStyle='#6d5a42';c.lineWidth=3;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()
  }
  for(let i=0;i<6;i++){const y=455-i*62,l=128-i*13;twig(128,y,-.86+i*.05,l);twig(128,y-22,.86-i*.05,l)}
  twig(128,508,0,462)
 })
 const mat=new T.MeshStandardMaterial({map,alphaTest:.42,side:T.DoubleSide,vertexColors:true,roughness:.82,envMapIntensity:1})
 steady(mat)
 const pos=[],nor=[],uv=[],rgb=[],index=[]
 const side=new V(),lift=new V(),p=new V(),n=new V()
 function frond(o,dir,length,width,{roll=0,droop=0,inner=.4,outer=1,centre=null,tint=0xffffff}={}){
  side.crossVectors(dir,Math.abs(dir.y)>.97?new V(1,0,0):up).normalize().applyAxisAngle(dir,roll)
  lift.crossVectors(side,dir).normalize()
  const base=pos.length/3,color=linear(tint)
  for(let k=0;k<4;k++){
   const s=k/3
   for(const e of [-1,1]){
    p.copy(o).addScaledVector(dir,length*s).addScaledVector(side,e*width/2)
    p.y-=droop*length*s*s
    if(centre)n.copy(p).sub(centre).normalize().addScaledVector(lift,.35).normalize();else n.copy(lift)
    pos.push(p.x,p.y,p.z);nor.push(n.x,n.y,n.z);uv.push((e+1)/2,s)
    const v=inner+(outer-inner)*s;rgb.push(color.r*v,color.g*v,color.b*v)
   }
   if(k<3){const i=base+k*2;index.push(i,i+1,i+2,i+2,i+1,i+3)}
  }
 }
 function finish(group){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setIndex(index)
  const m=new T.Mesh(g,mat);m.castShadow=m.receiveShadow=true;group.add(m)
 }
 return {frond,finish}
}

export function decorations(group,kit,mats,rnd){
 const {box,soft,cyl,ball,ring,lathe,rod,add}=kit,{matte,satin,metal,glow}=mats
 const leaf=evergreen(),bulbs=[],shiny=[],satiny=[]
 const pick=a=>a[Math.floor(rnd()*a.length)]
 const light=(x,y,z,s=1)=>bulbs.push({at:[x,y,z],scale:.0085*s,ry:rnd()*6})
 const bauble=(x,y,z,r,color)=>{
  (color===palette.gold?shiny:satiny).push({at:[x,y,z],scale:r,color})
  cyl(x,y+r*1.02,z,r*.2,r*.22,metal,0xd8b878,r*.2,8)
 }
 function bow(x,y,z,s,color,ry=0){
  const m=new T.Matrix4().makeRotationY(ry).setPosition(x,y,z)
  const place=(g,rz,dx,dy,dz)=>{g.rotateZ(rz).translate(dx,dy,dz).applyMatrix4(m);add(g,satin,0,0,0,color)}
  for(const e of [-1,1]){
   place(new T.TorusGeometry(s*.36,s*.12,7,16).scale(1,.66,1.5),e*.3,e*s*.43,s*.1,0)
   place(new T.BoxGeometry(s*.24,s*.95,s*.05),e*.36,e*s*.24,-s*.5,0)
  }
  place(new T.SphereGeometry(s*.19,10,8),0,0,s*.04,s*.05)
 }
 function present(x,y,z,w,h,d,color,ribbon,ry=0){
  soft(x,y+h/2,z,w,h,d,matte,color,.008,ry)
  box(x,y+h/2,z,w*.13,h+.006,d+.006,satin,ribbon,ry);box(x,y+h/2,z,w+.006,h+.006,d*.13,satin,ribbon,ry)
  bow(x,y+h+.02,z,Math.min(w,d)*.42,ribbon,ry)
 }
 function tree(x,z,h,{lights=230,balls=64,floor=0}={}){
  const k=h/2.5,base=floor+.34*k,count=Math.round(250*Math.min(1,.35+k*.65)),core=new V(x,0,z)
  rod(new V(x,floor+.05,z),new V(x,floor+h*.95,z),.03*k,matte,0x6a4b34)
  // Dark inner body so the window never shines through the trunk area.
  add(new T.ConeGeometry(.42*k,h*.72,12,4,true),matte,x,base+h*.44,z,0x1f3a2b)
  const tips=[]
  for(let i=0;i<count;i++){
   const t=(i+.5)/count,s=t**.86,y=base+.1*k+s*(h*.93-(base-floor)),R=(.94*(1-s)**.82+.055)*k*(.88+rnd()*.24)
   const a=i*2.39996+rnd()*.3,slope=-.22+.95*s*s+(rnd()-.5)*.16
   const d=new V(Math.cos(a),slope,Math.sin(a)).normalize(),o=new V(x,y,z).addScaledVector(d,R*.12)
   core.y=y-R*.55
   const opt={centre:core.clone(),droop:.16,inner:.3,outer:.88+rnd()*.3,tint:pick([0xffffff,0xe9f6e6,0xd6eadb,0xf5ffe9])}
   const L=R*.92,W=Math.max(.16*k,L*.56)
   leaf.frond(o,d,L,W,{...opt,roll:(rnd()-.5)*.5});leaf.frond(o,d,L*.94,W*.72,{...opt,roll:1.25})
   if(R>.34*k)for(const e of [-1,1]){
    const q=d.clone().applyAxisAngle(up,e*(.42+rnd()*.2)),m=o.clone().addScaledVector(d,L*.32)
    leaf.frond(m,q,L*.62,W*.76,{...opt,inner:.5,roll:(rnd()-.5)*.7})
   }
   const tip=o.clone().addScaledVector(d,L*.84);tip.y-=.113*L;tips.push([tip,R])
  }
  // Even spacing by golden angle, with sizes easing towards the top.
  for(let i=0;i<balls;i++){
   const [p,R]=tips[Math.floor((i+.3+rnd()*.5)/balls*tips.length*.97)],r=(.026+.02*Math.min(1,R/k)+rnd()*.006)*Math.sqrt(k)
   bauble(p.x,p.y-r*1.1,p.z,r,pick([palette.gold,palette.gold,palette.red,palette.pearl,palette.red,0xc9d6d3]))
  }
  for(let i=0;i<lights;i++){
   const s=(i+.5)/lights,a=s*Math.PI*2*9.5,R=(.9*(1-s)**.82+.06)*k*(.76+rnd()*.17)
   light(x+R*Math.cos(a),base+.06*k+s*(h*.9-(base-floor))-.13*R+(rnd()-.5)*.06*k,z+R*Math.sin(a),Math.sqrt(k)*(.85+rnd()*.35))
  }
  star(x,floor+h+.07*k,z,.15*k)
 }
 function star(x,y,z,r){
  const s=new T.Shape()
  for(let i=0;i<10;i++){const a=i*Math.PI/5+Math.PI/2,q=i%2?r*.45:r;i?s.lineTo(q*Math.cos(a),q*Math.sin(a)):s.moveTo(q*Math.cos(a),q*Math.sin(a))}
  s.closePath()
  const g=new T.ExtrudeGeometry(s,{depth:r*.06,bevelEnabled:true,bevelThickness:r*.17,bevelSize:r*.17,bevelOffset:-r*.17,bevelSegments:1})
  g.translate(0,0,-r*.03);add(g,mats.star,x,y,z,0xffdf9c)
 }
 // Fir swag between two hooks. sag is measured at the centre of the span.
 function swag(a,b,sag,{lights=9,bow:tie=true,size=.2}={}){
  const point=t=>new V().lerpVectors(a,b,t).add(new V(0,-sag*4*t*(1-t),0)),len=a.distanceTo(b),n=Math.ceil(len/.024)
  for(let i=0;i<n;i++){
   const t=i/n,o=point(t),d=point(Math.min(1,t+.02)).sub(point(Math.max(0,t-.02))).normalize()
   const v=d.clone().applyAxisAngle(new V(0,0,1).cross(d).lengthSq()<.1?new V(1,0,0):new V(0,0,1),(rnd()-.5)*1.25).applyAxisAngle(up,(rnd()-.5)*1.1)
   leaf.frond(o,v,size*(.85+rnd()*.7),size*.72,{roll:rnd()*6,inner:.6,outer:1.05,centre:o.clone().add(new V(0,-.09,0))})
  }
  for(let i=0;i<lights;i++){const p=point((i+.5)/lights);light(p.x+(rnd()-.5)*.09,p.y-.03+(rnd()-.5)*.1,p.z+(rnd()-.5)*.09,1.05)}
  for(const t of [.3,.52,.73]){const p=point(t+(rnd()-.5)*.04),r=.028+rnd()*.012;bauble(p.x,p.y-.085,p.z+.02,r,pick([palette.gold,palette.red,palette.pearl]))}
 }
 function wreath(x,y,z,r,normal,color=palette.red){
  const right=new V().crossVectors(up,normal).normalize(),n=132
  for(let i=0;i<n;i++){
   const a=i/n*Math.PI*2,c=right.clone().multiplyScalar(Math.cos(a)).addScaledVector(up,Math.sin(a)),tan=right.clone().multiplyScalar(-Math.sin(a)).addScaledVector(up,Math.cos(a))
   const o=new V(x,y,z).addScaledVector(c,r*(.84+rnd()*.3)).addScaledVector(normal,.01+rnd()*.09)
   const d=tan.addScaledVector(c,(rnd()-.45)*1.3).addScaledVector(normal,rnd()*.45).normalize()
   leaf.frond(o,d,r*.48,r*.3,{roll:rnd()*6,inner:.62,outer:1.05,centre:new V(x,y,z).addScaledVector(c,r).addScaledVector(normal,-.05)})
   if(i%5===1){const q=o.clone().addScaledVector(normal,.075);light(q.x,q.y,q.z)}
   if(i%11===3){const q=o.clone().addScaledVector(normal,.06);bauble(q.x,q.y,q.z,r*(.07+rnd()*.04),pick([palette.berry,palette.gold]))}
  }
  const q=new V(x,y-r*.92,z).addScaledVector(normal,.1);bow(q.x,q.y,q.z,r*.42,color,Math.atan2(normal.x,normal.z))
 }
 // Folded paper star. Vertex colours fake the light passing through its paper.
 function lantern(x,y,z,r,top){
  cyl(x,(y+r*.8+top)/2,z,.0035,top-y-r*.8,matte,0xd9d3c8,.0035,5)
  const dirs=[];for(let i=0;i<20;i++){const t=1-2*(i+.5)/20,a=i*2.39996,q=Math.sqrt(1-t*t);dirs.push(new V(q*Math.cos(a),t,q*Math.sin(a)))}
  for(const d of dirs){
   const g=new T.ConeGeometry(r*.24,r*.78,4,1,true).translate(0,r*.61,0)
   g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,d))
   const base=new T.Color(1.55,1.13,.74),tip=new T.Color(1.02,.93,.82),facet=.88+rnd()*.2
   add(g,glow,x,y,z,p=>base.clone().lerp(tip,Math.min(1,Math.max(0,(p.length()/r-.24)/.72))).multiplyScalar(facet))
  }
  ball(x,y,z,r*.3,glow,new T.Color(1.9,1.35,.8),r*.3,10)
 }
 // White ceramic village, flameless candles and a poinsettia for ledges.
 function cottage(x,y,z,s,ry=0,steeple=false){
  const c=Math.cos(ry),q=Math.sin(ry),at=(dx,dz)=>[x+(dx*c+dz*q)*s,z+(-dx*q+dz*c)*s]
  box(x,y+.05*s,z,.1*s,.1*s,.085*s,satin,0xf7f3ec,ry)
  const roof=new T.CylinderGeometry(.058*s,.058*s,.112*s,3,1,false,Math.PI).rotateX(Math.PI/2).rotateY(Math.PI/2).scale(1,.85,1.05)
  add(roof,satin,x,y+.124*s,z,0xffffff,ry)
  if(steeple){const [a,b]=at(-.03,0);box(a,y+.13*s,b,.036*s,.16*s,.036*s,satin,0xf7f3ec,ry);add(new T.ConeGeometry(.034*s,.09*s,4),satin,a,y+.255*s,b,0xffffff,ry+Math.PI/4)}
  for(const dx of [-.026,.026]){const [a,b]=at(dx,.0428);box(a,y+.052*s,b,.02*s,.034*s,.002,glow,new T.Color(2.3,1.45,.6),ry)}
 }
 function candle(x,y,z,h,r=.027){
  cyl(x,y+h/2,z,r,h,satin,0xfbf4e6,r,16);cyl(x,y+h+.006,z,.0016,.012,matte,0x4a3a2c,.0016,5)
  ball(x,y+h+.024,z,.0068,glow,new T.Color(4.2,2.2,.75),.015,8)
 }
 function poinsettia(x,y,z,s){
  lathe(x,y,z,[[.0,0],[.062*s,0],[.082*s,.13*s],[.074*s,.135*s],[.07*s,.118*s],[0,.115*s]],satin,0xf3ece0)
  for(let k=0;k<5;k++){
   const a0=k*1.257+.3,cx=x+(k?.075*s*Math.cos(a0):0),cz=z+(k?.075*s*Math.sin(a0):0),cy=y+(k?.2:.255)*s
   for(let i=0;i<13;i++){
    const a=i*2.4+k,outer=i>6,l=(outer?.105:.07)*s,g=new T.CircleGeometry(1,6).scale(l*.27,l*.56,1).translate(0,l*.56,0)
    const p=g.attributes.position;for(let j=0;j<p.count;j++)p.setZ(j,-Math.abs(p.getX(j))*.4+p.getY(j)*p.getY(j)*(outer?-1.5:.4))
    g.rotateX(-1.25+(outer?-.12:.3)).rotateY(a);g.computeVertexNormals()
    add(g,mats.petal,cx,cy-(outer?.012*s:0),cz,outer&&i%3===0?0x3c6b45:pick([0xc3272b,0xb01f27,0xd23a35]))
   }
   for(let i=0;i<4;i++)ball(cx+Math.cos(i*1.6)*.009*s,cy+.012*s,cz+Math.sin(i*1.6)*.009*s,.006*s,matte,0xe8c04f,.006*s,6)
  }
 }
 const seconds={value:0}
 function finish(){
  leaf.finish(group)
  const sphere=new T.SphereGeometry(1,14,9)
  scatter(group,sphere,new T.MeshStandardMaterial({roughness:.17,metalness:.95,envMapIntensity:1.15}),shiny,true)
  scatter(group,sphere,new T.MeshStandardMaterial({roughness:.16,metalness:.3,envMapIntensity:1.5}),satiny,true)
  const geo=new T.OctahedronGeometry(1.1)
  const lamp=new T.ShaderMaterial({uniforms:{seconds},
   vertexShader:`uniform float seconds;varying float power;
    void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);
     float id=fract(sin(dot(instanceMatrix[3].xyz,vec3(12.99,78.23,37.7)))*43758.5);
     power=.78+.3*sin(seconds*(.55+id*.7)+id*39.);
     gl_Position=projectionMatrix*viewMatrix*w;}`,
   fragmentShader:'varying float power;void main(){gl_FragColor=vec4(vec3(6.4,3.6,1.35)*power,1.);}'})
  scatter(group,geo,lamp,bulbs)
 }
 return {tree,swag,wreath,lantern,present,bow,star,cottage,candle,poinsettia,bauble,light,finish,leaf,animate:t=>seconds.value=t}
}

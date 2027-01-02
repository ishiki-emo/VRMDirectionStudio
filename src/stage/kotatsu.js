import * as T from 'three'
import {builder,painted,random,relief,rounded} from './winter-kit.js'

// Kotatsu that replaces the coffee table in EmoRoom. The source GLB stays as it
// is. The quilt is one draped sheet: flat below the tabletop, falling in folds,
// and raised over the lap where the avatar sits.
const smooth=T.MathUtils.smoothstep,PI=Math.PI
const top=.424,tea=.0585,cups=[[-.13,-.24,0x5f7f86]]
// Outward distance from the frame and height above the rug, frame to hem.
const drape=[[-.09,.372],[0,.373],[.014,.367],[.026,.345],[.04,.3],[.058,.24],[.082,.175],[.112,.122],[.15,.084],[.2,.064],[.265,.058],[.325,.058],[.366,.051],[.385,.034],[.378,.014],[.355,.006]]

function quiltMaps(std){
 // Persimmon cloth with white sashiko stitching, calm against the patterned rug.
 const map=painted(1024,1024,(c,w)=>{
  c.fillStyle='#a5482c';c.fillRect(0,0,w,w)
  for(let y=0;y<w;y+=4)for(let x=(y/4%2)*4;x<w;x+=8){c.fillStyle='rgba(255,222,190,.06)';c.fillRect(x,y,4,4)}
  c.strokeStyle='#f1dfc0';c.lineWidth=5;c.lineCap='round';c.setLineDash([15,13])
  // Overlapping circles (shippo). Each radius is a quarter of the tile.
  const r=128
  for(let j=-1;j<=8;j++)for(let i=-1;i<=8;i++)if((i+j)%2===0){c.beginPath();c.arc(i*r,j*r,r,0,2*PI);c.stroke()}
  c.setLineDash([]);c.fillStyle='#e2ab4e'
  for(let j=0;j<=8;j+=2)for(let i=0;i<=8;i+=2){c.beginPath();c.arc(i*r,j*r,9,0,7);c.fill()}
 })
 // Padded squares with stitched seams.
 const pads=painted(512,512,(c,w,h)=>{
  const im=c.createImageData(w,h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const v=255*(Math.abs(Math.sin(x/w*2*PI)*Math.sin(y/h*2*PI))**.38),i=(y*w+x)*4
   im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=255
  }
  c.putImageData(im,0,0)
 },false)
 return std({map,roughness:.94,normalMap:relief(pads,9),normalScale:new T.Vector2(.9,.9)})
}

function quilt(hx,hz,lap,tile=.5){
 const rim=[],corner=.045,wide=26,deep=20,turn=14
 for(const [cx,cz,a,len,px,pz] of [[hx,-hz,0,hz,0,1],[hx,hz,PI/2,hx,-1,0],[-hx,hz,PI,hz,0,-1],[-hx,-hz,PI*1.5,hx,1,0]]){
  // One straight side, then the rounded corner that ends it.
  const n=len===hx?wide:deep,ix=cx-Math.sign(cx)*corner,iz=cz-Math.sign(cz)*corner,run=2*(len-corner)
  const nx=Math.round(Math.cos(a)),nz=Math.round(Math.sin(a))
  for(let i=0;i<n;i++)rim.push([ix+nx*corner+px*run*i/n,iz+nz*corner+pz*run*i/n,nx,nz])
  for(let i=0;i<turn;i++){const b=a+PI/2*i/turn;rim.push([ix+px*run+Math.cos(b)*corner,iz+pz*run+Math.sin(b)*corner,Math.cos(b),Math.sin(b)])}
 }
 const curve=new T.CatmullRomCurve3(drape.map(([o,y])=>new T.Vector3(o,y,0)),false,'centripetal'),rows=34
 const profile=curve.getSpacedPoints(rows-1),pos=[],uv=[],index=[],count=rim.length
 let along=0
 const lengths=rim.map((p,i)=>{if(i)along+=Math.hypot(p[0]-rim[i-1][0],p[1]-rim[i-1][1])+.2*Math.hypot(p[2]-rim[i-1][2],p[3]-rim[i-1][3]);return along})
 along+=.05
 let travel=-.09
 profile.forEach((p,j)=>{
  if(j)travel+=p.distanceTo(profile[j-1])
  const loose=1-smooth(p.y,.1,.35),flat=smooth(p.x,.12,.24)
  rim.forEach(([x,z,nx,nz],i)=>{
   const q=lengths[i]/along*2*PI,c=Math.abs(nx*nz)*2
   const fold=.5*Math.sin(q*9+.6)+.32*Math.sin(q*16+2.1)+.24*Math.sin(q*27+.9)
   const out=p.x+loose*(fold*.034+c*.05),lift=loose*(1-flat)*fold*.012+flat*(fold*.5+.5)*.026*smooth(p.y,.004,.05)
   // Over the legs the cloth levels off instead of dropping to the rug.
   const X=x+nx*out,Z=z+nz*out
   const knees=lap?(1-smooth(Math.abs(X-lap),.24,.5))*smooth(-Z,hz-.02,hz+.05)*(1-p.y/.373)*(p.x>.3?.035+.115*smooth(p.y,.006,.052):.15):0
   pos.push(X,p.y+lift+knees,Z)
   uv.push((x+nx*travel)/tile,(z+nz*travel)/tile)
   if(j<rows-1){const a=j*count+i,b=j*count+(i+1)%count;index.push(a,b,a+count,a+count,b,b+count)}
  })
 })
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(index);g.computeVertexNormals()
 return g
}

// Orange peel: oil glands spread evenly over the sphere, so their width in the
// texture grows towards the poles.
function peelMaps(std,rnd){
 const w=1024,h=512,glands=Array.from({length:7600},()=>{const v=Math.acos(1-2*rnd())/PI;return [rnd()*w,v*h,1/Math.max(.09,Math.sin(v*PI)),.8+rnd()*1.1,rnd()]})
 const spot=(c,[x,y,wide,r],k)=>{for(const q of [x,x-w,x+w])if(q>-60&&q<w+60){c.beginPath();c.ellipse(q,y,r*k*wide,r*k,0,0,7);c.fill()}}
 const map=painted(w,h,c=>{
  c.fillStyle='#f28a1c';c.fillRect(0,0,w,h)
  for(let i=0;i<260;i++){
   const v=rnd()*h,wide=1/Math.max(.12,Math.sin(v/h*PI)),r=14+rnd()*40,x=rnd()*w,tint=['255,176,54','226,104,14','250,150,36'][i%3]
   for(const q of [x,x-w,x+w]){c.save();c.translate(q,v);c.scale(wide,1);const g=c.createRadialGradient(0,0,0,0,0,r);g.addColorStop(0,'rgba('+tint+',.2)');g.addColorStop(1,'rgba('+tint+',0)');c.fillStyle=g;c.fillRect(-r,-r,r*2,r*2);c.restore()}
  }
  for(const g of glands){c.fillStyle=g[4]<.7?'rgba(196,84,6,.42)':'rgba(255,196,92,.4)';spot(c,g,1)}
  // A few dry scuffs keep the fruit from looking moulded.
  c.strokeStyle='rgba(170,112,52,.3)'
  for(let i=0;i<16;i++){const x=rnd()*w,y=h*(.25+rnd()*.5);c.lineWidth=.8+rnd();c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+rnd()*16-8,y+rnd()*10,x+rnd()*34-17,y+rnd()*22-11);c.stroke()}
 })
 const height=painted(w,h,c=>{
  c.fillStyle='#b4b4b4';c.fillRect(0,0,w,h)
  for(const g of glands){c.fillStyle='rgba(90,90,90,.35)';spot(c,g,1.7);c.fillStyle='rgba(40,40,40,.5)';spot(c,g,.85)}
 },false)
 return std({map,roughness:.36,normalMap:relief(height,2.6),normalScale:new T.Vector2(.8,.8)})
}
// Segments: juice sacs under a thin skin with white threads.
function pulpMap(std,rnd){
 return std({roughness:.4,map:painted(1024,256,(c,w,h)=>{
  c.fillStyle='#f3941f';c.fillRect(0,0,w,h)
  for(let i=0;i<2600;i++){c.fillStyle=i%2?'rgba(255,190,84,.2)':'rgba(222,108,12,.17)';c.beginPath();c.ellipse(rnd()*w,rnd()*h,2+rnd()*3,6+rnd()*12,0,0,7);c.fill()}
  c.lineCap='round'
  for(let i=0;i<120;i++){
   let x=rnd()*w,y=rnd()*h;c.strokeStyle='rgba(255,244,220,'+(.3+rnd()*.45)+')';c.lineWidth=.8+rnd()*1.8;c.beginPath();c.moveTo(x,y)
   for(let k=0;k<7;k++){x+=rnd()*18-9;y+=8+rnd()*12;c.lineTo(x,y)}c.stroke()
  }
 })})
}

function build({kit,std,wood,satin,matte,petal,peel,pulp,rnd,touch},lap){
 const cx=0,cz=0,floor=0
 const {add,soft,box,cyl,ball,lathe,rod,ring}=kit,V=T.Vector3
 const contact=(x,z,r)=>add(new T.PlaneGeometry(r*2,r*2),touch,x,top+.0007,z,0xffffff,0,-PI/2)
 // Probe light has no contact shadow here, so the cloth darkens under the top.
 const cloth=new T.Color(),shadow=p=>cloth.setScalar(1-.5*smooth(p.y,.27,.37)-.3*(1-smooth(p.y,.004,.03)))
 add(quilt(.5,.36,lap),quiltMaps(std),cx,floor,cz,shadow)
 // Oak top over the quilt, with a thin darker reveal under its edge.
 soft(cx,floor+.384,cz,1.02,.018,.74,wood,0x8a6444,.006);soft(cx,top-.016,cz,1.1,.032,.82,wood,0xffffff,.012)

 // Mandarins in a turned bowl. Vertex colour carries the blush by the stem and
 // the shade below, since the room's probe light has neither.
 const tone=new T.Color(),other=new T.Color()
 const mandarin=(x,y,z,r,ry=0,tilt=0,shade=.5,leafy=false)=>{
  const g=new T.SphereGeometry(r,44,30),p=g.attributes.position,k=[rnd()*6,rnd()*6,rnd()*6],flat=.79+rnd()*.05
  for(let i=0;i<p.count;i++){
   const X=p.getX(i)/r,Y=p.getY(i)/r,Z=p.getZ(i)/r,d=Math.hypot(X,Z),a=Math.atan2(Z,X)
   const lump=1+.012*Math.sin(X*4.1+k[0])+.012*Math.sin(Z*4.7+k[1])+.008*Math.sin(Y*6+X*5+k[2])
   // Shallow creases run out from the stem; the base has a small navel.
   const crease=Y>0?.022*Math.exp(-((d-.3)**2)*14)*Math.cos(a*7+k[0]):0
   const dip=Y>0?.15*Math.exp(-d*d*15):-.07*Math.exp(-d*d*22)
   p.setXYZ(i,X*r*lump,r*(Y*flat*lump-dip+crease),Z*r*lump)
  }
  g.computeVertexNormals()
  // The sphere's first and last columns are the same edge of the texture.
  const n=g.attributes.normal,c=45
  for(let j=0;j<n.count;j+=c){const e=j+c-1,q=new V(n.getX(j)+n.getX(e),n.getY(j)+n.getY(e),n.getZ(j)+n.getZ(e)).normalize();n.setXYZ(j,...q);n.setXYZ(e,...q)}
  const base=new T.Color([0xffffff,0xfff0d2,0xffe2cc][Math.floor(rnd()*3)])
  add(g,peel,x,y,z,q=>{
   const d=Math.hypot(q.x,q.z)/r,up=q.y/r
   tone.copy(base).multiplyScalar(1-shade*(1-smooth(up,-.75,.15)))
   return up>0?tone.lerp(other.setRGB(.86,1.12,.7),.55*Math.exp(-d*d*9)):tone
  },ry,tilt)
  // Five-pointed calyx around the pale stem scar.
  const m=new T.Matrix4().makeRotationFromEuler(new T.Euler(tilt,ry,0,'YXZ')).setPosition(x,y,z),h=r*(flat-.135)
  const put=(geo,color)=>add(geo.applyMatrix4(m),matte,0,0,0,color)
  for(let i=0;i<5;i++)put(new T.SphereGeometry(1,8,6).scale(r*.1,r*.022,r*.048).rotateZ(.16).translate(r*.085,h+r*.012,0).rotateY(i*1.2566+k[0]),i%2?0x6d8340:0x7c9148)
  put(new T.CylinderGeometry(r*.036,r*.05,r*.05,9).translate(0,h+r*.032,0),0xb9a878)
  if(!leafy)return
  put(new T.CylinderGeometry(r*.028,r*.036,r*.3,7).translate(0,r*.15,0).rotateZ(-.3).translate(0,h,0),0x6b7a3a)
  const blade=new T.PlaneGeometry(1,1,8,16).translate(0,.5,0),v=blade.attributes.position
  for(let i=0;i<v.count;i++){
   const u=v.getX(i),t=v.getY(i),w=Math.sin(Math.PI*Math.min(1,t*.95+.05)**.85)**.9
   v.setXYZ(i,u*w*.026,.013*Math.sin(t*2.6)+Math.abs(u)*w*.009+.0012*Math.sin(t*26)*Math.abs(u),t*.056)
  }
  blade.computeVertexNormals()
  add(blade.rotateY(1.9).translate(r*.09,h+r*.24,0).applyMatrix4(m),petal,0,0,0,(()=>{
   // Veins follow the grid of the blade, read back in vertex order.
   let i=0
   return ()=>{const col=i%9,row=Math.floor(i++/9);return other.set(col===4?0xa9bd6a:(row+Math.abs(col-4))%4===0?0x5f8a45:0x3f6f35)}
  })())
 }
 const bx=cx+.3,bz=cz-.08
 lathe(bx,top,bz,[[0,.004],[.06,0],[.066,.012],[.105,.03],[.138,.066],[.143,.068],[.139,.073],[.128,.066],[.095,.036],[0,.022]],satin,q=>{const d=Math.hypot(q.x,q.z);return other.set(0x8a5a36).multiplyScalar(.42+.58*smooth(d,.06,.137))},48)
 contact(bx,bz,.12);contact(cx+.2,cz+.2,.056);contact(cx+.02,cz-.27,.105)
 for(const [x,z] of cups)contact(x,z,.05)
 contact(cx-.36,cz-.14,.092)
 for(let i=0;i<5;i++){const a=i*1.2566+.3;mandarin(bx+.073*Math.cos(a),top+.064,bz+.073*Math.sin(a),.036+rnd()*.003,rnd()*6,.12+rnd()*.4,.72)}
 mandarin(bx+.004,top+.113,bz-.004,.039,.8,.12,.5,true)
 mandarin(cx+.2,top+.0295,cz+.2,.037,1.7,.16)

 // In front of the avatar, between the cup and the bowl.
 // One is peeled: the skin lies open with its pith up, the fruit sits on it.
 const px=cx+.02,pz=cz-.27,plate=top+.0085
 lathe(px,top,pz,[[0,.004],[.05,0],[.085,.012],[.082,.015],[.05,.007],[0,.008]],satin,0xf6f3ec,48)
 for(let i=0;i<5;i++)for(const under of [0,1]){
  const g=new T.PlaneGeometry(1,1,8,12).translate(0,.5,0),p=g.attributes.position,L=.047+.006*Math.sin(i*2.3),curl=.014+.007*Math.sin(i*4.1+1)
  for(let k=0;k<p.count;k++){
   const u=p.getX(k),t=p.getY(k),w=.017+.026*Math.sin(Math.min(1,t*1.12)*PI)**.8*(1-t*.45)
   p.setXYZ(k,u*w*(1-.75*smooth(t,.72,1))+.004*Math.sin(t*3+i)*t,.0012+curl*t**2.4+u*u*.012-under*.0016,.004+t*L)
  }
  g.computeVertexNormals()
  // Rows run from the tip to the base, nine vertices each.
  let k=0
  add(g,petal,px,plate,pz,()=>{const col=k%9,row=Math.floor(k++/9);return other.set(under?0xe9801f:col===0||col===8||row===0?0xf0983a:row%3===1&&col%3===1?0xf3dcae:0xf8e8c6)},i*1.2566+.35)
 }
 const flesh=(g,x,y,z,ry,paint)=>{g.computeVertexNormals();add(g,pulp,x,y,z,paint,ry)}
 {
  const R=.0245,g=new T.SphereGeometry(R,90,26),p=g.attributes.position,near=new Float32Array(p.count)
  for(let i=0;i<p.count;i++){
   const X=p.getX(i),Y=p.getY(i)/R,Z=p.getZ(i),a=Math.atan2(Z,X)/(2*PI)*10+.12*Math.sin(Y*2),f=Math.abs(a-Math.round(a)),d=Math.hypot(X,Z)/R
   near[i]=Math.exp(-((.5-f)**2)*190)
   const s=1-.17*Math.exp(-((.5-f)**2)*70)*smooth(d,.05,.4)
   p.setXYZ(i,X*s,R*(Y*.84-(Y>0?.16:0)*Math.exp(-d*d*18)),Z*s)
  }
  let i=0
  flesh(g,px-.006,plate+.0215,pz-.004,.4,q=>{const d=Math.hypot(q.x,q.z)/R,v=near[i++];return tone.setRGB(1,1,1).lerp(other.set(0xfff3da),Math.min(1,v*.75+.8*Math.exp(-d*d*34))).multiplyScalar(1-.4*(1-smooth(q.y/R,-.8,.05)))})
 }
 for(const [x,z,ry] of [[.05,.028,.5],[.036,.048,1.3]]){
  const g=new T.SphereGeometry(1,20,14),p=g.attributes.position
  for(let i=0;i<p.count;i++){const X=p.getX(i),Y=p.getY(i),Z=p.getZ(i);p.setXYZ(i,X*.0088*(1+.25*Z*Z)+.007*Z*Z,Y*.008*(1+.2*Z*Z)*(X<0?.8:1),Z*.0165)}
  flesh(g,px+x,plate+.0085,pz+z,ry,q=>tone.setRGB(1,1,1).multiplyScalar(1-.35*(1-smooth(q.y,-.007,.001))))
 }

 // Teapot and a cup of green tea.
 const cup=(x,z,color)=>{
  lathe(x,top,z,[[0,.004],[.022,0],[.025,.006],[.034,.02],[.037,.072],[.0345,.073],[.032,.056],[0,.056]],satin,color,24)
  cyl(x,top+tea,z,.0325,.002,satin,0xa3ac4e,.0325,24)
 }
 cups.forEach(([x,z,color])=>cup(x,z,color))
 const kx=cx-.36,kz=cz-.14,clay=0x4a5a55
 lathe(kx,top,kz,[[0,.004],[.045,0],[.05,.008],[.074,.034],[.077,.056],[.06,.088],[.036,.098],[0,.099]],satin,clay,32)
 lathe(kx,top+.096,kz,[[.037,0],[.036,.006],[.012,.014],[.007,.018],[.0125,.027],[.009,.034],[0,.036]],satin,clay,24)
 rod(new V(kx+.055,top+.052,kz+.03),new V(kx+.108,top+.094,kz+.058),.0095,satin,clay,10)
 rod(new V(kx+.045,top+.062,kz-.055),new V(kx+.09,top+.082,kz-.13),.0105,satin,0x8a5a36,10)

 // Morning paper and the remote nobody can find.
 soft(cx-.4,top+.006,cz+.17,.2,.009,.28,matte,0xece7dc,.003,.16)
 for(let i=0;i<7;i++)box(cx-.4+Math.sin(.16)*(-.1+i*.032),top+.0112,cz+.17+Math.cos(.16)*(-.1+i*.032),i?.16:.12,.0008,i?.005:.018,matte,i?0xb9b4aa:0x4a4a4a,.16)
 soft(cx+.42,top+.009,cz+.27,.042,.016,.15,satin,0x3a3f42,.006,-.5)
 for(let i=0;i<5;i++)for(const e of [-1,0,1]){const a=e*.011,b=-.05+i*.021;cyl(cx+.42+a*Math.cos(.5)-b*Math.sin(.5),top+.018,cz+.27+a*Math.sin(.5)+b*Math.cos(.5),.0036,.002,satin,i?0xd9dcdc:0xc23b34,.0036,8)}
}

export function placeKotatsu(model,avatar){
 let table,rug
 model.updateMatrixWorld(true)
 model.traverse(o=>{if(/^wooden_oval_coffee_table/i.test(o.name))table??=o;else if(o.name==='Carpet')rug??=o})
 if(!table)return
 const local=new T.Matrix4().copy(model.matrixWorld).invert(),at=new T.Matrix4().multiplyMatrices(local,table.matrixWorld)
 const x=new T.Vector3().setFromMatrixColumn(at,0),centre=new T.Vector3().setFromMatrixPosition(at)
 centre.y=rug?new T.Box3().setFromObject(rug).applyMatrix4(local).max.y:0
 const group=new T.Group();group.name='Kotatsu'
 group.position.copy(centre);group.rotation.y=Math.atan2(-x.z,x.x);group.updateMatrix()
 // The quilt rises over the lap when the authored seat is at the long side.
 let lap=null
 if(avatar?.length===3){
  const seat=new T.Vector3(avatar[0],centre.y,avatar[2]).applyMatrix4(group.matrix.clone().invert())
  if(seat.z>0){group.rotation.y+=PI;seat.x*=-1;seat.z*=-1}
  if(Math.abs(seat.x)<.3&&seat.z<-.4&&seat.z>-.95)lap=seat.x
 }
 const rnd=random(77),kit=builder(rnd)
 const std=o=>new T.MeshStandardMaterial({vertexColors:true,...o})
 const grain=painted(1024,512,(c,w,h)=>{
  c.fillStyle='#b07a4c';c.fillRect(0,0,w,h)
  for(let i=0;i<3400;i++){c.fillStyle=rnd()<.55?'rgba(84,46,22,.06)':'rgba(255,214,164,.06)';c.fillRect(rnd()*w-90,rnd()*h,60+rnd()*420,.5+rnd()*1.8)}
 })
 const wood=std({map:grain,roughness:.5});wood.userData.metres=[1.7,.85]
 const mats={wood,satin:std({roughness:.38}),matte:std({roughness:.86}),petal:std({roughness:.62,side:T.DoubleSide}),peel:peelMaps(std,rnd),pulp:pulpMap(std,rnd)}
 const spot=painted(128,128,(c,w)=>{
  const g=c.createRadialGradient(w/2,w/2,0,w/2,w/2,w/2);g.addColorStop(0,'#fff');g.addColorStop(.5,'#ddd');g.addColorStop(.72,'#666');g.addColorStop(1,'#000')
  c.fillStyle=g;c.fillRect(0,0,w,w)
 },false)
 mats.touch=new T.MeshStandardMaterial({color:0x1b0d05,alphaMap:spot,transparent:true,opacity:.6,roughness:1,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
 build({kit,std,rnd,...mats},lap)
 const blob=painted(256,256,(c,w)=>{
  c.fillStyle='#000';c.fillRect(0,0,w,w)
  c.filter='blur(16px)';c.fillStyle='#fff';c.beginPath();c.roundRect(44,44,w-88,w-88,40);c.fill()
 },false)
 const ground=new T.MeshStandardMaterial({color:0x1b120c,alphaMap:blob,transparent:true,opacity:.5,roughness:1,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
 kit.add(new T.PlaneGeometry(2.3,2.02),ground,0,.003,0,0xffffff,0,-PI/2)
 kit.finish(group).forEach(m=>{
  m.material.name=m.material===wood?'Kotatsu Wood':'Kotatsu'
  // The room itself casts nothing, so the avatar's shadow would pass through the
  // top and cut hard shapes into folds and fruit. Only the wood receives it.
  m.userData.noShadow=m.material!==wood
 })
 // Nothing else in the room uses the old table's resources.
 table.traverse(o=>{
  if(!o.isMesh)return
  o.geometry.dispose()
  for(const m of [o.material].flat()){for(const v of Object.values(m))if(v?.isTexture)v.dispose();m.dispose()}
 })
 table.removeFromParent();model.add(group)
 return group
}

// Steam over the tea. It is added after the room's materials are converted, and
// its shape depends only on the time, so playback and export agree.
export function teaSteam(group){
 const time={value:0},width=.13,height=.27
 const geometry=new T.PlaneGeometry(width,height).translate(0,height/2,0)
 const material=new T.ShaderMaterial({
  uniforms:{time},transparent:true,depthWrite:false,side:T.DoubleSide,
  vertexShader:`varying vec2 vUv;varying float seed;void main(){
   vUv=uv;
   vec4 at=modelMatrix*vec4(0.,0.,0.,1.);
   seed=fract(at.x*3.7+at.z*5.3)*20.;
   // Turn around the vertical axis only, so the plume always rises.
   vec2 away=cameraPosition.xz-at.xz;
   vec2 side=normalize(vec2(away.y,-away.x)+1e-5);
   at.xz+=side*position.x;at.y+=position.y;
   gl_Position=projectionMatrix*viewMatrix*at;}`,
  fragmentShader:`varying vec2 vUv;varying float seed;uniform float time;
   float hash(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.35);return fract(p.x*p.y);}
   float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
   float fbm(vec2 p){return .55*noise(p)+.3*noise(p*2.1+7.3)+.15*noise(p*4.3+3.1);}
   void main(){
    // Multisampled edges can extrapolate the varying past the quad.
    float y=clamp(vUv.y,0.,1.),x=clamp(vUv.x,0.,1.)-.5,t=time;
    // The column bends more the higher it climbs.
    x-=(noise(vec2(y*1.9-t*.42,seed))-.5)*.62*y+(noise(vec2(y*4.6-t*.8,seed+9.))-.5)*.2*y;
    float spread=mix(.13,.27,smoothstep(0.,.9,y));
    float body=exp(-x*x/(spread*spread)*1.6);
    vec2 p=vec2(x*5.2/(.6+y*.8),y*2.7-t*.62)+seed;
    p.x+=(fbm(p*.9+vec2(0.,t*.11))-.5)*1.7;
    float ribbon=pow(clamp(1.-abs(fbm(p)*2.-1.),0.,1.),4.);
    float breath=.7+.3*noise(vec2(t*.35,seed+3.));
    float a=body*(.16+.84*ribbon)*smoothstep(0.,.1,y)*pow(1.-y,1.35)*breath;
    a*=smoothstep(.5,.4,abs(clamp(vUv.x,0.,1.)-.5));
    gl_FragColor=vec4(vec3(1.,.965,.92),clamp(a*.75,0.,1.));
   }`})
 for(const [x,z] of cups){
  const m=new T.Mesh(geometry,material);m.position.set(x,top+tea+.004,z);m.renderOrder=2;group.add(m)
 }
 group.updateMatrixWorld(true)
 return {animate(t){time.value=t},dispose(){geometry.dispose();material.dispose()}}
}

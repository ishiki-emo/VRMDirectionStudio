import * as T from 'three'

// Procedural road surfaces and roadside hardware. All dimensions in metres.
export function road(scene,height){
 const pi=Math.PI, slope=.142, ang=Math.atan(slope), sec=Math.hypot(1,slope);
 let seed=833711;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 function canvas(w,h=w){const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d',{willReadFrequently:true})}
 function texture(g,u=1,v=1){const t=new T.CanvasTexture(g.canvas);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(u,v);t.anisotropy=8;return t}
 function m(color,props={}){return new T.MeshStandardMaterial({color,roughness:.87,...props})}
 function line(g,c,w,points){g.beginPath();for(const p of points)g.lineTo(...p);g.strokeStyle=c;g.lineWidth=w;g.stroke()}
 function surface(w,h,b,contrast,road=false){
   const g=canvas(w,h),p=g.createImageData(w,h),f=new Float32Array(w*h)
   for(let step=128;step>=2;step>>=1){
    const a=w/step,d=h/step,q=Float32Array.from({length:a*d},()=>rand()-.5)
    for(let y=0,k=0;y<h;y++){
      const j=Math.floor(y/step),s=(y%step)/step,j2=(j+1)%d
      for(let x=0;x<w;x++,k++){
       const i=Math.floor(x/step),t=(x%step)/step,i2=(i+1)%a
       f[k]+=((q[i+a*j]*(1-t)+q[i2+a*j]*t)*(1-s)+(q[i+a*j2]*(1-t)+q[i2+a*j2]*t)*s)*(step==2?44:step==4?23:step>=64?21:11)
      }
    }
   }
   for(let k=0;k<f.length;k++){
     const x=(k%w)/w, tracks=road?Math.pow(Math.cos(x*4*pi),10)*8 - Math.pow(2*x-1,8)*19:0
     const v=b+contrast*(f[k]+(rand()-.5)*43+tracks)
     p.data[k*4]=v+1;p.data[k*4+1]=v;p.data[k*4+2]=v+(road?0:-6);p.data[k*4+3]=255
   }
   g.putImageData(p,0,0)
   if(road){
    // Patched utility cuts, tar seams, spalling and gravel
    for(let i=0;i<9;i++){
     const x=rand()*w,y=rand()*h,a=50+rand()*310,b=65+rand()*340;
     g.fillStyle='rgba(11,9,6,.1)';g.fillRect(x,y,a,b)
     g.strokeStyle='rgba(35,25,14,.33)';g.lineWidth=1.6;g.strokeRect(x,y,a,b)
    }
    function split(x,y,angle,n,size){
      const points=[[x,y]]
      for(let j=0;j<n;j++){
       const a=angle+(rand()-.5)*1.85,l=4+rand()*12;
       x+=Math.cos(a)*l;y+=Math.sin(a)*l;
       points.push([x,y])
       if(size>1.3&&rand()<.063)split(x,y,a+(rand()>.5?.9:-.9),Math.floor(n*.42),size*.5)
      }
      line(g,'rgba(24,18,16,.13)',size*3.1,points)
      line(g,'rgba(26,22,19,.58)',size,points)
    }
    for(let i=0;i<21;i++)split(rand()*w,rand()*h,rand()*pi*2,12+rand()*48,.8+rand()*2.2)
    for(let i=0;i<13000;i++){
     g.fillStyle=rand()>.5?'#ecdbb73c':'#100e0c50'
     g.fillRect(rand()*w,rand()*h,rand()*3,rand()*2)
    }
   }
   return g
 }
 const tar=surface(1024,2048,93,1,true), cement=surface(512,512,159,.96)
 const iron=surface(256,256,202,.56)
 for(let i=0;i<18;i++){
  let x=rand()*256,y=rand()*256;
  for(let j=0;j<45;j++){
   iron.fillStyle=rand()<.5?'#6c392775':'#9f552a56'
   iron.fillRect(x+(rand()-.5)*rand()*24,y+(rand()-.5)*rand()*27,rand()*4,rand()*5)
  }
 }
 const bmap=(g,u,v,color=0xffffff,roughness=.94,metalness=0)=>{const map=texture(g,u,v);return m(color,{map,bumpMap:map,bumpScale:g===tar?.018:.008,roughness,metalness})}
 const stone=bmap(cement,1,1),steel=bmap(iron,2,1,0xfffef7,.41,.32),black=m(0x222428),grey=m(0x514f48),metal=m(0x636464,{metalness:.42,roughness:.53}),orange=bmap(iron,1,3,0xff7219,.47,.14),white=m(0xe1dfce)
 const box=new T.BoxGeometry(),rod=new T.CylinderGeometry(1,1,1,16),plane=new T.PlaneGeometry()
 const batches=new Map(),dummy=new T.Object3D()
 function add(geo,mat,x,y,z,w,h,d,rx=0,ry=0,rz=0){
  const id=geo.uuid+mat.uuid
  if(!batches.has(id))batches.set(id,{geo,mat,transforms:[]})
  dummy.position.set(x,y,z);dummy.rotation.set(rx,ry,rz,'YXZ');dummy.scale.set(w,h,d);dummy.updateMatrix()
  batches.get(id).transforms.push(dummy.matrix.clone())
 }
 function roadBox(mat,x,z,w,l,h,t=0,sloped=z>4){
   add(box,mat,x,height(z)+t-h*.5,z,w,h,l*(sloped?sec:1),sloped?-ang:0)
 }
 roadBox(bmap(tar,1,6.8),0,41,5.4,74,.22)
 roadBox(bmap(tar,1,.092),0,3.5,5.4,1,.215,0,false)
 roadBox(bmap(tar,45,.83,0xf3f4f4),0,-7.5,300,9,.22)
 for(const s of [-1,1]){
   const x=s*3.04
   roadBox(grey,x,41,.69,74,.22,-.02)
   roadBox(stone,x,3.5,.69,1,.24,.019)
   for(let i=0;i<74;i++){
     const z=4.5+i
     roadBox(stone,s*3.226,z,.326,.994,.17,.067)
     if(i%6===1){
       roadBox(black,s*2.883,z,.35,.996,.065,-.004)
       for(let j=0;j<20;j++)roadBox(metal,s*2.883,z-.475+j*.05,.335,.019,.023,.009)
       for(let dx of [-.154,0,.154])roadBox(metal,s*2.883+dx,z,.017,.995,.03,.008)
     }else{
      roadBox(stone,s*2.883,z,.352,.985,.122,.009)
      roadBox(grey,s*2.883,z-.42,.115,.026,.006,.011)
     }
   }
 }
 // Promenade and curb
 roadBox(grey,0,-13.5,300,3,.30,.106)
 const walk=bmap(cement,2,2,0xe0d6c2)
 for(let i=-75;i<75;i++){
   roadBox(walk,i*2+1,-13.59,1.986,2.82,.07,.12)
   roadBox(stone,i*2+1,-12.09,1.989,.185,.225,.145)
 }
 // Flaking white thermoplastic paint
 function paint(g){
   const {width:w,height:h}=g.canvas
   g.globalCompositeOperation='destination-out'
   for(let i=0;i<w*h/37;i++){
     g.fillStyle='rgba(0,0,0,'+rand()+')'
     const x=rand()*w,y=rand()*h,r=rand()**4*5
     g.fillRect(x,y,1+r,1+rand()*r)
   }
   for(let i=0;i<60;i++){
    const x=rand()*w,y=rand()*h
    for(let j=0;j<18;j++)g.fillRect(x+(rand()-.5)*28,y+(rand()-.5)*28,rand()*6,rand()*6)
   }
   g.globalCompositeOperation='source-over'
   return m(0xe7e3d7,{map:texture(g),alphaTest:.42,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
 }
 const markCtx=canvas(128,512);markCtx.fillStyle='#fff';markCtx.fillRect(0,0,128,512)
 const stripe=paint(markCtx),yellow=stripe.clone();yellow.color.setHex(0xef9d22)
 function mark(x,z,w,l,material=stripe){
   add(plane,material,x,height(z)+.003,z,w,l*(z>4?sec:1),1,-pi/2-(z>4?ang:0))
 }
 for(let i=0;i<20;i++)for(const s of [-1,1])mark(s*2.38,5.85+i*3.7,.105,3.7)
 mark(-1.19,5.6,2.47,.36)
 const lettering=canvas(384,1536)
 lettering.scale(1,1.46);lettering.textAlign='center';lettering.textBaseline='middle';lettering.fillStyle='#fff';lettering.font='900 305px "Noto Sans CJK JP",sans-serif'
 Array.from('止まれ').forEach((c,i)=>lettering.fillText(c,192,164+i*350))
 mark(-1.05,9.8,1.16,6.54,paint(lettering))
 for(let i=-30;i<30;i++){
  mark(i*5+2.5,-11.37,5,.125)
  if(i!==-1&&i!==0)mark(i*5+2.5,-3.74,5,.125)
  mark(i*5+2.5,-7.54,5,.116,yellow)
 }
 for(let i=0;i<8;i++)mark(5.4,-4.41-i*.89,3.36,.42)
 mark(1.94,-9.45,.37,3.62);mark(8.87,-5.64,.37,3.65)
 for(let i=-4;i<=4;i++)mark(.6*i,-3.74,.33,.105)
 // Salt-stained white painted steel. Paired horizontal bars with short vertical balusters.
 const amber=m(0xf7a520,{emissive:0x9d5307,emissiveIntensity:.5})
 for(let i=-75;i<=75;i++){
   const x=i*2,z=-14.79
   add(rod,steel,x,.67,z,.052,1.1,.052)
   add(rod,metal,x,.166,z,.084,.092,.084)
   add(rod,steel,x,1.217,z,.056,.024,.056)
   if(i%4===0)add(rod,amber,x,.974,z+.053,.042,.018,.042,pi/2)
   if(i<75){
     for(const [y,r] of [[1.151,.043],[.905,.022],[.355,.029]])add(rod,steel,x+1,y,z,r,2,r,0,0,pi/2)
     for(let j=1;j<10;j++)add(box,steel,x+j*.2,.628,z,.021,.555,.022)
   }
 }
 // Inspection covers
 for(const [x,z] of [[.75,13.9],[-1.42,25],[.84,40.25],[14,-5.2],[-4,-9.2]]){
   const a=z>4?-ang:0
   add(rod,black,x,height(z)-.007,z,.338,.027,.338,a)
   add(rod,metal,x,height(z)+.002,z,.302,.015,.302,a)
   for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++)if(i*i+j*j<30){
     const zz=z+j*.049
     add(box,grey,x+i*.049,height(zz)+.012,zz,.034,.006,.011,a,0,(i+j)%2*.05)
   }
 }
 function sign(x,z,h,size,draw,rotation=0){
   const y=height(z),g=canvas(512)
   draw(g)
   const mat=m(0xffffff,{map:texture(g),alphaTest:.5,roughness:.54,side:T.DoubleSide})
   add(rod,steel,x,y+h*.5,z,.036,h+.045,.036)
   add(rod,stone,x,y+.146,z,.108,.287,.108)
   for(let a of [-.125,.125])add(box,metal,x,y+h+a,z,.115,.046,.082,0,rotation)
   add(plane,mat,x+.06*Math.sin(rotation),y+h,z+.06*Math.cos(rotation),size,size,1,0,rotation)
 }
 function label(g,text,x,y,px,color='#fff'){
   g.textAlign='center';g.textBaseline='middle';g.font='bold '+px+'px "Noto Sans CJK JP", sans-serif'
   g.fillStyle=color;g.fillText(text,x,y)
 }
 function polygon(g,pts,fill,border,width){
   g.beginPath();for(const p of pts)g.lineTo(...p);g.closePath();g.fillStyle=fill;g.fill()
   g.lineJoin='round';g.strokeStyle=border;g.lineWidth=width;g.stroke()
 }
 sign(-2.979,6.42,2.06,.83,g=>{
    polygon(g,[[28,52],[484,52],[256,452]],'#d20b20','#eeeeea',27)
    polygon(g,[[28,52],[484,52],[256,452]],'#d20b20','#d20b20',6)
    label(g,'止まれ',256,146,94);label(g,'STOP',256,234,63)
 },.12)
 sign(-3,16.8,2.35,.76,g=>{
    polygon(g,[[256,20],[492,256],[256,492],[20,256]],'#ffbd04','#ffbd04',34)
    polygon(g,[[256,20],[492,256],[256,492],[20,256]],'#ffbd04','#1d1c17',14)
    g.fillStyle='#1a1812'
    g.beginPath();g.roundRect(121,187,270,105,24);g.fill()
    g.fillRect(141,164,217,21)
    line(g,'#151412',10,[[246,116],[285,140],[246,165],[207,140],[246,116]])
    g.fillStyle='#ffbd04'
    for(let i=0;i<5;i++)g.fillRect(141+i*49,210,34,37)
    for(let i of [173,337]){
     g.beginPath();g.arc(i,300,19,0,pi*2);g.fillStyle='#1a1812';g.fill()
    }
    line(g,'#171614',14,[[128,323],[384,323]])
 },.04)
 sign(11,-11.87,2.45,.7,g=>{
   polygon(g,[[45,67],[467,67],[446,223],[329,415],[256,456],[183,415],[66,223]],'#1758aa','#fafafa',20)
   label(g,'国 道',256,126,62);label(g,'128',256,228,150);label(g,'ROUTE',256,338,50)
 },-.85)
 // One optional local reflection capture, overlaid with the glossy HDR sky.
 let captureMirror
 {
   const x=3.012,z=6.8,y=height(z),a=-.52
   add(rod,orange,x,y+1.39,z,.047,2.78,.047)
   add(rod,stone,x,y+.12,z,.118,.24,.118)
   add(rod,metal,x,y+2.49,z,.06,.125,.06)
   add(box,orange,x-.192,y+2.49,z,.395,.048,.066)
   add(rod,black,x,y+.44,z,.048,.103,.048)
   add(rod,black,x,y+.71,z,.048,.103,.048)
   const g=canvas(128,512)
   g.fillStyle='#fffaee';g.fillRect(0,0,128,512)
   label(g,'↑',64,78,110,'#d02010');label(g,'注',64,233,103,'#181817');label(g,'意',64,364,103,'#181817')
   add(box,orange,x,y+1.53,z+.059,.167,.61,.016)
   add(plane,m(0xffffff,{map:texture(g)}),x,y+1.53,z+.069,.148,.594,1)
   const mx=x-.382,my=y+2.49
   add(rod,orange,mx,my,z,.439,.122,.439,pi/2,a)
   add(rod,black,mx+.063*Math.sin(a),my,z+.063*Math.cos(a),.405,.014,.405,pi/2,a)
   const sphere=new T.SphereGeometry(1,40,24),reflect=m(0xe7f6fc,{metalness:.96,roughness:.077})
   captureMirror=renderer=>{
     const view=new T.PerspectiveCamera(116,1,.26,4400)
     view.position.set(mx-.09,my,z+.155)
     view.lookAt(mx-2.5,my-.36,z+4)
     const buffer=new T.WebGLRenderTarget(192,192,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
     const prev=renderer.getRenderTarget()
     renderer.setRenderTarget(buffer)
     renderer.render(scene,view)
     renderer.setRenderTarget(prev)
     const p=sphere.attributes.position,uv=sphere.attributes.uv
     for(let i=0;i<p.count;i++){
       const X=p.getX(i),Y=p.getY(i),k=.28+.22*(X*X+Y*Y)
       uv.setXY(i,.5-X*k,.5+Y*k)
     }
     uv.needsUpdate=true
     reflect.emissiveMap=buffer.texture
     reflect.emissive.setHex(0xffffff)
     reflect.emissiveIntensity=.78
     reflect.color.setHex(0x68717a)
     reflect.needsUpdate=true
   }
   add(sphere,reflect,mx+.061*Math.sin(a),my,z+.061*Math.cos(a),.397,.397,.088,.14,a)
   const hood=new T.CylinderGeometry(.446,.446,.209,36,1,true,-1.07,2.14)
   orange.side=T.DoubleSide
   add(hood,orange,mx+.069*Math.sin(a),my,z+.069*Math.cos(a),1,1,1,-pi/2,a)
 }
 for(const {geo,mat,transforms} of batches.values()){
    const mesh=new T.InstancedMesh(geo,mat,transforms.length)
    transforms.forEach((t,i)=>mesh.setMatrixAt(i,t))
    mesh.receiveShadow=true;mesh.castShadow=geo!==plane||mat.side===T.DoubleSide
    scene.add(mesh)
 }
 return captureMirror
}

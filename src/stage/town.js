import * as T from 'three'

// Modular hillside street. Distances in metres. All repeated components are batched.
export function town(scene,height,plants) {
 let seed=7819
 const rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
 const pick=a=>a[Math.floor(rand()*a.length)]
 const V=T.Vector3, geo=new T.BoxGeometry(), cylinder=new T.CylinderGeometry(.5,.5,1,10), quad=new T.PlaneGeometry(), rock=new T.IcosahedronGeometry(1,1)
 const mats=[], batches=new Map(), o=new T.Object3D()
 const mat=(opt={})=>mats.push(new T.MeshStandardMaterial(opt))-1
 const basic=mat({roughness:.82}), metal=mat({roughness:.46,metalness:.46}), glass=mat({roughness:.14,metalness:.65}),lit=mat({emissive:0xffc07c,emissiveIntensity:1.4})
 function stamp(id,g,col,x,y,z,w,h,d,rotation) {
   const key=id+':'+g.id
   if(!batches.has(key))batches.set(key,{g,id,items:[]})
   o.position.set(x,y,z);o.scale.set(w,h,d)
   if(rotation?.isQuaternion)o.quaternion.copy(rotation)
   else o.rotation.set(...(rotation||[0,0,0]))
   o.updateMatrix()
   batches.get(key).items.push([o.matrix.clone(),new T.Color(col)])
 }
 const box=(c,x,y,z,w,h,d,m=basic,r)=>stamp(m,geo,c,x,y,z,w,h,d,r)
 function rod(c,x,y,z,X,Y,Z,r,m=metal,g=cylinder) {
  const dir=new V(X-x,Y-y,Z-z),l=dir.length()
  stamp(m,g,c,(x+X)/2,(y+Y)/2,(z+Z)/2,r*2,l,r*2,new T.Quaternion().setFromUnitVectors(new V(0,1,0),dir.normalize()))
 }
 function canvas(w,h,paint) {
   const a=document.createElement('canvas');a.width=w;a.height=h
   paint(a.getContext('2d'),w,h)
   const map=new T.CanvasTexture(a)
   map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
   map.wrapS=map.wrapT=T.RepeatWrapping
   return map
 }
 function surf(type) {
   const map=canvas(512,512,(p,w,h)=>{
     p.fillStyle='#efede9';p.fillRect(0,0,w,h)
     if(type==='block'||type==='roof'||type==='siding'){
       const step=type==='block'?64:type==='roof'?64:40
       for(let y=0;y<h;y+=step){
        const dx=type==='siding'?512:type==='block'?128:76
        for(let x=0;x<w;x+=dx){
         p.fillStyle='rgba(46,38,31,'+(.12*rand())+')';p.fillRect(x,y,dx,step)
         p.fillStyle='#62584955';p.fillRect(x,y,dx,3);p.fillRect(x,y,type==='siding'?0:2,step)
         p.fillStyle='#fff8';p.fillRect(x,y+3,dx,2)
         if(type==='roof'){
          const grad=p.createLinearGradient(x,y,x+dx,y)
          grad.addColorStop(0,'#0007');grad.addColorStop(.65,'#fff1');grad.addColorStop(.85,'#fff9');grad.addColorStop(1,'#0002')
          p.fillStyle=grad;p.fillRect(x,y,dx,step)
         }
        }
       }
     }
     for(let j=0;j<160;j++){
       const x=rand()*w,y=rand()*h,a=rand()*20,b=rand()*160
       const grad=p.createLinearGradient(x,y,x,y+b)
       grad.addColorStop(0,'#312d211a');grad.addColorStop(1,'#37251300');p.fillStyle=grad
       p.fillRect(x,y,a,b)
     }
     const im=p.getImageData(0,0,w,h)
     for(let i=0;i<im.data.length;i+=4){
       let v=(rand()-.55)*(type==='block'||type==='plaster'?65:34)
       for(let k=0;k<3;k++)im.data[i+k]+=v
     }
     p.putImageData(im,0,0)
   })
   const i=mat({map,roughness:type==='roof'?.52:.94,bumpMap:map,bumpScale:.012})
   // Preserve texel density on scaled box instances.
   mats[i].onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
     #include <uv_vertex>
     vec3 ext = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
     vMapUv=uv * (abs(normal.x)>.5 ? ext.zy : abs(normal.y)>.5 ? ext.xz : ext.xy) * .5;
     vBumpMapUv=vMapUv;`)
   }
   return i
 }
 const cement=surf('block'),roof=surf('roof'),siding=surf('siding'),plaster=surf('plaster')
 // Keep the original random stream for buildings and street furniture.
 const skip=n=>{while(n-->0)rand()}
 skip(440*7)
 function bush(x,y,z,r,n=8){
   skip(3+6*n);plants.bush(x,y,z,r,n)
 }
 function tree(x,y,z,h,close){
   skip(1+(close?8:4)*(7+6*(close?11:4)));plants.tree(x,y,z,h,close)
 }
 const dark=0x423c35, trim=0xc4c0b0, white=0xf2eee2
 // Traditional gable end; the ridge runs parallel to the lane.
 const triangle=new T.BufferGeometry()
 triangle.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,0,1,0],3))
 triangle.computeVertexNormals()
 function house(x,z,w,d,f,close) {
  const y=height(z+d/2)+.12,H=f*2.83+.18,A=.26+rand()*.12
  const wall=pick([0xd4cbba,0xfff8df,0xeee8db,0xbdc2c1,0xead7b6,0x8f9c9d,0xa8987b,0xc2ac94])
  const tile=pick([0x40454a,0x414f58,0x363839,0x695754,0x344350]),frame=pick([dark,trim,0x574740])
  box(0xaaa79f,x,y-1.25,z,w+.12,2.5,d+.12,close?plaster:basic)
  box(wall,x,y+H/2,z,w,H,d,close?pick([siding,plaster,plaster]):basic)
  const rise=Math.tan(A)*w*.5, length=(w/2+.56)/Math.cos(A)
  for(let s of [-1,1]){
   const tx=x+s*(w*.5+.56)
   stamp(basic,triangle,wall,x,y+H-.003,z+s*d*.5,w,rise,1,[0,s===1?0:Math.PI,0])
   box(tile,x+s*(w/2+.56)/2,y+H+rise-length*Math.sin(A)/2,z,length,.16,d+.97,close?roof:basic,[0,0,-s*A])
   box(dark,tx,y+H-.21,z,.15,.14,d+1.02)
   if(close){
    rod(frame,tx,y+H-.24,z,tx,y+H-.24,z+d*.42,.05)
    rod(frame,tx,y+H-.24,z+d*.42,x+s*(w/2+.1),y+H-.49,z+d*.42,.049)
    rod(frame,x+s*(w/2+.1),y+H-.49,z+d*.42,x+s*(w/2+.1),y-.1,z+d*.42,.05)
    for(let k of [-1,1])box(trim,x+s*(w/2+.56)/2,y+H+rise-length*Math.sin(A)/2-.07,z+k*(d/2+.491),length,.12,.06,basic,[0,0,-s*A])
   }
  }
  rod(tile,x,y+H+rise+.05,z-d/2-.56,x,y+H+rise+.05,z+d/2+.56,.14)
  for(let j=0;j<f;j++){
   for(let side of [0,1,-1]){
    const s=side||-Math.sign(x),width=side?w:d
    if(!side&&!close)continue
    const add=(c,a,b,t,W,h,D,m=basic)=>side?box(c,x+a,y+j*2.83+b,z+s*(d/2+t),W,h,D,m):box(c,x+s*(w/2+t),y+j*2.83+b,z+a,D,h,W,m)
    const openings=width>8?3:2
    for(let i=0;i<openings;i++){
      const a=width*((i+.5)/openings-.5)
      const door=!side&&i===0&&j===0
      const b=door?1.08:1.52,W=door?1.4:Math.min(2.2,width/openings*.7),h=door?2.13:1.46
      if(rand()<.14&&!door)continue
      add(frame,a,b,.04,W+.13,h+.13,.09)
      add(door?0x503b2b:pick([0x394248,0x505b62,0x767870,0x4e4f50]),a,b,.104,W,h,.05,door?basic:rand()<.047?lit:glass)
      if(close||side===-1&&z<18){
       add(frame,a,b,.14,.055,h,.055)
       add(frame,a,b+.38,.14,W,.045,.045)
       add(frame,a,b+h/2+.21,.28,W+.38,.075,.62,metal)
       add(dark,a,b+h/2+.15,.58,W+.43,.06,.04)
       if(door){
        for(let l=-6;l<=6;l++)add(0x917457,a+l*.103,b,.15,.039,h,.05)
        add(0xe2d4ba,a+.12,b,.22,.031,.42,.07,metal)
        for(let l=0;l<5;l++)add(0x92908b,a,-.1-l*.17,.27+l*.14,1.95,.19,.58)
       }else if(j===1&&rand()<.66){
        add(0xb8aea0,a,.69,.34,W+.35,.13,.68)
        add(frame,a,1.55,.65,W+.36,.055,.06,metal)
        for(let l=-7;l<=7;l++)add(frame,a+(W+.3)*l/14,1.1,.65,.028,.87,.028,metal)
       }
      }
    }
   }
  }
  if(close){
   const s=-Math.sign(x),X=x+s*(w/2+.27)
   box(trim,X,y+.38,z,.42,.72,.93)
   for(let i=-5;i<=5;i++)box(0x686860,X+s*.22,y+.39+i*.05,z,.03,.026,.64)
   rod(trim,X,y+.36,z+.5,X,y+2.2,z+.5,.042)
   if(rand()<.7){
    const Y=y+H+rise
    rod(trim,x,Y,z,x,Y+1.9,z,.023)
    rod(trim,x,Y+1.8,z-1,x,Y+1.8,z+1,.015)
    for(let i=-4;i<=4;i++)rod(trim,x-.42,Y+1.8,z+.22*i,x+.42,Y+1.8,z+.22*i,.011)
   }
  }
 }
 function sign(x,y,z,title,fg,bg,sub=''){
   const id=mat({map:canvas(240,768,(p,w,h)=>{
     p.fillStyle=bg;p.fillRect(0,0,w,h)
     p.strokeStyle=fg;p.lineWidth=7;p.strokeRect(10,10,w-20,h-20)
     p.fillStyle=fg;p.font='bold 146px "Noto Serif CJK JP",serif';p.textAlign='center';p.textBaseline='middle'
     for(let i=0;i<title.length;i++)p.fillText(title[i],120,(i+.5)*(sub?640:715)/title.length+25)
     if(sub){p.font='bold 43px "Noto Sans CJK JP",sans-serif';p.fillText(sub,120,697)}
     for(let i=0;i<2300;i++){
       p.fillStyle=rand()>.5?'#3f220f20':'#fff2';p.fillRect(rand()*w,rand()*h,rand()*3,rand()*12)
     }
   })})
   box(0x69675d,x,y,z,.555,1.756,.14,metal)
   for(const s of [-1,1])stamp(id,quad,white,x,y,z+s*.072,.54,1.73,1,[0,s>0?0:Math.PI,0])
   for(let b of [-.53,.53])box(dark,x+Math.sign(x)*1.08,y+b,z,2.19,.07,.08,metal)
 }
 // Roadside plots. Each retaining wall descends in short level steps.
 for(let s of [-1,1]){
   for(let i=0;i<7;i++){
    const z=9.57+i*10.5, w=6+rand()*2, d=7.2+1.6*rand()
    const garden=i===0&&s>0||i===3&&s<0
    const offset=garden?10:5.26+1.3*rand()
    house(s*(offset+w/2),z,w,d,(i===0&&s<0)||rand()<.25?1:2,true)
    const h=(garden?.94:i===0?.5:.52+.62*rand())
    for(let j=0;j<5;j++){
      if(j===1&&!garden)continue
      const Z=z+(j-2)*2.1,Y=height(Z)+h
      box(pick([0xb1ada2,0xbcbab2,0xa39f94]),s*3.49,Y-h/2-.22,Z,.29,h+.44,2.097,cement)
      box(0xa19e93,s*3.49,Y+.046,Z,.34,.092,2.098,plaster)
      box(0xa59d92,s*3.49,Y-h-.12,Z,.32,.51,2.099,plaster)
      if(j===2||j===0)box(0x8f887c,s*3.49,Y-.22,Z+(j===2?-1:1)*.93,.365,.97,.22,plaster)
      if(garden||rand()<.43)bush(s*4.13,Y+.18,Z,rand()*.55+.54,10)
      if(rand()<.6){
        for(let a=0;a<5;a++){
         const R=Z+(rand()-.5)*1.9
         bush(s*3.32,height(R)+.035,R,.064+rand()*.117,3)
        }
      }
    }
    if(!garden){
     // Enamel nameplate and mailbox, planters, electricity meter.
     const X=s*3.29,Y=height(z),Z=z-.77
     if((i+s+1)%3!==0){
     box(i%2===0?0x8f3a31:s===1?0xc9c3ae:0x516163,X,Y+.82,Z,.18,.285,.4,metal)
     box(0x3d2c25,X-s*.1,Y+.9,Z,.035,.034,.32)
     box(0xbbb7ae,X,Y+1.08,Z,.105,.123,.26)
     }
     for(let j=0;j<4;j++){
      const factor=.82+.18*Math.cos(i+j*7.97+s),Z=z+(s===1&&i%2?1.22:2.64)+j*.51,Y=height(Z)+.053
      stamp(basic,cylinder,pick([0x9b5d45,0x827265,0xceb799]),s*3.1,Y+.14*factor,Z,.38*factor,.3*factor,.38*factor)
      bush(s*3.1,Y+.42*factor,Z,(.224+rand()*.17)*factor)
     }
    }
    if(i===1&&s>0)sign(3.75,height(z)+2.9,z+.45,'民宿汐見','#203955','#f0e5c8','勝 浦')
    if(i===0&&s<0)sign(-3.92,height(z)+2.85,z+1.9,'つり餌','#f8ebc8','#9a3926','釣具店')
    if(i===4&&s<0)sign(-3.96,height(z)+3,z,'浜の茶屋','#fff4d8','#40544a')
    tree(s*(garden?6.54:4.73),height(z+3.96),z+3.96,garden?6.6:3+rand()*2.4,true)
    if(garden){
      for(let j=0;j<4;j++)tree(s*(6+rand()*2),height(z),z-4+j*2,4+rand()*4,true)
    }
   }
   for(let a=0;a<7;a++){
    for(let j=0;j<5;j++){
     const z=10+j*13+rand()*2,x=s*(23.5+a*11.2+rand()*1.5)
     if(rand()>.17)house(x,z,7+rand()*2.6,7+rand()*3,1+Math.floor(rand()*2.18),false)
     tree(x+s*5.5,height(z),z+rand()*6,4+rand()*5,false)
    }
   }
 }
 function wire(x,y,z,X,Y,Z,sag,r=.014){
   let n=12,p=[x,y,z]
   for(let i=1;i<=n;i++){
    const f=i/n,q=[x+(X-x)*f,y+(Y-y)*f-sag*4*f*(1-f),z+(Z-z)*f]
    rod(0x222124,...p,...q,r,basic);p=q
   }
 }
 const pole=0x918f88, iron=0x605d55, rubber=0x272626
 for(let j=0;j<4;j++){
   const x=-3.12,z=10+j*20,y=height(z),Y=y+8.8
   stamp(plaster,new T.CylinderGeometry(.127,.192,1,16),pole,x,y+4.27,z,1,9.58,1)
   for(let b of [0,1.8,2.15,4.53,5.42,6.39,7.06,8.22,8.7])rod(iron,x,y+b,z,x,y+b+.072,z,.197-.006*b)
   for(let i=0;i<12;i++)box(iron,x,y+2.5+i*.41,z+(i%2-.5)*.42,.035,.03,.28,metal)
   for(let i=0;i<7;i++)rod(i%2?0xb7933b:rubber,x,y+.18*i+.29,z,x,y+.18*i+.47,z,.196)
   for(let h of [7.11,8.6]){
     box(iron,x,y+h,z,1.92,.082,.095,metal)
     for(let s of [-1,1]){
       rod(iron,x,y+h-.65,z,x+s*.78,y+h,z,.023)
       for(let i=0;i<4;i++)rod(trim,x+s*.79,y+h+i*.062,z,x+s*.79,y+h+i*.062+.052,z,i%2?.053:.09)
     }
   }
   for(let s of [-1,1]){
    const X=x+s*.44
    rod(0x898a83,X,Y-1.61,z,X,Y-.82,z,.263)
    rod(iron,X,Y-.86,z,X,Y-.8,z,.287)
    rod(iron,X,Y-1.46,z,X,Y-1.4,z,.275)
    rod(trim,X,Y-.81,z,X,Y-.63,z,.051)
    wire(X,Y-.63,z,x+s*.79,Y+.03,z,.15,.018)
   }
   for(let h of [4.55,5.4,6.06]){
     box(rubber,x+.23,y+h,z,.21,.23,.52)
     wire(x+.25,y+h,z,x+.53,y+h,z+.82,.6,.022)
   }
   if(j%2===0){
    rod(iron,x,y+4.16,z,x+1.13,y+4.67,z,.05)
    box(iron,x+1.24,y+4.69,z,.7,.13,.233,metal)
    box(white,x+1.24,y+4.61,z,.62,.054,.21,lit)
   }
   if(j<3){
     for(let [a,b,c,r] of [[-.79,8.85,.44,.014],[.79,8.85,.44,.014],[0,9.02,.42,.013],[.2,6.06,.77,.038],[.25,5.45,.63,.025],[.32,5.32,.81,.012],[.23,4.57,.65,.017]]){
      wire(x+a,y+b,z,x+a,height(z+20)+b,z+20,c,r)
     }
   }
   for(let s of [-1,1]){
    wire(x+.22,y+5.4,z,s*6.9,y+3.3,z+9,.75,.017)
    wire(x+.22,y+6.06,z,s*6.9,y+3.55,z+9,.42,.011)
   }
 }
 for(let i=0;i<46;i++){
   const x=rand()*290-145,z=99+rand()*43,h=13+rand()*39
   stamp(basic,rock,pick([0x384934,0x414e37,0x44533e]),x,1,z,22+rand()*18,h,19+rand()*10,[0,0,rand()-.5])
   for(let j=0;j<14;j++){
     skip(1); plants.canopy(x+(rand()-.5)*24,h*(.87+rand()*.12),z-6,3+rand()*4,3+rand()*4,5);skip(3)
   }
 }
 // Trackside retaining wall, gardens and fences
 for(let s of [-1,1])for(let j=0;j<37;j++){
   let x=s*(5+3.1*j),h=.8+rand()*.55
   box(0x9d9b8e,x,h/2-.17,3.87,3.09,h+.34,.31,cement)
   box(0xb4b4aa,x,h+.035,3.87,3.1,.085,.39,plaster)
   if(j>3){
    for(let k=0;k<3;k++)bush(x-1+k,h*.85,4.46,.54+rand()*.77,9)
    if(rand()<.42)tree(x,.06,5.09,2.3+rand()*4.1,j<16)
   }
 }
 for(const {g,id,items} of batches.values()){
   const m=new T.InstancedMesh(g,mats[id],items.length)
   items.forEach(([mx,col],i)=>{m.setMatrixAt(i,mx);m.setColorAt(i,col)})
   m.castShadow=m.receiveShadow=true
   m.name='Katsuura hillside'
   scene.add(m)
 }
}

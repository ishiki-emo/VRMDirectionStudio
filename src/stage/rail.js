import * as T from 'three';

// Dimensions in metres. The rail crown defines the height datum.
export function rail(scene) {
  let seed=518283;
  function R(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
  const pi=Math.PI, V=(...v)=>new T.Vector3(...v), Z=V(0,0,1), Y=V(0,1,0);
  const black=0x242321, soot=0x141516, chrome=0xb8bbba, rust=0x764830, iron=0x64584f, gold=0xffbe13;
  function paint(w,h,draw,space=T.SRGBColorSpace) {
    const canvas=document.createElement('canvas'); canvas.width=w; canvas.height=h;
    draw(canvas.getContext('2d'),w,h);
    const m=new T.CanvasTexture(canvas); m.colorSpace=space; m.anisotropy=4;
    return m;
  }
  const aged=paint(256,256,(c,w,h)=>{
    c.fillStyle='#fff'; c.fillRect(0,0,w,h);
    for(let i=0;i<3300;i++) {
      const x=R()*w,y=R()*h; c.fillStyle=R()<.5?'#25170335':'#593b2230';
      c.fillRect(x,y,1+R()*2,1+R()*2);
      if(R()<.03){
        c.fillStyle='#69421b28';c.fillRect(x,y,1+R()*4,2+R()*33);
        for(let j=0;j<14;j++)c.fillRect(x+R()*6-2,y+R()*4-1,2,2);
      }
    }
  });
  const gravel=paint(512,512,(c,w,h)=>{
    c.fillStyle='#534b47'; c.fillRect(0,0,w,h);
    for(let i=0;i<12500;i++){
      const a=R()*w,b=R()*h,s=2+R()*8,g=54+R()*99|0;
      c.beginPath();
      for(let j=0;j<5;j++){
        const t=2*pi*j/5, l=s*(.65+R()*.55);
        c.lineTo(a+Math.cos(t)*l,b+Math.sin(t)*l);
      }
      c.closePath(); c.lineWidth=1.6; c.strokeStyle='#342d29'; c.stroke();
      c.fillStyle='rgb('+(g+4)+','+g+','+(g-5)+')'; c.fill();
    }
  });
  gravel.wrapS=gravel.wrapT=T.RepeatWrapping;gravel.repeat.set(120,1.7);
  const std=(o)=>new T.MeshStandardMaterial(o);
  const flat=std({roughness:.9}), steel=std({metalness:.68,roughness:.27}),
    oxide=std({map:aged,roughness:.63,metalness:.19}),bed=std({map:gravel,bumpMap:gravel,bumpScale:.009}),
    cast=std({roughness:.76,flatShading:true});
  const groups=new Map(), cube=new T.BoxGeometry(), tube=new T.CylinderGeometry(.5,.5,1,12), rock=new T.OctahedronGeometry(.5),
    shroud=new T.CylinderGeometry(.5,.5,1,16,1,true,-pi*.58,pi*1.16),
    shade=std({side:T.DoubleSide,roughness:.76});
  let parent=scene;
  function add(geo,mat,col,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    let key=parent.id+' '+geo.id+' '+mat.id;
    if(!groups.has(key))groups.set(key,{parent,geo,mat,list:[]});
    const q=rx?.isQuaternion?rx:new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz));
    groups.get(key).list.push([new T.Matrix4().compose(V(x,y,z),q,V(w,h,d)),new T.Color(col)]);
  }
  function box(col,x,y,z,w,h,d,rz=0,mat=flat){add(cube,mat,col,x,y,z,w,h,d,0,0,rz)}
  function cyl(col,x,y,z,r,h,mat=oxide,rx=0){add(tube,mat,col,x,y,z,2*r,h,2*r,rx)}
  function rod(col,p0,p1,d,material=flat) {
    const a=V(...p0), b=V(...p1), m=a.clone().lerp(b,.5), delta=b.sub(a);
    add(tube,material,col,m.x,m.y,m.z,d,delta.length(),d,new T.Quaternion().setFromUnitVectors(Y,delta.normalize()));
  }
  function panel(tex,x,y,z,w,h,lit=false){
    const m=new T.Mesh(new T.PlaneGeometry(w,h),lit?new T.MeshBasicMaterial({map:tex}):std({map:tex}));
    m.position.set(x,y,z); parent.add(m); return m;
  }
  box(0xffffff,0,-.235,0,300,.095,4.25,0,bed);
  for(const s of [-1,1]){
    const z=s*.566;
    box(iron,0,-.140,z,300,.026,.143);
    box(rust,0,-.08,z,300,.11,.024);
    box(0xa3a097,0,-.018,z,300,.036,.066,0,steel);
    for(let i=0;i<235;i++){
      const x=s*(3.16+i*.625);
      box(new T.Color(0x897c70).multiplyScalar(.65+R()*.4),x,-.202,0,.22,.102,2.08);
      if(i<65)for(const k of [-1,1]){
        box(0x574637,x,-.136,k*.566,.17,.027,.29);
        for(const j of [-1,1]) {
          cyl(0x433830,x,-.103,k*.566+j*.10,.022,.06,flat);
          box(0x80543d,x,-.111,k*.566+j*.089,.068,.024,.085);
        }
      }
    }
    for(let i=0;i<4700;i++){
      const x=s*(2.7+Math.pow(R(),1.4)*18),z=(R()-.5)*4.25,r=.04+R()*.073;
      add(rock,cast,new T.Color([0x868180,0x71665d,0x9c9385,0x514c48][i%4]).multiplyScalar(.6+.58*R()),
        x,-.182+R()*.012,z,r,.75*r,r*1.3,R()*pi,R()*pi,R()*pi);
    }
    // Check rail and rubber infill
    box(iron,0,-.056,s*.451,5.46,.085,.044,0,steel);
    for(let i=0;i<3;i++){
      const x=(i-1)*1.8;
      box(0x39393a,x,-.115,s*1.808,1.79,.217,2.395);
      box(0x484441,x,-.116,s*.211,1.79,.217,.415);
      for(let j=0;j<9;j++) box(0x292723,x-.79+j*.197,-.006,s*1.81,.011,.002,2.36);
      for(const k of [-1,1]) for(const zz of [.78,2.84])cyl(iron,x+.77*k,-.005,s*zz,.024,.006,steel);
    }
    box(0xe3d8b7,s*2.39,-.003,s*1.82,.105,.004,2.36);
    box(0xe3d8b7,-s*2.39,-.003,s*1.82,.105,.004,2.36);
    box(0xd2c6a6,s*2.39,-.004,0,.105,.004,.835);
  }
  // Single track overhead line
  for(let i=-6;i<=5;i++){
    const x=10+26*i, off=i%2?.125:-.125;
    cyl(0x9b958a,x,3.58,-2.55,.146,7.66);
    cyl(0xaba397,x,.12,-2.55,.26,.74,flat);
    for(const h of [4.82,6.04,6.73,7.20])cyl(iron,x,h,-2.55,.158,.084);
    rod(iron,[x,6.74,-2.55],[x,6.74,.62],.071);
    rod(iron,[x,4.82,-2.55],[x,6.73,-.18],.058);
    rod(iron,[x,5.23,-2.04],[x,5.1,off],.029);
    for(let n=0;n<6;n++)cyl(0xd5d2bc,x,6.73,-1.91+n*.055,.102,.033,flat,pi/2);
    for(let n=0;n<17;n++)rod(iron,[x,1.63+n*.29,-2.55],[x+(n%2?.32:-.32),1.63+n*.29,-2.55],.022);
    const height=u=>6.73-2.4*u*(1-u);
    rod(black,[x,5.1,off],[x+26,5.1,-off],.019);
    for(let n=0;n<8;n++){
      const p=n/8,q=(n+1)/8,z=off*(1-2*p);
      rod(black,[x+26*p,height(p),z],[x+26*q,height(q),off*(1-2*q)],.023);
      if(n%2===1)rod(black,[x+26*p,height(p),z],[x+26*p,5.1,z],.011);
      rod(black,[x+26*p,height(p)+.5,-2.55],[x+26*q,height(q)+.5,-2.55],.026);
    }
  }
  const sign=paint(512,140,(c,w,h)=>{
    c.fillStyle='white'; c.fillRect(0,0,w,h);
    c.fillStyle='#212322';c.font='bold 94px sans-serif';c.textAlign='center'; c.fillText('踏切注意',256,106);
  });
  const emergency=paint(256,350,(c,w,h)=>{
    c.fillStyle='#c4210f';c.fillRect(0,0,w,h); c.fillStyle='white'; c.textAlign='center';
    c.font='bold 89px sans-serif'; c.fillText('非常',128,102);
    c.font='bold 68px sans-serif'; c.fillText('ボタン',128,186); c.font='bold 126px sans-serif'; c.fillText('↓',128,317);
  });
  const halo=paint(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    for(const [t,col] of [[0,'#fff'],[.22,'#ff240f90'],[.46,'#ff180630'],[1,'#f1000000']])g.addColorStop(t,col);
    c.fillStyle=g; c.fillRect(0,0,128,128);
  });
  const red=[0,1].map(()=>std({color:0x410b04,emissive:0xff0a02,roughness:.22}));
  const arrows=std({color:0x471309,emissive:0xff1203});
  // Ballasted shoulder, cable trays and guard fences along both sides
  for(const s of [-1,1]){
    const z=s*2.25;
    box(0x746d64,0,-.157,z,300,.122,.213);
    for(let n=-50;n<=50;n++){
      if(Math.abs(n)<2)continue;
      const x=2*n;
      cyl(0x878985,x,.28,z,.034,1.00);
      cyl(iron,x,.75,z,.038,.062);
      cyl(0x88817a,x,-.07,z,.088,.245,flat);
      if(n===-2)continue;
      for(let j=0;j<5;j++) rod(j===0?iron:0x6b635b,[x-2,.71-j*.16,z],[x,.71-j*.16,z],j===0?.026:.012);
    }
    for(const x of [-3.63,3.63]){
      box(0x948f80,x,-.095,z,.65,.25,.396);
      for(const dx of [-.22,.22])cyl(0xf59f13,x+dx,.418,z,.046,.86);
      for(const h of [.84,.42])rod(gold,[x-.223,h,z],[x+.223,h,z],.092,oxide);
      for(const dx of [-.22,.22])for(const h of [.32,.65])cyl(black,x+dx,h,z,.047,.153);
    }
  }
  // Small line-side relay cabinet
  box(0x918775,-5.07,-.016,2.83,1.286,.417,.827);
  box(0x9c9b90,-5.07,.945,2.83,1.134,1.538,.639,0,oxide);
  box(0x87877e,-5.07,1.756,2.83,1.22,.089,.731,0,oxide);
  for(const x of [-5.351,-4.789]){
    box(iron,x,.96,3.154,.536,1.44,.021);
    box(0xb1b0a5,x,.96,3.169,.519,1.414,.023,0,oxide);
    box(iron,x+.162,.91,3.207,.038,.174,.06,0,steel);
    for(let n=0;n<8;n++) box(iron,x,.38+n*.026,3.188,.269,.013,.017);
  }
  const flares=[],arms=[];
  for(const s of [1,-1]){
    const frame=new T.Group(); frame.position.set(-2.92*s,0,2.83*s); frame.rotation.y=s===1?0:pi; scene.add(frame);parent=frame;
    box(0x969082,.06,-.055,.27,.78,.39,1.16);
    for(let i=0;i<21;i++)cyl(i%2?black:gold,0,.105+.21*i,0,.082,.211);
    cyl(black,0,4.43,0,.093,.069);
    cyl(iron,0,.246,0,.12,.26);
    for(const h of [1.1,1.45,1.9,2.5,3.12,3.34,4.05])cyl(iron,0,h,0,.095,.052);
    for(const a of [-1,1]){
      const t=a*.608;
      for(let i=-3;i<=3;i++)box(i%2?gold:black,.235*i*Math.cos(t),4.01+.235*i*Math.sin(t),.124+a*.035,.235,.169,.063,t,oxide);
    }
    box(black,0,4.01,.205,.135,.137,.052);
    for(const x of [-.039,.039])cyl(chrome,x,4.01,.236,.015,.014,steel,pi/2);
    box(iron,0,3.19,.097,1.13,.084,.122);
    for(const a of [-1,1]){
      const x=.305*a,j=a===1?1:0;
      cyl(black,x,3.19,.204,.216,.217,oxide,pi/2);
      cyl(soot,x,3.19,.319,.169,.073,flat,pi/2);
      cyl(0xffffff,x,3.19,.353,.135,.023,red[j],pi/2);
      add(shroud,shade,black,x,3.19,.424,.32,.227,.32,-pi/2);
      const flare=new T.Sprite(new T.SpriteMaterial({map:halo,blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
      flare.position.set(x,3.19,.442); flare.scale.setScalar(.91);frame.add(flare);flares.push([flare,j]);
    }
    box(black,0,2.58,.18,.83,.289,.235);
    box(soot,0,2.58,.299,.77,.233,.014);
    box(black,0,2.74,.27,.87,.035,.42);
    box(0xffffff,0,2.58,.312,.547,.035,.01,0,arrows);
    for(const a of [1,-1]) box(0xffffff,.22*s,2.58+a*.036,.312,.136,.035,.012,-s*a*.6,arrows);
    box(iron,0,2.178,.103,.74,.217,.05);
    panel(sign,0,2.178,.13,.722,.201);
    box(0xb52213,-.244,1.39,.046,.207,.277,.239,0,oxide);
    box(chrome,-.13,1.39,0,.24,.072,.11);
    cyl(0xf5d872,-.244,1.39,.175,.081,.04,flat,pi/2);
    cyl(0xda2108,-.244,1.39,.208,.058,.057,oxide,pi/2);
    panel(emergency,-.237,1.78,.069,.257,.351);
    box(iron,-.13,1.72,.01,.23,.049,.075);
    // Back of signal: junction boxes, conduit and retaining straps
    box(0x45423c,0,2.965,-.13,.177,.288,.12,0,oxide);
    for(const h of [.61,1.17,1.92,2.49,3.05,3.51]){
      cyl(iron,0,h,0,.111,.032,steel);
      box(black,0,h,-.106,.085,.071,.076);
    }
    rod(black,[0,.19,-.097],[0,3.55,-.097],.045);
    for(const a of [-1,1]){
      const path=[[0,3.02,-.18],[a*.14,2.938,-.21],[a*.283,2.992,-.159],[a*.302,3.19,-.073],[a*.302,3.19,.152]];
      for(let n=1;n<path.length;n++)rod(soot,path[n-1],path[n],.026);
      for(let n=0;n<6;n++) {
        const t=n*pi/3;
        cyl(iron,.305*a+.192*Math.sin(t),3.19+.192*Math.cos(t),.314,.013,.014,steel,pi/2);
      }
    }
    // Drive unit, axle, counterweight and telescoping striped boom
    box(0xdb9818,.148,.539,.596,.512,.811,.393,0,oxide);
    box(black,.148,.92,.596,.542,.075,.416);
    box(black,.148,.247,.596,.531,.11,.416);
    for(let j=0;j<6;j++)box(black,.148,.404+j*.035,.796,.258,.017,.018);
    cyl(iron,.27,.9,.596,.147,.533,oxide,pi/2);
    cyl(chrome,.27,.9,.873,.078,.03,steel,pi/2);
    const arm=new T.Group();arm.position.set(.27,.9,.596);frame.add(arm);arms.push(arm);parent=arm;
    box(black,-.269,0,0,.59,.123,.125);
    box(iron,-.48,0,0,.21,.24,.175,0,oxide);
    for(let j=0;j<20;j++){
      const d=.079-.0019*j;
      rod(j%2?black:gold,[j*.263,0,0],[(j+1)*.263,0,0],d,oxide);
      if(j%5===2)rod(0xf2d99d,[.263*j,0,0],[.263*j+.045,0,0],d*1.08,oxide);
    }
    parent=scene;
  }
  for(const {parent:g,geo,mat,list} of groups.values()){
    const mesh=new T.InstancedMesh(geo,mat,list.length);
    list.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)});
    mesh.castShadow=geo!==rock;mesh.receiveShadow=true;g.add(mesh);
  }
  function ease(v){const x=Math.min(1,Math.max(0,v));return x*x*(3-2*x)}
  function update(t){
    const p=t%32, on=p>=.45&&p<20, blink=Math.floor(p*2.5)%2;
    for(const arm of arms)arm.rotation.z=1.488*(1-ease((p-3)/3)+ease((p-17)/3));
    red.forEach((m,i)=>m.emissiveIntensity=on&&blink===i?9:0);
    arrows.emissiveIntensity=on?4:0;
    for(const [f,i] of flares)f.visible=on&&blink===i;
  }
  update(0);return update;
}

import * as T from 'three';

// Four-car Boso local. The head coupler is the reference for the timetable.
export function train(scene){
 const consist=new T.Group(), parts=new Map();
 scene.add(consist);
 const cube=new T.BoxGeometry(), round=new T.CylinderGeometry(.5,.5,1,14), ring=new T.TorusGeometry(.063,.009,5,12);
 // Brushed panels with wash streaks and irregular roughness.
 const finish=document.createElement('canvas');finish.width=1024;finish.height=256;
 const brush=finish.getContext('2d');
 let seed=209;const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 brush.fillStyle='#fcfcfc';brush.fillRect(0,0,1024,256);
 for(let i=0;i<2950;i++){
   brush.fillStyle='rgba(59,54,48,'+rand()*.08+')';
   brush.fillRect(rand()*1024,rand()*256,rand()*147,.75);
 }
 for(let i=0;i<730;i++){
   brush.fillStyle='rgba(69,67,62,'+rand()*.074+')';
   brush.fillRect(rand()*1024,0,rand()*2,rand()**3*236);
 }
 const brushed=new T.CanvasTexture(finish);brushed.colorSpace=T.SRGBColorSpace;brushed.anisotropy=4;
 const metal=new T.MeshStandardMaterial({roughness:.43,metalness:.49,map:brushed,roughnessMap:brushed});
 const satin=new T.MeshStandardMaterial({roughness:.45,metalness:.24});
 const dark=new T.MeshStandardMaterial({roughness:.72,metalness:.26});
 const glass=new T.MeshStandardMaterial({roughness:.115,metalness:.35,transparent:true,emissive:0x291c0d,opacity:.48,depthWrite:false,envMapIntensity:1.35});
 const light=new T.MeshBasicMaterial();
 let base=new T.Matrix4();
 const point=new T.Object3D();
 function add(geo,mat,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
   if(!parts.has(mat))parts.set(mat,new Map());
   const m=parts.get(mat);
   if(!m.has(geo))m.set(geo,[]);
   point.position.set(x,y,z);point.scale.set(w,h,d);point.rotation.set(rx,ry,rz);point.updateMatrix();
   m.get(geo).push([point.matrix.clone().premultiply(base),new T.Color(color)]);
 }
 const box=(c,...a)=>add(cube,satin,c,...a), steel=(c,...a)=>add(cube,metal,c,...a), iron=(c,...a)=>add(cube,dark,c,...a), lit=(c,...a)=>add(cube,light,c,...a);
 function rod(c,x1,y1,z1,x2,y2,z2,r){
   const v=new T.Vector3(x2-x1,y2-y1,z2-z1);
   const a=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.clone().normalize()));
   add(round,dark,c,(x1+x2)/2,(y1+y2)/2,(z1+z2)/2,r,v.length(),r,a.x,a.y,a.z);
 }
 function sign(label,bg,fg,aspect,glow=false){
   const cv=document.createElement('canvas');cv.width=Math.round(80*aspect);cv.height=80;
   const c=cv.getContext('2d');c.fillStyle=bg;c.fillRect(0,0,cv.width,80);c.fillStyle=fg;
   c.font='bold 60px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(label,cv.width*.5,43,cv.width*.95);
   const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
   return glow?new T.MeshBasicMaterial({map:tex}):new T.MeshStandardMaterial({map:tex});
 }
 const cabin=new T.MeshStandardMaterial({emissive:0x7c562e,roughness:.8});
 const plane=new T.PlaneGeometry(),dest=sign('勝 浦','#111519','#ffbd68',3.5,true),run=sign('248M','#111519','#ff5632',3,true),
 ids=['クハ209','モハ209','モハ208','クハ208'].map(v=>sign(v+'-2106','#abb0ae','#282d34',8)),logo=sign('JR','#bfc4c4','#333943',1.6);
 const silver=0xbfc4c4, ink=0x25292f, blue=0x084391, gold=0xffcf23;
 for(let n=0;n<4;n++){
   const cab=n===0||n===3;
   base.makeRotationY(n===3?Math.PI:0).setPosition(-10-20*n,0,0);
   // Sill, roof pressing and ceiling
   iron(0x45474a,0,1.085,0,19.59,.23,2.734);
   box(0x9b968c,0,1.218,0,19.56,.055,2.73);
   steel(0x818487,0,3.785,0,19.57,.16,1.96);
   add(cube,cabin,0xe4dbca,0,3.595,0,19.56,.23,2.72);
   for(let s of [-1,1]){
     steel(0x989c9c,0,3.728,s*1.148,19.57,.165,.463,s*.34);
     steel(0x7c8288,0,3.62,s*1.36,19.59,.074,.09);
     for(let i=0;i<4;i++) steel(0x909899,0,3.867,s*(.34+i*.14),19.56,.02,.03);
     lit(new T.Color(2.5,1.95,1.32),0,3.463,s*.65,18.88,.04,.126);
     add(cube,cabin,0xcfb394,0,3.26,s*1.298,19.21,.395,.036);
     rod(0xa29e96,-9,3.13,.88*s,8.5,3.13,.88*s,.035);
     for(let i=0;i<40;i++){
       const x=-8.8+i*.436;
       if(Math.abs(x)%4.8>1.64)continue;
       box(0xb1ac9a,x,3.015,.88*s,.038,.23,.019);
       add(ring,satin,0xd2c8b6,x,2.837,.88*s,1,1,1,0,.28,0);
     }
     const start=-9.785, end=cab?8.46:9.785,L=end-start,M=(start+end)/2;
     steel(silver,M,1.618,s*1.355,L,.924,.077);
     steel(silver,M,3.305,s*1.355,L,.57,.077);
     steel(0x787e83,M,1.157,s*1.38,L,.063,.055);
     steel(0xd9dddd,M,3.502,s*1.389,L,.026,.034);
     box(blue,M,1.885,s*1.396,L,.178,.014);
     box(gold,M,1.745,s*1.396,L,.104,.014);
     box(blue,M,3.38,s*1.395,L,.083,.013);
     box(gold,M,3.312,s*1.395,L,.052,.013);
     steel(0x949693,M,1.277,s*1.398,L,.014,.016);
     steel(0xe1e5e3,M,1.293,s*1.397,L,.009,.019);
     steel(0xe1e4e6,M,2.039,s*1.398,L,.021,.012);
     for(let j=0;j<4;j++){
       const p=-5.77+j*4.795;
       if(p>end-.31)continue;
       steel(0x696e72,p,1.49,1.403*s,.013,.391,.009);
       steel(0x8d9293,p,3.148,1.403*s,.013,.19,.009);
     }
     // Door jambs and picture windows
     let edge=start;
     const doors=[-7.44,-2.64,2.16,6.96];
     function windowPanel(a,b){
       const x=(a+b)/2, w=b-a, pad=Math.min(.29,w*.18);
       for(let k of [-1,1]){
         steel(silver,x+k*(w-pad)/2,2.55,s*1.355,pad,.94,.078);
         box(ink,x+k*(w/2-pad-.024),2.55,s*1.37,.052,.94,.036);
         box(ink,x,2.55+k*.452,s*1.37,w-pad*2,.054,.035);
       }
       lit(new T.Color(1.47,.974,.434),x,2.974,s*1.241,w-pad*2,.035,.038);
       add(cube,glass,0x20434b,x,2.55,s*1.365,w-pad*2,.88,.016);
       if(w>2){
          steel(0x666b6c,x,2.55,s*1.373,.045,.89,.048);
          steel(0x798184,x+.63,2.73,s*1.374,1.28,.028,.043);
          box(0x395970,x,1.5,s*1.05,w-.2,.34,.49);
          box(0x38708c,x,1.84,s*1.26,w-.2,.42,.079);
          for(let k=-1;k<=1;k++)rod(0xc0c4c2,x+k*(w/2-.12),1.49,.8*s,x+k*(w/2-.12),3.15,.88*s,.03);
       }
     }
     for(const x of doors){
       windowPanel(edge,x-.75);edge=x+.75;
       box(ink,x,1.62,s*1.412,1.5,.96,.018);
       box(ink,x,3.17,s*1.412,1.5,.34,.018);
       for(let k of [-1,1]){
         const p=x+k*.356;
         steel(0xabb1b2,p,1.68,s*1.429,.69,.973,.019);
         steel(0xabb1b2,p,3.10,s*1.429,.69,.326,.019);
         for(let j of [-1,1]){
           steel(0xb3b8ba,p+.294*j,2.55,s*1.427,.102,.8,.024);
           box(ink,p+.234*j,2.55,s*1.431,.035,.813,.02);
           box(ink,p,2.55+j*.39,s*1.43,.47,.034,.026);
         }
         add(cube,glass,0x19333a,p,2.55,s*1.426,.464,.768,.015);
         box(ink,x+.733*k,2.545,s*1.39,.04,1,.075);
       }
       steel(0xdfdfdc,x,1.205,s*1.427,1.51,.046,.07);
       box(ink,x,2.55,s*1.429,.04,.82,.02);
       box(0x933735,x,3.45,s*1.42,.092,.059,.055);
     }
     windowPanel(edge,end);
     const rot=s===1?0:Math.PI;
     add(plane,dest,0xffffff,-.23,3.198,s*1.407,.683,.176,1,0,rot);
     add(plane,ids[n],0xffffff,-.19,1.435,s*1.407,.866,.11,1,0,rot);
     add(plane,logo,0xffffff,-8.628,1.45,s*1.407,.32,.21,1,0,rot);
   }
   // End bulkheads, gangways
   for(let s of [-1,1]){
      if(cab&&s===1)continue;
      box(0x959da0,s*9.754,2.39,0,.085,2.51,2.71);
      iron(ink,s*9.9,2.309,0,.247,2.33,1.283);
      iron(0x484d52,s*9.915,2.309,0,.068,2.35,1.335);
   }
   // HVAC unit, fans, slats
   steel(0xa6a9a7,0,4.035,0,5.38,.36,1.82);
   for(let s of [-1,1]){
     for(let i=0;i<32;i++) iron(0x595e62,-2.43+i*.156,4.025,s*.915,.081,.222,.028);
     add(round,dark,0x404444,s*1.46,4.223,0,1.31,.025,1.31);
     for(let i=0;i<10;i++)steel(0x85888a,s*1.46,4.239,-.55+.12*i,1.22,.015,.02);
   }
   if(n===1){
     steel(0x575b5d,6.4,3.991,0,2.54,.094,1.34);
     for(let s of [-1,1]){
       rod(ink,5.42,4,s*.4,7.41,4.545,.29*s,.069);
       rod(ink,7.41,4.545,.29*s,5.6,5.02,.39*s,.044);
       rod(ink,5.49,5.06,s*.89,5.49,4.914,s*1.086,.034);
     }
     for(let x of [5.49,5.73])iron(ink,x,5.065,0,.062,.064,1.81);
   }
   for(let k=-3;k<=3;k++){
     iron(k%3?0x505052:0x626465,k*1.394,.702,0,1.31,.546,2.06);
     for(let s of [-1,1])for(let j=0;j<5;j++)iron(0x353637,k*1.394,.51+.068*j,s*1.035,.91,.025,.022);
   }
   for(let s of [-1,1]){
     const x=s*6.85;
     iron(0x353738,x,.675,0,3.16,.37,1.81);
     for(let k of [-1,1]){
       iron(0x434343,x,.583,k*.87,3.04,.226,.24);
       add(round,dark,0x242729,x,.808,k*.895,.536,.272,.536);
       for(let a of [-1,1]){
         add(round,metal,0x818385,x+a*1.035,.43,k*.55,.86,.145,.86,Math.PI/2);
         add(round,dark,0x313235,x+a*1.035,.43,k*.64,.758,.058,.758,Math.PI/2);
         add(round,dark,0x525455,x+a*1.035,.43,k*.999,.304,.185,.304,Math.PI/2);
       }
     }
   }
   if(cab){
     const white=0xd6d7cd;
     // Narrow cab side doors and wraparound black glazing
     box(0x555455,8.44,2.33,0,.06,2.25,2.65);
     box(white,9.19,1.581,0,1.46,.953,2.757);
     box(white,9.19,3.564,0,1.46,.292,2.757);
     box(white,9.66,3.759,0,.28,.145,2.38);
     box(white,9.827,3.734,0,.153,.138,2.44,0,0,-.607);
     for(let side of [-1,1])box(white,9.67,3.729,side*1.25,.349,.128,.226,.52*side);
     box(0x8a9091,9.911,3.544,0,.053,.027,2.48);
     box(ink,9.706,2.76,0,.14,1.465,2.59);
     box(0x40535b,9.83,2.45,0,.14,.88,2.53,0,0,.053);
     box(ink,9.85,3.212,0,.091,.656,2.524,0,0,.053);
     box(0x363737,9.475,2.119,0,.542,.26,2.49);
     box(blue,9.932,1.89,0,.034,.235,2.731);
     box(gold,9.932,1.693,0,.034,.16,2.731);
     box(0x707379,9.95,1.58,0,.044,.021,2.664);
     box(0x323536,9.942,1.385,0,.055,.438,2.678);
     box(white,9.937,1.122,0,.044,.113,2.646);
     box(0x6f7474,9.653,.691,0,.256,.683,2.17);
     iron(ink,9.79,.833,0,.31,.49,.68);
     iron(0x363333,9.971,.794,0,.221,.225,.393);
     add(plane,dest,0xffffff,9.919,3.196,0,.82,.259,1,0,Math.PI/2);
     add(plane,run,0xffffff,9.919,3.196,.893,.572,.186,1,0,Math.PI/2);
     for(let s of [-1,1]){
        box(white,9.853,2.756,s*1.304,.123,1.469,.133);
        box(white,8.844,2.762,s*1.359,.766,1.481,.04);
        box(ink,8.862,2.232,s*1.388,.691,2.081,.016);
        box(0xa2a7a7,8.862,2.232,s*1.403,.657,2.045,.012);
        box(ink,8.862,2.568,s*1.421,.53,.917,.019);
        add(cube,metal,0x31515b,8.862,2.568,s*1.437,.485,.866,.023);
        box(0xdfddcd,9.107,1.987,s*1.431,.046,.176,.041);
        box(ink,9.544,2.754,s*1.353,.63,1.41,.045);
        add(cube,metal,0x32505a,9.534,2.614,s*1.379,.542,1.057,.015);
        box(blue,9.577,1.89,s*1.391,.695,.235,.027);
        box(gold,9.577,1.693,s*1.391,.695,.16,.027);
        box(0x7e8280,9.553,.71,s*1.167,.23,.702,.351,0,s*.585);
        box(0x12161a,9.93,2.56,s*.52,.037,1.15,.042);
        add(cube,glass,0x123239,9.933,2.475,s*.88,.021,.819,.706,0,0,.053);
        rod(ink,9.986,2.049,s*.995,9.977,2.287,s*.488,.024);
        rod(ink,9.982,2.19,s*.72,9.97,2.394,s*.19,.027);
        box(0xc2b9ae,9.98,1.389,s*1.219,.038,.228,.036);
        box(0x686968,9.98,1.389,s*1,.029,.294,.458);
        lit(n===0?new T.Color(10,7.4,4.4):new T.Color(3,.014,.003),10.005,1.389,s*1,.033,.216,.333);
     }
   }
 }
 // Instance across all vehicles. World transforms are updated once for the whole train.
 for(const [material,objects] of parts){
   for(const [geometry,items] of objects){
      const mesh=new T.InstancedMesh(geometry,material,items.length);
      items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)});
      mesh.castShadow=material!==glass&&!material.isMeshBasicMaterial&&geometry!==plane;
      mesh.receiveShadow=!material.isMeshBasicMaterial;
      consist.add(mesh);
   }
 }
 const cv=document.createElement('canvas');cv.width=cv.height=96;
 const ctx=cv.getContext('2d'),grad=ctx.createRadialGradient(48,48,0,48,48,48);
 grad.addColorStop(0,'rgba(255,232,194,1)');grad.addColorStop(.19,'rgba(255,208,155,.35)');
 grad.addColorStop(.5,'rgba(255,181,119,.072)');grad.addColorStop(1,'rgba(255,164,88,0)');
 ctx.fillStyle=grad;ctx.fillRect(0,0,96,96);
 const halo=new T.SpriteMaterial({map:new T.CanvasTexture(cv),transparent:true,blending:T.AdditiveBlending,depthWrite:false});
 for(let s of [-1,1]){
   const flare=new T.Sprite(halo);flare.scale.setScalar(1.63);flare.position.set(.067,1.389,s);consist.add(flare);
 }
 return function update(t){
   consist.position.x=(t-8)*10;
   halo.opacity=.68*Math.min(1,Math.max(0,-consist.position.x*.115));
 };
}

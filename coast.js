import {bedrock} from './bedrock.js'
import * as T from 'three'
export function coast(scene,h,plants,shore){
 let seed=71;const r=()=> (seed=seed*16807%2147483647)/2147483647;
 const box=new T.BoxGeometry(),o=new T.Object3D(),batches=new Map()
 function put(g,c,x,y,z,w,a,d,ry=0,rx=0,rz=0){
 o.position.set(x,y,z);o.scale.set(w,a,d);o.rotation.set(rx,ry,rz);o.updateMatrix()
 if(!batches.has(g))batches.set(g,[])
 batches.get(g).push([o.matrix.clone(),new T.Color(c)])
 }
 put(box,0x655e53,0,-1.72,31,301,3,92)
 for(let k of [-1,1]) put(box,0x635e48,k*76.66,h(78)/2-.56,41,146.7,1,74.72,0,-Math.atan(.142))
 const rock=bedrock(scene,shore)
 for(let i=0;i<7;i++)r()
 const stone=(x,y,z,w,a,d,c)=>{r();rock.stone(x,y,z,w,a,d,c,r()*3);r();r()}
 const choice=A=>A[Math.floor(r()*A.length)]
 function cliff(x,z,w,a,d,trees){
 stone(x,-3.1,z,w,a,d,choice([0x48433c,0x6d6252,0x736454,0x4a4842]))
 for(let j=0;j<16;j++){
 let t=j*.393,m=.5+r()*.42,s=w*(.125+r()*.24)
 stone(x+Math.sin(t)*m*w,-3.3,z+Math.cos(t)*m*d,s,a*(1.16-m)*(.5+r()*.6),s,choice([0x554d44,0x787263,0x51493e]))}
 if(trees)for(let j=0;j<85;j++){
 let t=r()*6.28,m=r()**.5*.88,s=w*(.04+r()*.14)
 plants.canopy(x+Math.sin(t)*m*w,-3+a*Math.sqrt(1-m*m),z+Math.cos(t)*m*d,s,s*(.48+r()*.4),s)
 for(let k=0;k<5;k++)r()}
 }
 for(let k of [-1,1])for(let i=0;i<12;i++){
 let z=-i*16-14;cliff(k*(112+Math.max(0,62-i*14)+Math.sin(i*.4)*26+(k<0?40:-17)),z,23+r()*23,9+r()*21,38,true)}
 cliff(41,-92,20,10,16,true)
 cliff(24,-81,9,5,7,false)
 cliff(16,-73,5,3,5,false)
 for(let i=0;i<40;i++)stone(9+r()*45,-3,-69-r()*8,1+r()*3,.4+r()*1.5,2,0x413d37)
 let X=25,Z=-76
 rock.stone(X,-2.9,Z,5.6,4.49,3.9,0x81766a,.08)
 for(let i=0;i<6;i++) rock.stone(X-3.5+i*1.44,-2.83,Z+1.4,1.6,3.36+rock.rnd()*.99,2.3,0x77695c,.24)
 put(box,0x716962,X,1.35,Z,4.2,.31,1.4)
 for(let k of [-1,1])put(box,0xd52c0e,X+k*1.62,3.44,Z,.4,4.6,.4,0,0,k*.045)
 for(let [y,w,a,c] of [[4.55,4.8,.24,0xe44718],[5.39,5.5,.36,0xe04310],[5.66,6,.19,0x302c28]])put(box,c,X,y,Z,w,a,.55)
 put(box,0xaa631d,X,5,Z,.34,.71,.26)
 for(let i=0;i<170;i++)stone(r()*280-140,-3,-15-r()*2,1+r(),r()*1.5,1.6,0x635e54)
 for(let i=0;i<6;i++){
 let x=-58+r()*75,z=-110-r()*95;
 put(box,0xe1dcd1,x,-2.4,z,8,.94,2.8)
 put(box,0xe4e4d9,x+1,-1.46,z,2.8,1.25,2)
 put(box,0x243b43,x+1,-1.35,z+1,2.4,.5,.08)
 put(box,0x464c51,x+.4,.15,z,.11,3.3,.11)}
 for(let k of [-1,1]){
 // Tunnel portals in the headland
 let x=106*k
 for(let j=0;j<28;j++)stone(x+k*r()*16,1,12-r()*49,9,6+r()*17,6,0x5b5548)
 for(let j=0;j<84;j++){plants.canopy(x+k*r()*14,10+r()*9,12-r()*46,4,3,4);for(let i=0;i<5;i++)r()}
 for(let z of [-7.4,0]){
 const w=z===0?5.1:9.8
 put(box,0x888779,x-k*13,3.3,z,2,7,w+1.5)
 put(box,0x1b1815,x-k*14.02,2.8,z,.1,5.8,w)
 }
 }
 // Exposed reefs outside the clear path of the sun.
 for(let [cx,cz,S] of [[-22,-42,1.3],[23,-37,1.13],[13,-33,.48],[-13,-30,.37],[35,-49,1.42],[-33,-64,1.5]]){
   for(let j=0;j<16;j++){
    let u=rock.rnd()*2-1,v=rock.rnd()-.5
    let s=S*(.33+rock.rnd()*1.15)*(1-.74*Math.abs(u))
    rock.stone(cx+u*S*6,-3.12,cz+v*S*3-u*1.6,2.15*s,s*(.69+rock.rnd()*1.36),s*1.32,0x756a60,.17+rock.rnd()*.49)
   }
 }
 // Shattered, low blocks and tidal pools at the edge of each ledge
 for(let [cx,cz,S] of [[-22,-42,1.3],[23,-37,1.13],[13,-33,.48],[-13,-30,.37],[35,-49,1.42],[-33,-64,1.5],[24,-70,1.9]]){
   for(let j=0;j<33;j++){
     let u=rock.rnd()*2-1,v=rock.rnd(),s=(.14+rock.rnd()*.56)*S
     rock.stone(cx+u*S*6.2,-3.01,cz+S*(.54+v*2.3)-u*1.6,s*1.69,s*(.52+rock.rnd()*.51),s,0x686660,.32+rock.rnd()*.41)
   }
 }
 // Anchor canopy silhouettes to sloping outcrops and frame both portals.
 for(let side of [-1,1]){
  for(let j=0;j<9;j++){
   const x=side*(95+rock.rnd()*4),z=-18.8-j*3.3
   rock.stone(x,-3,z,7,6+rock.rnd()*6,4.5,0x66574a,.1)
   rock.stone(x-side*5,-3,z-3.2,5.1,2+rock.rnd()*2.8,3.2,0x60564d,.19)
  }
  for(let j=0;j<12;j++){
   const x=side*(104+rock.rnd()*1.3),z=4-j*1.64
   rock.stone(x,1,z,9,9+rock.rnd()*6,4.8,0x685747,0)
   rock.stone(x-side*4,8.5,z,5.4,2.7+rock.rnd()*2,3.7,0x66574c,0)
  }
 }
 for(let j=0;j<12;j++)rock.stone(64+j*1.6,-3.4,-194+j*2.5,16,8+rock.rnd()*6,16,0x5e5142,.1)
 rock.finish()
 for(let [g,arr] of batches){
 let m=new T.InstancedMesh(g,new T.MeshStandardMaterial({roughness:.92}),arr.length)
 arr.forEach(([mat,col],i)=>{m.setMatrixAt(i,mat);m.setColorAt(i,col)})
 m.receiveShadow=true;scene.add(m)}
}

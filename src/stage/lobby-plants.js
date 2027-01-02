import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// A shared leaf surface. UVs run from the petiole to the tip, with the midrib at u=.5.
function leafSurface(random){
 const canvas=document.createElement('canvas')
 canvas.width=384;canvas.height=768
 const g=canvas.getContext('2d')
 const wash=g.createLinearGradient(0,0,384,0)
 for(const [x,c] of [[0,'#91ac68'],[.03,'#407653'],[.29,'#649357'],[.49,'#386435'],[.51,'#739649'],[.74,'#528147'],[.97,'#34684a'],[1,'#99b868']])wash.addColorStop(x,c)
 g.fillStyle=wash;g.fillRect(0,0,384,768)
 for(const side of [-1,1]){
  for(let i=0;i<100;i++){
   const y=i*9+random()*3
   g.beginPath();g.moveTo(192,y)
   g.bezierCurveTo(192+side*48,y-12,192+side*120,y-79,192+side*198,y-112)
   g.strokeStyle=i%3?'#edf9a823':'#163f2a55';g.lineWidth=4+random()*5;g.stroke()
   g.strokeStyle=i%3?'#16493055':'#e4f38d99';g.lineWidth=i%3?.8:1.7;g.stroke()
  }
 }
 g.fillStyle='#c9dc85';g.beginPath();g.moveTo(186,768);g.lineTo(192,0);g.lineTo(198,768);g.fill()
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return map
}

function vessel(profile,flute=0){
 const sides=240
 const geo=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),sides)
 if(flute){
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
   const depth=flute*Math.sin(Math.floor(i/profile.length)*Math.PI*48/sides)**2
   // Keep the foot and lip smooth.
   const scale=1-(i%profile.length>=3&&i%profile.length<=6?depth:0)
   p.setXYZ(i,p.getX(i)*scale,p.getY(i),p.getZ(i)*scale)
  }
  geo.computeVertexNormals()
 }
 return geo
}

export function lobbyPlants(group){
 let seed=2941
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const locations=[[-4.93,-1.87,.98],[-4.62,-10.3,.91],[3.55,-.28,1.07],[-5,3.8,.96]]
 const ceramic=new T.MeshStandardMaterial({color:0x376864,roughness:.42,metalness:.075,emissive:0x091717})
 const brass=new T.MeshStandardMaterial({color:0xf6c77f,metalness:.65,roughness:.32})
 const body=vessel([[.001,.006],[.159,.006],[.176,.029],[.182,.048],[.19,.092],[.233,.345],[.237,.388],[.237,.414],[.241,.422],[.241,.43],[.237,.435],[.221,.435],[.216,.43],[.21,.375],[0,.375]],.024)
 const bands=mergeGeometries([vessel([[.163,.007],[.177,.01],[.177,.034],[.174,.038]]),vessel([[.237,.392],[.239,.394],[.239,.408],[.237,.41]]),vessel([[.241,.428],[.242,.432],[.238,.436],[.22,.436],[.217,.431]])])
 const soil=new T.CylinderGeometry(.215,.21,.018,48)
 const earth=new T.MeshStandardMaterial({color:0x302017,roughness:1})
 const rock=new T.IcosahedronGeometry(1,0)
 const chips=new T.InstancedMesh(rock,new T.MeshStandardMaterial({roughness:.93}),locations.length*150)
 const shade=new T.ShaderMaterial({transparent:true,depthWrite:false,
  vertexShader:'varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 v;void main(){float a=1.-smoothstep(.11,.24,length(v));float b=1.-smoothstep(.07,.46,length((v+vec2(.1,.04))*vec2(.86,1.4)));gl_FragColor=vec4(.035,.017,.01,.72*a+.22*b);}'})
 const patch=new T.PlaneGeometry(1.34,1.34).rotateX(-Math.PI/2)
 const obj=new T.Object3D(),stems=[],pos=[],colors=[],uv=[],indices=[]
 const up=new T.Vector3(0,1,0)
 let chip=0
 for(const [x,z,scale] of locations){
  for(const [geo,mat,y] of [[body,ceramic,0],[bands,brass,0],[soil,earth,.389],[patch,shade,.009]]){
   const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);group.add(mesh)
  }
  for(let i=0;i<150;i++){
   const angle=i*2.4,r=.202*Math.sqrt((i+.5)/150),s=.011+.012*random()
   obj.position.set(x+r*Math.sin(angle),.399+random()*.005,z+r*Math.cos(angle))
   obj.rotation.set(random()*.6,random()*6,random()*.55);obj.scale.set(s*1.35,s*.58,s);obj.updateMatrix()
   chips.setMatrixAt(chip,obj.matrix)
   chips.setColorAt(chip++,new T.Color().setHSL(.066+.04*random(),.14+.21*random(),.16+random()*.34).multiplyScalar(.48+r*1.3))
  }
  const offset=random()*6
  for(let j=0;j<22;j++){
   const layer=j/21,a=offset+j*2.4+random()*.33
   const dir=new T.Vector3(Math.cos(a),0,Math.sin(a))
   const side=new T.Vector3(-dir.z,0,dir.x)
   const height=.25+layer*.64+random()*.15
   const spread=.074+.215*(1-layer)+.06*random()
   const base=new T.Vector3(x,.394,z).addScaledVector(dir,.095-.065*layer)
   const joint=base.clone().addScaledVector(up,height*scale).addScaledVector(dir,spread*.69)
   const control=base.clone().addScaledVector(up,height*.67*scale).addScaledVector(dir,spread*.12)
   const curve=new T.QuadraticBezierCurve3(base,control,joint)
   stems.push(new T.TubeGeometry(curve,7,.005+random()*.004,6,false))
   const clearance=x<0?1-.43*Math.max(0,-dir.x)**2:1
   const length=scale*(.36+random()*.19+.13*layer)*clearance,width=.075+random()*.053
   const tilt=.34+1.04*layer+random()*.35,bend=1.45-layer*.92+random()*.42
   const roll=random()*1.9-.95,twist=random()-.5,phase=random()*6
   const tint=new T.Color().setRGB(.52+layer*.52+random()*.38,.64+layer*.49+random()*.18,.63+random()*.52)
   const mid=joint.clone(),across=8
   for(let k=0;k<=24;k++){
    const t=k/24,theta=tilt-bend*t
    const tangent=dir.clone().multiplyScalar(Math.cos(theta)).addScaledVector(up,Math.sin(theta))
    if(k)mid.addScaledVector(tangent,length/24)
    const lateral=side.clone().applyAxisAngle(tangent,roll+twist*t)
    const normal=new T.Vector3().crossVectors(tangent,lateral)
    const w=.004*(1-t)+width*Math.sin(Math.PI*t)**.71*(1.18-.39*t)
    for(let q=0;q<=across;q++){
     const u=2*q/across-1
     const wave=Math.sin(18*t+phase+u*2)*.074+Math.sin(37*t+phase)*.033
     const p=mid.clone().addScaledVector(lateral,u*w*(1+wave)).addScaledVector(normal,w*(.33*Math.abs(u)-.21*u*u+wave*u*u))
     pos.push(p.x,p.y,p.z);uv.push(q/across,t)
     const light=.54+.34*t+.14*layer+.09*Math.abs(u)
     colors.push(tint.r*light,tint.g*light,tint.b*light)
     const i=pos.length/3-1
     if(q&&k)indices.push(i-across-2,i-1,i,i-across-2,i,i-across-1)
    }
   }
  }
 }
 const leaves=new T.BufferGeometry()
 for(const [name,data,n] of [['position',pos,3],['color',colors,3],['uv',uv,2]])leaves.setAttribute(name,new T.Float32BufferAttribute(data,n))
 leaves.setIndex(indices);leaves.computeVertexNormals()
 const map=leafSurface(random)
 const foliage=new T.Mesh(leaves,new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,roughness:.78,envMapIntensity:.38,emissiveMap:map,emissive:0x63694d}))
 const stalks=new T.Mesh(mergeGeometries(stems),new T.MeshStandardMaterial({color:0x567238,roughness:.59}))
 group.add(chips,foliage,stalks)
 return ()=>{map.dispose();chips.dispose()}
}

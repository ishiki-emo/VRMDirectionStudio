import * as T from 'three'

// Independent seed keeps architecture, signage and sunlight unchanged.
export function vegetation(scene,sun){
 let seed=193
 const R=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296
 const V=T.Vector3, Y=new V(0,1,0),o=new T.Object3D(),clock={value:0}
 const batches=new Map()
 function canvas(n,paint){
  let el=document.createElement('canvas');el.width=el.height=n;paint(el.getContext('2d'),n)
  const t=new T.CanvasTexture(el);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
 }
 const bark=canvas(256,(g,n)=>{
  g.fillStyle='#897966';g.fillRect(0,0,n,n)
  for(let i=0;i<4200;i++){
   let x=R()*n,y=R()*n,w=.4+R()**3*5
   g.strokeStyle=R()<.65?'#2118124d':'#ded1ad55';g.lineWidth=w
   g.beginPath();g.moveTo(x,y);g.lineTo(x+R()*4-2,y+R()*35);g.stroke()
  }
 })
 const wood=new T.MeshStandardMaterial({map:bark,bumpMap:bark,bumpScale:.036})
 const taper=new T.CylinderGeometry(.66,1,1,8),fork=new T.CylinderGeometry(.32,1,1,5)
 function add(m,g,c,pos,sx,sy,sz,q){
   if(!batches.has(m))batches.set(m,new Map())
   const rows=batches.get(m);if(!rows.has(g))rows.set(g,[])
   o.position.copy(pos);o.scale.set(sx,sy,sz);o.quaternion.copy(q);o.updateMatrix()
   rows.get(g).push([o.matrix.clone(),c])
 }
 function branch(a,b,r,thin=false){
   let v=b.clone().sub(a),l=v.length()
   add(wood,thin?fork:taper,new T.Color().setScalar(.41+R()*.34),a.clone().lerp(b,.5),r,l+r*.65,r,new T.Quaternion().setFromUnitVectors(Y,v.normalize()))
 }
 // Branchlets are painted from the base outwards. Each pair of leaves has a midrib.
 function spray(kind){
  return canvas(512,g=>{
   function line(x,y,X,Y,w,c){g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke()}
   function leaf(x,y,a,l){
    const b=l*(kind===1?.18:.28)*(.65+R()*.57),v=22+R()*28+(440-y)*.03
    g.save();g.translate(x,y);g.rotate(a)
    g.beginPath();g.moveTo(0,0);g.bezierCurveTo(.26*l,-b,.7*l,-b,l,0);g.bezierCurveTo(.56*l,b,.31*l,b,0,0)
    const hue=kind===1?98:78
    g.fillStyle='hsl('+(hue+R()*22-13)+', '+(24+R()*30)+'%, '+v+'%)';g.fill()
    g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(l*.45,-b*1.35,l,0);g.fillStyle='#ffed9938';g.fill()
    line(0,0,l*.86,0,.75,'#ecf1a66a');g.restore()
   }
   function twig(x,y,a,len,depth){
    let X=x+Math.cos(a)*len,Y=y+Math.sin(a)*len
    line(x,y,X,Y,depth*1.7+1.1,depth?'#63523c':'#817e43')
    if(depth){
      for(let i=0;i<5;i++){
       let f=.21+i*.18
       twig(x+(X-x)*f,y+(Y-y)*f,a+(i===4?0:(i%2?1:-1)*(.51+R()*.8)),len*(.43+R()*.22),depth-1)
      }
    }else{
      for(let i=0;i<9;i++){
       let f=i/9;leaf(x+(X-x)*f,y+(Y-y)*f,a+(i%2?1:-1)*(.45+R()),19+R()*21)
      }
      leaf(X,Y,a,29)
    }
   }
   for(let i=-1;i<=1;i++)twig(256,492,-1.57+i*.63+(R()-.5)*.16,i===0?212:161,2)
  })
 }
 const maps=[spray(0),spray(1),spray(2)]
 // Dense distant canopy projected onto crossed planes, with uneven treetops.
 const grove=canvas(512,g=>{
  for(let i=0;i<155;i++){
   let a=R()*6.28,r=Math.sqrt(R()),d=88+R()*114
   let x=256+Math.sin(a)*r*183,y=293+Math.cos(a)*r*143
   g.globalAlpha=1;g.drawImage(maps[i%3].image,x-d*.5,y-d*.75,d,d)
  }
 })
 function foliage(map,distant=false){
  let mat=new T.MeshStandardMaterial({map,alphaTest:distant?.32:.38,side:T.DoubleSide,roughness:.94,alphaToCoverage:true})
  mat.customProgramCacheKey=()=>distant?"grove":"spray"
  mat.onBeforeCompile=s=>{
   if(distant)s.fragmentShader=s.fragmentShader.replace("#include <normal_fragment_begin>","#include <normal_fragment_begin>\n normal=normalize(mat3(viewMatrix)*vec3(0.,1.,.115));")
   s.uniforms.windTime=clock;s.uniforms.sunVector={value:sun};s.fragmentShader="uniform vec3 sunVector;\n"+s.fragmentShader
   s.vertexShader='uniform float windTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec3 base=instanceMatrix[3].xyz;
   float phase=dot(base,vec3(.72,.39,.65));
   float gust=sin(windTime*1.57+phase)+.42*sin(windTime*3.31+phase*2.2);
   transformed.x+=.024*gust*uv.y*uv.y;
   transformed.z+=.018*sin(phase+windTime*1.9)*uv.y;`)
   s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
    float lightEdge=pow(max(dot(normalize(vViewPosition),normalize(mat3(viewMatrix)*-sunVector)),0.),5.);
    outgoingLight+=diffuseColor.rgb*(vec3(.13,.18,.14)+vec3(.78,.55,.19)*lightEdge)*(0.45+vMapUv.y);
    #include <opaque_fragment>`)
  }
  return mat
 }
 const mats=maps.map(m=>foliage(m)),forest=foliage(grove,true)
 const card=new T.PlaneGeometry(1,1,2,2);card.translate(0,.5,0)
 const p=card.attributes.position
 for(let i=0;i<p.count;i++)p.setZ(i,.16*p.getY(i)**2-.22*p.getX(i)**2)
 card.computeVertexNormals()
 const plane=new T.PlaneGeometry()
 function fan(base,a,pitch,s,type,b){
  let q=new T.Quaternion().setFromEuler(new T.Euler(pitch,a,(R()-.5)*.75,'YXZ'))
  const col=new T.Color(0xd5c5b0).multiplyScalar(b*(.74+R()*.52))
  add(mats[type],card,col,base,s*(.76+.42*R()),s,s,q)
 }
 function bush(x,y,z,r,n=8){
  let base=new V(x,y-r*.54,z)
  let type=Math.floor(R()*3)
  for(let j=0;j<n+3;j++){
   let a=j*2.4, s=r*(.83+R()*.69)
   fan(base,a,.12+1.39*j/(n+3),s,type,.58+R()*.39)
  }
 }
 function tree(x,y,z,h,close){
  const root=new V(x,y-.16,z),type=R()<.48?1:0
  let stem=[root],lean=(R()-.5)*.18,turn=R()*6.28
  for(let i=1;i<=6;i++){
   let v=new V(x+h*(lean*i/6+.018*Math.sin(i*2)),y+h*i*.138,z+h*(.029*i+.022*Math.sin(i*1.9)))
   branch(stem[i-1],v,h*.034*Math.pow(.76,i-1));stem.push(v)
  }
  const n=close?14:7
  for(let j=0;j<n;j++){
   const f=j/n,a=turn+j*2.4,d=h*(.16+.16*R())*(1-.48*f),start=stem[2+Math.floor(f*5)]
   let elbow=start.clone().add(new V(Math.cos(a)*d*.55,h*(.041+R()*.116),Math.sin(a)*d*.55))
   branch(start,elbow,h*(.011-.006*f))
   for(let k=0;k<(close?3:2);k++){
    let t=a+(k-1)*.92
    let end=elbow.clone().add(new V(Math.cos(t)*d*.54,h*(.026+.098*R()),Math.sin(t)*d*.54))
    branch(elbow,end,h*(.0055-.0028*f),true)
    for(let l=0;l<(close?6:4);l++){
     let az=l*2.4+t
     let base=elbow.clone().lerp(end,.48+.51*R())
     fan(base,az,.16+R()*1.68,h*(.122+R()*.105),(type||k%3===0)?type:2,.52+.54*f)
    }
   }
  }
 }
 function canopy(x,y,z,w,h,d){
  const a=R()*3
  for(let i=0;i<3;i++){
   let q=new T.Quaternion().setFromEuler(new T.Euler((R()-.5)*.15,a+i*1.047,(R()-.5)*.27,'YXZ'))
   add(forest,plane,new T.Color(0x627260).multiplyScalar(.56+R()*.37),new V(x,y+h*.11,z),2.91*w,2.32*h,d,q)
  }
 }
 function finish(){
  for(let [m,geoms] of batches)for(let [g,rows] of geoms){
   let mesh=new T.InstancedMesh(g,m,rows.length)
   rows.forEach(([mat,c],i)=>{mesh.setMatrixAt(i,mat);mesh.setColorAt(i,c)})
   mesh.castShadow=m!==forest;mesh.receiveShadow=true;mesh.name='Coastal woodland';scene.add(mesh)
  }
  batches.clear()
 }
 return {bush,tree,canopy,finish,animate:t=>clock.value=t}
}

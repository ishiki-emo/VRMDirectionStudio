import {foodDisplay} from './market-food.js'
import * as T from 'three'
import {painted,random} from './winter-kit.js'

const pi=Math.PI
// Left then right, numbered from the foreground. Keep gaps between lit windows.
const businesses=[
 ['茶舗','和菓子','仕度中','パン工房','酒店','洋品店','生そば','薬局','喫茶店','古書店'],
 ['生花店','鮮魚','仕度中','喫茶店','古書店','薬局','茶舗','パン工房','酒店','和菓子']
]
const colours={
 茶舗:'#436949',和菓子:'#9d4230',パン工房:'#ca6840',酒店:'#603731',洋品店:'#486978',
 生そば:'#2d3e52',薬局:'#307375',喫茶店:'#885034',古書店:'#436369',生花店:'#375a46',
 鮮魚:'#24618b',仕度中:'#665949'
}
// A single atlas keeps the painted signs, menus and labels in one draw call.
function printShop(b){
 const sheet=painted(2048,2048,()=>{}),ctx=sheet.image.getContext('2d')
 const paper=new T.MeshBasicMaterial({map:sheet,vertexColors:true})
 const cache=new Map(),rnd=random(233)
 function tile(text,bg,ink){
  const key=[text,bg,ink].join('|')
  if(cache.has(key))return cache.get(key)
  const slot=cache.size,x=(slot%8)*256,y=Math.floor(slot/8)*256
  if(slot>=64)throw Error('商店街の看板用シートがいっぱいです')
  ctx.save();ctx.translate(x,y)
  ctx.fillStyle=bg;ctx.fillRect(0,0,256,256)
  ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.strokeRect(9,9,238,238)
  const lines=text.split('/'),lineH=213/lines.length
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=ink
  lines.forEach((l,i)=>{
   ctx.save();ctx.translate(128,22+(i+.5)*lineH)
   ctx.scale(2.04/l.length,lineH*.0079)
   ctx.font='bold 100px "Yu Mincho",serif';ctx.fillText(l,0,0);ctx.restore()
  })
  for(let k=0;k<750;k++){
   ctx.fillStyle=k%2?'#fff4bb25':'#39251531'
   ctx.fillRect(rnd()*256,rnd()*256,1+4*rnd(),1+rnd()*2)
  }
  ctx.restore()
  cache.set(key,[x,y]);return [x,y]
 }
 return (text,bg,ink,X,Y,Z,w,h,angle=0,tilt=0)=>{
  const [x,y]=tile(text,bg,ink),g=new T.PlaneGeometry(w,h),a=g.attributes.uv
  for(let i=0;i<4;i++)a.setXY(i,(x+4+248*a.getX(i))/2048,1-(y+252-248*a.getY(i))/2048)
  b.add(g,paper,X,Y,Z,0xffffff,angle,tilt)
 }
}

// Streaks run down from roof joints. Chips collect near the plinth and edges.
function weathering(){
 const rnd=random(981)
 const map=painted(1024,512,c=>{
  const g=c.createLinearGradient(0,0,0,512)
  for(const [p,a] of [[0,.72],[.085,.17],[.3,.02],[.8,.05],[1,.52]])g.addColorStop(p,'rgba(50,34,22,'+a+')')
  c.fillStyle=g;c.fillRect(0,0,1024,512)
  for(let i=0;i<48;i++){
   const x=i<10?rnd()*55:1024*rnd(),len=30+rnd()**2*350
   for(let k=0;k<16;k++){
    c.fillStyle=k%4?'#432e1e09':'#8f60230d'
    c.fillRect(x+12*rnd(),0,1+4*rnd(),len*rnd())
   }
  }
  for(let i=0;i<2600;i++){
   c.fillStyle=i%2?'#332a2231':'#a8784532'
   c.fillRect(rnd()*1024,512-155*rnd()**4,rnd()*12,rnd()*6)
  }
 })
 return new T.MeshBasicMaterial({map,vertexColors:true,transparent:true,depthWrite:false})
}

export function neighbours(kit,fronts){
 const {b,metal,matt,wood,glow,glass,reflection,shadow,rod}=kit
 const {box,cyl,ball,add}=b
 const print=printShop(b),display=foodDisplay(kit,print),rnd=random(9185),patina=weathering()
 const lit=new T.MeshBasicMaterial({vertexColors:true})
 const textiles=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,emissive:0x332317})
 const choose=list=>list[Math.floor(rnd()*list.length)]
 const light=(x,y,z,w,h,d,tint)=>box(x,y,z,w,h,d,lit,tint)
 const cream='#ffeab8',ink='#543426'
 const pot=(x,z)=>{
  const r=.115+.064*rnd()
  cyl(x,r,z,r,r*2,matt,choose([0x90543a,0x714538,0xc4a581]),r*.7,10)
  cyl(x,2*r,z,r*1.08,.042,matt,0xab7353,r*1.08,10)
  shadow(x,z,.89,.79)
  for(let j=0;j<19;j++){
   const a=j*2.4
   add(new T.OctahedronGeometry(1).scale(.058,.1+rnd()*.168,.04),matt,x+.112*Math.sin(a),2*r+.11+rnd()*.14,z+.112*Math.cos(a),choose([0x536934,0x638243,0x324925,0x8d963b]),a,rnd()*1.24)
  }
 }
 function trolley(s,z){
  const x=2.48*s
  box(x,.157,z,.57,.055,.89,metal,0x386b87)
  for(const a of [-1,1]){
   rod([x+a*.21,.17,z-.38],[x+a*.21,.92,z-.38],.019,0x949998)
   for(const d of [-1,1])add(new T.CylinderGeometry(.069,.069,.048,10),matt,x+a*.21,.072,z+d*.343,0x272727,0,0,pi/2)
  }
  rod([x-.21,.92,z-.38],[x+.21,.92,z-.38],.024,0x313638)
  for(let k=0;k<3;k++){
   const Y=.311+k*.25
   box(x,Y,z,.49,.244,.59,matt,k===1?0xb18d59:0xd9b787)
   box(x,Y,z,.494,.247,.056,matt,0xc59c60)
   print(k===1?'取扱注意':'天地無用','#f6e8c7','#b54224',x,Y,z+.298,.23,.081)
  }
  shadow(x,z,1.25,1.7)
 }
 function board(s,z,title,desc){
  const x=2.36*s
  for(const d of [-1,1]){
   box(x,.505,z+d*.129,.56,1.02,.055,wood,0x9c7044,0,-d*.25)
   for(const a of [-1,1])box(x+a*.248,.48,z+d*.135,.043,1.036,.056,wood,0x866141,0,-d*.25)
  }
  print(title+'/'+desc,'#253935','#fff2ca',x,.557,z+.151,.45,.716,0,-.25)
  shadow(x,z,1.26,.98)
 }
 for(const {s,z,w,h,i,frame} of fronts){
  const name=businesses[+(s>0)][i-1]||'古書店',tint=colours[name]
  const X=u=>s*(3.55-u),ry=-s*pi/2,W=w-.4
  const panel=(m,u,y,Z,width,height)=>add(new T.PlaneGeometry(width,height),m,X(u),y,Z,0xffffff,ry)
  const nearEdge=z+W/2
  if(h>4)panel(patina,.033,(h+3.3)/2,z,W,h-3.3)
  if(i>1){
   const Z=nearEdge-.02
   cyl(X(.29),h/2,Z,.049,h,metal,0x796757,.051,8)
   for(let k=.48;k<h;k+=1.65)cyl(X(.29),k,Z,.062,.055,metal,frame,.062,8)
   for(const d of [-1,1])panel(patina,.54,1.47,z+d*(w/2-.094),.15,2.911)
   // Layered upper windows: shade cloth, cracked-open shutters, towel rails.
   if(h>4){
    const Z=z+s*W*.22
    for(let k=0;k<4;k++)box(X(.168),4.35,Z-.38+.18*k,.019,1.23,.168,matt,k%2?0xa6a295:0x998b7a)
    box(X(.53),3.56,Z,.68,.11,W*.46,metal,0x635952)
    for(let j=-3;j<=3;j++)box(X(.82),3.94,Z+j*W*.036,.031,.75,.032,metal,0x413d39)
    box(X(.82),4.31,Z,.058,.054,W*.47,metal,0x544c40)
    if(i%2)for(let j=0;j<3;j++)box(X(.849),4.06,Z-.47+j*.4,.026,.54+j*.069,.335,textiles,[0xdfd9cd,0x7b9eae,0xb7af98][j])
   }
  }
  if(i===3){
   panel(patina,.169,1.98,z,W,2.04)
   box(X(.16),.953,z,.09,.09,W,metal,0x4a4949)
   print('営業時間/九時より',cream,ink,X(.197),1.67,z+.5,.51,.31,ry)
   for(let k=0;k<3;k++)box(X(.178),.49,z+k*.51,.49,.96,.43,matt,0x94714a)
   if(s>0)trolley(s,z-.37)
   else for(let j=0;j<4;j++){
    box(X(.62),.12+j*.24,z,.67,.226,.91,matt,0x305e75)
    for(let k=0;k<4;k++)box(X(.62),.04+j*.24+k*.051,z,.687,.018,.929,matt,0x74929e)
   }
   continue
  }
  // Keep both faces beyond the tile noses and above the highest roof trim.
  // Low shops need a roof stand instead of a bracket on a nonexistent wall.
  if((i===1&&s===1)||i===2||i===4||i===7||i===9){
   const Z=z+(i===1?-.32*W:.439*w),rise=i===1?.095:rnd()*.19
   const low=h<4,base=low?h+.28:3.38,Y=base+.79+rise,u=1.205
   box(X(u),Y,Z,.565,1.29,.137,metal,frame)
   const post=low?.26:.145,bottom=low?base-.07:Y-.61
   if(low){
    box(X(post),bottom,Z,.25,.046,.38,metal,frame)
    rod([X(post),bottom,Z],[X(.92),Y-.45,Z],.024,frame)
   }else box(X(.066),Y,Z,.13,1.23,.15,metal,frame)
   box(X(post),(bottom+Y+.55)/2,Z,.075,Y+.55-bottom,.074,metal,frame)
   for(const d of [-1,1]){
    box(X((post+.93)/2),Y+d*.45,Z,.93-post,.052,.056,metal,frame)
    print([...name].join('/'),i%2?cream:tint,i%2?tint:cream,X(u),Y,Z+d*.072,.517,1.21,d>0?0:pi)
   }
  }
  if(i===1){
   if(s<0){
    print('新茶/ほうじ茶',cream,'#355332',X(.6),1.5,nearEdge-.4,.41,.69,ry)
    pot(X(.89),z-1.15)
    for(let k=0;k<3;k++){
     const Z=z+.7+k*.36
     cyl(X(.68),.38,Z,.166,.76,metal,0x425341)
     cyl(X(.68),.77,Z,.177,.055,metal,0xc2a06b)
     print('茶',cream,'#485237',X(.85),.56,Z,.136,.157,ry)
    }
   }
   continue
  }
  const roof=.94+.44*rnd(),slope=Math.atan2(.4,roof),length=Math.hypot(roof,.4)
  const awning=new T.Color(tint)
  box(X(roof/2),2.78,z,length,.052,w-.09,textiles,awning,0,0,s*slope)
  box(X(roof),2.427,z,.047,.31,w-.095,textiles,awning)
  box(X(roof),2.29,z,.057,.031,w-.08,matt,0xeecda1)
  for(const d of [-1,1]){
   const Z=z+d*W*.48
   rod([X(.04),2.05,Z],[X(roof),2.56,Z],.016,0x594639)
   rod([X(.04),2.99,Z],[X(roof),2.56,Z],.021,frame)
  }
  print(name,tint,cream,X(roof+.028),2.44,z,1.39,.248,ry)
  if(name==='パン工房'||name==='喫茶店'||name==='洋品店'){
   for(let j=0;j<10;j++){
    const Z=z+(j-4.5)*w/10
    box(X(roof/2),2.814,Z,length-.01,.012,w*.045,textiles,0xfce6b6,0,0,s*slope)
   }
  }
  // Back wall, transom and recessed windows sit behind a separate glass layer.
  const cool=name==='鮮魚'||name==='薬局',lamp=cool?0xcce8ee:0xffc576
  {
   for(let j=0;j<4;j++){
    const Z=z+(j-1.5)*W/4
    light(X(-.355),2.09,Z,.08,.56,W/4-.076,lamp)
    for(let l=0;l<3;l++){
     const y=.68+l*.382
     box(X(-.154),y,Z,.355,.037,W/4-.06,wood,0xb88854)
     for(let k=0;k<7;k++){
      const ht=.085+.22*rnd(),u=Z+(k-3)*W/30
      box(X(-.13),y+ht*.5,u,.16,ht,W/34,matt,choose([0xe5c480,0xf6e4ad,0x9e4734,0x55675a,0x8c684c]))
      box(X(-.041),y+.067,u,.027,.038,W/34,matt,0xffedc2)
     }
    }
   }
   panel(reflection,.075,1.51,z,W,1.91)
  }
  box(X(.17),1.07,z,.09,2.14,1.1,glass,0x58493c)
  for(const d of [-.54,0,.54])box(X(.25),1.08,z+d,.069,2.18,.053,wood,frame)
  for(let k=0;k<4;k++)box(X(.23),.26+k*.378,z,.07,.035,1.08,wood,frame)
  box(X(.26),1.01,z+.084,.071,.29,.025,metal,0xb09570)
  box(X(.12),1.97,z,.07,.074,W,wood,frame)
  if(i%3===1){
   for(const d of [-1,1])rod([X(.61),2.36,z+d*W*.31],[X(.61),2.98-.244/roof,z+d*W*.31],.009,frame)
   light(X(.61),2.345,z,.051,.064,W*.77,lamp)
  }
  else for(let j=0;j<3;j++){
   const Z=z+(j-1)*W*.365
   const top=2.98-.276/roof
   cyl(X(.69),(top+2.35)/2,Z,.014,top-2.35,metal,frame,.014,6)
   ball(X(.69),2.308,Z,.078,glow,0xffe2a8,.092,8)
  }
  if(name==='生そば'||name==='鮮魚'||name==='和菓子'){
   for(const d of [-1,1])rod([X(.04),2.24,z+d*.814],[X(.51),2.24,z+d*.814],.014,frame)
   rod([X(.51),2.24,z-.85],[X(.51),2.24,z+.85],.018,frame)
   for(let j=-2;j<=2;j++)box(X(.51),1.96,z+j*.319,.024,.56+.017*rnd(),.309,textiles,awning)
   const Z=nearEdge-.143
   const hook=2.98-.352/roof
   cyl(X(.88),(hook+2.18)/2,Z,.015,hook-2.18,metal,frame)
   ball(X(.88),1.915,Z,.176,lit,name==='鮮魚'?0xffecd2:0xff5934,.268,12)
   for(let j=-4;j<=4;j++)cyl(X(.88),1.915+j*.06,Z,.181*Math.sqrt(1-(j*.22)**2),.009,matt,0x763923,undefined,12)
   for(const d of [-1,1])cyl(X(.88),1.915+d*.263,Z,.09,.055,matt,0x322620)
  }
  if(i===2||i===5||i===7)pot(X(.66),nearEdge-.28)
  if(name==='喫茶店'||name==='生そば'){
   board(s,z+.48,name,name==='喫茶店'?'珈琲/トースト':'手打ち/天ぷら')
   pot(X(.78),z-1.25)
   const Z=z+1.23
   for(const d of [-1,1])box(X(.68),.788,Z+d*.398,.56,1.57,.056,wood,frame)
   for(const y of [.14,.59,1.04,1.51]){
    box(X(.68),y,Z,.56,.049,.79,wood,frame)
    if(y>1.1)break
    light(X(.57),y+.372,Z,.053,.027,.71,0xffdf9e)
    for(const d of [-1,1]){
     cyl(X(.73),y+.063,Z+d*.182,.148,.065,matt,0xefe9cb,.092,12)
     ball(X(.73),y+.11,Z+d*.182,.109,matt,0x995122,.047,8)
    }
   }
   panel(reflection,.966,.83,Z,.77,1.32)
   continue
  }
  if(name==='薬局'||name==='洋品店'){
   for(let k=0;k<3;k++){
    const Z=z-W*.39+k*.36
    print(name==='薬局'?['くすり','漢方','相談'][k]:['洋服','お直し','承ります'][k],cream,'#98502d',X(.22),1.56,Z,.3,.49,ry)
   }
   pot(X(.81),z-1.16)
   continue
  }
  const fish=name==='鮮魚',breads=name==='パン工房',sweets=name==='和菓子'
  for(const d of [-1,1]){
   const Z=z+d*(W*.25+.3),span=W*.5-.76

   box(X(.54),.385,Z,.72,.77,span,fish?metal:wood,fish?0xcdd1d1:0x865839)
   for(let j=0;j<5;j++)box(X(.912),.12+j*.131,Z,.027,.02,span,matt,frame)
   box(X(.55),.78,Z,.82,.078,span+.037,metal,0xb8ab95)
   light(X(.522),1.36,Z,.065,.035,span,lamp)
   for(const side of [-1,1])box(X(.83),1.073,Z+side*(span/2-.02),.029,.557,.026,metal,frame)
   if(fish||sweets||breads)panel(reflection,.862,1.073,Z,span,.515)
   if(fish||breads){
    display(fish,X,Z,span,d,ry,i>6)
    shadow(X(.55),Z,2,span*1.72)
    continue
   }
   for(let j=0;j<3;j++){
    const U=Z+(j-1)*span/3
    box(X(.56),.847,U,.64,.067,span*.305,matt,0xc99655)
    if(sweets){
     for(let k=0;k<6;k++)ball(X(.39+.157*(k%3)),.924,U+.156*(Math.floor(k/3)-.5),.076,matt,[0xf8ead5,0xb1bf81,0xf3bec3][j],.061,7)
    }else for(let k=0;k<4;k++){
     const u=U+(k-1.5)*span*.068
     if(name==='酒店'){
      cyl(X(.64),1.031,u,.054,.33,glass,0x525538,.066,8)
      cyl(X(.64),1.207,u,.025,.082,metal,0xd6a762,.026,8)
      cyl(X(.64),1.012,u,.067,.129,matt,0xf6e5b9,.067,8)
     }else box(X(.65),.988,u,.31,.174+rnd()*.098,.096,matt,choose([0xdabd93,0x804437,0xdead53,0x597772]))
    }
    box(X(.947),.858,U,.014,.088,.144,matt,0xffefd1,0,0,s*.21)
    print(['380円','480円','580円'][j],cream,'#8b331f',X(.962),.858,U,.141,.076,ry)
   }
   shadow(X(.55),Z,2,span*1.72)
  }
  if(fish||sweets)board(s,z-1.51,name,fish?'本日/入荷':'大福/最中')
  if(name==='酒店')trolley(s,z-.21)
 }
 crossing(kit,print,rnd)
}

function crossing({b,matt,plaster,glass,metal,glow,rod,curve},print,rnd){
 const {box,cyl,ball}=b
 // The street opens onto a cross street. Offset the next block to leave a sightline.
 box(0,-.115,-64,44,.18,16,plaster,0x898485)
 box(1.2,-.15,-87,7,.24,37,plaster,0x867b71)
 for(const [x,z,w,n] of [[-4,-84,11,4],[6,-95,14,7],[12,-82,7,5],[-15,-91,12,6]]){
  box(x,n*1.47,z,w,n*2.94,8,plaster,0xd3c9b7)
  for(let j=0;j<n;j++){
   const y=j*2.94+1.51
   box(x,y,z+4,w-.67,1.87,.14,glass,0x567080)
   box(x,y-.91,z+4.52,w,.67,.22,plaster,0xd9d6cc)
   box(x,y-.41,z+4.52,w,.063,.063,metal,0x454447)
   for(let k=-2;k<=2;k++)box(x+k*w*.188,y,z+4.13,.15,2.4,.62,matt,0xb0a996)
  }
  box(x-1,n*2.94+.7,z,3.8,1.4,2,metal,0x827e76)
 }
 for(const x of [-2.6,2.65]){
  cyl(x,4.26,-76,.12,8.52,plaster,0x837b70)
  for(const h of [6.3,7.8]){
   box(x,h,-76,2,.12,.09,metal,0x413f3d)
   curve([[x,h,-76],[x*.93,h-1.14,-68],[x,h,-56]],.024,0x463f39)
  }
 }
 // A delivery van parked on the far curb, with a glazed cab and rear lights.
 box(1.85,.89,-67.1,3.16,1.22,1.44,matt,0xe2e0d6)
 box(1.85,1.56,-67.1,3.16,.145,1.43,matt,0xf5f1e1)
 box(.87,1.19,-67.1,1.06,.59,1.47,glass,0x395368)
 box(2.43,1.22,-67.1,1.75,.5,1.46,glass,0x35434c)
 box(1.9,.66,-66.369,3.05,.125,.035,matt,0x215c71)
 box(3.412,.84,-66.36,.083,.413,.08,matt,0xbd291b)
 for(const x of [.89,2.89]){
  b.add(new T.CylinderGeometry(.295,.295,1.53,16),matt,x,.277,-67.1,0x272324,0,pi/2)
  b.add(new T.CylinderGeometry(.165,.165,1.556,16),metal,x,.277,-67.1,0xaca9a0,0,pi/2)
 }
 for(const s of [-1,1]){
  for(let k=0;k<4;k++){
   const x=1.2+s*(6+6*k),h=6.8+5*rnd()
   box(x,h*.5,-72,5.94,h,6,plaster,k%2?0x9a8674:0xeae0cb)
   for(let y=1.56;y<h-.6;y+=2.85){
    box(x,y-.83,-68.83,6,.15,.7,metal,0x564c49)
    for(let j=-1;j<=1;j++){
     box(x+j*1.7,y,-68.95,1.38,1.56,.105,glass,0x687783)
     box(x+j*1.7,y,-68.86,.042,1.56,.06,metal,0x432f27)
    }
   }
   box(x,2.72,-68.48,6,.49,1.12,matt,k%2?0x9b3624:0x2b7374)
   box(x,h+.53,-72,2.42,1.06,2,plaster,0xcfc6bd)
   box(x,h+1.82,-72,.064,2.3,.064,metal,0x746958)
   for(let j=0;j<4;j++)box(x,h+2.17+j*.211,-72,1.18,.044,.044,metal,0x746958)
  }
  const X=s*2.76
  cyl(X,2.47,-52.1,.104,4.94,metal,0x365c54)
  cyl(X,.51,-52.1,.161,1.02,metal,0x334640)
  ball(X,5.04,-52.1,.206,glow,0xffdfad)
  for(let k=0;k<3;k++){
   const x=s*(3.8+4.3*k)
   rod([x,0,-66],[x+.17,3.56,-66],.133,0x594639,matt)
   for(let j=0;j<15;j++){
    const a=j*2.4
    ball(x+Math.sin(a)*1.19,3.22+rnd()*1.8,-66+Math.cos(a),.69,matt,j%2?0x425332:0x797b41,1.01,6)
   }
  }
 }
 for(const y of [4.15,4.42])curve([[-2.76,y,-52.1],[0,y+.88,-52.1],[2.76,y,-52.1]],.049,0x375c54)
 for(let j=-4;j<=4;j++)box(j*.57,5.15-.04*j*j,-52.1,.038,.29,.048,metal,0x375c54)
 box(0,4.91,-52,3.69,.75,.188,metal,0x294238)
 print('すずらん通り','#32574e','#ffe4ad',0,4.91,-51.89,3.59,.68)
 for(let j=0;j<8;j++)box(j*.68-2.4,.007,-61,.37,.01,3.64,matt,0xd1ccbd)
 for(let j=0;j<6;j++)box(-13+5*j,.002,-64.7,2.65,.008,.11,matt,0xd9d0a8)
}


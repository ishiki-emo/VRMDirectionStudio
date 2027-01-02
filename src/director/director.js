import {settings} from '../studio-settings.js'
import {stance} from '../avatar/stance.js'
import * as T from 'three'
const $=s=>document.getElementById(s),V=T.Vector3,Q=T.Quaternion,rad=T.MathUtils.degToRad
// Location, view yaw, torso yaw, head yaw/pitch/roll, vertical coverage in head heights,
// head placement, camera height offset, fov, roll, blur, EV, sun, phase, gesture, expression.
const streetShots=[
 ['朝の通り','果物屋の前から、朝のごあいさつ。',-1.34,1.6,-8,8,[-4,3,3],1.45,.45,.24,.08,62,0,9,.36,23,27,0,5,0],
 ['みかんをひと盛り','赤いひさしと青果店を背景に。',-1.28,1.96,34,-31,[21,3,2],1.36,.45,.24,.04,51,0,14,.4,23,27,0,3,0],
 ['湯気の向こう','お惣菜屋さんの前で。',1.05,-4.37,-33,30,[-25,4,-3],1.34,.58,.26,.05,48,0,17,.39,23,27,0,2,0],
 ['花屋の前で','明るい花を肩越しに。',1.04,-8.16,-26,21,[-15,3,4],1.34,.46,.26,.03,44,0,21,.38,23,27,0,0,0],
 ['晴れた朝','通りを広く見せて。',0,.1,0,0,[1,6,0],1.64,.5,.25,.16,55,0,5,.39,23,27,0,1,1],
 ['また明日','通りを背に手を振る。',-.53,-2,5,-9,[4,2,2],1.37,.48,.26,.06,42,0,24,.39,23,27,0,5,0]
]
const coastShots=[
 ['きみと、日が沈むまで','夕日を左に残して、肩越しに振り返る。',-4,-13.6,0,62,[-48,3,-7],.63,.64,.34,.04,27,-3,52,.3,-15,6,25,0,0],
 ['風をぜんぶ抱きしめて','両腕を開いて、海風の中で目を閉じる。',-6,-13.7,-7,-18,[12,-14,8],1.51,.46,.21,-.35,43,5,26,.3,12,13,26,1,1],
 ['最終列車のあとで','踏切を背に、胸元に手を寄せてうつむく。',.2,7,0,-33,[7,12,5],.88,.36,.31,.15,32,2,28,.2,10,8,12,2,2],
 ['ね、撮ってる？','少し高い位置から、こちらをのぞき込む瞬間。',3,-13.65,14,-14,[14,-16,-12],.52,.45,.41,.34,36,7,62,.4,-21,17,23,3,3],
 ['波音だけ、覚えてる','横顔の先に光の道を置く。',-3,-13.6,-4,-65,[-25,-6,3],.73,.68,.35,-.1,26,0,35,.2,-11,5,24,4,4],
 ['また明日、この坂で','坂の途中で片手を上げて、見送る笑顔。',-.35,14,3,20,[-19,-4,7],1.5,.6,.21,-.15,34,-4,20,.3,-17,10,23,5,5]
]
const studioShots=[
 ['残業前のひと休み','夕陽が差し込むデスクと、窓越しのスカイライン。',-.73,-.72,19,-31,[25,-3,6],.97,.65,.33,.03,42,0,19,.54,-8,8,25,0,0],
 ['窓の向こうの街','高層ビルを見下ろす窓辺で、夕陽を背に。',1.03,-3.32,-5,48,[-38,0,4],.71,.64,.32,-.03,33,-2,27,.48,-10,7,25,4,4],
 ['コーヒーブレイク','デスクの灯りと本棚を背景に。',-2.33,.16,23,-12,[14,-16,-12],.66,.57,.36,.15,36,3,27,.69,-29,15,25,3,3],
 ['ラウンジで待ち合わせ','ソファとペンダントライトのそばで手を振る。',1.48,.37,-21,9,[-9,-3,4],1.53,.35,.205,-.14,48,0,13,.66,-14,11,25,5,5],
 ['今日の仕事はここまで','両手を広げて、窓辺でひと息。',.21,-2.22,0,-9,[8,-9,6],1.58,.53,.22,-.22,44,-3,12,.5,18,9,25,1,1],
 ['スタジオの顔','スタジオのロゴを背に、撮影のごあいさつ。',-.4,2.95,180,-12,[10,1,-3],.86,.33,.32,.02,39,0,8,.18,-12,24,25,2,0]
]
const winterShots=[
 ['冬の朝、おはよう','雪の街とツリーのあいだで、番組の始まりのあいさつ。',.02,-.33,-4,-12,[10,1,-3],.86,.46,.34,.03,36,0,20,.5,-58,14,25,0,0],
 ['ツリーの灯り','ツリーに寄り添って、すこし高い位置からのぞき込む。',1.02,-1.95,-14,-10,[12,-10,-9],.66,.36,.36,.1,34,2,34,.5,-52,15,25,3,3],
 ['窓辺の雪景色','時計塔と白い公園を背に、朝の光のほうを向く横顔。',-1.55,-3.3,12,48,[-30,0,4],.72,.62,.33,.02,33,-1,24,.45,-70,15,25,4,4],
 ['ココアをどうぞ','ラウンジのソファとリースのそばで、手を振って。',3.02,-1.55,-27,12,[-9,-3,4],1.38,.36,.22,-.08,42,0,14,.55,-60,15,25,5,5],
 ['いい朝だね','差し込む朝日の中で、両手を大きく広げる。',-.5,-1.35,2,-8,[8,-9,6],1.56,.5,.22,-.16,44,-2,12,.5,-46,16,25,1,1],
 ['メリークリスマス','グリーンの壁と灯りのガーランドを背に、笑顔で。',-1.22,2.35,180,-12,[10,1,-3],1.12,.5,.42,.0,42,0,12,.45,-104,16,25,2,5]
]
const lobbyShots=[
 ["朝のギャラリー","壁のアートとラウンジを斜めに重ねる。",-1.85,0.35,12,-21,[17,-3,3],0.88,0.6,0.34,0.025,39,0,22,0.48,62,18,25,0,0],
 ["光のラウンジ","窓の光と木の天井を背に。",-1.96,-1.2,-49,26,[-22,0,3],0.78,0.38,0.35,-0.025,37,-2,24,0.46,61,19,25,4,4],
 ["アートの前で","壁のポスターを背景にしたアップ。",-3,-4.55,66,-15,[16,-10,-6],0.61,0.55,0.36,0.11,35,3,36,0.45,78,20,25,3,3],
 ["エントランス","通路の奥行きを活かした全身ショット。",-2.6,-0.6,-7,5,[0,0,4],1.54,0.43,0.22,-0.18,45,0,11,0.47,62,18,25,5,5],
 ["ひと息","ソファと窓の外を横顔の向こうに。",-2.6,-3.8,-85,-30,[32,-6,2],0.82,0.62,0.32,0.04,33,0,23,0.43,72,20,25,4,4],
 ["おかえり","ロビーの反対側を背に笑顔で。",-2.8,-2,172,-10,[8,-4,-3],0.94,0.42,0.33,0.03,39,0,22,0.46,65,18,25,2,0]
]
const gestures=['振り返る','風を受ける','胸に手を寄せる','のぞき込む','背中に手を回す','手を振る','ガニ股で決め']
const faces=[
 ['微笑み',{relaxed:.68}],['目を閉じる',{blink:1,relaxed:.24}],['切ない',{sad:.76}],['ウインク',{blinkLeft:1,relaxed:.42,aa:.13}],['余韻',{sad:.25,blink:.25}],['満面の笑み',{happy:1}],['素顔',{}]
]
export function director(cam,visitor,photo,clock){
 const panel=$('director'),btn=$('muse'),story=$('story'),gesture=$('gesture'),feeling=$('feeling'),weight=$('weight')
 const fields=['spin','scale','lift','azimuth','altitude','sunPower']
 let scenes=coastShots
 let backup=null,available=[],index=0
 const root=visitor.root
 scenes.forEach(([title],i)=>story.add(new Option('0'+(i+1)+'　'+title,i)))
 gestures.forEach((s,i)=>gesture.add(new Option(s,i)))
 const position=o=>o.getWorldPosition(new V())
 function express(){
  const model=visitor.model,em=model.expressionManager
  $('amount').textContent=weight.value+'%'
  em?.resetValues()
  for(const [key,v] of Object.entries(available[feeling.selectedIndex]?.[1]||{}))if(em?.getExpression(key))em.setValue(key,v*weight.value/100)
  model.update(0)
 }
 function pose(){
  const h=visitor.model.humanoid,bone=k=>h.getNormalizedBoneNode(k),i=+gesture.value
  h.resetNormalizedPose()
  const rot=(name,x,y,z)=>{
   const b=bone(name);if(!b)return
   const basis=b.parent.getWorldQuaternion(new Q()).invert().multiply(root.getWorldQuaternion(new Q()))
   b.quaternion.copy(basis).multiply(new Q().setFromEuler(new T.Euler(rad(x),rad(y),rad(z),'YXZ'))).multiply(basis.clone().invert())
  }
  if(i===6){stance(visitor.model,root);express();root.updateMatrixWorld(true);visitor.model.springBoneManager?.reset();return}
  const [y,x,z]=scenes[index][18]===i?scenes[index][6]:coastShots[i][6]
  rot('spine',i===3?9:1,y*.22,z*.25)
  rot('neck',x*.33,y*.24,z*.28);rot('head',x*.67,y*.54,z*.72)
  function point(a,b,d){
   const joint=bone(a),end=bone(b)
   const aim=new V(...d).normalize().applyQuaternion(root.getWorldQuaternion(new Q())).applyQuaternion(joint.parent.getWorldQuaternion(new Q()).invert())
   joint.quaternion.setFromUnitVectors(end.position.clone().normalize(),aim)
  }
  for(const side of ['left','right']){
   const s=side==='left'?1:-1
   let a=[s*.23,-1,-.15],b=[-s*.18,-1,.32]
   if(i===1){a=[s,-.23,-.14];b=[s,.13,.24]}
   if(i===2&&s===1){a=[.18,-1,.44];b=[-.78,.41,.18]}
   if(i===3||i===4||i===0){a=[s*.21,-1,-.5];b=[-s*.73,-.78,-.37]}
   if(i===5&&s===-1){a=[-1,-.49,.27];b=[-.22,1,.25]}
   point(side+'UpperArm',side+'LowerArm',a);point(side+'LowerArm',side+'Hand',b)
   for(const f of ['Index','Middle','Ring','Little'])for(const j of ['Proximal','Intermediate','Distal'])rot(side+f+j,0,-s*(i===5?2:9),0)
  }
  express();root.updateMatrixWorld(true);visitor.model.springBoneManager?.reset()
 }
 function sun(){ $('azimuth').dispatchEvent(new Event('change')) }
 function apply(i){
  const m=visitor.model
  if(!m)return
  visitor.cancel();$('panel').hidden=true
  if(!backup){
   backup={pos:root.position.clone(),values:fields.map(id=>$(id).value),phase:clock.phase,pose:m.humanoid.getNormalizedPose()}
   btn.dataset.shot='1'
  }
  index=i;story.value=i
  const [,note,x,z,yaw,turn,,crop,u,v,dy,fov,roll,blur,ev,az,alt,time,g,f]=scenes[i]
  $('note').textContent=note
  $('modelEV').value=scenes===streetShots?-1.25:scenes===winterShots?[-1.15,-1.15,-1.15,-1.1,-1.15,-1.1][i]:scenes===lobbyShots?-1.14:scenes===studioShots?[-1.58,-1.55,-1.4,-1.21,-1.4,-1.23][i]:[-1.8,-1.7,-1.5,-1.9,-1.7,-1.8][i]
  $('modelEV').oninput()
  root.position.set(x,z<-12?.12:Math.max(0,z-4)*.142,z)
  ;[yaw+turn,100,0,az,alt,scenes===streetShots?119:100].forEach((n,j)=>$(fields[j]).value=n)
  visitor.settings();clock.phase=time;sun()
  gesture.value=g;weight.value=100
  feeling.selectedIndex=Math.max(0,available.findIndex(a=>a[0]===faces[f][0]))
  pose()
  if(!photo.active)photo.toggle()
  frameShot(i)
  photo.compose(fov,roll,blur,ev-.5)
  panel.hidden=false
 }
 function frameShot(i){
  const [,,,,yaw,,,crop,u,v,dy,fov,roll,blur,ev,,,,g]=scenes[i]
  const head=position(visitor.model.humanoid.getRawBoneNode('head')),H=Math.max(.4,head.y-root.position.y)
  const span=H*crop*Math.max(1,(g===1?1.18:.66)/cam.aspect)
  const depth=span/(2*Math.tan(rad(fov/2)))
  cam.rotation.set(Math.asin(T.MathUtils.clamp(-dy*H/depth,-.85,.85)),rad(yaw),rad(roll),'YXZ')
  const offset=new V((cam.aspect<.85?.5:u)-.5,.5-v,-depth/span)
  offset.x*=cam.aspect
  cam.position.copy(head).sub(offset.multiplyScalar(span).applyQuaternion(cam.quaternion))
  return {fov,blur:blur/100,ev:ev-.5}
 }
 function undo(){
  if(!backup)return
  $('modelEV').value=scenes===streetShots||scenes===studioShots||scenes===winterShots?-1.25:0
  root.position.copy(backup.pos);fields.forEach((id,i)=>$(id).value=backup.values[i])
  visitor.settings();sun();clock.phase=backup.phase
  const m=visitor.model
  m.expressionManager?.resetValues();m.humanoid.resetNormalizedPose();m.humanoid.setNormalizedPose(backup.pose);m.update(0);m.springBoneManager?.reset()
  backup=null;delete btn.dataset.shot;panel.hidden=true
  if(photo.active)photo.toggle()
 }
 $('modelEV').oninput=()=>$('modelEvOut').textContent=(+$('modelEV').value).toFixed(1)
 btn.addEventListener('ready',()=>{
  const em=visitor.model.expressionManager
  available=faces.filter(([,map])=>Object.keys(map).every(k=>em?.getExpression(k)))
  for(const e of em?.expressions||[])if(e.binds?.length)available.push([e.expressionName,{[e.expressionName]:1}])
  feeling.replaceChildren(...available.map(([n],i)=>new Option(n,i)))
 })
 btn.addEventListener('release',undo)
 btn.onclick=()=>{if(!backup||!photo.active)apply(index);else{$('panel').hidden=$('lensPanel').hidden=true;panel.hidden=!panel.hidden}}
 $('fold').onclick=()=>panel.hidden=true
 $('undo').onclick=undo
 $('nextStory').onclick=()=>apply((index+1)%scenes.length)
 story.onchange=()=>apply(+story.value)
 gesture.onchange=pose;weight.oninput=feeling.onchange=express
 $('snap').onclick=photo.shot
 for(const id of ['solar','toggle','openLens','exitCam'])$(id).addEventListener('click',()=>panel.hidden=true)
 window.addEventListener('keydown',()=>{if(!photo.active)panel.hidden=true})
 let ready=Promise.resolve()
 const source=$('personal')
 if(source){
  const raw=atob(source.textContent),bytes=new Uint8Array(raw.length)
  for(let k=0;k<raw.length;k++)bytes[k]=raw.charCodeAt(k)
  source.remove()
  ready=visitor.open(new File([bytes],settings.vrmFile)).then(ok=>{if(ok){visitor.costume=settings.vrm;apply(0);$('message').textContent=''}})
 }

 return {ready,apply,frameShot,leave:undo,swap(office,compose,stage,winter,shopping){
  $('modelEV').value=office?-1.25:0
  scenes=shopping?streetShots:stage?.lobby?lobbyShots:stage?studioShots.map((row,i)=>{
   const copy=[...row]
   copy[0]='GLB ・ 構図 '+(i+1);copy[1]='背景の原点を基準に撮影';copy[2]=copy[3]=0
   return copy
  }):winter?winterShots:office?studioShots:coastShots;index=0
  story.replaceChildren(...scenes.map(([title],i)=>new Option('0'+(i+1)+'　'+title,i)))
  if(compose)apply(0)
 }}
}

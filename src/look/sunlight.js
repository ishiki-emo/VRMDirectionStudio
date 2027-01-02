import * as T from 'three'
import {lobbyTime} from '../stage/lobby-time.js'

// Azimuth 0 points out to sea; +90 is camera-right from the promenade.
export function daylight(renderer,scene,sun,key,hemi){
 const skyOnly=new T.Scene()
 for(const original of scene.children.slice(0,2)){
  const copy=new T.Mesh(original.geometry,original.material)
  copy.renderOrder=original.renderOrder;copy.frustumCulled=false;skyOnly.add(copy)
 }
 const pm=new T.PMREMGenerator(renderer)
 let env,dirty=false,stage=null
 function capture(){
  const old=env
  env=stage?.probe?stage.probe(pm):pm.fromScene(skyOnly,0,.1,4200,{position:new T.Vector3(0,4,-27),size:128})
  scene.environment=env.texture;old?.dispose();dirty=false
 }
 const id=n=>document.getElementById(n)
 const fields=['azimuth','altitude','sunPower','penumbra'].map(id)
 const looks={sunset:[-7.6,7.2,100,20],side:[65,16,100,32],front:[151,32,88,45],high:[18,64,110,15]}
 const buttons=[...document.querySelectorAll('[data-sun]')]
 function update(){
  let [a,h,p,blur]=fields.map(i=>+i.value)
  fields.forEach((f,i)=>id(f.id+'Val').textContent=f.value+(i<2?'°':'%'))
  for(const b of buttons)b.classList.toggle('on',looks[b.dataset.sun].every((v,i)=>+fields[i].value===v))
  // Presets offset the shot's light without rewriting its manual controls.
  const time=lobbyTime.value
  if(time===1){a+=21;h=Math.min(83,h+40);p*=.88}
  if(time===2){a+=50;h=Math.max(3,h*.28);p*=.84}
  if(time===3){a+=69;h=32+h*.35;p*=.37}
  a=T.MathUtils.degToRad(a);h=T.MathUtils.degToRad(h)
  const k=T.MathUtils.smoothstep(h,.13,.81),dusk=1-T.MathUtils.smoothstep(h,.01,.125)
  sun.set(Math.sin(a)*Math.cos(h),Math.sin(h),-Math.cos(a)*Math.cos(h))
  key.position.copy(key.target.position).addScaledVector(sun,92)
  key.color.setHex(0xffd197).lerp(new T.Color(0xfff5e6),k).lerp(new T.Color(0xff9b5c),dusk)
  key.intensity=p*.056;key.shadow.radius=.18+blur*.041
  hemi.groundColor.setHex(0xfcb588).lerp(new T.Color(0xd1c7af),k)
  hemi.intensity=.89+.14*k
  scene.fog.color.setHex(0xffc698).lerp(new T.Color(0xb6d7f4),k).lerp(new T.Color(0xffb487),dusk)
  scene.environmentIntensity=.74+.12*k
  hemi.color.setHex(0xb5d7ff)
  stage?.tone({key,hemi,scene,altitude:h})
  if(time===1)hemi.groundColor.setHex(0xeee6dc)
  if(time===2){
   hemi.color.setHex(0xc7ceff);hemi.intensity=.82
   key.color.setHex(0xffb57f)
  }
  if(time===3){
   key.color.setHex(0xffcf9a)
   hemi.color.setHex(0x96b6ff);hemi.groundColor.setHex(0xc09594);hemi.intensity=.63
   scene.fog.color.setHex(0x28355d);scene.environmentIntensity=.42
  }
 }
 function commit(){update();dirty=true}
 for(const f of fields){f.oninput=update;f.onchange=commit}
 for(const b of buttons)b.onclick=()=>{looks[b.dataset.sun].forEach((v,i)=>fields[i].value=v);commit()}
 update();capture()
 let previous=lobbyTime.value
 function refresh(){
  if(previous!==lobbyTime.value){previous=lobbyTime.value;commit()}
  if(dirty)capture()
 }
 refresh.setStage=next=>{if(stage||next){stage=next;commit()}}
 return refresh
}

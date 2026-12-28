import {Vector3,MathUtils} from 'three'
import {check} from './camera-tools.js'

const {degToRad:rad,clamp}=MathUtils
export function adjustCamera(cam,lens,anchor,actor,a){
 const {orbit=0,elevate=0,distance=1,right=0,up=0,pan=0,tilt=0}=a
 const pivot=actor?anchor:cam.position.clone().addScaledVector(cam.getWorldDirection(new Vector3()),lens.focus)
 if(a.center&&!actor)throw Error('VRMが必要です')
 if(a.center){
  const roll=cam.rotation.z
  if(cam.position.distanceTo(anchor)<.25)cam.position.copy(anchor).addScaledVector(cam.getWorldDirection(new Vector3()),-1)
  cam.lookAt(anchor);cam.rotation.z=roll
 }
 const pitch=delta=>clamp(cam.rotation.x+rad(delta),-Math.PI/2+.001,Math.PI/2-.001)
 if(orbit||elevate||distance!==1){
  const offset=cam.position.clone().sub(pivot).applyQuaternion(cam.quaternion.clone().invert())
  cam.rotation.y+=rad(orbit);cam.rotation.x=pitch(-elevate)
  const depth=clamp(offset.length()*distance,.22,1000)
  cam.position.copy(offset.setLength(depth)).applyQuaternion(cam.quaternion).add(pivot)
  if(!actor)lens.focus=depth
 }
 cam.position.add(new Vector3(right,up,0).applyQuaternion(cam.quaternion))
 if(pan)cam.rotation.y-=rad(pan)
 if(tilt)cam.rotation.x=pitch(tilt)
 if(a.roll!==undefined)cam.rotation.z=rad(a.roll)
 cam.fov=a.fov??cam.fov
 lens.blur=a.blur??lens.blur
 lens.ev=a.ev??lens.ev
}

export function aiCamera(button,canvas,message,execute){
 let socket,preview
 button.hidden=!(location.hostname==='127.0.0.1'&&/^\/[a-f0-9]{36}\/$/.test(location.pathname))
 function label(on){
  button.textContent='AIカメラ '+(on?'ON':'OFF')
  button.classList.toggle('primary',on)
  button.setAttribute('aria-pressed',String(on))
 }
 function close(){
  const ws=socket
  socket=null;preview=null;label(false)
  ws?.close()
 }
 button.onclick=()=>{
  if(socket){close();message('AIカメラを切断しました');return}
  const ws=socket=new WebSocket('ws://'+location.host+location.pathname+'camera')
  button.textContent='接続中…'
  ws.onclose=()=>{
   if(socket===ws){close();message('AIカメラに接続できません。別タブの接続と起動コマンドを確認してください')}
  }
  ws.onmessage=async e=>{
   if(socket!==ws)return
   const {ready,id,name,args}=JSON.parse(e.data)
   if(ready){
    label(true);message('AIカメラ ON　構図・キー・映像とスコープの取得・カラー補正・アバター素材の調整・字幕と FX の編集・素材名の確認・SE と映像素材の配置・番組テロップとデザインの編集・ショート作成・YouTube 下書きと投稿済み動画の修正ができます。動画送信は投稿画面のみです')
    return
   }
   const reply=data=>{if(socket===ws&&ws.readyState===1)ws.send(JSON.stringify({id,...data}))}
   try{
    check(name,args)
    const result=await execute(name,args)
    if(!['studio_preview','studio_design_preview','studio_scopes'].includes(name))return reply({result})
    if(document.hidden)throw Error('プレビューにはスタジオのタブを前面にしてください')
    // Read the next completed render, including the pose and mouth after seeking.
    preview=async()=>{
     try{
      const capture=execute(name,args)
      if(name==='studio_scopes'){
       reply({result:capture()})
       message('AI カラリストに映像と4種類のスコープを渡しました')
       return
      }
      const image=document.createElement('canvas')
      const scale=Math.min(1,960/Math.max(canvas.width,canvas.height))
      image.width=Math.max(1,Math.round(canvas.width*scale))
      image.height=Math.max(1,Math.round(canvas.height*scale))
      image.getContext('2d').drawImage(canvas,0,0,image.width,image.height)
      await capture?.(image.getContext('2d'))
      reply({result:image.toDataURL('image/jpeg',.88).split(',')[1]})
      message('AIカメラに撮影画面を1枚渡しました')
     }catch(e){reply({error:e.message})}
    }
   }catch(e){reply({error:e.message})}
  }
 }
 window.addEventListener('pagehide',close)
 return {close,afterRender(){if(preview){const send=preview;preview=null;send()}}}
}

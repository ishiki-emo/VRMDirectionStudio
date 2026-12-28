import {Euler,Quaternion,Vector3} from 'three'

const legs=['UpperLeg','LowerLeg','Foot','Toes'].flatMap(n=>['left'+n,'right'+n])
/** 通常のテイクに入らない骨。VMC の収録だけに追加で保存する */
export const vmcUpper=['upperChest','leftShoulder','rightShoulder']
export const vmcLegs=legs
export const extraBones=new Set([...vmcUpper,...legs])

// Unity names the three thumb joints one step further out than VRM 1.0 does.
const thumb={ThumbProximal:'ThumbMetacarpal',ThumbIntermediate:'ThumbProximal'}
export function boneName(name){
 const s=name[0].toLowerCase()+name.slice(1)
 return s.replace(/Thumb(Proximal|Intermediate)$/,m=>thumb[m])
}
/** Unity（左手系）のローカル回転 → three-vrm の正規化ボーン。VRM 0.x は後ろ向きの座標系 */
export function toVrm([x,y,z,w],vrm0,out=new Quaternion()){
 return (vrm0?out.set(-x,-y,z,w):out.set(x,-y,-z,w)).normalize()
}
const toMetres=([x,y,z],vrm0,out)=>vrm0?out.set(x,y,-z):out.set(-x,y,z)

const presets={a:'aa',i:'ih',u:'ou',e:'ee',o:'oh',joy:'happy',angry:'angry',sorrow:'sad',fun:'relaxed',blink_l:'blinkLeft',blink_r:'blinkRight'}
/** 送信元の表情名をモデルの表情名に合わせる。VRM 0.x / 1.0 の名前と独自の表情に対応 */
export function blendNames(names){
 const known=new Map(names.map(n=>[n.toLowerCase(),n]))
 return name=>{
  const key=name.toLowerCase()
  return known.get(key)??known.get((presets[key]??'').toLowerCase())
 }
}

export class VmcClient{
 constructor({url,onStatus,onFrame}){
  this.fps=0;this.count=0;this.start=0
  const ws=this.ws=new WebSocket(url)
  ws.onmessage=e=>{
   if(this.ws!==ws)return
   const data=JSON.parse(e.data)
   if(data.type!=='frame'){this.failed=data.type==='error';onStatus(data);return}
   const now=performance.now()
   this.count++
   if(now-this.start>=1000){this.fps=this.start?this.count*1000/(now-this.start):0;this.count=0;this.start=now}
   onFrame(data,now)
  }
  ws.onclose=()=>{if(this.ws===ws&&!this.failed)onStatus({type:'error',message:'受信が終了しました。ランチャーが起動しているか確認してください'})}
 }
 stop(){const ws=this.ws;this.ws=null;ws?.close()}
}

/** 受信した姿勢をモデルの正規化ボーンに反映する */
export function vmcPose(model){
 const vrm0=model.meta?.metaVersion==='0'
 const bones=new Map(),expression=blendNames(model.expressionManager?.expressions.filter(e=>e.binds?.length).map(e=>e.expressionName)??[])
 const q=new Quaternion(),turn=new Quaternion(),angles=new Euler(),pos=new Vector3(),target=new Vector3(),up=new Vector3(0,1,0)
 const hips=model.humanoid.getNormalizedBoneNode('hips'),rest=hips?.position.clone()
 let origin=null,values=new Map(),fresh=true
 const offset=new Vector3()
 return {
  offset,
  receive(frame){
   for(const [name,v] of Object.entries(frame.bones)){
    const key=boneName(name),node=model.humanoid.getNormalizedBoneNode(key)
    if(!node&&!/Eye$/.test(key))continue
    const b=bones.get(key)??{node,rot:new Quaternion(),pos:new Vector3()}
    toVrm(v.slice(3),vrm0,b.rot);toMetres(v,vrm0,b.pos)
    bones.set(key,b)
   }
   origin??=bones.get('hips')?.pos.clone()
   values=new Map()
   for(const [name,v] of Object.entries(frame.blend)){
    const n=expression(name)
    if(n)values.set(n,Math.max(values.get(n)??0,v))
   }
  },
  /** 今の体の向きと立ち位置を正面とする */
  center(){
   const b=bones.get('hips')
   if(!b)return null
   angles.setFromQuaternion(b.rot,'YXZ');origin=b.pos.clone()
   return angles.y
  },
  apply(dt,{smooth=0,legs:useLegs=false,yaw=0}={}){
   const k=fresh||smooth<=0?1:1-Math.exp(-dt/(.06*smooth))
   fresh=false
   turn.setFromAxisAngle(up,-yaw)
   for(const [key,b] of bones){
    if(!b.node||/Eye$/.test(key)||!useLegs&&legs.includes(key))continue
    q.copy(b.rot)
    if(key==='hips')q.premultiply(turn)
    b.node.quaternion.slerp(q,k)
   }
   const h=bones.get('hips')
   if(h&&rest){
    target.set(0,0,0)
    if(useLegs)target.copy(pos.copy(h.pos).sub(origin)).applyQuaternion(turn).clampLength(0,3)
    offset.lerp(target,k);hips.position.copy(rest).add(offset)
   }
   const em=model.expressionManager
   em?.resetValues()
   for(const [n,v] of values)em.setValue(n,v)
   const eyes=['leftEye','rightEye'].map(n=>bones.get(n)).filter(Boolean),look=model.lookAt
   if(look&&eyes.length){
    let x=0,y=0
    for(const e of eyes){angles.setFromQuaternion(e.rot,'YXZ');x+=angles.y;y+=angles.x}
    // The bone applier scales a gaze of up to 90° down to a few degrees of eye rotation.
    const map=look.applier?.type==='bone'?look.applier.rangeMapHorizontalOuter:null
    const gain=180/Math.PI/eyes.length*(map?.outputScale>0?map.inputMaxValue/map.outputScale:1)
    const limit=map?.inputMaxValue??45,fix=v=>Math.max(-limit,Math.min(limit,v*gain))
    look.yaw=fix(x);look.pitch=fix(vrm0?-y:y)
   }
  }
 }
}

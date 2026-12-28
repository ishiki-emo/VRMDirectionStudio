// VMC Protocol（OSC / UDP）→ WebSocket ブリッジ
// VSeeFace、VMagicMirror、Webcam Motion Capture、スマホの顔トラッキングなどが送る姿勢と表情を受け取り、
// 収録ページ専用の WebSocket に流す。受信だけを行い、送信元へは何も返さない。
import dgram from 'node:dgram'

const finite=v=>typeof v==='number'&&Number.isFinite(v)
/** OSC のメッセージまたはバンドルを [address, ...値] の配列にする。壊れたパケットは空になる */
export function parseOsc(buf){
 const out=[]
 function text(at,end){
  const stop=buf.indexOf(0,at)
  if(stop<0||stop>=end)throw Error('OSC')
  return [buf.toString('utf8',at,stop),at+((stop-at>>2)+1)*4]
 }
 function read(at,end,depth){
  if(depth>4||at>=end)return
  if(buf.toString('latin1',at,Math.min(end,at+8))==='#bundle\0'){
   at+=16
   while(at+4<=end){
    const size=buf.readInt32BE(at);at+=4
    if(size<=0||size%4||at+size>end)throw Error('OSC')
    read(at,at+size,depth+1);at+=size
   }
   return
  }
  let address,types
  ;[address,at]=text(at,end)
  if(address[0]!=='/')throw Error('OSC')
  if(at>=end)return
  ;[types,at]=text(at,end)
  const values=[address]
  for(const k of types.slice(1)){
   if(k==='f'){values.push(buf.readFloatBE(at));at+=4}
   else if(k==='i'){values.push(buf.readInt32BE(at));at+=4}
   else if(k==='d'){values.push(buf.readDoubleBE(at));at+=8}
   else if(k==='h'||k==='t'){values.push(Number(buf.readBigInt64BE(at)));at+=8}
   else if(k==='s'||k==='S'){let s;[s,at]=text(at,end);values.push(s)}
   else if(k==='b'){const n=buf.readInt32BE(at);if(n<0)throw Error('OSC');at+=4+(n+3>>2)*4;values.push(null)}
   else if(k==='T'||k==='F')values.push(k==='T')
   else if(k==='N'||k==='I')values.push(null)
   else throw Error('OSC')
   if(at>end)throw Error('OSC')
  }
  out.push(values)
 }
 try{read(0,buf.length,0)}catch{return []}
 return out
}

/** 分割して届くパケットをためて、まとまった1フレームとして取り出す */
export function vmcState(){
 const bones=new Map(),blend=new Map(),staged=new Map()
 let changed=false,applied=-Infinity
 const commit=()=>{for(const [k,v] of staged)blend.set(k,v);staged.clear()}
 return {
  accept(messages,now){
   for(const [address,name,...v] of messages){
    if(address==='/VMC/Ext/Blend/Apply'){commit();applied=now;changed=true;continue}
    if(typeof name!=='string'||!name||name.length>64)continue
    if(address==='/VMC/Ext/Bone/Pos'&&v.length>=7&&v.slice(0,7).every(finite)){
     if(Math.abs(Math.hypot(...v.slice(3,7))-1)>.05||v.slice(0,3).some(n=>Math.abs(n)>100))continue
     if(bones.has(name)||bones.size<80){bones.set(name,v.slice(0,7));changed=true}
    }else if(address==='/VMC/Ext/Blend/Val'&&finite(v[0])){
     if(staged.has(name)||blend.has(name)||staged.size+blend.size<400)staged.set(name,Math.min(1,Math.max(0,v[0])))
     changed=true
    }
   }
  },
  take(now){
   // Blend/Apply を送らない送信元でも表情が止まらないようにする
   if(now-applied>500)commit()
   if(!changed)return null
   changed=false
   return {bones:Object.fromEntries(bones),blend:Object.fromEntries(blend)}
  }
 }
}

const round=v=>Math.round(v*1e5)/1e5
/** 1つの WebSocket に対して UDP を開く。切断されたらポートも閉じる */
export function startVmcBridge(ws,{port,lan}){
 const send=data=>{if(ws.readyState===1)ws.send(JSON.stringify(data))}
 if(!Number.isInteger(port)||port<1024||port>65535){
  send({type:'error',message:'ポート番号は 1024〜65535 で指定してください'});ws.close();return
 }
 const socket=dgram.createSocket('udp4'),state=vmcState()
 let timer,closed=false
 function close(){
  if(closed)return
  closed=true;clearInterval(timer)
  try{socket.close()}catch{}
 }
 socket.on('error',e=>{
  send({type:'error',message:e.code==='EADDRINUSE'?'ポート '+port+' は別のアプリが使用中です。そのアプリの受信を止めるか、番号を変えてください':'受信を開始できません（'+(e.code??e.message)+'）'})
  close();ws.close()
 })
 socket.on('message',data=>state.accept(parseOsc(data),performance.now()))
 socket.on('listening',()=>{
  send({type:'status',port,lan})
  timer=setInterval(()=>{
   // 描画が追いつかないときは古いフレームをためない
   if(ws.bufferedAmount>262144)return
   const f=state.take(performance.now())
   if(!f)return
   for(const v of Object.values(f.bones))v.forEach((n,i)=>v[i]=round(n))
   send({type:'frame',...f})
  },8)
 })
 ws.on('close',close);ws.on('error',()=>ws.terminate())
 socket.bind(port,lan?'0.0.0.0':'127.0.0.1')
}

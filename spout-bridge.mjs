// 収録ページの映像を WebSocket で受け取り、Spout2 で送る。
// 1コマが数 MB あるので、汎用ライブラリを通さず、結合とマスク解除を1回で済ませる。
import {createHash} from 'node:crypto'
import {spoutSender} from './spout.mjs'

const LIMIT=3840*3840*3/2+8

/** WebSocket の受信だけを行う小さな読み取り器。message(種類, データ) のデータは次の呼び出しまで有効 */
export function frameReader(message){
 let pool=Buffer.alloc(0),filled=0,first=0
 const head=Buffer.alloc(14)
 let have=0,need=2,left=0,opcode=0,fin=false,start=0,control=null
 const begin=()=>{have=0;need=2}
 function header(){
  if(have===2){
   if(head[0]&0x70||!(head[1]&0x80))throw Error('形式')
   const n=head[1]&127
   need=2+(n===126?2:n===127?8:0)+4
   if(need>2&&have<need)return false
  }
  if(have<need)return false
  const n=head[1]&127
  left=n===126?head.readUInt16BE(2):n===127?Number(head.readBigUInt64BE(2)):n
  opcode=head[0]&15;fin=!!(head[0]&0x80)
  if(opcode>=8){if(!fin||left>125)throw Error('形式');control=Buffer.alloc(left);start=0;return true}
  if(opcode){if(first)throw Error('形式');first=opcode;filled=0}else if(!first)throw Error('形式')
  start=filled
  if(filled+left>LIMIT)throw Error('大きさ')
  if(pool.length<filled+left){
   // 32bit 単位で処理できるように、位置のそろった領域を使う
   const next=Buffer.from(new ArrayBuffer(Math.ceil((filled+left)/8)*8));pool.copy(next,0,0,filled);pool=next
  }
  return true
 }
 function unmask(b,from,to){
  const key=head.subarray(need-4,need)
  let i=from
  if(b===pool&&from%4===0){
   const words=new Uint32Array(b.buffer,b.byteOffset,b.length>>2),k=key.readUInt32LE(0),end=to>>2
   if(k)for(let j=from>>2;j<end;j++)words[j]^=k
   i=Math.max(from,end*4)
  }
  for(;i<to;i++)b[i]^=key[(i-from)&3]
 }
 let body=false
 return chunk=>{
  let at=0
  for(;;){
   if(!body){
    if(at>=chunk.length)return
    const n=Math.min(need-have,chunk.length-at)
    chunk.copy(head,have,at,at+n);have+=n;at+=n
    if(!header())continue
    body=true
   }
   const target=control??pool,done=control?start:filled
   const n=Math.min(left,chunk.length-at)
   chunk.copy(target,done,at,at+n);at+=n;left-=n
   if(control)start+=n;else filled+=n
   if(left)return
   body=false
   if(control){const c=control;control=null;unmask(c,0,c.length);begin();message(opcode,c);continue}
   unmask(pool,start,filled);begin()
   if(fin){const kind=first;first=0;message(kind,pool.subarray(0,filled))}
  }
 }
}

export function acceptSpout(req,socket,head,open=spoutSender){
 const key=req.headers['sec-websocket-key']
 if(req.headers['sec-websocket-version']!=='13'||!key)return socket.destroy()
 socket.setNoDelay(true);socket.setTimeout(0)
 socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+
  createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')+'\r\n\r\n')
 const write=(opcode,data)=>{
  const h=data.length<126?Buffer.from([0x80|opcode,data.length]):Buffer.from([0x80|opcode,126,data.length>>8,data.length&255])
  if(!socket.destroyed)socket.write(Buffer.concat([h,data]))
 }
 const send=o=>write(1,Buffer.from(JSON.stringify(o)))
 let sender
 const quit=()=>process.exit()
 function stop(){
  if(!sender)return
  sender.close();sender=null
  process.off('exit',stop);process.off('SIGINT',quit);process.off('SIGHUP',quit)
 }
 function fail(e){send({type:'error',message:e.message});stop();socket.end()}
 // HTTP サーバーのソケットは相手が閉じただけでは close にならない
 socket.on('end',()=>{stop();socket.end()})
 socket.on('close',stop);socket.on('error',()=>socket.destroy())
 try{
  sender=open('VRMDirectionStudio')
  // 途中で終了しても、送信元の一覧に名前を残さない
  process.on('exit',stop);process.on('SIGINT',quit);process.on('SIGHUP',quit)
 }catch(e){return fail(e)}
 send({type:'ready',name:sender.name})
 const read=frameReader((opcode,data)=>{
  if(opcode===8){write(8,data);stop();socket.end();return}
  if(opcode===9)return write(10,data)
  if(opcode!==2||!sender)return
  if(data.length<8)throw Error('映像の形式が不正です')
  sender.send(data.subarray(8),data.readUInt32LE(0),data.readUInt32LE(4))
  send({type:'done'})
 })
 const take=d=>{try{read(d)}catch(e){fail(e);socket.destroySoon()}}
 socket.on('data',take)
 if(head.length)take(head)
}

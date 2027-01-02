import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createHash,randomBytes} from 'node:crypto'
import {WebSocketServer} from 'ws'
import {check} from '../src/camera/camera-tools.js'

const prefix='morning-'+createHash('sha256').update(import.meta.url).digest('hex').slice(0,16)+'-'
const directory=os.tmpdir()
const ticket=path.join(directory,prefix+process.pid+'.json')

export async function command(name,args){
 check(name,args)
 const sessions=[]
 for(const file of fs.readdirSync(directory)){
  if(!file.startsWith(prefix)||!/^\d+\.json$/.test(file.slice(prefix.length)))continue
  try{
   process.kill(Number(file.slice(prefix.length,-5)),0)
   const {port,token}=JSON.parse(fs.readFileSync(path.join(directory,file),'utf8'))
   if(Number.isInteger(port)&&/^[a-f0-9]{64}$/.test(token))sessions.push({port,token})
  }catch{}
 }
 if(!sessions.length)throw Error('Start-MorningStudio.cmd → Timeline → AIカメラ をオンにしてください')
 if(sessions.length!==1)throw Error('AIカメラをオンにするスタジオは1つにしてください')
 const {port,token}=sessions[0]
 const res=await fetch('http://127.0.0.1:'+port+'/camera',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(name.startsWith('studio_publish_')?182000:12000),
  headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({name,args})
 })
 if(!res.ok)throw Error('AIカメラとの接続を確認してください')
 const reply=await res.json()
 if(reply.error)throw Error(reply.error)
 return reply.result
}

export function bridge(){
 const wss=new WebSocketServer({noServer:true,maxPayload:2000000})
 let client,token,pending,serial=0
 const clear=()=>{if(client)fs.rmSync(ticket,{force:true})}
 process.once('exit',clear)
 function connect(req,socket,head){
  if(client)return socket.destroy()
  wss.handleUpgrade(req,socket,head,ws=>{
   token=randomBytes(32).toString('hex')
   try{
    fs.writeFileSync(ticket,JSON.stringify({port:req.socket.localPort,token}),{mode:0o600})
   }catch{return ws.close()}
   client=ws
   ws.on('error',()=>ws.terminate())
   ws.on('close',()=>{
    clear();client=null;token=null
    pending?.finish({error:'AIカメラが切断されました'})
   })
   ws.on('message',data=>{
    try{
     const reply=JSON.parse(data)
     if(pending&&reply.id===pending.id)pending.finish(reply)
    }catch{ws.terminate()}
   })
   ws.send(JSON.stringify({ready:true}))
  })
 }
 async function handle(req,res){
  if(!client||req.headers.origin||req.headers.authorization!=='Bearer '+token||
   req.method!=='POST'||!(Number(req.headers['content-length'])<=65536))return res.writeHead(403).end()
  const ws=client
  try{
   req.setEncoding('utf8')
   let body=''
   for await(const chunk of req)body+=chunk
   const {name,args}=JSON.parse(body)
   check(name,args)
   if(client!==ws||pending)throw Error('AIカメラが使用中です')
   const id=++serial
   const timer=setTimeout(()=>finish({error:'応答待ちが終了しました。スタジオを前面にしてください'}),name.startsWith('studio_publish_')?180000:10000)
   function finish(reply){
    clearTimeout(timer);pending=null
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(reply))
   }
   pending={id,finish}
   ws.send(JSON.stringify({id,name,args}))
  }catch(e){res.end(JSON.stringify({error:e.message}))}
 }
 return {connect,handle}
}

import {createInterface} from 'node:readline'
import {tools as all} from './src/camera/camera-tools.js'
import {config} from './server/studio-config.mjs'
import {broadcastTools} from './src/text/broadcast-tools.js'
import {command} from './server/camera-bridge.mjs'
const full=config.youtube?all:all.filter(t=>!t.name.startsWith('studio_publish_'))
const tools=process.argv.includes('--design-only')?broadcastTools:full

async function invoke(name,args={}){
 if(!tools.some(t=>t.name===name))throw Error('この接続では使用できない操作です')
 const result=await command(name,args)
 if(name==='studio_scopes'){
  const {jpeg,scopes,...report}=result
  return {content:[{type:'text',text:JSON.stringify(report)},...[jpeg,scopes].map(data=>({type:'image',mimeType:'image/jpeg',data}))]}
 }
 if(name==='studio_fonts'&&result.jpeg){
  const {jpeg,...catalog}=result
  return {content:[{type:'text',text:JSON.stringify(catalog)},{type:'image',mimeType:'image/jpeg',data:jpeg}]}
 }
 return name==='studio_preview'||name==='studio_design_preview'
  ?{content:[{type:'image',mimeType:'image/jpeg',data:result}]}
  :{content:[{type:'text',text:JSON.stringify(result)}]}
}
// Newline-delimited JSON-RPC over stdio. No browser connection until a tool is used.
async function dispatch(line){
 let id=null
 try{
  const req=JSON.parse(line)
  if(req.id===undefined)return
  id=req.id
  let result
  switch(req.method){
   case 'initialize':{
    const version=req.params?.protocolVersion
    result={protocolVersion:['2024-11-05','2025-03-26','2025-06-18','2025-11-25'].includes(version)?version:'2025-11-25',
     capabilities:{tools:{}},serverInfo:{name:'morning-studio',version:'1.0.0'}}
    break
   }
   case 'ping':result={};break
   case 'tools/list':result={tools};break
   case 'tools/call':
    try{result=await invoke(req.params.name,req.params.arguments)}
    catch(e){result={isError:true,content:[{type:'text',text:e.message}]}}
    break
   default:return {id,error:{code:-32601,message:'Method not found'}}
  }
  return {id,result}
 }catch{return {id,error:{code:-32700,message:'Parse error'}}}
}
for await(const line of createInterface({input:process.stdin})){
 const reply=await dispatch(line)
 if(reply)console.log(JSON.stringify({jsonrpc:'2.0',...reply}))
}

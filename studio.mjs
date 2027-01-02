// Production launcher. Only this single studio page and its local inference files are served.
import http from 'node:http'
import {bridge} from './server/camera-bridge.mjs'
import fs from 'node:fs'
import {randomBytes} from 'node:crypto'
import {spawn} from 'node:child_process'
import {build} from 'esbuild'
import {WebSocketServer} from 'ws'
import {fileURLToPath} from 'node:url'

import {serveInserts} from './server/studio-inserts.mjs'
import {studioLibrary} from './server/studio-library.mjs'
import {withStudioConfig} from './server/studio-config.mjs'
import {withStudioLogo} from './server/studio-logo.mjs'
import {withStudioSounds} from './server/studio-sounds.mjs'
import {director} from './server/director-cli.mjs'
import {serveModels} from './server/director-models.mjs'
import {subtitles} from './server/srt-service.mjs'
import {youtube} from './server/youtube.mjs'
const cwd=process.cwd()
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
let library
try{library=studioLibrary(cwd)}catch(e){console.error(e.message);process.exit(1)}
if(!library)process.exit(0)
const page=(!library.job||library.job.embedded)&&fs.existsSync('Emo-MorningStudio.html')?'Emo-MorningStudio.html':'MorningStudio.html'
const base='/'+randomBytes(18).toString('hex')+'/'
const files=new Map([['',page],...library.files])
for(const name of ['face_landmarker.task','pose_landmarker_lite.task'])files.set(name,'motion/models/'+name)
const wasm='node_modules/@mediapipe/tasks-vision/wasm/'
for(const name of fs.readdirSync(wasm))if(/\.(js|wasm)$/.test(name))files.set('wasm/'+name,wasm+name)
for(const file of files.values())fs.accessSync(file)
if(page==='MorningStudio.html')files.set('',Buffer.from(withStudioConfig(withStudioSounds(withStudioLogo(fs.readFileSync(page,'utf8'))))))
const modules=await build({absWorkingDir:process.cwd(),entryPoints:{worker:'motion/tracking/visionWorker.ts',vision:'motion/tracking/vision.ts'},outdir:'virtual',bundle:true,minify:true,write:false,format:'esm'})
for(const out of modules.outputFiles)files.set(out.path.split(/[\\/]/).pop(),out.contents)
let origin
const camera=bridge()
const publisher=youtube()
const allowed=req=>'http://'+req.headers.host===origin&&req.url.startsWith(base)
const server=http.createServer((req,res)=>{
 
 if('http://'+req.headers.host===origin&&req.url==='/camera')return camera.handle(req,res)
 const name=req.url.slice(base.length).split('?')[0]
 if(allowed(req)&&name==='model-list')return serveModels(req,res,origin)
 if(allowed(req)&&name==='director/review')return director(req,res,origin,true)
 if(allowed(req)&&name==='director/color')return director(req,res,origin,true,true)
 if(allowed(req)&&name==='director/short')return director(req,res,origin,false,false,true)
 if(allowed(req)&&name==='director')return director(req,res,origin)
 if(allowed(req)&&name.startsWith('srt/'))return subtitles(req,res,name,origin)
 if(allowed(req)&&(name==='youtube'||name.startsWith('youtube/')))return publisher.handle(req,res,name,origin)
 if(allowed(req)&&(name==='library'||name.startsWith('library/')))return library.handle(req,res,name,origin)
 if(allowed(req)&&(name==='inserts'||name.startsWith('inserts/')))return serveInserts(req,res,name)
 const file=files.get(name)
 if(!allowed(req)||!file||req.method!=='GET'){res.writeHead(404).end();return}
 const type=!name?'text/html; charset=utf-8':name.endsWith('.js')?'text/javascript':name.endsWith('.wasm')?'application/wasm':'application/octet-stream'
 res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'DENY'})
 if(typeof file==='string')fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res)
 else res.end(file)
})
let active,closing
let vmcServer
async function vmc(req,socket,head){
 const {startVmcBridge}=await import('./motion/vmcBridge.mjs')
 if(socket.destroyed)return
 const query=new URL(req.url,origin).searchParams
 vmcServer??=new WebSocketServer({noServer:true,maxPayload:512})
 vmcServer.handleUpgrade(req,socket,head,ws=>startVmcBridge(ws,{port:+query.get('port'),lan:query.get('lan')==='1'}))
}
async function spout(req,socket,head){
 const {acceptSpout}=await import('./server/spout-bridge.mjs')
 if(!socket.destroyed)acceptSpout(req,socket,head)
}
server.on('upgrade',async(req,socket,head)=>{
 if(allowed(req)&&req.headers.origin===origin&&req.url===base+'camera')return camera.connect(req,socket,head)
 if(!allowed(req)||req.headers.origin!==origin)return socket.destroy()
 const route={vmc,spout}[req.url.slice(base.length).split('?')[0]]
 if(route)return route(req,socket,head).catch(e=>{console.error(e.message);socket.destroy()})
 if(req.url!==base+'leap')return socket.destroy()
 try{
  const {startLeapBridge}=await import('./motion/leapBridge.mjs')
  await closing
  if(socket.destroyed)return
  if(!active){
   const wss=new WebSocketServer({noServer:true,maxPayload:512})
   const bridge=startLeapBridge({wss})
   if(!wss.listenerCount('connection'))return socket.destroy()
   active=wss
   wss.on('connection',ws=>ws.on('close',()=>{
    if(wss.clients.size===0&&active===wss){active=null;closing=bridge.close()}
   }))
  }
  active.handleUpgrade(req,socket,head,ws=>{ws.on('error',()=>ws.terminate());active.emit('connection',ws,req)})
 }catch(e){console.error(e.message);socket.destroy()}
})
server.listen(0,'127.0.0.1',()=>{
 origin='http://127.0.0.1:'+server.address().port
 const url=origin+base+(library.job?'?prepare=1':'')
 console.log(page,url)
 if(!library.noOpen&&process.platform==='win32'){
  spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true})
 }
})

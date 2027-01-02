// Read-only access to the daily sticker folders: <root>/YYYYMMDD/out/inserts.json + PNG.
import fs from 'node:fs'
import path from 'node:path'
import {config} from './studio-config.mjs'
const root=()=>process.env.EMORNING_INSERTS||path.join(process.env.LOCALAPPDATA??'',config.insertsFolder||'MorningInserts')
const validDate=d=>/^\d{8}$/.test(d)
const validFile=f=>typeof f==='string'&&/^[\w-]{1,80}\.png$/i.test(f)
const text=(v,n)=>typeof v==='string'?v.slice(0,n):''
export function manifest(date){
 if(!validDate(date))throw Error('日付フォルダは YYYYMMDD で指定してください')
 const file=path.join(root(),date,'out','inserts.json')
 if(!fs.existsSync(file))throw Error(date+' の挿し込み素材が見つかりません')
 if(fs.statSync(file).size>1e6)throw Error('inserts.json が大きすぎます')
 const list=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')).inserts
 if(!Array.isArray(list)||list.length>40)throw Error('inserts.json の形式を確認してください')
 return list.filter(i=>validFile(i?.file)&&fs.existsSync(path.join(root(),date,'out',i.file))).map(i=>({file:i.file,anchor:text(i.anchor,120),
  seconds:Number.isFinite(i.seconds)?Math.min(10,Math.max(.8,i.seconds)):2.2,position:text(i.position,12),kind:text(i.kind,40),subject:text(i.subject,120)}))
}
export function insertDates(){
 try{return fs.readdirSync(root()).filter(d=>validDate(d)&&fs.existsSync(path.join(root(),d,'out','inserts.json'))).sort().reverse()}
 catch{return []}
}
export function serveInserts(req,res,name){
 const json=(status,v)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(v))
 if(req.method!=='GET')return res.writeHead(405).end()
 const [,date,file,extra]=name.split('/')
 try{
  if(!date)return json(200,{dates:insertDates()})
  const items=manifest(date)
  if(file===undefined)return json(200,{date,inserts:items})
  if(extra!==undefined||!items.some(i=>i.file===file))throw Error('素材が見つかりません')
  const full=path.join(root(),date,'out',file)
  if(fs.statSync(full).size>32*1024*1024)throw Error('素材が大きすぎます')
  res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store'})
  fs.createReadStream(full).on('error',()=>res.destroy()).pipe(res)
 }catch(e){json(404,{error:e.message})}
}

import {spawn} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {config} from './studio-config.mjs'

const python=path.resolve('private/srt-env/Scripts/python.exe')
const script=config.scriptFile
let active=false
export async function subtitles(req,res,name,origin){
 const send=data=>{
  if(!res.destroyed&&!res.writableEnded)res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(data))
 }
 if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-studio']!=='srt')return res.writeHead(403).end()
 if(name==='srt/script'){
  try{
   if(!script||(await fs.promises.stat(script)).size>131072)throw Error()
   send({script:await fs.promises.readFile(script,'utf8')})
  }catch{send({error:'台本ファイルを読み込めません。ファイル選択または貼り付けも使えます。'})}
  return
 }
 if(name!=='srt/generate'||!(Number(req.headers['content-length'])<=3600*32000+131076))return res.writeHead(400).end()
 if(active)return send({error:'別の字幕を生成中です'})
 if(!fs.existsSync(python)||!fs.existsSync('private/srt-model/tokens.txt'))return send({error:'字幕生成の初期設定が必要です。tools/setup-srt.ps1 を実行してください。'})
 active=true
 const worker=spawn(python,['-I','-X','utf8','server/srt-align.py'],{windowsHide:true,stdio:['pipe','pipe','ignore']})
 const timer=setTimeout(()=>worker.kill(),900000)
 let output=''
 worker.stdout.setEncoding('utf8')
 worker.stdout.on('data',data=>{output+=data;if(output.length>2000000)worker.kill()})
 worker.stdin.on('error',()=>{})
 worker.on('error',()=>send({error:'字幕生成用の Python を起動できません'}))
 res.on('close',()=>{if(!res.writableEnded)worker.kill()})
 req.on('error',()=>worker.kill())
 worker.on('close',code=>{
  clearTimeout(timer);active=false
  try{
   if(code!==0)throw Error()
   send(JSON.parse(output))
  }catch{send({error:'字幕生成に失敗しました。音声とモデルのセットアップを確認してください。'})}
 })
 req.pipe(worker.stdin)
}

import {readFile,readdir,stat} from 'node:fs/promises'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {validModel} from '../src/director/director-models.js'

async function json(path){
 try{
  if((await stat(path)).size>8*1024*1024)return
  return JSON.parse(await readFile(path,'utf8'))
 }catch{return}
}
function entries(rows){
 const seen=new Set()
 return rows.filter(({id})=>validModel(id)&&!seen.has(id)&&seen.add(id)).slice(0,100)
  .map(({id,name,vision})=>({id,name:typeof name==='string'&&name.length<=80&&name.trim()?name:id,
   vision:typeof vision==='boolean'?vision:undefined}))
}
async function codexModels(dir){
 const cached=await json(join(dir,'models_cache.json'))
 if(!Array.isArray(cached?.models))return []
 return entries(cached.models.filter(m=>m?.visibility==='list').map(m=>({
  id:m.slug,name:m.display_name,vision:Array.isArray(m.input_modalities)?m.input_modalities.includes('image'):undefined
 })))
}
async function claudeModels(dir){
 const folder=join(dir,'cache','model-catalog')
 const files=await readdir(folder,{withFileTypes:true}).catch(()=>[])
 // Use one CLI catalog only. Do not combine desktop or older account lists.
 let latest=-1,models=[]
 for(const file of files){
  if(!file.isFile()||!file.name.endsWith('.json'))continue
  const data=await json(join(folder,file.name)),catalog=data?.catalog
  if(catalog?.surface!=='cc'||!Number.isFinite(data.fetchedAt)||data.fetchedAt<=latest||
     !Array.isArray(catalog.config?.models))continue
  latest=data.fetchedAt
  models=catalog.config.models
 }
 return entries(models.filter(m=>m&&['main','overflow'].includes(m.section)).map(m=>({
  id:m.id,name:m.name,vision:m.capabilities?.mm_images
 })))
}
export async function modelLists(env=process.env){
 const [codex,claude]=await Promise.all([
  codexModels(env.CODEX_HOME||join(homedir(),'.codex')),
  claudeModels(env.CLAUDE_CONFIG_DIR||join(homedir(),'.claude'))
 ])
 return {codex,claude}
}
export async function serveModels(req,res,origin){
 if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-studio']!=='director')return res.writeHead(403).end()
 const lists=await modelLists().catch(()=>({codex:[],claude:[]}))
 res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(lists))
}

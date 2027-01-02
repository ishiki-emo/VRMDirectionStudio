import fs from 'node:fs'
import path from 'node:path'
import {parseArgs} from 'node:util'
import {config,vrmId,defaultTemplate} from './studio-config.mjs'

const types={materials:'MorningMaterials/1',templates:'MorningTemplate/1',stages:'MorningStage/1',profiles:'MorningWardrobe/1'}
const scenes={market:{scene:'3',label:'商店街・年末の朝'},street:{scene:'4',label:'商店街・日常'},katsuura:{scene:'0',label:'勝浦・海辺'},office:{scene:'1',label:'オフィス'},winter:{scene:'2',label:'冬の朝オフィス ・ クリスマス'}}
const builtIn=Object.values(scenes).map(s=>s.scene)
const valid=id=>typeof id==='string'&&/^[\p{L}\p{N}_-]{1,64}$/u.test(id)&&!/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(id)
function requireId(id){
 if(!valid(id))throw Error('ID は英数字・日本語・ハイフン・下線で64文字以内にしてください')
 return id
}
function json(file){
 try{return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))}
 catch(e){throw Error('JSON を読めません ・ '+file+' ・ '+e.message)}
}
function input(file,dir,pattern){
 if(typeof file!=='string'||!pattern.test(file)||/^[\\/]{2}/.test(file))throw Error('入力形式を確認してください ・ '+file)
 const absolute=path.resolve(dir,file)
 if(!fs.statSync(absolute,{throwIfNoEntry:false})?.isFile())throw Error('ファイルがありません ・ '+absolute)
 fs.accessSync(absolute,fs.constants.R_OK)
 return absolute
}
const usage=`Start-MorningStudio.cmd --template standard --stage katsuura --vrm main --audio voice.wav --srt captions.srt --name episode
  --job episode.json  --time-of-day morning|day|evening|night  --panel recording|camera|captions  --no-lip-sync  --check
  --list  |  --register-vrm ID --file costume.vrm  |  --register-glb ID --file stage.glb
  --no-open : サーバーのみ起動`
export function studioLibrary(cwd){
 const strings=['template','stage','vrm','audio','srt','name','job','time-of-day','panel','register-vrm','register-glb','file']
 const {values:v}=parseArgs({options:Object.fromEntries([...strings.map(k=>[k,{type:'string'}]),...['help','list','no-open','no-lip-sync','check'].map(k=>[k,{type:'boolean'}])])})
 if(v.help){console.log(usage);return}
 const root=path.resolve(process.env.MORNING_STUDIO_LIBRARY||'private/studio-library')
 const folder=k=>path.join(root,k)
 const file=(k,id)=>path.join(folder(k),requireId(id)+(k==='vrms'?'.vrm':'.json'))
 const ids=k=>fs.existsSync(folder(k))?fs.readdirSync(folder(k)).filter(s=>s.endsWith(k==='vrms'?'.vrm':'.json')).map(s=>path.parse(s).name).filter(valid):[]
 const read=(k,id)=>json(file(k,id))
 function write(kind,id,data,replace=false){
  const dest=file(kind,id)
  fs.mkdirSync(folder(kind),{recursive:true})
  if(replace){
   const temp=dest+'.'+process.pid+'.tmp'
   fs.writeFileSync(temp,data,{flag:'wx',mode:0o600});fs.renameSync(temp,dest)
  }else fs.writeFileSync(dest,data,{flag:'wx',mode:0o600})
 }
 function vrmFile(id){
  if(fs.existsSync(file('vrms',id)))return file('vrms',id)
  if(fs.existsSync(file('links',id)))return input(read('links',id).file,cwd,/\.vrm$/i)
  throw Error('未登録の VRM ・ '+id)
 }
 const glbFile=id=>input(read('glbs',id).file,cwd,/\.glb$/i)
 function catalog(){
  const templates=[{id:'standard',label:'標準 ・ 16:9',stage:'katsuura',vrm:vrmId}]
  for(const id of ids('templates')){
   const {stage,vrm,thumbnail}=read('templates',id)
   templates.push({id,stage,vrm,thumbnail,label:config.library.labels?.[id]})
  }
  const stages=Object.entries(scenes).map(([id,s])=>({id,...s}))
  for(const id of ids('glbs')){
   const label=id==='lobby'?'ロビー':id
   stages.push({id,scene:id,label:label+' ・ Original',glb:id},{id:id+'-astra',scene:id+'-astra',label:label+' ・ Astra',glb:id})
  }
  for(const id of ids('stages')){
   const {scene,thumbnail}=read('stages',id)
   stages.push({id,scene,thumbnail})
  }
  const vrms=[...new Set([...ids('links'),...ids('vrms')])].map(id=>({id}))
  if(fs.existsSync('Emo-MorningStudio.html')&&!vrms.some(a=>a.id===vrmId))vrms.unshift({id:vrmId,embedded:true})
  for(const a of vrms)if(fs.existsSync(file('profiles',a.id)))a.thumbnail=read('profiles',a.id).thumbnail
  if(!templates.some(t=>t.id===defaultTemplate))templates.push({...templates[0],id:defaultTemplate,label:config.library.labels?.[defaultTemplate]})
  for(const [kind,items] of [['stage',stages],['vrm',vrms]])for(const item of items){
   const preview=path.join(folder('previews'),kind+'-'+item.id+'.jpg')
   if(!item.thumbnail&&fs.existsSync(preview))item.thumbnail='data:image/jpeg;base64,'+fs.readFileSync(preview,'base64')
   item.thumbnail??=templates.find(t=>t[kind]===item.id&&t.thumbnail)?.thumbnail
  }
  return {templates,stages,vrms,defaultTemplate}
 }
 if(v['register-vrm']!==undefined){
  const id=requireId(v['register-vrm'])
  if(fs.existsSync(file('vrms',id))||fs.existsSync(file('links',id)))throw Error('登録済みの衣装 ID です')
  const target=input(v.file,cwd,/\.vrm$/i)
  write('links',id,JSON.stringify({file:target}))
  console.log('VRM を登録しました ・ '+id);return
 }
 if(v['register-glb']!==undefined){
  const id=requireId(v['register-glb'])
  if(id.length>58||/-astra$/i.test(id)||[...builtIn,'local','import'].includes(id)||catalog().stages.some(s=>[id,id+'-astra'].includes(s.id)))throw Error('背景 ID は予約済み・登録済み、または長すぎます')
  const target=input(v.file,cwd,/\.glb$/i)
  write('glbs',id,JSON.stringify({file:target}))
  console.log('背景を登録しました ・ '+id+' / '+id+'-astra');return
 }
 if(v.file!==undefined)throw Error('--file は --register-vrm または --register-glb と一緒に使います')
 if(v.list){
  for(const [k,items] of Object.entries(catalog()))if(Array.isArray(items))console.log(k+': '+items.map(i=>i.id).join(', '))
  return
 }
 const files=new Map()
 let job=null
 if(strings.some(k=>v[k]!==undefined)||v['no-lip-sync']||v.check){
  const jobFile=v.job!==undefined?input(v.job,cwd,/\.json$/i):null
  const spec=jobFile?json(jobFile):{}
  if(!spec||typeof spec!=='object'||Array.isArray(spec)||Object.keys(spec).some(k=>!['template','stage','vrm','audio','subtitles','srt','name','autoLipSync','openPanel','timeOfDay'].includes(k)))throw Error('ジョブのキーを確認してください')
  const lib=catalog()
  const pick=(key,id)=>{
   const found=lib[key].find(t=>t.id===requireId(id))
   if(!found)throw Error('未登録の '+key+' ID ・ '+id+' （--list で確認）')
   return found
  }
  const template=pick('templates',v.template??spec.template??defaultTemplate)
  const stage=pick('stages',v.stage??spec.stage??template.stage)
  const vrm=pick('vrms',v.vrm??spec.vrm??template.vrm)
  if(!vrm.embedded)vrmFile(vrm.id)
  if(!builtIn.includes(stage.scene))glbFile(stage.scene.replace(/-astra$/,''))
  const autoLipSync=v['no-lip-sync']?false:spec.autoLipSync??true
  const openPanel=v.panel??spec.openPanel??'recording'
  if(typeof autoLipSync!=='boolean'||!['camera','recording','captions'].includes(openPanel))throw Error('autoLipSync または openPanel が不正です')
  job={template:template.id,stage:stage.id,vrm:vrm.id,autoLipSync,openPanel,embedded:!!vrm.embedded}
  const period=v['time-of-day']??spec.timeOfDay
  if(period!==undefined){
   if(!['morning','day','evening','night'].includes(period)||!stage.scene.endsWith('-astra'))throw Error('ロビーの Astra 版と morning / day / evening / night を指定してください')
   job.timeOfDay=period
  }
  for(const [key,pattern] of [['audio',/\.(wav|mp3|m4a|ogg|flac|aac|opus)$/i],['srt',/\.srt$/i]]){
   const value=v[key]??spec[key]??(key==='srt'?spec.subtitles:undefined)
   if(value===undefined)continue
   const f=input(value,v[key]!==undefined||!jobFile?cwd:path.dirname(jobFile),pattern)
   job[key]=path.basename(f);files.set('input/'+key,f)
  }
  job.name=v.name??spec.name??path.parse(job.audio??job.srt??'Morning').name
  if(typeof job.name!=='string'||!job.name.trim()||job.name.length>120||/[<>:"/\\|?*\x00-\x1f]/.test(job.name))throw Error('出力名にはファイル名に使える文字を指定してください')
  if(v.check){console.log(JSON.stringify(job,null,2));return}
 }
 async function handle(req,res,route,origin){
  const send=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin'});res.end(JSON.stringify(value))}
  try{
   if(req.method==='GET'&&route==='library')return send(200,{...catalog(),job})
   const parts=route.split('/')
   if(parts.length!==3)throw Error('登録先が不正です')
   const [,kind,encoded]=parts,id=requireId(decodeURIComponent(encoded))
   if(req.method==='GET'&&kind==='glbs'){
    const target=glbFile(id)
    res.writeHead(200,{'Content-Type':'model/gltf-binary','Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin'})
    fs.createReadStream(target).on('error',()=>res.destroy()).pipe(res);return
   }
   if(kind==='materials'&&!/^[a-f0-9]{64}$/.test(id))throw Error('VRM の識別子が不正です')
   if(!Object.hasOwn(types,kind)&&kind!=='vrms')throw Error('未対応の種類です')
   if(req.method==='GET'){
    if(kind==='vrms'){
     const target=vrmFile(id)
     res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin'})
     fs.createReadStream(target).on('error',()=>res.destroy()).pipe(res);return
    }
    return send(200,fs.existsSync(file(kind,id))?read(kind,id):null)
   }
   if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-studio']!=='library')return send(403,{error:'アクセスできません'})
   if(kind==='templates'&&id.toLowerCase()==='standard'||kind==='stages'&&Object.hasOwn(scenes,id.toLowerCase())||
      kind==='stages'&&ids('glbs').includes(id.replace(/-astra$/,''))||
      kind==='vrms'&&((id.toLowerCase()===vrmId.toLowerCase()&&fs.existsSync('Emo-MorningStudio.html'))||fs.existsSync(file('links',id))))throw Error('予約済みまたは登録済みの ID です')
   const max=(kind==='materials'?2:kind==='vrms'?256:150)*1024*1024
   if(!(Number(req.headers['content-length'])<=max))throw Error('登録サイズが上限を超えています')
   const chunks=[]
   for await(const chunk of req)chunks.push(chunk)
   const data=Buffer.concat(chunks)
   if(kind==='vrms'){
    if(data.toString('ascii',0,4)!=='glTF')throw Error('VRM ファイルを選んでください')
   }else{
    const record=JSON.parse(data.toString('utf8'))
    if(record.format!==types[kind])throw Error('登録データが不正です')
    if(kind==='materials'&&!Array.isArray(record.changes))throw Error('素材設定が不正です')
    if(kind==='templates'){requireId(record.stage);requireId(record.vrm)}
    if(kind==='stages'&&!builtIn.includes(record.scene)&&!ids('glbs').includes(record.scene.replace(/-astra$/,'')))throw Error('背景を --register-glb で先に登録してください')
   }
   write(kind,id,data,kind!=='vrms'&&req.headers['x-replace']==='yes');send(201,{id})
  }catch(e){send(400,{error:e.code==='EEXIST'?'登録済みです。別の ID を指定してください':e.message})}
 }
 return {job,files,handle,noOpen:v['no-open']}
}

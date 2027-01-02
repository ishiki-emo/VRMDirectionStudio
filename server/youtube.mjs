import fs from 'node:fs'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {config} from './studio-config.mjs'
import {google} from './publish-api.mjs'
import {jobs,updateVideo} from './publish-jobs.mjs'
import {checkPublish} from '../src/export/publish-tools.js'
import {categories,defaults,ensure,jst,when,nextMorning,validateText,language,post,automatic,resolveLists,chapters,read,write,hashFile,attachment,inventory,dailyFolder} from './publish-data.mjs'

export function youtube({root,daily=root?null:dailyFolder,auth,request}={}){
 if(!config.youtube)return {
  handle(req,res){res.writeHead(404,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({error:'YouTube 投稿は未設定です'}))},
  async rpc(){throw Error('YouTube 投稿は未設定です')}
 }
 root??=path.resolve('private')
 const dir=path.join(root,'publish'),file=path.join(dir,'drafts.json'),usage=path.join(dir,'usage.json')
 const state=()=>read(file,{drafts:{},undo:[]})
 const media=inventory(root,dir,daily)
 const tickets=new Map()
 function quota(){
  const day=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Los_Angeles'})
  const q=read(usage,{})
  return q.day===day?q:{day,units:0,uploads:0,legacyEstimate:0,scope:'このスタジオのみ・米国太平洋時間'}
 }
 function count(op,n){
  const q=quota()
  q.units+=n
  if(op==='videos.insert')q.uploads++
  q.legacyEstimate=q.units+1600*q.uploads
  write(usage,q)
 }
 const g=google({auth,request,count}),history=jobs({dir,g,count})
 async function catalog(){
  return (await g.list('videoCategories',{part:'snippet',regionCode:'JP',hl:'ja'})).filter(v=>v.snippet.assignable).map(v=>({id:v.id,name:v.snippet.title}))
 }
 const exportsList=()=>media.files(Object.values(state().drafts).map(d=>d.file))
 function view(d){
  if(!d)return {draft:null,summary:null,errors:[],warnings:[]}
  return {draft:d,summary:{publishAtJST:d.publishAt,privacyStatus:d.privacyStatus,playlists:d.resolved.map(p=>p.name),...(d.thumbnail?{thumbnail:d.thumbnail}:{})},
   blocked:history.blocked(d),errors:[],warnings:d.warnings}
 }
 async function collision(d,channel){
  const same=t=>t&&jst(t).slice(0,10)===d.publishAt.slice(0,10)
  const local=history.all()
  if(local.some(j=>j.target===d.target&&same(j.publishAt?.value)))return true
  let pageToken
  do{
   const page=await g.api('playlistItems',{playlistId:channel.uploads,part:'contentDetails,status',fields:'nextPageToken,items(contentDetails/videoId,status/privacyStatus)',maxResults:50,...pageToken?{pageToken}:{}})
   pageToken=page.nextPageToken
   const ids=page.items?.filter(x=>!x.status||x.status.privacyStatus==='private').map(x=>x.contentDetails.videoId)
   if(!ids?.length)continue
   const {items}=await g.api('videos',{id:ids.join(','),part:'snippet,status,fileDetails'})
   for(const v of items??[]){
    if(!same(v.status.publishAt))continue
    const stream=v.fileDetails?.videoStreams?.[0]
    const kind=local.find(j=>j.videoId===v.id)?.target??(stream?stream.heightPixels>stream.widthPixels?'short':'master':/#shorts/i.test(v.snippet.title+' '+v.snippet.description)?'short':'master')
    if(kind===d.target)return true
   }
  }while(pageToken)
  return false
 }
 function commit(target,old,d){
  const s=state()
  ensure(s.drafts[target]?.revision===old?.revision,'別の画面で変更されました。再読み込みしてください')
  s.undo.push({target,old});s.undo=s.undo.slice(-40)
  if(d)s.drafts[target]=d
  else delete s.drafts[target]
  write(file,s);tickets.clear()
  return view(d)
 }
 async function draft(a,channel,board,source,autoLists){
  const {target,action,postDate,...fields}=a
  const old=state().drafts[target]
  if(action==='get')return view(old)
  if(action==='delete')return old?commit(target,old,null):view(null)
  const errors=[],warnings=[]
  const d={...defaults,categories:[],...old,description:old?.baseDescription??'',...postDate?post(target,postDate):{},...fields,target,source,revision:randomUUID(),warnings}
  if(target==='short'&&('thumbnail' in fields||d.chapters))errors.push('ショートにはサムネイル・目次を指定できません')
  if(!language(d.defaultLanguage)||!language(d.defaultAudioLanguage)||d.captions&&!language(d.captions.language))errors.push('言語コードを確認してください')
  if(d.categories.some(x=>!categories.includes(x)))errors.push('番組カテゴリが不正です')
  try{d.publishAt=when(d.publishAt)}catch(e){errors.push(e.message)}
  if(d.publishAt)d.privacyStatus='private'
  d.baseDescription=d.description
  let m
  try{
   if(/^[a-f0-9]{24}$/.test(d.file))d.file=(await exportsList()).find(f=>f.id===d.file)?.path
   m=await media.inspect(d.file)
   ensure(m.target===target,'本編は16:9、ショートは9:16の動画を選んでください')
   d.file=m.path;d.fileSize=m.bytes;d.exportId=m.id;d.project=m.source
   if(d.chapters){
    d.chapterText=chapters(m.board??board??(old?.exportId===m.id?old?.board:null),m.durationMs/1000)
    d.board=m.board??board??old?.board
    d.description=[d.description,d.chapterText].filter(Boolean).join('\n\n')
   }else{delete d.board;delete d.chapterText}
  }catch(e){errors.push(e.message)}
  validateText(d,errors)
  for(const kind of ['thumbnail','captions']){
   delete d[kind+'Hash']
   if(!d[kind]){delete d[kind];continue}
   try{d[kind+'Hash']=(await attachment(kind==='thumbnail'?d.thumbnail:d.captions.path,kind)).hash}catch(e){errors.push(e.message)}
  }
  if(errors.length)return {errors,warnings}
  if(!(await catalog()).some(c=>c.id===d.categoryId))return {errors:['YouTube カテゴリが無効です'],warnings}
  d.autoLists=autoLists??(!('playlists' in fields)&&(old?.autoLists??true))
  if(d.autoLists)d.playlists=automatic(d)
  d.resolved=resolveLists(d.playlists,await g.playlists())
  for(const p of d.resolved)if(!p.id)warnings.push('作成予定（自動作成なし）・'+p.name+'。作成後に再保存してください')
  if(d.publishAt&&await collision(d,channel))warnings.push('同じ日・同じ形式の予約があります')
  d.hash=await hashFile(d.file)
  if(d.publishAt)when(d.publishAt)
  if(history.blocked(d))warnings.push('同じ動画は投稿済み、または送信中です')
  return commit(target,old,d)
 }
 async function rpc(name,args,board,source='ai',autoLists){
  const channel=await g.channel()
  if(name==='studio_publish_draft'){
   try{checkPublish(name,args);return await draft(args,channel,board,source,autoLists)}catch(e){return {errors:[e.message],warnings:[]}}
  }
  checkPublish(name,args)
  switch(name){
   case 'studio_publish_info':return {channel,playlists:await g.playlists(),categories,videoCategories:await catalog(),defaults,nextMorning:nextMorning(),files:await exportsList(),quota:quota()}
   case 'studio_publish_status':{
    const drafts=Object.values(state().drafts)
    const d=drafts.find(d=>args.target===d.target||args.jobId===history.key(d))
    return history.status(args,d)
   }
   case 'studio_publish_update':return updateVideo(g,args,history,await g.playlists())
   default:throw Error('未対応の投稿操作です')
  }
 }
 async function ui(route,a){
  if(route==='receipt'){media.register(a);return {}}
  if(route==='rpc')return rpc(a.name,a.args,a.board)
  if(route==='save'){
   const {autoLists,...fields}=a
   return rpc('studio_publish_draft',{...fields,action:'save'},null,'manual',autoLists)
  }
  const channel=await g.channel()
  const s=state()
  if(route==='undo'){
   const u=s.undo.pop()
   ensure(u,'戻せる変更がありません')
   if(u.old)s.drafts[u.target]=u.old
   else delete s.drafts[u.target]
   write(file,s);tickets.clear();return {target:u.target}
  }
  ensure(['master','short'].includes(a.target),'対象が不正です')
  const d=s.drafts[a.target]
  if(route==='review'){
   const r={...view(d),channel}
   if(!d)return r
   if(d.thumbnail){
    const m=await attachment(d.thumbnail,'thumbnail')
    ensure(m.hash===d.thumbnailHash,'サムネイルが変更されました。再保存してください')
    r.preview='data:'+m.type+';base64,'+m.data.toString('base64')
   }
   if(!r.blocked){
    if(tickets.size>50)tickets.clear()
    r.ticket=randomUUID();tickets.set(r.ticket,{revision:d.revision,expires:Date.now()+900000})
   }
   return r
  }
  ensure(route==='submit','投稿操作が不正です')
  const ticket=tickets.get(a.ticket);tickets.delete(a.ticket)
  ensure(d&&ticket?.revision===d.revision&&ticket.expires>Date.now(),'確認内容が更新または期限切れです。再確認してください')
  ensure(!history.blocked(d),'同じ動画は送信済みです')
  const assets={}
  for(const kind of ['thumbnail','captions'])if(d[kind]){
   assets[kind]=await attachment(kind==='thumbnail'?d.thumbnail:d.captions.path,kind)
   ensure(assets[kind].hash===d[kind+'Hash'],'添付ファイルが変更されました。再保存してください')
  }
  ensure(await hashFile(d.file)===d.hash,'動画が変更されました。再保存してください')
  await g.channel()
  when(d.publishAt)
  ensure(state().drafts[a.target]?.revision===d.revision,'下書きが更新されました。再確認してください')
  return history.start(d,d.resolved,assets)
 }
 async function handle(req,res,name,origin){
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  if(req.method==='GET'&&name==='youtube')return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(fs.readFileSync(new URL('./youtube.html',import.meta.url)))
  if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-studio']!=='youtube'||!(Number(req.headers['content-length'])<=131072))return res.writeHead(403).end()
  res.setHeader('Content-Type','application/json')
  try{
   let body='';req.setEncoding('utf8')
   for await(const chunk of req)body+=chunk
   res.end(JSON.stringify(await ui(name.slice(8),JSON.parse(body))))
  }catch(e){res.end(JSON.stringify({error:e instanceof SyntaxError?'投稿データを読み込めません':e.message}))}
 }
 return {handle,rpc}
}
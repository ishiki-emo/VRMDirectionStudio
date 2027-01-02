import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
import {writableStatus} from './publish-api.mjs'
import {attachment,ensure,read,write,when,validateText,resolveLists} from './publish-data.mjs'

const ok=extra=>({state:'ok',...extra})
const failed=reason=>({state:'failed',reason})
const attempt=async fn=>{try{return ok(await fn())}catch(e){return failed(e.message)}}
export async function thumbnail(g,id,media){
 await g.api('thumbnails/set',{videoId:id,uploadType:'media'},null,'POST',media)
}
export async function addList(g,id,playlistId){
 const existing=await g.api('playlistItems',{part:'id',playlistId,videoId:id})
 if(existing.items?.length)return {itemId:existing.items[0].id}
 const r=await g.api('playlistItems',{part:'snippet'},{snippet:{playlistId,resourceId:{kind:'youtube#video',videoId:id}}})
 return {itemId:r.id}
}
export async function changeStatus(g,v,patch){
 if(patch.publishAt){
  ensure(Date.parse(patch.publishAt)>Date.now()+5000,'予約時刻が近すぎるため非公開のまま停止しました')
  patch.privacyStatus='private'
 }
 return g.api('videos',{part:'status'},{id:v.id,status:writableStatus(v.status,patch)},'PUT')
}
const snippet=d=>Object.fromEntries(['title','description','tags','categoryId','defaultLanguage','defaultAudioLanguage'].map(k=>[k,d[k]]))
async function resumable(g,d,job,save,count,sessionFile){
 const size=job.fileSize
 const handle=await fs.promises.open(d.file,'r')
 try{
  const status={privacyStatus:'private',license:d.license,embeddable:d.embeddable,selfDeclaredMadeForKids:d.selfDeclaredMadeForKids,containsSyntheticMedia:d.containsSyntheticMedia}
  const session=read(sessionFile,null)
  let url=session?.url
  if(!url){
   count('videos.insert',0)
   const r=await g.send('https://www.googleapis.com/upload/youtube/v3/videos?part=snippet,status&uploadType=resumable&notifySubscribers='+d.notifySubscribers,{
    method:'POST',headers:{'Content-Type':'application/json','X-Upload-Content-Type':'video/mp4','X-Upload-Content-Length':String(size)},
    body:JSON.stringify({snippet:snippet(d),status})})
   url=r.headers.get('location')
  }
  ensure(url&&new URL(url).protocol==='https:'&&new URL(url).hostname.endsWith('.googleapis.com'),'転送先を確認できません')
  if(!session)write(sessionFile,{url})
  let query=!!session,offset=0,retries=0,hashed=0
  const hash=createHash('sha256')
  async function block(at,n){
   const bytes=Buffer.alloc(n)
   const r=await handle.read(bytes,0,n,at)
   ensure(r.bytesRead===n,'動画が転送中に変わりました')
   return bytes
  }
  while(true){
   const amount=query?0:Math.min(8*1024*1024,size-offset)
   const bytes=await block(offset,amount)
   const end=offset+amount
   if(!query&&end>hashed){
    while(hashed<offset){
     const b=await block(hashed,Math.min(8*1024*1024,offset-hashed))
     hash.update(b);hashed+=b.length
    }
    hash.update(bytes.subarray(hashed-offset));hashed=end
    if(end===size)ensure(hash.copy().digest('hex')===d.hash,'転送中に動画のハッシュが変わりました')
   }
   let r
   try{
    r=await g.send(url,{method:'PUT',headers:{'Content-Type':'video/mp4','Content-Range':(query?'bytes *':'bytes '+offset+'-'+(end-1))+'/'+size},body:bytes})
   }catch(e){
    if(!e.temporary||++retries>4)throw e
    await wait(500*2**retries);query=true;continue
   }
   if(r.status===308){
    const range=r.headers.get('range')
    const next=range?Number(range.match(/^bytes=0-(\d+)$/i)?.[1])+1:0
    ensure(Number.isSafeInteger(next)&&next<size&&(query||next<=end),'YouTube の受信位置が不正です')
    if(!query&&next<=offset){ensure(++retries<=4,'動画の転送が進みません');query=true;continue}
    if(next>offset)retries=0
    offset=next;job.bytesSent=offset;save();query=false;continue
   }
   const v=await r.json()
   ensure(v.id&&v.status?.privacyStatus==='private','動画 ID または非公開状態を確認できません')
   job.videoId=v.id
   if(query)job.recovered=true
   job.bytesSent=query?size:end
   save()
   ensure(job.bytesSent===size,'転送サイズが一致しません')
   return
  }
 }finally{await handle.close()}
}

export function jobs({dir,g,count}){
 const root=path.join(dir,'jobs')
 const file=j=>path.join(root,j+'.json')
 const key=d=>d.target+'-'+d.hash
 const all=()=>fs.existsSync(root)?fs.readdirSync(root).filter(n=>/^(master|short)-[a-f0-9]{64}\.json$/.test(n))
  .map(n=>read(path.join(root,n))).sort((a,b)=>b.created.localeCompare(a.created)):[]
 const live=new Set()
 function blocked(d){
  const j=read(file(key(d)),null)
  return !!j&&(!!j.videoId||live.has(j.jobId)||j.state==='uploading'&&running(j.pid))
 }
 function running(pid){try{process.kill(pid,0);return true}catch{return false}}
 function save(j){
  j.sizeMatched=j.bytesSent===j.fileSize&&(j.remoteSize==null?!j.recovered:j.remoteSize===j.fileSize)
  write(file(j.jobId),j)
 }
 function observe(j,v){
  j.uploadStatus=v.status.uploadStatus??null
  j.processingStatus=v.processingDetails?.processingStatus??null
  if(v.fileDetails?.fileSize!=null)j.remoteSize=Number(v.fileDetails.fileSize)
  if(j.publishAtExpected){
   const actual=v.status.publishAt??null
   j.publishAt=actual&&Date.parse(actual)===Date.parse(j.publishAtExpected)&&v.status.privacyStatus==='private'
    ?ok({value:actual}):{...failed(j.publishAt?.reason??'予約日時が一致しません'),value:actual}
  }
  j.sizeMatched=j.bytesSent===j.fileSize&&(j.remoteSize==null?!j.recovered:j.remoteSize===j.fileSize)
  const bad=['failed','rejected','deleted'].includes(j.uploadStatus)||['failed','terminated'].includes(j.processingStatus)
  if(!j.sizeMatched||bad){
   j.state='failed';j.error=!j.sizeMatched?'転送サイズが一致しません':v.status.failureReason||v.status.rejectionReason||v.processingDetails?.processingFailureReason||'YouTube の処理が失敗しました'
  }else if(j.finalized){
   j.state=j.uploadStatus==='processed'&&(!j.processingStatus||j.processingStatus==='succeeded')?'done':'processing'
  }
 }
 async function status(a,draft){
  const j=a.jobId?all().find(j=>j.jobId===a.jobId):draft?read(file(key(draft)),null):all().find(j=>j.target===a.target)
  if(!j){
   ensure(draft&&(!a.jobId||a.jobId===key(draft)),'指定した投稿または下書きがありません')
   return {state:'draft',target:a.target,bytesSent:0,fileSize:draft.fileSize,sizeMatched:false,videoId:null,jobId:key(draft)}
  }
  if(!live.has(j.jobId)&&!running(j.pid)&&!j.finalized&&j.state!=='failed'){
   j.state='failed';j.error='送信が中断されました。YouTube Studio で確認してください';save(j)
  }
  if(j.videoId&&j.finalized&&j.state==='processing'){
   observe(j,await g.video(j.videoId));save(j)
  }
  const {pid,finalized,...result}=j
  return result
 }
 function start(d,lists,media){
  const jobId=key(d)
  ensure(!blocked(d),'同じ動画は投稿済み、または送信中です')
  const old=read(file(jobId),null)
  const sessionFile=path.join(root,jobId+'.session')
  if(old&&fs.existsSync(sessionFile))ensure(old.revision===d.revision,'転送を再開するには元の下書きが必要です。YouTube Studio を確認してください')
  const j={target:d.target,jobId,revision:d.revision,created:new Date().toISOString(),pid:process.pid,state:'uploading',bytesSent:0,fileSize:d.fileSize,
   videoId:null,uploadStatus:null,processingStatus:null,publishAtExpected:d.publishAt&&new Date(d.publishAt).toISOString(),publishAt:null,thumbnail:null,captions:null,playlists:[]}
  fs.mkdirSync(root,{recursive:true})
  const lock=file(jobId)+'.lock'
  if(fs.existsSync(lock)&&!running(read(lock)?.pid))fs.unlinkSync(lock)
  try{fs.writeFileSync(lock,JSON.stringify({pid:process.pid}),{flag:'wx'})}catch{throw Error('他の画面で同じ動画を投稿中です')}
  try{
   ensure(!blocked(d),'同じ動画は投稿済み、または送信中です')
   save(j);live.add(jobId)
  }catch(e){fs.unlinkSync(lock);throw e}
  async function run(){
   try{
    await resumable(g,d,j,()=>save(j),count,sessionFile)
    fs.unlinkSync(sessionFile)
    j.state='processing';save(j)
    const v=await g.video(j.videoId)
    observe(j,v)
    if(j.state==='failed')return
    if(d.publishAt||d.privacyStatus!=='private'){
     const patch=d.publishAt?{publishAt:j.publishAtExpected}:{privacyStatus:d.privacyStatus}
     const result=await attempt(async()=>{
      await changeStatus(g,v,patch)
      const updated=await g.video(j.videoId)
      ensure(updated.status.privacyStatus===d.privacyStatus,'公開設定の読み戻しが一致しません')
      if(d.publishAt)ensure(Date.parse(updated.status.publishAt)===Date.parse(d.publishAt),'予約日時が一致しません')
      return {value:d.publishAt?updated.status.publishAt:updated.status.privacyStatus}
     })
     if(d.publishAt)j.publishAt=result
     else j.privacyStatus=result
    }
    if(media.thumbnail)j.thumbnail=await attempt(()=>thumbnail(g,j.videoId,media.thumbnail))
    save(j)
    for(const p of lists){
     const result=p.id?await attempt(()=>addList(g,j.videoId,p.id)):failed('未作成の再生リストです')
     j.playlists.push({...p,...result});save(j)
    }
    if(media.captions)j.captions=await attempt(async()=>{
     const r=await g.api('captions',{part:'snippet',uploadType:'multipart'},{snippet:{videoId:j.videoId,language:d.captions.language,name:d.captions.language,isDraft:false}},'POST',media.captions)
     return {id:r.id}
    })
    j.finalized=true
    observe(j,await g.video(j.videoId))
   }catch(e){j.state='failed';j.error=e.message}
   finally{
    j.error??=[j.publishAt,j.privacyStatus,j.thumbnail,...j.playlists,j.captions].find(x=>x?.state==='failed')?.reason
    save(j);live.delete(jobId);fs.unlinkSync(lock)
   }
  }
  run().catch(()=>{})
  return {jobId,state:'uploading'}
 }
 return {all,status,start,blocked,key,save}
}

export async function updateVideo(g,a,jobs,lists){
 const job=jobs.all().find(j=>j.videoId&&(a.target?j.target===a.target:j.videoId===a.videoId))
 const id=a.videoId??job?.videoId
 ensure(/^[\w-]{11}$/.test(id??''),'対象動画が見つかりません')
 ensure(!job||job.state==='done'&&job.sizeMatched,'転送・処理の完了とサイズ一致を確認してから修正してください')
 const v=await g.video(id)
 const before=await snapshot(v)
 const changes={}
 for(const k of ['title','description','tags'])if(k in a)changes[k]=a[k]
 const snippetBody={...snippet(v.snippet),...changes}
 const errors=[]
 validateText({...snippetBody,tags:snippetBody.tags??[]},errors)
 ensure(!errors.length,errors.join(' / '))
 const status={}
 if('privacyStatus' in a)status.privacyStatus=a.privacyStatus
 if('publishAt' in a){
  status.publishAt=a.publishAt?new Date(when(a.publishAt)).toISOString():null
  if(status.publishAt)status.privacyStatus='private'
 }
 const remove=resolveLists(a.removePlaylists??[],lists),add=resolveLists(a.addPlaylists??[],lists)
 ensure([...add,...remove].every(p=>p.id),'未作成の再生リストは指定できません')
 ensure(!add.some(p=>remove.some(q=>q.id===p.id)),'同じリストの追加と削除はできません')
 const image=a.thumbnail?await attachment(a.thumbnail,'thumbnail'):null
 if('thumbnail' in a)ensure(image&&job?.target!=='short'&&!/#shorts/i.test(v.snippet.title)&&!(v.fileDetails?.videoStreams?.[0]?.heightPixels>v.fileDetails?.videoStreams?.[0]?.widthPixels),'本編のサムネイルのみ変更できます')
 if(Object.keys(changes).length)await g.api('videos',{part:'snippet'},{id,snippet:snippetBody},'PUT')
 if(Object.keys(status).length){
  await changeStatus(g,v,status)
  
 }
 if(image)await thumbnail(g,id,image)
 for(const p of add)await addList(g,id,p.id)
 for(const p of remove)for(const item of before.playlists.filter(e=>e.id===p.id))await g.api('playlistItems',{id:item.itemId},null,'DELETE')
 const after=await snapshot(await g.video(id))
 if(job&&Object.keys(status).length){
  job.publishAtExpected=after.publishAt
  job.publishAt=after.publishAt?ok({value:after.publishAt}):null
  job.privacyStatus=ok({value:after.privacyStatus})
  jobs.save(job)
 }
 return {videoId:id,before,after,source:'ai'}
 async function snapshot(video){
  const playlists=[]
  for(const p of resolveLists([...(a.addPlaylists??[]),...(a.removePlaylists??[])],lists)){
   if(!p.id)continue
   for(const item of await g.list('playlistItems',{part:'id',playlistId:p.id,videoId:id}))playlists.push({id:p.id,name:p.name,itemId:item.id})
  }
  return {title:video.snippet.title,description:video.snippet.description,tags:video.snippet.tags??[],privacyStatus:video.status.privacyStatus,
   publishAt:video.status.publishAt??null,thumbnail:video.snippet.thumbnails??{},playlists}
 }
}
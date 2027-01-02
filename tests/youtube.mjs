import './example-config.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {tmpdir} from 'node:os'
import http from 'node:http'
import {execFileSync} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import {youtube} from '../server/youtube.mjs'
import {channelId} from '../server/publish-api.mjs'
import {nextMorning,automatic} from '../server/publish-data.mjs'
import {tools} from '../src/camera/camera-tools.js'
const root=fs.mkdtempSync(path.join(tmpdir(),'ms-publish-'))
const file=path.join(root,'main.mp4'),short=path.join(root,'short.mp4'),thumbnail=path.join(root,'test.png'),srt=path.join(root,'test.srt')
for(const f of [file,short,thumbnail])execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','color=blue:s='+(f===short?'90x160':'160x90'),'-frames:v',f===thumbnail?'1':'50',f])
fs.writeFileSync(srt,'1\n00:00:00,000 --> 00:00:00,010\nTEST')
let wrong=false,starts=0,v,bytes=0,bad=false,session,seenBody
const request=async(url,{method='GET',body,headers})=>{
 const u=new URL(url),key=u.pathname.split('/').pop(),reply=o=>Response.json(o)
 const items=(...items)=>reply({items})
 if(key==='channels')return items({id:wrong?'other':channelId,snippet:{title:'模擬チャンネル'},contentDetails:{relatedPlaylists:{uploads:'mine'}}})
 if(key==='playlists')return items({id:'PL',snippet:{title:'テスト'},contentDetails:{itemCount:1}})
 if(key==='videoCategories')return items({id:'22',snippet:{assignable:true,title:'ブログ'}})
 if(key==='playlistItems'&&method==='GET')return items()
 if(key==='videos'&&method==='POST'){
  starts++;session=JSON.parse(body);bytes=0
  return new Response(null,{headers:{location:'https://www.googleapis.com/mock'}})
 }
 if(key==='mock'){
  if(!bytes){
   bytes=100
   return new Response(null,{status:308,headers:{range:'bytes=0-99'}})
  }
  assert(headers['Content-Range'].startsWith('bytes 100-'))
  bytes+=body.length
  v={id:'video12345'+starts,snippet:{...session.snippet,channelId},status:{...session.status,uploadStatus:'processed',madeForKids:false},fileDetails:{fileSize:String(bytes+(bad?1:0))},processingDetails:{processingStatus:'succeeded'}}
  return reply(v)
 }
 if(key==='videos'&&method==='GET')return items(v)
 if(key==='videos'&&method==='PUT'){
  const p=JSON.parse(body)
  if(p.status)seenBody=p.status
  for(const k of ['status','snippet'])Object.assign(v[k],p[k])
  return reply(v)
 }
 if(key==='captions'&&body.toString().includes('TEST'))return reply({id:'caption'})
 if(['set','playlistItems'].includes(key))return Response.json({error:{errors:[{reason:'forbidden'}]}},{status:403})
 throw Error('unexpected endpoint')
}
const app=youtube({root,auth:async()=>'FAKE_SECRET',request})
const server=http.createServer((req,res)=>app.handle(req,res,req.url.slice(1),origin))
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const origin='http://127.0.0.1:'+server.address().port
const ui=async(route,a)=>await (await fetch(origin+'/youtube/'+route,{method:'POST',headers:{origin,'X-Studio':'youtube'},body:JSON.stringify(a)})).json()
const rpc=async(name,args={})=>{
 const r=await ui('rpc',{name:'studio_publish_'+name,args})
 assert(!JSON.stringify(r).includes('FAKE_SECRET'))
 return r
}
const master={target:'master'},save=a=>rpc('draft',{action:'save',...master,...a})
const base={file,title:'朝の番組 #2500',thumbnail,captions:{path:srt,language:'ja'},privacyStatus:'unlisted'}
async function submit(target){
 const r=await ui('review',{target})
 assert(r.ticket)
 const payload={target,ticket:r.ticket}
 const start=await ui('submit',payload)
 assert(start.jobId,JSON.stringify(start))
 assert((await ui('submit',payload)).error)
 for(let i=0;i<100;i++){
  await delay(20)
  const j=await rpc('status',{jobId:start.jobId})
  if(['failed','done'].includes(j.state))return j
 }
 throw Error('timeout')
}
if(process.argv.includes('--browser')){
 await save(base)
 console.log(origin+'/youtube')
 process.on('exit',()=>fs.rmSync(root,{recursive:true,force:true}))
}else try{
 assert.equal(tools.filter(t=>t.name.startsWith('studio_publish_')).length,4)
 wrong=true
 for(const name of ['info','draft','status','update'])assert.match((await rpc(name)).error,/チャンネル/)
 wrong=false
 assert((await rpc('submit',master)).error)
 const info=await rpc('info')
 assert(info.channel.matches&&info.files.length===2)
 for(const patch of [{title:'あ'.repeat(101)},{title:'<>'},{description:'あ'.repeat(1667)},{tags:['x'.repeat(501)]},{file:'missing.mp4'},{file:short},{publishAt:'2020-01-01T06:30'},{target:'short',file:short}]){
  assert((await save({...base,...patch})).errors.length)
 }
 assert.equal((await rpc('draft',{...master,action:'get'})).draft,null)
 const publishAt=nextMorning()
 await ui('receipt',{name:'main.mp4',bytes:fs.statSync(file).size,source:'test.morning.json',board:{title:'冒頭',headlines:[{startMs:1000,text:'小見出し'}]}})
 const chapter=await save({...base,chapters:true})
 assert.match(chapter.draft.description,/0:00 冒頭\n0:01 小見出し/)
 assert.equal(chapter.draft.project,'test.morning.json')
 const changed=await ui('review',master)
 const original=fs.readFileSync(file)
 fs.appendFileSync(file,'changed')
 assert.match((await ui('submit',{...master,ticket:changed.ticket})).error,/変更/)
 fs.writeFileSync(file,original)
 await rpc('draft',{action:'delete',...master})
 assert.equal((await rpc('draft',{action:'get',...master})).draft,null)
 await ui('undo',{})
 assert.equal((await rpc('draft',{action:'get',...master})).draft.source,'ai')
 const current=await rpc('info')
 const first=await save({...base,file:current.files.find(f=>f.target==='master').id,publishAt,playlists:['PL','未作成']})
 assert.equal(first.draft.privacyStatus,'private')
 assert(automatic(first.draft).includes('節目・記念回'))
 assert.equal(first.warnings.length,1)
 const review=await ui('review',master)
 assert(review.preview.startsWith('data:image/png'))
 await save({title:'変更'})
 assert((await ui('submit',{...master,ticket:review.ticket})).error)
 await ui('undo',{})
 assert.equal((await rpc('draft',{...master,action:'get'})).draft.title,base.title)
 assert.equal(starts,0)
 const j=await submit('master')
 assert.equal(j.state,'done',JSON.stringify(j))
 assert(j.sizeMatched&&j.bytesSent===fs.statSync(file).size)
 assert.equal(j.publishAt.value,new Date(publishAt).toISOString())
 assert.equal(j.thumbnail.state,'failed')
 assert(j.playlists.every(p=>p.state==='failed'))
 assert.equal(j.captions.state,'ok')
 assert(!('uploadStatus' in seenBody)&&!('madeForKids' in seenBody)&&seenBody.embeddable)
 assert(!(await ui('review',master)).ticket)
 const repeat=await save({description:'重複確認'})
 assert(repeat.warnings.some(w=>w.includes('同じ日')))
 const update=await rpc('update',{...master,title:'新しいタイトル',privacyStatus:'private'})
 assert.equal(update.before.title,base.title)
 assert.equal(update.after.title,'新しいタイトル')
 assert.equal(starts,1)
 bad=true
 const s=await save({target:'short',title:'短編',file:short})
 assert(!('thumbnail' in s.draft))
 const failed=await submit('short')
 assert.equal(failed.state,'failed')
 assert.equal(failed.sizeMatched,false)
 console.log('PASS publish mock')
}finally{
 server.close()
 fs.rmSync(root,{recursive:true,force:true})
}
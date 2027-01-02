import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {createHash,randomUUID} from 'node:crypto'
import {config,show} from './studio-config.mjs'
const yt=config.youtube??{},lists=yt.playlists??{}
// 番組独自の分類。選んだ分類は同名の再生リストにも入る。
export const categories=yt.categories??[]
export const defaults={categoryId:'22',defaultLanguage:'ja',defaultAudioLanguage:'ja',selfDeclaredMadeForKids:false,containsSyntheticMedia:false,
 notifySubscribers:false,embeddable:true,license:'youtube',privacyStatus:'private',tags:[],description:'',publishAt:null,chapters:false}
export function ensure(ok,message){if(!ok)throw Error(message)}
export const jst=t=>new Date(Date.parse(t)+32400000).toISOString().slice(0,19)+'+09:00'
export function when(value){
 if(value===null)return null
 const match=/^(\d{4}-\d\d-\d\dT\d\d:\d\d)(:\d\d)?(?:\.000)?(?:\+09:00)?$/.exec(value)
 ensure(match,'予約は日本時間の ISO 日時で指定してください')
 const src=match[1]+(match[2]??':00')+'+09:00'
 ensure(Number.isFinite(Date.parse(src))&&jst(src)===src&&Date.parse(src)>Date.now(),'正しい未来の公開日時を指定してください')
 return src
}
export function nextMorning(){
 const now=Date.now(),day=jst(new Date(now).toISOString()).slice(0,10)
 const t=Date.parse(day+'T06:30:00+09:00')
 return jst(new Date(t<=now?t+86400000:t).toISOString())
}
export function validateText(d,errors){
 if(typeof d.title!=='string'||!d.title.trim()||Array.from(d.title).length>100||/[<>]/.test(d.title))errors.push('タイトルは1〜100文字で、< > は使えません')
 if(typeof d.description!=='string'||Buffer.byteLength(d.description)>5000||/[<>]/.test(d.description))errors.push('概要は目次を含め5000バイト以内で、< > は使えません')
 if(!Array.isArray(d.tags)||d.tags.some(s=>!s.trim()||/[<>]/.test(s))||Array.from(d.tags.join(',')).length+2*d.tags.filter(t=>t.includes(' ')).length>500)errors.push('タグの合計は区切り込み500文字以内です。空のタグは使えません')
}
export const language=s=>typeof s==='string'&&/^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/.test(s)
export function post(target,date){
 ensure(/^\d{8}$/.test(date),'原稿の日付は YYYYMMDD で指定してください')
 ensure(yt.postFolder,'投稿原稿のフォルダ youtube.postFolder が未設定です')
 const file=path.join(yt.postFolder,target==='master'?'youtube_post.txt':path.join('ショート素材',date,'shorts_post.txt'))
 let data
 try{data=fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')}catch{throw Error('投稿原稿を読み込めません')}
 const [title,...rest]=data.split(/\r?\n/)
 return {title:title.trim(),description:rest.join('\n').trim(),publishAt:date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+'T06:30:00+09:00'}
}
export function automatic(d){
 if(d.target==='short')return lists.short?[lists.short]:[]
 const names=[...(d.categories??[])]
 if(d.publishAt&&lists.monthly)names.unshift(lists.monthly.replace('{year}',d.publishAt.slice(0,4)).replace('{month}',Number(d.publishAt.slice(5,7))))
 const s=d.title?.match(new RegExp(show.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+String.raw`\s*(?:No\.?|[#＃])?\s*(\d{3,5})(?!\d)`,'i'))?.[1]
 if(lists.milestone&&s&&(+s%500===0||[-1,0,1].some(n=>[...s].slice(1).every((x,i)=>+x-s[i]===n))))names.push(lists.milestone)
 return names
}
export function resolveLists(names,all){
 const unique=new Map()
 for(const s of names){
  ensure(s.trim()&&s.length<=150,'再生リストの名前を確認してください')
  const found=all.filter(p=>p.id===s||p.name===s)
  ensure(found.length<2,'同名の再生リストがあります。ID を指定してください')
  const entry=found[0]??{name:s,id:null}
  unique.set(entry.id??entry.name,entry)
 }
 return [...unique.values()]
}
export function chapters(board,seconds){
 const rows=board?.headlines??[]
 ensure(rows.length,'番組テロップの小見出しがありません')
 const entries=new Map([[0,board.title||'オープニング']])
 for(const h of rows){
  const t=Math.floor(h.startMs/1000)
  if(t>=0&&t<seconds&&h.text)entries.set(t,h.text)
 }
 ensure(entries.size>1,'動画の範囲内に小見出しがありません')
 return [...entries].sort(([a],[b])=>a-b).map(([t,s])=>Math.floor(t/60)+':'+String(t%60).padStart(2,'0')+' '+s).join('\n')
}
export function write(file,value){
 fs.mkdirSync(path.dirname(file),{recursive:true})
 const temp=file+'.'+randomUUID()+'.tmp'
 fs.writeFileSync(temp,JSON.stringify(value),{flag:'wx',mode:0o600})
 fs.renameSync(temp,file)
}
export function read(file,fallback){
 try{return JSON.parse(fs.readFileSync(file,'utf8'))}catch(e){
  if(e.code==='ENOENT')return fallback
  throw Error('投稿履歴を読み込めません。破損の有無を確認してください')
 }
}
export const digest=data=>createHash('sha256').update(data).digest('hex')
export async function hashFile(file){
 const h=createHash('sha256')
 for await(const buf of fs.createReadStream(file))h.update(buf)
 return h.digest('hex')
}
function local(file,ext){
 ensure(typeof file==='string'&&ext.test(file)&&!/^([\\/]{2}|[a-z]{2,}:)/i.test(file),'ローカルファイルのパスを指定してください')
 const f=path.resolve(file),stat=fs.statSync(f,{throwIfNoEntry:false})
 ensure(stat?.isFile()&&stat.size>0,'ファイルが見つからないか、サイズが 0 です')
 return {path:f,stat}
}
async function probe(f,format){
 try{
  const {stdout}=await promisify(execFile)('ffprobe',['-v','error','-protocol_whitelist','file','-f',format,'-select_streams','v:0','-show_entries','stream=codec_name,width,height:stream_side_data=rotation:format=duration','-of','json',f],{windowsHide:true,timeout:15000})
  const {streams:[s],format:meta}=JSON.parse(stdout)
  let {width,height}=s
  if(s.side_data_list?.some(v=>Math.abs(v.rotation)%180===90))[width,height]=[height,width]
  return {width,height,seconds:Number(meta?.duration),codec:s.codec_name}
 }catch{throw Error('ファイルの映像を確認できません。ffprobe とファイル形式を確認してください')}
}
export async function attachment(file,kind){
 const image=kind==='thumbnail'
 const {path:f,stat}=local(file,image?/\.(png|jpe?g)$/i:/\.srt$/i)
 ensure(stat.size<=2*1024*1024,(image?'サムネイル':'字幕')+'は2MB以内です')
 const data=fs.readFileSync(f)
 let type
 if(image){
  const png=data.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))
  ensure(png||data[0]===255&&data[1]===216,'JPEG または PNG を指定してください')
  const {width,height}=await probe(f,png?'png_pipe':'jpeg_pipe')
  ensure(width>0&&width*9===height*16,'サムネイルは16:9にしてください')
  type=png?'image/png':'image/jpeg'
 }else{
  ensure(/\d+:\d\d:\d\d[,.]\d{3}\s+-->\s+\d+:\d\d:\d\d[,.]\d{3}/.test(data.toString()),'UTF-8 の SRT を指定してください')
  type='application/octet-stream'
 }
 return {data,type,hash:digest(data)}
}
// Where the finished daily videos are kept: 20261225yt.mp4 and 20261225-Short.mp4.
export const dailyFolder=yt.dailyFolder??null
export function inventory(root,dir,daily){
 const receipts=path.join(dir,'exports.json'),cache=new Map()
 const folders=[root,path.join(root,'exports'),path.join(os.homedir(),'Downloads')]
 function register(data){
  ensure(typeof data.name==='string'&&path.basename(data.name)===data.name&&/\.mp4$/i.test(data.name)&&Number.isSafeInteger(data.bytes)&&data.bytes>0,'書き出し情報が不正です')
  const all=read(receipts,[])
  const source=typeof data.source==='string'?path.basename(data.source):null
  all.unshift({name:data.name,bytes:data.bytes,source,board:data.board,created:new Date().toISOString()})
  write(receipts,all.slice(0,500))
 }
 async function inspect(file,entries=read(receipts,[])){
  const {path:f,stat}=local(file,/\.mp4$/i)
  const id=digest([f,stat.size,stat.mtimeMs].join('|')).slice(0,24)
  if(!cache.has(id))cache.set(id,probe(f,'mov').catch(e=>{cache.delete(id);throw e}))
  const {width,height,seconds}=await cache.get(id)
  ensure(seconds>0&&Number.isFinite(seconds),'動画の長さを確認できません')
  const target=width*9===height*16?'master':width*16===height*9?'short':null
  ensure(target,'動画は本編 16:9 またはショート 9:16 にしてください')
  const entry=entries.find(e=>e.name===path.basename(f)&&e.bytes===stat.size)
  const sibling=f.slice(0,-4)+'.morning.json'
  const source=entry?.source??(fs.existsSync(sibling)?sibling:null)
  return {id,target,path:f,bytes:stat.size,durationMs:Math.round(seconds*1000),width,height,exportedAt:entry?.created??stat.mtime.toISOString(),source,board:entry?.board}
 }
 async function files(extra=[]){
  const entries=read(receipts,[]),paths=new Set(extra)
  for(const folder of folders){
   if(!fs.existsSync(folder))continue
   const downloads=folder===folders[2]
   for(const name of fs.readdirSync(folder))if(/\.mp4$/i.test(name)&&(!downloads||entries.some(e=>e.name===name)))paths.add(path.join(folder,name))
  }
  // The folder holds years of videos, so only look at the latest few.
  if(daily&&fs.existsSync(daily))for(const name of fs.readdirSync(daily).filter(n=>/^20\d{6}(yt|-Short)\.mp4$/i.test(n)).sort().slice(-6))paths.add(path.join(daily,name))
  const result=[]
  for(const f of paths){
   try{const {board,...m}=await inspect(f,entries);result.push(m)}catch{}
  }
  return result.sort((a,b)=>b.exportedAt.localeCompare(a.exportedAt))
 }
 return {inspect,files,register}
}

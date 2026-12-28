import fs from 'node:fs'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {config} from './studio-config.mjs'
export const channelId=config.youtube?.channelId
// client_secret.json と token.json を置いたフォルダ
const authFolder=config.youtube?.authFolder
export const apiRoot='https://www.googleapis.com/youtube/v3/'
const fail=message=>{throw Error(message)}
export function sharedAuth(){
 let refreshing
 async function read(){
  if(!authFolder)fail('youtube.authFolder が未設定です')
  const file=path.join(authFolder,'token.json')
  let c
  try{c=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))}
  catch{fail('既存の token.json を読み込めません。authFolder の場所とドライブの接続を確認してください。')}
  if(c.token&&Date.parse(c.expiry)>Date.now()+90000)return c.token
  if(!c.client_id||!c.client_secret){
   try{const cfg=JSON.parse(fs.readFileSync(path.join(authFolder,'client_secret.json'),'utf8')).installed
    c.client_id=cfg.client_id;c.client_secret=cfg.client_secret
   }catch{fail('既存の OAuth 設定を読み込めません')}
  }
  if(!c.refresh_token)fail('共有トークンの更新情報がありません')
  let result
  try{
   const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
    body:new URLSearchParams({client_id:c.client_id,client_secret:c.client_secret,refresh_token:c.refresh_token,grant_type:'refresh_token'})})
   result=await r.json()
  }catch{fail('Google の認証サーバーに接続できません')}
  if(!result.access_token||!result.expires_in)fail('共有トークンを更新できません。認証フォルダの状態を確認してください。')
  c.token=result.access_token;c.expiry=new Date(Date.now()+result.expires_in*1000).toISOString()
  if(result.refresh_token)c.refresh_token=result.refresh_token
  const tmp=file+'.'+randomUUID()+'.tmp'
  try{fs.writeFileSync(tmp,JSON.stringify(c),{flag:'wx',mode:0o600});fs.renameSync(tmp,file)}
  catch{try{fs.unlinkSync(tmp)}catch{}fail('共有トークンの更新結果を保存できません')}
  return c.token
 }
 return ()=>refreshing??=read().finally(()=>{refreshing=null})
}
export function writableStatus(status,changes){
 const {uploadStatus,failureReason,rejectionReason,madeForKids,...base}=status
 if(changes.privacyStatus&&changes.privacyStatus!=='private'||'publishAt' in changes)delete base.publishAt
 if(changes.publishAt===null)changes={...changes,publishAt:undefined}
 return {...base,...changes}
}
export function google({auth=sharedAuth(),request=fetch,count=()=>{}}={}){
 let verified
 async function send(url,opts={},check=true,provided){
  const token=provided??await auth()
  if(check&&verified!==token)await channel(token)
  let r
  try{r=await request(url,{...opts,headers:{...opts.headers,Authorization:'Bearer '+token},redirect:'manual',signal:AbortSignal.timeout(90000)})}
  catch{throw Object.assign(Error('YouTube との通信に失敗しました'),{temporary:true})}
  if(r.ok||r.status===308)return r
  const e=await r.json().catch(()=>null)
  const reason=e?.error?.errors?.[0]?.reason
  const safe=typeof reason==='string'&&/^[a-zA-Z0-9_.-]{1,100}$/.test(reason)&&!reason.includes(token)
  throw Object.assign(Error('YouTube API '+r.status+(safe?' ・ '+reason:'')),{temporary:r.status>=500||r.status===429})
 }
 async function channel(token){
  token??=await auth()
  const r=await send(apiRoot+'channels?part=snippet,contentDetails&mine=true',{},false,token)
  count('channels.list',1)
  const {items}=await r.json()
  verified=undefined
  if(!channelId||items?.length!==1||items[0].id!==channelId)fail('認証チャンネルが設定と一致しません。処理を中止しました。')
  verified=token
  return {id:channelId,name:items[0].snippet.title,matches:true,uploads:items[0].contentDetails.relatedPlaylists.uploads}
 }
 async function api(resource,params={},body,method=body?'POST':'GET',media){
  const headers={}
  let payload
  if(media){
   if(body){
    const boundary=randomUUID()
    headers['Content-Type']='multipart/related; boundary='+boundary
    payload=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(body)+'\r\n--'+boundary+'\r\nContent-Type: '+media.type+'\r\n\r\n'),media.data,Buffer.from('\r\n--'+boundary+'--\r\n')])
   }else{headers['Content-Type']=media.type;payload=media.data}
  }else if(body){headers['Content-Type']='application/json';payload=JSON.stringify(body)}
  const root=media?'https://www.googleapis.com/upload/youtube/v3/':apiRoot
  const op=resource+'.'+({POST:'insert',PUT:'update',DELETE:'delete',GET:'list'}[method])
  count(op,op==='captions.insert'?400:method==='GET'?1:50)
  const r=await send(root+resource+'?'+new URLSearchParams(params),{method,headers,body:payload})
  if(r.status===204)return {}
  return r.json()
 }
 async function list(resource,params){
  const items=[]
  let pageToken
  do{
   const r=await api(resource,{...params,maxResults:50,...pageToken?{pageToken}:{}})
   items.push(...r.items??[]);pageToken=r.nextPageToken
  }while(pageToken)
  return items
 }
 async function video(id){
  const {items}=await api('videos',{id,part:'snippet,status,processingDetails,fileDetails'})
  const v=items?.[0]
  if(v?.snippet?.channelId!==channelId||v?.id!==id)fail('設定したチャンネルの動画を確認できません')
  return v
 }
 async function playlists(){
  return (await list('playlists',{mine:true,part:'snippet,contentDetails'})).map(p=>({id:p.id,name:p.snippet.title,count:p.contentDetails.itemCount}))
 }
 return {channel,api,send,video,playlists,list}
}

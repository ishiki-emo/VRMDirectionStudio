// The launcher uses a different loopback port each time. Store edits in its
// private library, or in the browser for a self-contained file:// studio.
const server=location.hostname==='127.0.0.1'&&/^\/[a-f0-9]{36}\/$/.test(location.pathname)
const pending=new Map()
const format='MorningMaterials/1'
export async function materialMemory(bytes){
 try{
  const digest=await crypto.subtle.digest('SHA-256',bytes)
  const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
  const route='library/materials/'+hash,key=format+'/'+hash
  const record=pending.get(hash)?.record??(server?await fetch(route).then(r=>{
   if(!r.ok)throw Error('read')
   return r.json()
  }):JSON.parse(localStorage.getItem(key)))
  if(record&&(record.format!==format||!Array.isArray(record.changes)))throw Error('format')
  const memory={hash,changes:record?.mouthOnly?undefined:record?.changes,mouth:record?.mouth,where:server?'ライブラリ':'このブラウザ',
   saveMouth(value){memory.mouth=value;return memory.save(memory.changes)},
   async save(changes){
    const record={format,changes:changes??[],mouth:memory.mouth,...(changes===undefined?{mouthOnly:true}:{})},body=JSON.stringify(record)
    if(!server){localStorage.setItem(key,body);return}
    const prior=pending.get(hash)
    const write=async()=>{
     const response=await fetch(route,{method:'POST',headers:{'X-Studio':'library','X-Replace':'yes'},body,keepalive:body.length<60000})
     if(!response.ok)throw Error('write')
    }
    const job={record,done:prior?prior.done.then(write,write):write()}
    pending.set(hash,job)
    try{await job.done}finally{if(pending.get(hash)===job)pending.delete(hash)}
   }}
  return memory
 }catch{return null}
}

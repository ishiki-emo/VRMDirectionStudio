import {settings} from '../studio-settings.js'
function timestamp(ms){
 const part=n=>String(Math.floor(ms/n)%60).padStart(2,'0')
 return part(3600000)+':'+part(60000)+':'+part(1000)+','+String(ms%1000).padStart(3,'0')
}
export function encodeSrt(cues){
 return cues.map((c,i)=>(i+1)+'\n'+timestamp(c.startMs)+' --> '+timestamp(c.endMs)+'\n'+c.text+'\n').join('\n')
}
async function save(cues,name){
 const blob=new Blob([encodeSrt(cues)],{type:'text/plain;charset=utf-8'})
 if(window.showSaveFilePicker){
  const h=await showSaveFilePicker({suggestedName:name,types:[{description:'SubRip 字幕',accept:{'text/plain':['.srt']}}]})
  const w=await h.createWritable()
  try{await w.write(blob);await w.close()}catch(e){await w.abort().catch(()=>{});throw e}
 }else{
  const a=document.createElement('a')
  a.download=name;a.href=URL.createObjectURL(blob);a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
}
async function pack(script,buffer){
 const ctx=new OfflineAudioContext(1,Math.ceil(buffer.duration*16000),16000)
 const src=ctx.createBufferSource()
 src.buffer=buffer;src.connect(ctx.destination);src.start()
 const samples=(await ctx.startRendering()).getChannelData(0)
 const header=new TextEncoder().encode(JSON.stringify({script}))
 const pcm=new Int16Array(samples.length)
 for(let i=0;i<pcm.length;i++)pcm[i]=Math.max(-32768,Math.min(32767,Math.round(samples[i]*32768)))
 return new Blob([new Uint32Array([header.length]),header,pcm])
}
export function scriptEditor($,api){
 const box=$('SrtBox'),input=$('SrtInput'),result=$('SrtResult'),script=$('Script'),list=$('SrtRows')
 const lead=$('Lead'),last=$('LastEnd')
 const report=text=>$('SrtReport').textContent=text
 let controller,rows=[],player,selected
 const name=()=>(api.project().name||api.clip()?.name?.replace(/\.[^.]+$/,'')||'Morning')+'.srt'
 const count=()=>$('TextCount').textContent=script.value.trim()?script.value.trim().split(/\n(?:[ \t　]*\n)+/).length+' 件':''
 function stop(){player?.stop();player=null}
 function back(){
  stop();input.hidden=false;result.hidden=true;list.replaceChildren();rows=[];report('');count()
 }
 $('SrtMake').onclick=()=>{
  if(!api.clip())return api.message('先にタイムラインに音声を読み込んでください。')
  api.pause()
  if(selected!==api.clip()){script.value='';selected=api.clip()}
  back();box.showModal()
 }
 $('SrtClose').onclick=()=>box.close()
 box.onclose=()=>{controller?.abort();stop()}
 $('SrtBack').onclick=back
 script.oninput=count
 async function request(route,build,receive){
  const job=controller=new AbortController()
  input.inert=true
  try{
   const body=await build()
   const r=await fetch('srt/'+route,{method:'POST',headers:{'X-Studio':'srt'},body,signal:job.signal})
   if(!r.ok)throw Error('字幕生成用のランチャーを再起動してください')
   const data=await r.json()
   if(data.error)throw Error(data.error)
   if(!job.signal.aborted)receive(data)
  }catch(e){if(!job.signal.aborted)report(e.message)}
  finally{if(controller===job){input.inert=false;controller=null}}
 }
 function setScript(data){script.value=data.script;count();report('台本を読み込みました。内容をご確認ください。')}
 $('AgentText').hidden=!settings.script
 $('AgentText').onclick=()=>request('script',()=>null,setScript)
 $('PickText').onclick=()=>$('TextFile').click()
 $('TextFile').onchange=async e=>{
  const f=e.target.files[0];e.target.value=''
  if(!f)return
  if(f.size>131072)return report('台本は128 KB 以内にしてください')
  try{setScript({script:new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())})}
  catch{report('UTF-8 の台本を選んでください')}
 }
 $('Generate').onclick=()=>{
  if(!script.value.trim()||script.value.length>24000)return report('台本は1〜24000文字で入力してください')
  report('音声を解析中です。閉じると中止します…')
  request('generate',()=>pack(script.value,api.clip().buffer),render)
 }
 const milliseconds=el=>Math.round(el.valueAsNumber*1000)
 function cues(){
  const max=Math.ceil(api.clip().buffer.duration*1000)
  return rows.map(({start,text},i)=>{
   const startMs=milliseconds(start),endMs=milliseconds(rows[i+1]?.start??last)
   if(!(startMs>=0&&endMs>startMs&&endMs<=max)||!text.value.trim()||/\n[ \t　]*\n/.test(text.value))
    throw Error((i+1)+' 件目の時刻・本文を確認してください。空行は使えません。')
   return {startMs,endMs,text:text.value.trim()}
  })
 }
 function listen(i){
  try{
   stop()
   const c=cues()[i],ctx=api.context()
   ctx.resume()
   player=ctx.createBufferSource()
   player.buffer=api.clip().buffer;player.connect(ctx.destination)
   player.start(0,c.startMs/1000,(c.endMs-c.startMs)/1000)
  }catch(e){report(e.message)}
 }
 function render(data){
  input.hidden=true;result.hidden=false
  last.value=(data.endMs/1000).toFixed(3)
  const offset=lead.valueAsNumber||0
  rows=data.rows.map((r,i)=>{
   const section=document.createElement('section')
   const text=document.createElement('textarea'),start=document.createElement('input')
   const heard=document.createElement('small'),play=document.createElement('button')
   section.className=r.review?'review':''
   text.rows=2;text.value=r.text;text.setAttribute('aria-label',(i+1)+'件目の字幕')
   start.type='number';start.step='.001';start.min='0';start.setAttribute('aria-label',(i+1)+'件目の開始秒')
   start.value=(Math.max(0,r.onsetMs-offset)/1000).toFixed(3)
   heard.textContent=(r.review?'要確認　':'')+r.score+'%　'+(r.heard||'認識なし')
   play.textContent='▶';play.title='この区間を試聴';play.onclick=()=>listen(i)
   section.append(start,text,heard,play);list.append(section)
   return {start,text,onset:r.onsetMs}
  })
  report('全 '+rows.length+' 件　読みの一致率 '+data.match+'%　要確認 '+data.rows.filter(r=>r.review).length+' 件　｜　▶ で区間試聴')
  lead.onchange=()=>{
   if(!lead.checkValidity()||!Number.isFinite(lead.valueAsNumber)){lead.value=330}
   for(const r of rows)r.start.value=(Math.max(0,r.onset-lead.valueAsNumber)/1000).toFixed(3)
   report('全件の開始時刻を認識位置から再計算しました。')
  }
 }
 lead.title='変更すると全件の開始時刻を再計算します'
 $('ApplySrt').onclick=()=>{
  try{
   const next=cues(),old=api.project().subtitles
   if(old?.length&&!confirm('現在の字幕を置き換えますか？ 同じ位置で本文が一致する行だけ装飾を引き継ぎます。\nキャンセルすると編集画面に戻ります。'))return
   const merged=next.map((c,i)=>old?.[i]?.text===c.text?{...old[i],...c}:c)
   api.apply(merged);box.close()
  }catch(e){report(e.message)}
 }
 async function output(draft){
  const status=draft?report:api.message
  try{await save(draft?cues():api.project().subtitles,name());status('SRT を保存しました。')}
  catch(e){status(e.name==='AbortError'?'保存をキャンセルしました':'保存できませんでした。'+e.message)}
 }
 $('DraftSrt').onclick=()=>output(true)
 $('SrtOut').onclick=()=>output(false)
}
import {settings} from '../studio-settings.js'
import {encodeMp4} from './encode.js'
import {masterAudio,report} from '../audio/loudness.js'

export function exportDialog($,startJob){
 const box=$('ExportBox'),status=$('ExportStatus'),bar=$('Progress'),download=$('Download')
 const size=$('Resolution'),sound=$('WithAudio'),burn=$('Burn'),direct=$('Direct')
 const normalize=$('MasterOn'),result=$('MasterResult')
 const controls=[size,sound,burn,direct,normalize,$('Encode')]
 let job,params,url
 const picker=typeof window.showSaveFilePicker==='function'
 $('DirectLabel').hidden=!picker
 direct.checked=picker
 function dimensions(){
  const ratio=params.ratio,long=Number(size.value)
  const short=Math.max(2,2*Math.round(long*Math.min(ratio,1/ratio)/2))
  return ratio>=1?[long,short]:[short,long]
 }
 function controlsState(){
  for(const el of controls)el.disabled=!!job
  if(!params.buffer)sound.disabled=true
  if(!sound.checked)normalize.disabled=true
  if(!params.hasSrt)burn.disabled=true
  bar.hidden=!job
  $('Dismiss').textContent=job?'中止':'閉じる'
 }
 function describe(){
  result.textContent=''
  normalize.disabled=!sound.checked
  const {range,start,stop,fps}=params
  const [w,h]=dimensions()
  $('Spec').textContent=range+'　'+((stop-start)/fps).toFixed(2)+' 秒\n'+w+' × '+h+'　'+fps+' fps　'+(stop-start)+' フレーム'+
   (w*9===h*16||w*16===h*9?'':'\n16:9 ではないため、YouTube 投稿の下書きには使えません。画面比率を「横 16:9」にしてください。')
  status.textContent='H.264'+(sound.checked?' ＋ AAC':' ・ 無音')+'　'+(burn.checked?'字幕あり':'字幕なし')+
   (direct.checked?'。保存先を選ぶと開始します。':'。完成後にダウンロードします。長尺ではメモリを多く使います。')
 }
 for(const el of [size,sound,burn,direct,normalize])el.onchange=describe
 function open(options){
  params=options
  sound.checked=!!params.buffer
  normalize.checked=params.mixer.normalize
  $('MasterLabel').textContent='自動補正　'+params.mixer.target+' LUFS ／ '+params.mixer.ceiling+' dBTP'
  burn.checked=params.hasSrt
  describe();controlsState();box.showModal()
 }
 function dismiss(){
  if(job)job.abort()
  else box.close()
 }
 box.oncancel=e=>{e.preventDefault();dismiss()}
 $('Dismiss').onclick=dismiss
 box.onclose=()=>{
  if(url)URL.revokeObjectURL(url)
  url=null;download.hidden=true;download.removeAttribute('href');params=null
 }
 $('Encode').onclick=async()=>{
  if(job)return
  const [width,height]=dimensions()
  const name=params.name+'.mp4'
  job=new AbortController()
  bar.value=0;controlsState()
  status.textContent='準備しています…'
  result.textContent=''
  try{
   const handle=direct.checked?await showSaveFilePicker({id:'morning-video',suggestedName:name,types:[{description:'MP4',accept:{'video/mp4':['.mp4']}}]}):null
   job.signal.throwIfAborted()
   let buffer=sound.checked?params.buffer:null
   if(buffer&&normalize.checked){
    const master=await masterAudio(buffer,params,params.mixer,(pass,pct)=>{
     bar.max=100;bar.value=pct
     status.textContent=(pass?'補正後の音量を測定中 ':'ミックスを測定中 ')+pct+'%'
    },job.signal)
    buffer=master.buffer
    result.textContent=report(master)+'\nAAC 圧縮前の推定値'
   }
   const begin=performance.now()
   const blob=await startJob(()=>encodeMp4({...params,width,height,handle,signal:job.signal,
    buffer,paintCaption:burn.checked?params.paintCaption:null,
    progress(n,count){
     bar.max=count;bar.value=n
     const remaining=Math.round((performance.now()-begin)*(count-n)/n/1000)
     status.textContent=n===count?'MP4 を仕上げています…':n+' / '+count+' フレーム　'+Math.floor(n/count*100)+'%'+(n>=15?'　残り約 '+remaining+' 秒':'')
    }
   }),[width,height])
   if(url)URL.revokeObjectURL(url)
   download.hidden=!blob
   if(blob){
    url=URL.createObjectURL(blob);download.href=url;download.download=name;download.click()
   }
   if(settings.youtube&&location.hostname==='127.0.0.1'&&/^\/[a-f0-9]{36}\/$/.test(location.pathname)){
    try{
     const bytes=(blob??await handle.getFile()).size
     await fetch('youtube/receipt',{method:'POST',headers:{'X-Studio':'youtube','Content-Type':'application/json'},
      body:JSON.stringify({name:handle?.name??name,bytes,source:params.source,board:params.board})})
    }catch{}
   }
   status.textContent=blob?'書き出しました。ダウンロードを確認してください。':handle.name+' に保存しました。'
  }catch(e){
   status.textContent=e.name==='AbortError'?'書き出しを中止しました。':'書き出せませんでした。'+e.message
  }finally{job=null;controlsState()}
 }
 return {open,get active(){return box.open}}
}

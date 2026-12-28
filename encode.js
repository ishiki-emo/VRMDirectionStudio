import {Muxer,StreamTarget,ArrayBufferTarget} from 'mp4-muxer'

const tick=()=>new Promise(resolve=>setTimeout(resolve,0))
const micros=(n,rate)=>Math.round(n*1e6/rate)

export async function encodeMp4({canvas,width,height,start,stop,fps,buffer,render,paintFX,paintCaption,handle,signal,progress}){
 if(!window.VideoEncoder||!window.VideoFrame)throw Error('WebCodecs 対応の Chrome または Edge で開いてください')
 const count=stop-start
 const video={codec:'avc1.42002a',width,height,framerate:fps,bitrate:Math.round(width*height*(fps>30?12:8)),latencyMode:'quality',avc:{format:'avc'}}
 if(Math.max(width,height)>1920){
  video.bitrate=fps>30?60000000:42000000
  const level=fps>30?'34':'33'
  for(const profile of ['6400','4d00','4200']){
   video.codec='avc1.'+profile+level
   if((await VideoEncoder.isConfigSupported(video)).supported)break
  }
 }
 if(!(await VideoEncoder.isConfigSupported(video)).supported)throw Error('この環境では H.264 を使用できません。解像度を下げてください')
 const rate=buffer?.sampleRate,channels=Math.min(2,buffer?.numberOfChannels??0)
 const audio=buffer&&{codec:'mp4a.40.2',numberOfChannels:channels,sampleRate:rate,bitrate:channels===1?96000:192000}
 if(audio&&(!window.AudioEncoder||!(await AudioEncoder.isConfigSupported(audio)).supported))
  throw Error('AAC 非対応の環境です。Windows の Chrome または Edge でお試しください')
 const output=document.createElement('canvas')
 output.width=width;output.height=height
 const ctx=output.getContext('2d',{alpha:false})
 const samples=audio?Math.round(count*rate/fps):0,first=audio?Math.round(start*rate/fps):0
 let v,a,stream,failure,frames=0,encodedAudio=0,offset=0,writes=Promise.resolve()
 function error(e){failure??=e}
 function check(){
  signal.throwIfAborted()
  if(failure)throw failure
 }
 try{
  check()
  if(handle)stream=await handle.createWritable()
  const target=stream?new StreamTarget({
   chunked:true,chunkSize:4*1024*1024,
   onData(data,position){
    const copy=data.slice()
    writes=writes.then(()=>{if(!failure)return stream.write({type:'write',position,data:copy})}).catch(error)
   }
  }):new ArrayBufferTarget()
  const mux=new Muxer({target,video:{codec:'avc',width,height,frameRate:fps},
   ...(audio?{audio:{codec:'aac',numberOfChannels:channels,sampleRate:rate}}:{}),
   fastStart:false,firstTimestampBehavior:'offset'})
  v=new VideoEncoder({error,output(chunk,meta){
   try{mux.addVideoChunk(chunk,meta);frames++}catch(e){error(e)}
  }})
  v.configure(video)
  if(audio){
   a=new AudioEncoder({error,output(chunk,meta){
    try{mux.addAudioChunk(chunk,meta);encodedAudio++}catch(e){error(e)}
   }})
   a.configure(audio)
  }
  let last=performance.now()
  for(let i=0;i<count;i++){
   check()
   // Apply the next timeline sample only after encoder backpressure has subsided.
   while(v.encodeQueueSize>3||a?.encodeQueueSize>8){await tick();check()}
   render(start+i)
   if(canvas.width!==width||canvas.height!==height)throw Error('描画サイズが変更されました')
   ctx.drawImage(canvas,0,0)
   await paintFX?.(ctx)
   paintCaption?.(ctx)
   const timestamp=micros(i,fps)
   const frame=new VideoFrame(output,{timestamp,duration:micros(i+1,fps)-timestamp})
   try{v.encode(frame,{keyFrame:i%(2*fps)===0})}finally{frame.close()}
   if(audio){
    const until=Math.round((i+1)*rate/fps)
    while(offset<until){
     const n=Math.min(1024,samples-offset)
     const data=new Float32Array(n*channels)
     if(buffer.read)buffer.read(data,first+offset,n)
     else for(let c=0;c<channels;c++)data.set(buffer.getChannelData(c).subarray(first+offset,first+offset+n),c*n)
     const block=new AudioData({format:'f32-planar',sampleRate:rate,numberOfFrames:n,numberOfChannels:channels,timestamp:micros(offset,rate),data})
     try{a.encode(block)}finally{block.close()}
     offset+=n
    }
   }
   if(performance.now()-last>60||i===count-1){
    progress(i+1,count)
    await writes;await tick();last=performance.now()
   }
  }
  check()
  await Promise.all([v.flush(),a?.flush()])
  check()
  if(frames!==count||audio&&!encodedAudio)throw Error('映像または音声に欠落があります。解像度を下げて再試行してください')
  mux.finalize();await writes;check()
  if(stream){await stream.close();stream=null;return}
  return new Blob([target.buffer],{type:'video/mp4'})
 }finally{
  if(v&&v.state!=='closed')v.close()
  if(a&&a.state!=='closed')a.close()
  await writes
  if(stream)await stream.abort().catch(()=>{})
  output.width=output.height=1
 }
}

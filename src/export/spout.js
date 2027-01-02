// 表示中の映像をランチャーへ渡し、Spout2 で OBS などへ送る。
// 画像の読み出しと通信は Worker で行い、描画を待たせない。
const local=location.hostname==='127.0.0.1'&&/^\/[a-f0-9]{36}\/$/.test(location.pathname)

function work(){
 let ws,buffer,gl,texture,canvas
 // 通信量を減らすため、動画と同じ輝度＋半分の解像度の色差へ GPU でまとめる。4 画素分を RGBA の1点に詰める
 function prepare(){
  canvas=new OffscreenCanvas(4,4)
  gl=canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false,premultipliedAlpha:false,preserveDrawingBuffer:true})
  if(!gl)throw Error('WebGL2')
  const program=gl.createProgram()
  for(const [type,code] of [[gl.VERTEX_SHADER,`#version 300 es
void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`],[gl.FRAGMENT_SHADER,`#version 300 es
precision highp float;uniform sampler2D s;out vec4 o;
vec3 at(int x,int y){return texelFetch(s,ivec2(x,y),0).rgb;}
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec2 chroma(int x,int y){vec3 c=(at(x,y)+at(x+1,y)+at(x,y+1)+at(x+1,y+1))*.25;float l=luma(c);return vec2((c.b-l)/1.8556,(c.r-l)/1.5748)+128./255.;}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);int h=textureSize(s,0).y,x=p.x*4;
 if(p.y<h)o=vec4(luma(at(x,p.y)),luma(at(x+1,p.y)),luma(at(x+2,p.y)),luma(at(x+3,p.y)));
 else{int y=(p.y-h)*2;o=vec4(chroma(x,y),chroma(x+2,y));}}`]]){
   const shader=gl.createShader(type);gl.shaderSource(shader,code);gl.compileShader(shader);gl.attachShader(program,shader)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('WebGL2')
  gl.useProgram(program)
  texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
 }
 onmessage=({data})=>{
  if(data.stop){ws?.close();return}
  if(data.url){
   ws=new WebSocket(data.url)
   ws.onmessage=e=>postMessage(JSON.parse(e.data))
   ws.onclose=()=>postMessage({type:'error',message:'送信が終了しました。ランチャーが起動しているか確認してください'})
   return
  }
  const {frame,width,height}=data
  try{
   if(!gl)prepare()
   const size=8+width*height*3/2
   if(buffer?.byteLength!==size){
    buffer=new ArrayBuffer(size)
    const head=new DataView(buffer);head.setUint32(0,width,true);head.setUint32(4,height,true)
   }
   const w=width/4,h=height*3/2
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)}
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,frame)
   gl.drawArrays(gl.TRIANGLES,0,3)
   gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(buffer,8))
   if(gl.isContextLost())throw Error('GPU')
   if(ws.readyState===1)ws.send(buffer)
  }catch(e){postMessage({type:'error',message:'映像を取り出せませんでした（'+e.message+'）'})}
  finally{frame.close()}
 }
}

export function spoutOutput(canvas,editor){
 const $=id=>document.getElementById(id)
 const box=$('spoutBox'),toggle=$('spoutToggle'),size=$('spoutSize'),rate=$('spoutRate'),text=$('spoutText'),status=$('spoutStatus')
 const doors=[$('spoutOpen'),$('tlSpout')]
 const out=document.createElement('canvas'),g=out.getContext('2d',{alpha:false})
 let worker,name='',pending=0,next=0,count=0,since=0
 function show(){
  toggle.textContent=worker?'送信を停止':'送信を開始'
  for(const b of doors){b.textContent=worker?'● Spout':'Spout';b.classList.toggle('on',!!worker)}
 }
 function stop(message=''){
  const old=worker
  old?.postMessage({stop:true});setTimeout(()=>old?.terminate(),500)
  worker=null;name='';pending=0
  out.width=out.height=1
  status.textContent=message;show()
 }
 function start(){
  const url=URL.createObjectURL(new Blob(['('+work+')()'],{type:'text/javascript'}))
  const w=worker=new Worker(url)
  URL.revokeObjectURL(url)
  status.textContent='送信を準備中…'
  w.onmessage=({data})=>{
   if(worker!==w)return
   if(data.type==='error')return stop(data.message)
   if(data.type==='ready'){name=data.name;next=0;count=0;since=performance.now();return}
   pending--;count++
  }
  w.onerror=()=>{if(worker===w)stop('送信を開始できませんでした')}
  w.postMessage({url:new URL('spout',location.href).href.replace('http:','ws:')})
  show()
 }
 toggle.onclick=()=>worker?stop('送信を停止しました'):start()
 for(const b of doors)b.onclick=()=>{b.blur();box.showModal()}
 $('spoutClose').onclick=()=>box.close()
 toggle.disabled=size.disabled=rate.disabled=text.disabled=!local
 if(!local)status.textContent='Spout 送信は Start-MorningStudio.cmd から起動すると使えます。'
 window.addEventListener('pagehide',()=>worker&&stop())
 return {
  /** 1コマ描き終えるたびに呼ぶ。間に合わないコマは送らず、ためない */
  frame(now){
   if(!name)return
   if(now-since>=1000){
    status.textContent='送信名 '+name+'　'+out.width+' × '+out.height+'　'+Math.round(count*1000/(now-since))+' コマ/秒'
    since=now;count=0
   }
   const step=1000/+rate.value
   if(pending>1||now<next-2)return
   next=Math.max(next+step,now)
   const k=+size.value/Math.max(canvas.width,canvas.height),fit=(v,n)=>Math.max(16,Math.round(v*k/n)*n)
   const width=fit(canvas.width,4),height=fit(canvas.height,2)
   if(out.width!==width||out.height!==height){out.width=width;out.height=height}
   g.imageSmoothingQuality='high'
   g.drawImage(canvas,0,0,width,height)
   if(text.checked)editor.paint(g)
   const frame=new VideoFrame(out,{timestamp:Math.round(now*1000)})
   pending++
   worker.postMessage({frame,width,height},[frame])
  }
 }
}

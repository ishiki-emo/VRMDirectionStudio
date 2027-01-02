// Spout2 送信（Windows）
// Spout は「共有テクスチャ」と「名前の一覧（共有メモリ）」の2つでできている。
// 専用の DLL を同梱せず、Windows 標準の D3D11 と共有メモリだけで同じ約束に合わせる。
import koffi from 'koffi'

const INFO=280,NAME=256,ACCESS=0xF001F,READWRITE=4,BGRA=87,R8=61
// 上に輝度、下に色差（U,V 交互、縦横半分）を並べた1枚を、共有テクスチャの色へ戻す
const HLSL=`Texture2D<float> t:register(t0);
float4 vs(uint i:SV_VertexID):SV_Position{return float4(i==1?3:-1,i==2?-3:1,0,1);}
float2 uv(int2 c,int2 s){c=clamp(c,0,s-1);return float2(t.Load(int3(c.x*2,s.y*2+c.y,0)),t.Load(int3(c.x*2+1,s.y*2+c.y,0)));}
float4 ps(float4 p:SV_Position):SV_Target{
 uint w,h;t.GetDimensions(w,h);int2 s=int2(w/2,h/3);
 float2 at=p.xy*.5-.5;int2 c=int2(floor(at));float2 f=at-c;
 float2 k=(lerp(lerp(uv(c,s),uv(c+int2(1,0),s),f.x),lerp(uv(c+int2(0,1),s),uv(c+int2(1,1),s),f.x),f.y)*255-128)/255;
 float y=t.Load(int3(int2(p.xy),0));
 return float4(saturate(float3(y+1.5748*k.y,y-.187324*k.x-.468124*k.y,y+1.8556*k.x)),1);}`
let api
function load(){
 if(api)return api
 if(process.platform!=='win32')throw Error('Spout 送信は Windows 専用です')
 const k=koffi.load('kernel32.dll'),d=koffi.load('d3d11.dll'),a=koffi.load('advapi32.dll'),c=koffi.load('d3dcompiler_47.dll')
 const f=(lib,sig)=>lib.func(sig)
 api={
  createMap:f(k,'void* __stdcall CreateFileMappingA(intptr_t file,void* attr,uint32_t protect,uint32_t hi,uint32_t lo,str name)'),
  view:f(k,'void* __stdcall MapViewOfFile(void* map,uint32_t access,uint32_t hi,uint32_t lo,size_t size)'),
  unview:f(k,'int __stdcall UnmapViewOfFile(void* view)'),
  region:f(k,'size_t __stdcall VirtualQuery(void* at,_Out_ uint8_t* info,size_t size)'),
  mutex:f(k,'void* __stdcall CreateMutexA(void* attr,int owner,str name)'),
  semaphore:f(k,'void* __stdcall CreateSemaphoreA(void* attr,int32_t initial,int32_t max,str name)'),
  releaseSemaphore:f(k,'int __stdcall ReleaseSemaphore(void* h,int32_t count,void* prev)'),
  wait:f(k,'uint32_t __stdcall WaitForSingleObject(void* h,uint32_t ms)'),
  release:f(k,'int __stdcall ReleaseMutex(void* h)'),
  close:f(k,'int __stdcall CloseHandle(void* h)'),
  device:f(d,'int32_t __stdcall D3D11CreateDevice(void* adapter,int32_t type,void* sw,uint32_t flags,void* levels,uint32_t n,uint32_t sdk,_Out_ void** device,_Out_ uint32_t* level,_Out_ void** context)'),
  compile:f(c,'int32_t __stdcall D3DCompile(str source,size_t length,str name,void* defines,void* include,str entry,str target,uint32_t a,uint32_t b,_Out_ void** code,_Out_ void** errors)'),
  reg:f(a,'int32_t __stdcall RegGetValueA(intptr_t key,str sub,str value,uint32_t flags,void* type,_Out_ uint32_t* data,_Inout_ uint32_t* size)')
 }
 const proto=s=>koffi.proto(s)
 api.com={
  query:proto('int32_t __stdcall SpoutQuery(void* self,uint8_t* iid,_Out_ void** out)'),
  release:proto('uint32_t __stdcall SpoutRelease(void* self)'),
  texture:proto('int32_t __stdcall SpoutTexture(void* self,uint8_t* desc,void* data,_Out_ void** out)'),
  handle:proto('int32_t __stdcall SpoutHandle(void* self,_Out_ uintptr_t* handle)'),
  update:proto('void __stdcall SpoutUpdate(void* self,void* texture,uint32_t sub,void* box,uint8_t* data,uint32_t row,uint32_t depth)'),
  flush:proto('void __stdcall SpoutFlush(void* self)'),
  pointer:proto('void* __stdcall SpoutPointer(void* self)'),
  length:proto('size_t __stdcall SpoutLength(void* self)'),
  shader:proto('int32_t __stdcall SpoutShader(void* self,void* code,size_t length,void* linkage,_Out_ void** out)'),
  resourceView:proto('int32_t __stdcall SpoutView(void* self,void* resource,void* desc,_Out_ void** out)'),
  set:proto('void __stdcall SpoutSet(void* self,void* shader,void* classes,uint32_t n)'),
  bind:proto('void __stdcall SpoutBind(void* self,uint32_t start,uint32_t n,void** views)'),
  target:proto('void __stdcall SpoutTarget(void* self,uint32_t n,void** views,void* depth)'),
  viewport:proto('void __stdcall SpoutViewport(void* self,uint32_t n,float* view)'),
  topology:proto('void __stdcall SpoutTopology(void* self,uint32_t type)'),
  draw:proto('void __stdcall SpoutDraw(void* self,uint32_t n,uint32_t start)')
 }
 return api
}
// COM の関数表から n 番目を呼ぶ
function call(object,n,type,...args){
 const table=koffi.decode(object,'void*'),fn=koffi.decode(table,n*8,'void*')
 return koffi.call(fn,type,object,...args)
}
const failed=(hr,what)=>{if(hr<0)throw Error(what+'（0x'+(hr>>>0).toString(16)+'）')}
// IDXGIResource 035f3ab4-482e-4e50-b41f-8a7f8bd8960b
const DXGI_RESOURCE=Buffer.from('b43a5f032e48504eb41f8a7f8bd8960b','hex')

function shader(device,entry,target,slot){
 const code=[null],errors=[null]
 failed(api.compile(HLSL,Buffer.byteLength(HLSL),'spout',null,null,entry,target,0,0,code,errors),'色変換を準備できません')
 const out=[null]
 try{failed(call(device,slot,api.com.shader,call(code[0],3,api.com.pointer),call(code[0],4,api.com.length),null,out),'色変換を準備できません')}
 finally{call(code[0],2,api.com.release)}
 return out[0]
}
function shared(name,size){
 const map=api.createMap(-1,null,READWRITE,0,size,name)
 if(!map)throw Error('Spout の共有メモリを開けません')
 const view=api.view(map,ACCESS,0,0,0)
 if(!view){api.close(map);throw Error('Spout の共有メモリを開けません')}
 // 先に別のアプリが作った場合は、その大きさに従う
 const info=Buffer.alloc(48);api.region(view,info,48)
 const bytes=Number(info.readBigUInt64LE(24)),lock=api.mutex(null,0,name+'_mutex')
 return {
  bytes,
  use(fn){
   const got=lock?api.wait(lock,200):258
   if(got!==0&&got!==0x80)throw Error('Spout の共有メモリが使用中です')
   try{return fn({
    read:(at,n)=>Buffer.from(koffi.decode(view,at,koffi.array('uint8_t',n,'Typed'))),
    write:(at,data)=>koffi.encode(view,at,koffi.array('uint8_t',data.length,'Typed'),data)
   })}finally{api.release(lock)}
  },
  close(){api.unview(view);api.close(map);if(lock)api.close(lock)}
 }
}
const text=b=>b.toString('latin1').split('\0')[0]
const padded=s=>{const b=Buffer.alloc(NAME);b.write(s,'latin1');return b}
function maximum(){
 const value=[0],size=[4]
 const ok=api.reg(-2147483647,'Software\\Leading Edge\\Spout','MaxSenders',0x10,null,value,size)===0
 return ok&&value[0]>=1&&value[0]<=1024?value[0]:64
}

export function spoutSender(requested){
 load()
 // 受信側の多くが半角の名前だけを想定している
 const wanted=String(requested).replace(/[^\x20-\x7e]/g,'').trim().slice(0,200)||'VRM Direction Studio'
 const out=[null],context=[null],level=[0]
 failed(api.device(null,1,null,0x20,null,0,7,out,level,context),'GPU を準備できません')
 const device=out[0],ctx=context[0]
 const size=maximum()*NAME
 let vs,ps,packed,input,output
 let names,active,info,texture,access,counter,name=wanted,width=0,height=0,closed=false
 const list=m=>{
  const n=Math.floor(Math.min(names.bytes,size)/NAME),all=[]
  for(let i=0;i<n;i++){const s=text(m.read(i*NAME,NAME));if(!s)break;all.push(s)}
  return {all,n}
 }
 const store=(m,all,n)=>{for(let i=0;i<n;i++){m.write(i*NAME,padded(all[i]??''));if(!all[i])break}}
 const drop=()=>{for(const o of [input,output,packed,texture])if(o)call(o,2,api.com.release);input=output=packed=texture=null}
 try{
  vs=shader(device,'vs','vs_4_0',12);ps=shader(device,'ps','ps_4_0',15)
  names=shared('SpoutSenderNames',size);active=shared('ActiveSenderName',NAME)
  names.use(m=>{
   const {all,n}=list(m)
   for(let i=1;all.includes(name);i++)name=wanted+'_'+i
   if(all.length>=n)throw Error('Spout の送信元が上限に達しています')
   // Spout 本体と同じく名前順に並べる
   all.push(name);all.sort();store(m,all,n)
  })
  info=shared(name,INFO)
  access=api.mutex(null,0,name+'_SpoutAccessMutex')
  counter=api.semaphore(null,1,0x7fffffff,name+'_Count_Semaphore')
 }catch(e){close();throw e}
 function resize(w,h){
  drop();width=height=0
  // USAGE_DEFAULT、RENDER_TARGET|SHADER_RESOURCE、MISC_SHARED
  const make=(h,format,bind,misc)=>{
   const desc=Buffer.alloc(44),t=[null]
   ;[w,h,1,1,format,1,0,0,bind,0,misc].forEach((v,i)=>desc.writeUInt32LE(v,i*4))
   failed(call(device,5,api.com.texture,desc,null,t),'共有テクスチャを作れません')
   return t[0]
  }
  const view=(resource,slot)=>{const v=[null];failed(call(device,slot,api.com.resourceView,resource,null,v),'共有テクスチャを準備できません');return v[0]}
  texture=make(h,BGRA,0x28,2);packed=make(h*3/2,R8,8,0)
  input=view(packed,7);output=view(texture,9)
  const r=[null],handle=[0]
  failed(call(texture,0,api.com.query,DXGI_RESOURCE,r),'共有テクスチャを開けません')
  try{failed(call(r[0],8,api.com.handle,handle),'共有テクスチャを公開できません')}
  finally{call(r[0],2,api.com.release)}
  width=w;height=h
  const b=Buffer.alloc(INFO)
  b.writeUInt32LE(Number(BigInt(handle[0])&0xffffffffn),0)
  b.writeUInt32LE(w,4);b.writeUInt32LE(h,8);b.writeUInt32LE(BGRA,12)
  b.write(process.execPath.slice(0,127),20,'latin1')
  info.use(m=>m.write(0,b))
  active.use(m=>{const now=text(m.read(0,NAME));if(!now)m.write(0,padded(name))})
 }
 function close(){
  if(closed)return
  closed=true
  try{names?.use(m=>{const {all,n}=list(m);store(m,all.filter(s=>s!==name),n)})}catch{}
  try{
   const next=names?.use(m=>list(m).all[0])??''
   active?.use(m=>{if(text(m.read(0,NAME))===name)m.write(0,padded(next))})
  }catch{}
  for(const m of [names,active,info])m?.close()
  for(const h of [access,counter])if(h)api.close(h)
  drop()
  for(const o of [vs,ps,ctx,device])if(o)call(o,2,api.com.release)
 }
 return {
  get name(){return name},
  /** 1コマ送る。w×h の輝度に続けて、縦横半分の U,V を交互に並べた 8bit（BT.709、0–255） */
  send(data,w,h){
   if(closed)return false
   if(!(w>=16&&h>=16&&w<=7680&&h<=7680)||w%4||h%2||data.length!==w*h*3/2)throw Error('映像の大きさが不正です')
   if(w!==width||h!==height)resize(w,h)
   const got=api.wait(access,67)
   if(got!==0&&got!==0x80)return false
   try{
    call(ctx,48,api.com.update,packed,0,null,data,w,0)
    call(ctx,33,api.com.target,1,[output],null)
    call(ctx,44,api.com.viewport,1,new Float32Array([0,0,w,h,0,1]))
    call(ctx,24,api.com.topology,4)
    call(ctx,11,api.com.set,vs,null,0);call(ctx,9,api.com.set,ps,null,0)
    call(ctx,8,api.com.bind,0,1,[input])
    call(ctx,13,api.com.draw,3,0)
    call(ctx,111,api.com.flush)
   }finally{api.release(access)}
   api.releaseSemaphore(counter,1,null)
   return true
  },
  close
 }
}

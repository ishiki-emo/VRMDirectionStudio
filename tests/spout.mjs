// 送信側とは別の D3D11 デバイスで共有テクスチャを開き、中身と一覧を確かめる。
import assert from 'node:assert/strict'
import fs from 'node:fs'
import koffi from 'koffi'
import {spoutSender} from '../server/spout.mjs'
if(process.platform!=='win32'){console.log('SKIP Spout は Windows 専用');process.exit(0)}

const k=koffi.load('kernel32.dll'),d=koffi.load('d3d11.dll')
const openMap=k.func('void* __stdcall OpenFileMappingA(uint32_t access,int inherit,str name)')
const view=k.func('void* __stdcall MapViewOfFile(void* map,uint32_t access,uint32_t hi,uint32_t lo,size_t size)')
const unview=k.func('int __stdcall UnmapViewOfFile(void* view)'),closeHandle=k.func('int __stdcall CloseHandle(void* h)')
const create=d.func('int32_t __stdcall D3D11CreateDevice(void* adapter,int32_t type,void* sw,uint32_t flags,void* levels,uint32_t n,uint32_t sdk,_Out_ void** device,_Out_ uint32_t* level,_Out_ void** context)')
function peek(name,n){
 const h=openMap(4,0,name)
 if(!h)return null
 const v=view(h,4,0,0,0),b=Buffer.from(koffi.decode(v,koffi.array('uint8_t',n,'Typed')))
 unview(v);closeHandle(h);return b
}
const names=()=>{const b=peek('SpoutSenderNames',64*256),out=[];for(let i=0;b&&i<64;i++){const s=b.toString('latin1',i*256,i*256+256).split('\0')[0];if(!s)break;out.push(s)}return out}
const P={
 open:koffi.proto('int32_t __stdcall TestOpen(void* self,void* handle,uint8_t* iid,_Out_ void** out)'),
 tex:koffi.proto('int32_t __stdcall TestTexture(void* self,uint8_t* desc,void* data,_Out_ void** out)'),
 copy:koffi.proto('void __stdcall TestCopy(void* self,void* to,void* from)'),
 map:koffi.proto('int32_t __stdcall TestMap(void* self,void* r,uint32_t sub,uint32_t type,uint32_t flags,_Out_ uint8_t* mapped)'),
 unmap:koffi.proto('void __stdcall TestUnmap(void* self,void* r,uint32_t sub)'),
 release:koffi.proto('uint32_t __stdcall TestRelease(void* self)')
}
const call=(o,n,type,...a)=>koffi.call(koffi.decode(koffi.decode(o,'void*'),n*8,'void*'),type,o,...a)
const dev=[null],ctx=[null];assert.equal(create(null,1,null,0x20,null,0,7,dev,[0],ctx),0)
// 共有テクスチャには描き終わりの合図がないので、少し待ってから読む
const receive=async name=>{await new Promise(r=>setTimeout(r,60));return read(name)}
function read(name){
 const info=peek(name,280),handle=info.readUInt32LE(0),w=info.readUInt32LE(4),h=info.readUInt32LE(8)
 assert.equal(info.readUInt32LE(12),87)
 const src=[null],copy=[null]
 assert.equal(call(dev[0],28,P.open,BigInt(handle),Buffer.from('f2aa156f08d2894e9ab4489535d34f9c','hex'),src),0)
 const desc=Buffer.alloc(44);[w,h,1,1,87,1,0,3,0,0x20000,0].forEach((v,i)=>desc.writeUInt32LE(v,i*4))
 assert.equal(call(dev[0],5,P.tex,desc,null,copy),0)
 call(ctx[0],47,P.copy,copy[0],src[0])
 const m=Buffer.alloc(16);assert.equal(call(ctx[0],14,P.map,copy[0],0,1,0,m),0)
 const at=koffi.decode(m,'void*'),pitch=m.readUInt32LE(8)
 const all=Buffer.from(koffi.decode(at,koffi.array('uint8_t',pitch*h,'Typed'))),out=Buffer.alloc(w*h*4)
 for(let y=0;y<h;y++)all.copy(out,y*w*4,y*pitch,y*pitch+w*4)
 call(ctx[0],15,P.unmap,copy[0],0);call(copy[0],2,P.release);call(src[0],2,P.release)
 return {w,h,data:out}
}
if(process.argv[2]==='--list'){console.log(JSON.stringify(names()));process.exit(0)}
if(process.argv[2]){
 // spout-studio.py から：受け取った1コマをそのまま保存する
 const {w,h,data}=read(process.argv[2]),head=Buffer.alloc(8);head.writeUInt32LE(w,0);head.writeUInt32LE(h,4)
 fs.writeFileSync(process.argv[3],Buffer.concat([head,data]));process.exit(0)
}
// なめらかな色の変化と、向き・行のずれが分かる目印
function picture(w,h,seed){
 const rgb=(x,y)=>x<w/4&&y<h/4?[240,20,30]:x>=w*3/4&&y>=h*3/4?[20,60,235]:[x/w*255,y/h*255,seed]
 const data=Buffer.alloc(w*h*3/2)
 const luma=c=>.2126*c[0]+.7152*c[1]+.0722*c[2],byte=v=>Math.max(0,Math.min(255,Math.round(v)))
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const c=rgb(x,y);data[y*w+x]=byte(luma(c))
  if(!(x&1||y&1)){const l=luma(c),i=w*h+(y>>1)*w+x;data[i]=byte((c[2]-l)/1.8556+128);data[i+1]=byte((c[0]-l)/1.5748+128)}
 }
 return {data,rgb,w,h}
}
function same(r,p){
 assert.deepEqual([r.w,r.h],[p.w,p.h])
 for(let y=1;y<p.h;y+=5)for(let x=1;x<p.w;x+=7){
  // 目印の境目は色差が混ざるので除く
  if(Math.min(Math.abs(x-p.w/4),Math.abs(x-p.w*3/4))<4||Math.min(Math.abs(y-p.h/4),Math.abs(y-p.h*3/4))<4)continue
  const i=(y*p.w+x)*4,c=p.rgb(x,y)
  for(let k=0;k<3;k++)assert(Math.abs(r.data[i+2-k]-c[k])<=5,`${x},${y} ${[...r.data.subarray(i,i+4)]} ${c}`)
  assert.equal(r.data[i+3],255)
 }
}

const before=names(),title='VDS Test '+process.pid
const a=spoutSender(title),b=spoutSender(title)
try{
 assert.equal(a.name,title);assert.equal(b.name,title+'_1')
 assert(names().includes(a.name)&&names().includes(b.name))
 let image=picture(1280,720,30);assert(a.send(image.data,1280,720));same(await receive(a.name),image)
 // 大きさを変えても続けて受け取れる。端数の幅も崩れない
 image=picture(404,722,90);assert(a.send(image.data,404,722));same(await receive(a.name),image)
 const other=picture(1920,1080,200);assert(b.send(other.data,1920,1080));same(await receive(b.name),other);same(await receive(a.name),image)
 const t=performance.now();for(let i=0;i<60;i++)b.send(other.data,1920,1080);console.log('1080p',((performance.now()-t)/60).toFixed(2),'ms')
 for(const [w,h] of [[400,722],[4,4],[402,722]])assert.throws(()=>a.send(image.data,w,h))
}finally{a.close();b.close()}
assert.deepEqual(names(),before)
assert.equal(a.send(Buffer.alloc(4),1,1),false)
console.log('PASS shared texture, resize, two senders, names and cleanup')

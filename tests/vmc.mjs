import assert from 'node:assert/strict'
import dgram from 'node:dgram'
import {EventEmitter,once} from 'node:events'
import {Quaternion,Vector3} from 'three'
import {parseOsc,vmcState,startVmcBridge} from '../motion/vmcBridge.mjs'
import {boneName,toVrm,blendNames} from '../motion/tracking/vmc.js'

const str=s=>{const b=Buffer.from(s+'\0');return Buffer.concat([b,Buffer.alloc((4-b.length%4)%4)])}
const msg=(address,...v)=>Buffer.concat([str(address),str(','+v.map(x=>typeof x==='string'?'s':'f').join('')),...v.map(x=>{
 if(typeof x==='string')return str(x)
 const b=Buffer.alloc(4);b.writeFloatBE(x);return b})])
const bundle=(...m)=>Buffer.concat([str('#bundle'),Buffer.alloc(8),...m.flatMap(x=>{const n=Buffer.alloc(4);n.writeInt32BE(x.length);return [n,x]})])

// 解析：単体、入れ子のバンドル、壊れたパケット
const bone=msg('/VMC/Ext/Bone/Pos','Head',0,1.5,0,0,0,0,1)
assert.deepEqual(parseOsc(bone),[['/VMC/Ext/Bone/Pos','Head',0,1.5,0,0,0,0,1]])
assert.equal(parseOsc(bundle(bone,bundle(bone))).length,2)
for(let i=0;i<bone.length;i++)assert(Array.isArray(parseOsc(bone.subarray(0,i))))
for(let i=0;i<2000;i++)parseOsc(Buffer.from(Array.from({length:Math.random()*90|0},()=>Math.random()*256)))

// 表情は Apply でまとめて反映。異常値は捨てる
const s=vmcState()
s.accept(parseOsc(msg('/VMC/Ext/Blend/Apply')),0);s.take(0)
s.accept(parseOsc(msg('/VMC/Ext/Blend/Val','Joy',.5)),10)
assert.deepEqual(s.take(20).blend,{})
s.accept(parseOsc(msg('/VMC/Ext/Blend/Apply')),30)
assert.deepEqual(s.take(30).blend,{Joy:.5})
assert.equal(s.take(31),null)
s.accept(parseOsc(msg('/VMC/Ext/Bone/Pos','Head',0,0,0,NaN,0,0,1)),40)
s.accept(parseOsc(msg('/VMC/Ext/Bone/Pos','Head',0,0,0,0,0,0,9)),40)
assert.equal(s.take(41),null)

// 名前
assert.equal(boneName('LeftUpperArm'),'leftUpperArm')
assert.equal(boneName('LeftThumbProximal'),'leftThumbMetacarpal')
assert.equal(boneName('RightThumbIntermediate'),'rightThumbProximal')
assert.equal(boneName('RightThumbDistal'),'rightThumbDistal')
assert.equal(boneName('LeftIndexProximal'),'leftIndexProximal')
const map=blendNames(['happy','aa','blinkLeft','Custom','Joy2'])
assert.deepEqual(['Joy','A','Blink_L','custom','Fun'].map(map),['happy','aa','blinkLeft','Custom',undefined])

// 座標：Unity（前 +Z、右 +X）での動きが、VRM の前・右でも同じ意味になる
const unity=(axis,deg)=>{const a=deg*Math.PI/360,v=new Vector3(...axis).multiplyScalar(Math.sin(a));return [v.x,v.y,v.z,Math.cos(a)]}
for(const [vrm0,front,right] of [[true,[0,0,-1],[1,0,0]],[false,[0,0,1],[-1,0,0]]]){
 const f=new Vector3(...front),r=new Vector3(...right)
 // Unity の +Y 回転は右を向く
 assert(f.clone().applyQuaternion(toVrm(unity([0,1,0],90),vrm0,new Quaternion())).distanceTo(r)<1e-6)
 // +X 回転はおじぎ
 assert(f.clone().applyQuaternion(toVrm(unity([1,0,0],90),vrm0,new Quaternion())).distanceTo(new Vector3(0,-1,0))<1e-6)
 // +Z 回転は頭が左へ倒れる
 assert(new Vector3(0,1,0).applyQuaternion(toVrm(unity([0,0,1],90),vrm0,new Quaternion())).distanceTo(r.clone().negate())<1e-6)
}

// 実際の UDP で受け、切断でポートを返す
class Socket extends EventEmitter{readyState=1;bufferedAmount=0;sent=[];send(d){this.sent.push(JSON.parse(d));this.emit('sent')}close(){this.readyState=3;this.emit('close')}terminate(){this.close()}}
const port=42000+Math.floor(Math.random()*9000)
const ws=new Socket();startVmcBridge(ws,{port,lan:false});await once(ws,'sent')
assert.deepEqual(ws.sent[0],{type:'status',port,lan:false})
const busy=new Socket();startVmcBridge(busy,{port,lan:false});await once(busy,'sent')
assert.equal(busy.sent[0].type,'error');assert(busy.sent[0].message.includes('使用中'))
const udp=dgram.createSocket('udp4');udp.send(bundle(bone,msg('/VMC/Ext/Blend/Val','A',1),msg('/VMC/Ext/Blend/Apply')),port,'127.0.0.1')
await once(ws,'sent')
assert.deepEqual(ws.sent[1],{type:'frame',bones:{Head:[0,1.5,0,0,0,0,1]},blend:{A:1}})
ws.close();udp.close()
await new Promise(r=>setTimeout(r,50))
const again=new Socket();startVmcBridge(again,{port,lan:false});await once(again,'sent')
assert.equal(again.sent[0].type,'status');again.close()
console.log('PASS OSC, bad packets, names, axes, UDP, busy port and release')

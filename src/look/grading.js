import {Data3DTexture,DataUtils,HalfFloatType,LinearFilter,RGBAFormat,Vector3,Vector4} from 'three'
import {airControls,airUniforms,airShader,setAir,validPalette} from './atmosphere.js'
import {aerialControls} from './aerial.js'
import {giControls} from './indirect.js'

export const wheels=['Lift','Gamma','Gain','Offset']
export const actorControls={
 actorFill:['影の明るさ',0,100,0],actorPaint:['固有色を残す',0,100,0],
 actorColor:['色の鮮やかさ',-50,80,0],actorBlush:['血色',0,100,0]
}
export const actorLooks={
 'OFF':[0,0,0,0],'朝アニメ':[56,42,17,46],'淡彩':[71,63,-12,29],'くっきり':[30,54,34,32]
}
export const mistControls={
 diffusion:['強さ',0,100,0],mistRadius:['広がり',0,100,48],mistThreshold:['明部のしきい値',0,100,45]
}
export const controls={
 ...giControls,
 ...aerialControls,
 ...airControls,
 ...actorControls,
 ...mistControls,
 exposure:['露出',-3,3,0,.01],temp:['色温度',-100,100,0],tint:['ティント',-100,100,0],
 contrast:['コントラスト',0,200,100],pivot:['ピボット',0,100,50],
 highs:['ハイライト',-100,100,0],shadows:['シャドウ',-100,100,0],
 sat:['彩度',0,200,100],vibrance:['自然な彩度',-100,100,0],
 black:['黒レベル',-100,100,0],white:['白レベル',-100,100,0],mix:['LUT 強度',0,100,100]
}
// IDs match the original 3DMovieStudio look settings. Grade files without
// this field were rendered with ACES and must keep that transform.
export const toneProfiles={
 neutral:[1,'PBR Neutral','素材の色を生かし、明るい部分をなだらかに圧縮。旧スタジオの標準。'],
 aces:[0,'ACES Filmic','従来の Morning Studio。映画調の強いコントラスト。'],
 agx:[2,'AgX','明るい空や逆光の階調を残し、ハイライトを穏やかに。'],
 reinhard:[3,'Reinhard','高輝度を緩やかに抑えた柔らかな階調。'],
 cineon:[4,'Cineon','暗部を引き締めるフィルム調。'],
 linear:[5,'Linear ・ 圧縮なし','明るさをそのまま表示し、上限を超えた色は白飛びします。']
}
export const neutral=Object.fromEntries(Object.entries(controls).map(([k,v])=>[k,v[3]]))
const optional={...giControls,...aerialControls,...mistControls,...actorControls,...airControls}
const basic=Object.keys(controls).filter(k=>k!=='mix'&&!Object.hasOwn(optional,k))
for(const w of wheels)neutral[w]=[0,0,0]
const range=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b
const vector=(v,a,b)=>Array.isArray(v)&&v.length===3&&v.every(x=>range(x,a,b))
function fail(){throw Error('カラー設定または LUT の形式・値が不正です')}
export function validateGrade(g){
 if(g===undefined)return
 if(!g||Object.keys(g).some(k=>k!=='lut'&&k!=='airPalette'&&k!=='toneMapping'&&!Object.hasOwn(neutral,k)))fail()
 if(g.toneMapping!==undefined&&(typeof g.toneMapping!=='string'||!Object.hasOwn(toneProfiles,g.toneMapping)))fail()
 if(g.airPalette!==undefined&&!validPalette(g.airPalette))fail()
 for(const [k,[,a,b]] of Object.entries(controls)){
  if(Object.hasOwn(optional,k)&&g[k]===undefined)continue
  if(!range(g[k],a,b)||k==='giHQ'&&!Number.isInteger(g[k]))fail()
 }
 for(const w of wheels)if(!vector(g[w],-1,1)||Math.hypot(...g[w].slice(0,2))>1.00001)fail()
 if(g.lut!==undefined)decode(g.lut)
}
export function parseCube(raw,name){
 let n,low=[0,0,0],high=[1,1,1],data,count=0
 for(const line of raw.split(/\r?\n/)){
  const s=line.split('#')[0].trim()
  if(!s)continue
  const [tag,...args]=s.split(/\s+/)
  if(tag==='TITLE')continue
  if(tag==='DOMAIN_MIN'){low=args.map(Number);continue}
  if(tag==='DOMAIN_MAX'){high=args.map(Number);continue}
  if(tag==='LUT_1D_SIZE')throw Error('3D LUT（.cube）を選んでください。1D には未対応です')
  if(tag==='LUT_3D_SIZE'){
   if(n||args.length!==1||!Number.isInteger(+args[0])||!range(+args[0],2,65))throw Error('3D LUT は 2〜65 格子に対応しています')
   n=+args[0];data=new Uint16Array(n**3*4);continue
  }
  const values=[+tag,...args.map(Number)]
  if(!data||count>=data.length||!vector(values,-65504,65504))fail()
  for(const v of values)data[count++]=DataUtils.toHalfFloat(v)
  data[count++]=15360
 }
 if(!data||count!==data.length)fail()
 const bytes=new Uint8Array(data.buffer)
 let binary=''
 for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384))
 const lut={name,n,low,high,data:btoa(binary)}
 decode(lut)
 return lut
}
function decode(lut){
 if(!lut)fail()
 const {n,low,high,name,data}=lut
 if(!Number.isInteger(n)||!range(n,2,65)||!vector(low,-65504,65504)||!vector(high,-65504,65504)||
  low.some((v,i)=>high[i]-v<.00001)||typeof name!=='string'||name.length>512||typeof data!=='string'||data.length!==4*Math.ceil(n**3*8/3))fail()
 const binary=atob(data)
 if(binary.length!==n**3*8)fail()
 const values=new Uint16Array(Uint8Array.from(binary,x=>x.charCodeAt(0)).buffer)
 if(values.some(v=>(v&31744)===31744))fail()
 return values
}
// Display-referred sRGB, red coordinate changes fastest in .cube files.
export const gradeShader=airShader+`
uniform bool grading;
uniform float divider,gradeEV;
uniform vec3 liftRGB,gammaRGB,gainRGB,offsetRGB;
uniform vec4 balance,tones,chroma;
uniform highp sampler3D gradeLut;
uniform vec3 domainMin,domainMax;
uniform float cubeSize;
vec3 graded(vec3 c){
 const vec3 luma=vec3(.2126,.7152,.0722);
 c*=exp2(vec3(balance.x+balance.y,-balance.y,-balance.x+balance.y));
 c=(c-balance.w)*balance.z+balance.w;
 float y=dot(c,luma);
 c+=tones.x*(1.-smoothstep(0.,.62,y))*smoothstep(-.08,.22,y)+tones.y*smoothstep(.38,1.,y);
 c=mix(vec3(tones.z),vec3(1.+tones.w),c);
 c=(c*(1.-liftRGB)+liftRGB)*gainRGB;
 c=pow(max(vec3(0.),c),gammaRGB)+offsetRGB;
 float spread=max(max(c.r,c.g),c.b)-min(min(c.r,c.g),c.b);
 c=mix(vec3(dot(c,luma)),c,chroma.x*(1.+chroma.y*(1.-smoothstep(0.,.8,spread))));
 if(cubeSize>1. && chroma.z>0.){
  vec3 uv=clamp((c-domainMin)/(domainMax-domainMin),0.,1.);
  c=mix(c,texture(gradeLut,(uv*(cubeSize-1.)+.5)/cubeSize).rgb,chroma.z);
 }
 return clamp(c,0.,1.);
}
`
export function colorPipeline(){
 const u=airUniforms()
 u.toneProfile={value:0}
 u.aerial={value:new Vector4(1,0,3,35)}
 u.depthColor={value:false}
 u.mist={value:new Vector3()}
 for(const k of ['liftRGB','gammaRGB','gainRGB','offsetRGB','domainMin','domainMax'])u[k]={value:new Vector3()}
 for(const k of ['balance','tones','chroma'])u[k]={value:new Vector4()}
 Object.assign(u,{grading:{value:false},divider:{value:0},gradeEV:{value:1},gradeLut:{value:null},cubeSize:{value:0}})
 let loaded
 function apply(g=neutral,bypass=false,split=0){
  u.toneProfile.value=bypass?0:toneProfiles[g.toneMapping??'aces'][0]
  setAir(u,g,bypass)
  u.aerial.value.set((g.backgroundSat??100)/100,(g.distanceFade??0)/100,g.fadeStart??3,g.fadeRange??35)
  u.depthColor.value=!bypass&&(u.aerial.value.x!==1||u.aerial.value.y>0)
  const lut=g.lut
  if(lut!==loaded){
   const values=lut&&decode(lut)
   u.gradeLut.value?.dispose()
   u.gradeLut.value=null;u.cubeSize.value=0
   if(lut){
    const tex=new Data3DTexture(values,lut.n,lut.n,lut.n)
    tex.type=HalfFloatType;tex.format=RGBAFormat
    tex.minFilter=tex.magFilter=LinearFilter;tex.needsUpdate=true
    u.gradeLut.value=tex;u.cubeSize.value=lut.n
    u.domainMin.value.fromArray(lut.low);u.domainMax.value.fromArray(lut.high)
   }
   loaded=lut
  }
  u.mist.value.set((g.diffusion??0)/100,(g.mistRadius??neutral.mistRadius)/100,(g.mistThreshold??neutral.mistThreshold)/100)
  u.grading.value=!bypass&&(!!(lut&&g.mix)||u.mist.value.x>0||basic.some(k=>g[k]!==neutral[k])||wheels.some(w=>g[w].some(Boolean)))
  u.divider.value=split;u.gradeEV.value=2**g.exposure
  u.balance.value.set(g.temp*.004,g.tint*.002,g.contrast/100,g.pivot/100)
  u.tones.value.set(g.shadows*.003,g.highs*.003,g.black*.0025,g.white*.0025)
  u.chroma.value.set(g.sat/100,g.vibrance/100,g.mix/100,0)
  for(const w of wheels){
   const [x,y,v]=g[w]
   const rgb=[x,-.5*x-.8660254*y,-.5*x+.8660254*y]
   const Y=rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722
   const values=rgb.map(a=>v+(a-Y)*.65)
   u[w.toLowerCase()+'RGB'].value.fromArray(values.map(a=>w==='Gain'?2**a:w==='Gamma'?2**(-a):a*(w==='Lift'?.26:.32)))
  }
 }
 return {uniforms:u,apply}
}

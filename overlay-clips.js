// type -> label, accent, anchor, count. Offsets are in percent of the frame.
export const catalog={
 focus:['集中線','#fff9de','face',82],
 speed:['スピード線','#d6faff','screen',42],
 shock:['びっくり Σ','#ffdc42','right',1],
 surprise:['！？','#ffcf3d','left',1],
 anger:['怒り','#ff4848','right',1],
 sweat:['汗','#59d8ff','right',3],
 gloom:['ガーン','#52609f','face',16],
 spiral:['ぐるぐる','#d7bbff','head',2],
 sparkle:['キラキラ','#fff297','face',10],
 heart:['ハート','#ff6798','left',4],
 note:['音符','#65f5e0','right',4],
 confetti:['紙吹雪','#ffce55','screen',84],
 lensFlash:['眼鏡キラーン','#cceeff','face',1]
}
// Entrance / exit and the movement while a media clip stays on screen.
export const enters={none:'なし',pop:'ポンッ',slide:'横から',drop:'上から',spin:'くるっと'}
export const idles={none:'なし',float:'ふわふわ',sway:'ゆらゆら',pulse:'ぷくぷく',hop:'ぴょこぴょこ'}
export const anchors={screen:'画面固定',head:'頭の上',left:'顔の左',right:'顔の右',face:'顔中心'}
export const ranges={
 x:[-100,100,0,'横位置'],y:[-100,100,0,'縦位置'],size:[20,300,100,'サイズ'],
 rotation:[-180,180,0,'回転'],opacity:[0,100,100,'不透明度'],speed:[10,400,100,'速度'],count:[1,200,1,'個数']
}
export const overlaySchema={
 type:{type:'string',enum:[...Object.keys(catalog),'media']},anchor:{type:'string',enum:Object.keys(anchors)},
 startMs:{type:'integer',minimum:0,maximum:3600000},endMs:{type:'integer',minimum:1,maximum:3601000},
 lane:{type:'integer',minimum:1,maximum:4},color:{type:'string',pattern:'^#[a-fA-F0-9]{6}$'},
 hold:{type:'number',minimum:0,maximum:85,description:'lensFlash only, percent of clip at full brightness'},
 closeEyes:{type:'boolean',description:'lensFlash only, blink during peak brightness'},
 asset:{type:'integer',minimum:1,maximum:Number.MAX_SAFE_INTEGER},loop:{type:'boolean'},fade:{type:'integer',minimum:0,maximum:5000},
 enter:{type:'string',enum:Object.keys(enters),description:'media only, entrance 0.45s'},exit:{type:'string',enum:Object.keys(enters),description:'media only, exit 0.3s'},
 idle:{type:'string',enum:Object.keys(idles),description:'media only, movement while visible'}
}
for(const [k,[minimum,maximum,,description]] of Object.entries(ranges))overlaySchema[k]={type:'number',minimum,maximum,description}
overlaySchema.count.type='integer'
overlaySchema.size.minimum=1
const mediaKeys=['asset','loop','fade','enter','exit','idle']
const optional=['hold','closeEyes','enter','exit','idle']
export function checkOverlay(c,stored=false){
 if(!c||!['type','startMs','endMs'].every(k=>Object.hasOwn(c,k))||c.endMs<=c.startMs)throw Error('FX の種類・開始・終了時刻を確認してください')
 const media=c.type==='media'
 if((c.hold!==undefined||c.closeEyes!==undefined)&&c.type!=='lensFlash')throw Error('発光中の設定は眼鏡キラーン専用です')
 if(media&&(!c.asset||c.lane!==undefined&&c.lane<3)||!media&&(c.lane>2||mediaKeys.some(k=>Object.hasOwn(c,k))))throw Error('素材は素材トラック、FX は FX トラックを指定してください')
 for(const [k,v] of Object.entries(c)){
  if(stored&&k==='director'&&v===true&&c.source==='ai'&&!media)continue
  if(stored&&k==='source'&&['manual','ai'].includes(v))continue
  if(k==='loop'||k==='closeEyes'){
   if(typeof v!=='boolean')throw Error('FX のオン・オフ指定が不正です')
   continue
  }
  const f=overlaySchema[k]
  if(!Object.hasOwn(overlaySchema,k)||(f.enum?!f.enum.includes(v):f.pattern?typeof v!=='string'||!/^#[a-fA-F0-9]{6}$/.test(v):
    !Number.isFinite(v)||v<f.minimum||v>f.maximum||f.type==='integer'&&!Number.isInteger(v)))throw Error('FX の指定が不正です ・ '+k)
 }
 if(stored&&(!c.source||Object.keys(overlaySchema).some(k=>!optional.includes(k)&&(media||!mediaKeys.includes(k))&&!Object.hasOwn(c,k))))throw Error('FX 設定が不足しています')
}
export function validateOverlays(clips=[]){
 if(!Array.isArray(clips)||clips.length>500)throw Error('FX は500件以内にしてください')
 for(const c of clips)checkOverlay(c,true)
 const ends=[0,0,0,0,0]
 for(const c of [...clips].sort((a,b)=>a.startMs-b.startMs)){
  if(c.startMs<ends[c.lane])throw Error('同じ FX トラックの時間が重なっています')
  ends[c.lane]=c.endMs
 }
}
export function makeClip(c,source,actor){
 checkOverlay(c)
 const defaults=Object.fromEntries(Object.entries(ranges).map(([k,v])=>[k,v[2]]))
 if(c.type==='media')return {...defaults,size:30,color:'#ffffff',anchor:'screen',lane:3,loop:true,fade:0,...c,source}
 const [,color,anchor,count]=catalog[c.type]
 if(c.type==='lensFlash'&&!actor)throw Error('眼鏡キラーンには VRM が必要です')
 return {...defaults,color,count,anchor:actor?anchor:'screen',lane:1,...c,source}
}
export function batch(p,{mode='add',clips=[]}){
 const next=(p.overlays??[]).filter(c=>mode==='add'||c.source==='manual')
 for(const item of clips){
  if(item.endMs>Math.ceil(p.length*1000/p.fps))throw Error('FX がプロジェクトの長さを超えます')
  if(!p.actor&&item.anchor&&item.anchor!=='screen')throw Error('頭部追従には VRM が必要です')
  if(item.type==='media'&&!p.assets?.some(a=>a.id===item.asset))throw Error('素材番号を確認してください')
  next.push(makeClip(item,'ai',p.actor))
 }
 validateOverlays(next)
 return next
}

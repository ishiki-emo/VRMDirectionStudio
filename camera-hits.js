// Label, suggested duration (ms), use, optional direction switch.
export const hitGroups={
 '基本':{
  in:['瞬間 IN',400,'一語だけ強調して戻す'],
  out:['瞬間 OUT',400,'一瞬引いて意外性を出す'],
  drop:['ガクッ',400,'縦に落として傾ける'],
  shake:['左右ブレ',400,'短い横揺れで動揺を見せる']
 },
 'ズーム':{
  crash:['ドン寄り',400,'急接近して反動で止まる。決め台詞に'],
  double:['二段寄り',650,'一度止めて、さらに寄る。畳みかけに'],
  bounce:['ぷるん',650,'弾んで着地。かわいい発見や挨拶に'],
  recoil:['引いてドン',650,'少し引いてから飛び込む。強いツッコミに'],
  creep:['じわ寄り',1600,'ゆっくり迫り、最後に戻す。振りや内緒話に'],
  deadpan:['スンッと引く',1000,'大きく引いて間を残す。肩透かしのオチに']
 },
 'リアクション':{
  impact:['ズドン',400,'縦の衝撃と寄りを重ねる。重大発表に'],
  rumble:['地響き',1000,'不規則な低い揺れが収まる。大事件に'],
  tremor:['プルプル',650,'細かい震えが増して止まる。緊張や我慢に'],
  hop:['ぴょん',650,'高く跳ねて小さく跳ね返る。喜びに'],
  dutch:['首かしげ',1000,'斜めで一拍止める。疑問や違和感に',true],
  dizzy:['くらくら',1600,'左右にゆっくり傾きながら揺れる。困惑に',true]
 },
 '転換・3D':{
  whip:['振りパン',400,'横に素早く振り抜く。話題転換に',true],
  whipY:['振りチルト',400,'縦に振り抜く。場面の切り替えに',true],
  twist:['ひねりズーム',650,'回転しながら寄って反転。勢いのある登場に',true],
  arc:['回り込み',1000,'顔を軸に横へ回って戻る。別角度の表情に',true],
  crane:['見下ろし',1000,'顔を軸に上昇。反転であおり構図に',true],
  dolly:['ドリーズーム',1600,'顔の大きさを保ち背景の遠近感を変える。驚きに',true]
 }
}
export const hitInfo=Object.assign({},...Object.values(hitGroups))
export const hits=Object.fromEntries(Object.entries(hitInfo).map(([id,[name]])=>[id,name]))
const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)}
const envelope=(t,rise,release)=>smooth(t/rise)*(1-smooth((t-release)/(1-release)))

// Fractional time and signed zoom amplitude at the accent.
export const landings={in:[0,.52],out:[0,-.37],crash:[.16,.65],double:[.55,.64],
 bounce:[.17,.34*(1-Math.exp(-8*.17)*Math.cos(16*.17))],recoil:[.4,.61],
 creep:[.8,.46],deadpan:[.45,-.41],twist:[.5,.48]}
export const aimRanges={x:[10,90],y:[10,90],size:[15,150],roll:[-30,30]}
function validAim(h){
 return h.aim===undefined||h.aim&&Object.hasOwn(landings,h.type)&&Object.entries(aimRanges).every(([key,[a,b]])=>{
  const v=h.aim[key]
  return Number.isInteger(v)&&v>=a&&v<=b
 })
}

export function validateHits(list=[]){
 if(!Array.isArray(list)||list.length>1000||list.some(h=>!h||typeof h.type!=='string'||!Object.hasOwn(hits,h.type)||
  !validAim(h)||h.reverse!==undefined&&typeof h.reverse!=='boolean'||
  !Number.isInteger(h.startMs)||h.startMs<0||h.startMs>3600000||!Number.isInteger(h.endMs)||
  h.endMs<=h.startMs||h.endMs-h.startMs>2000||!Number.isInteger(h.strength)||h.strength<1||h.strength>100))
  throw Error('カメラ効果の種類・時間・強さを確認してください')
}

// One-shot impulses are evaluated on the timeline clock, independently
// of the underlying key interpolation and persistent handheld settings.
export function hitAt(list,ms){
 let zoom=0,pitch=0,yaw=0,roll=0,active=false
 let arc=0,crane=0,dolly=0,blurX=0,blurY=0
 let landing
 for(const h of list??[]){
  if(ms<h.startMs||ms>=h.endMs)continue
  active=true
  const t=(ms-h.startMs)/(h.endMs-h.startMs),s=h.strength/100
  const u=Math.max(0,(t-.16)/.84),hold=s*(1-u*u*(3-2*u))
  const kick=s*(1-t)**2
  const dir=h.reverse?-1:1
  const wave=Math.sin(Math.PI*t)
  const spring=1-Math.exp(-8*t)*Math.cos(16*t)
  const before=zoom
  if(h.type==='in')zoom+=hold*.52
  if(h.type==='out')zoom-=hold*.37
  if(h.type==='drop'){
   pitch-=kick*.065*Math.cos(10*t)
   roll+=kick*.082*Math.cos(10*t+.4)
  }
  if(h.type==='shake'){
   yaw+=kick*.068*Math.cos(15*t)
   roll-=kick*.051*Math.cos(15*t+.25)
  }
  switch(h.type){
   case 'crash':zoom+=s*(.65*smooth(t/.16)-.24*smooth((t-.16)/.19))*(1-smooth((t-.67)/.33));break
   case 'double':zoom+=s*(.27*smooth(t/.09)+.37*smooth((t-.39)/.09))*(1-smooth((t-.78)/.22));break
   case 'bounce':zoom+=s*.34*spring*(1-smooth((t-.6)/.4));pitch+=.042*kick*Math.sin(16*t);break
   case 'recoil':zoom+=s*(.85*smooth((t-.19)/.18)-.24*smooth(t/.13))*(1-smooth((t-.66)/.34));break
   case 'creep':zoom+=s*.46*envelope(t,.79,.83);break
   case 'deadpan':zoom-=s*.41*envelope(t,.12,.88);break
   case 'impact':zoom+=kick*.29;pitch+=kick*.085*Math.cos(24*t);yaw+=kick*.028*Math.sin(32*t);break
   case 'rumble':{
    const a=s*envelope(t,.1,.46)
    pitch+=a*(.027*Math.sin(37*t)+.013*Math.sin(56*t))
    yaw+=a*.023*Math.sin(29*t+.7);roll+=a*.028*Math.sin(19*t)
    break
   }
   case 'tremor':yaw+=s*.026*wave*Math.sin(44*t);zoom+=s*.14*wave;roll+=s*.018*wave*Math.cos(41*t);break
   case 'hop':pitch-=s*.092*(t<.62?Math.sin(Math.PI*t/.62):.28*Math.sin(Math.PI*(t-.62)/.38));zoom+=s*.12*wave;break
   case 'dutch':roll+=dir*s*.26*envelope(t,.28,.76);zoom+=s*.13*wave;break
   case 'dizzy':roll+=dir*s*.22*wave*Math.sin(11*t);pitch+=s*.043*wave*Math.cos(11*t);break
   case 'whip':case 'whipY':{
    const swing=dir*s*.17*wave*Math.sin(2*Math.PI*t)
    const blur=s*.055*wave**6
    if(h.type==='whip'){yaw+=swing;blurX+=blur}
    else{pitch+=swing;blurY+=blur}
    break
   }
   case 'twist':roll+=dir*s*.32*wave*Math.sin(2*Math.PI*t);zoom+=s*.48*wave**2;break
   case 'arc':arc+=dir*s*.52*envelope(t,.46,.6);break
   case 'crane':crane+=dir*s*.32*envelope(t,.4,.64);break
   case 'dolly':dolly+=dir*s*.55*envelope(t,.57,.74);break
  }
  if(h.aim&&(!landing||h.startMs>=landing.start)){
   const contribution=zoom-before
   const weight=Math.min(1,contribution/(s*landings[h.type][1]))
   if(weight>0)landing={aim:h.aim,start:h.startMs,weight,contribution}
  }
 }
 if(!active)return null
 const bound=x=>Math.max(-.12,Math.min(.12,x))
 return {zoom:1+Math.max(-.42,Math.min(.65,zoom)),pitch:bound(pitch),yaw:bound(yaw),
  roll:Math.max(-.38,Math.min(.38,roll)),arc:Math.max(-.65,Math.min(.65,arc)),
  crane:Math.max(-.4,Math.min(.4,crane)),dolly:Math.max(-.55,Math.min(.55,dolly)),
  blurX:Math.min(.06,blurX),blurY:Math.min(.06,blurY),landing}
}

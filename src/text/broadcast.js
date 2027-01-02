import {allStyles,findStyle,resolveStyle,changeStyle,contentPatch,rowKeys,boardClose,boardRows} from './broadcast-tools.js'
import {settings} from '../studio-settings.js'
const logo=typeof document==='undefined'?null:document.getElementById('programLogo')
const creditFor=b=>b.logoCredit??(logo&&settings.brand&&b.brand===settings.brand?settings.logoCredit:'')
// Screen-space broadcast graphics. All times in seconds on the project clock.
export const fields=[
 ['brand','名前',settings.brand],['schedule','冒頭のお知らせ',settings.schedule],
 ['show','番組名',settings.show],['episode','回数',''],['date','日付',''],
 ['title','今日のテーマ',''],['start','テーマ開始',4],
 ['one','小見出し ①',''],['first','① 開始',12],
 ['two','小見出し ②',''],['second','② 開始',24],
 ['three','小見出し ③',''],['third','③ 開始',36],
 ['out','小見出し終了',52],['cta','締めの案内','チャンネル登録'],['end','締め開始',60],
 ['profile1','紹介 ①',''],['profile2','紹介 ②',''],['profile3','紹介 ③',''],['profile4','紹介 ④',''],['logoCredit','ロゴ表記',creditFor({brand:settings.brand})]
]
export function validateBroadcast(b){
 if(b===undefined)return
 if(b?.ai!==undefined&&(!Array.isArray(b.ai)||b.ai.some(k=>k!=='enabled'&&!fields.some(([key])=>k===key))))throw Error('番組テロップの編集情報が不正です')
 if(!b||typeof b.enabled!=='boolean'||fields.some(([key,,v])=>typeof v==='string'?
  (key!=='logoCredit'||b[key]!==undefined)&&(typeof b[key]!=='string'||b[key].length>48):!Number.isFinite(b[key])||b[key]<0||b[key]>3600))
  throw Error('番組テロップの設定を確認してください')
}
export function broadcastEditor($,api){
 const inputs=new Map(),panel=$('BroadcastFields'),enabled=$('BroadcastOn')
 const defaults={enabled:false,...Object.fromEntries(fields.map(([key,,v])=>[key,v]))}
 const picker=$('BoardStyle')
 const read=()=>{
  const b=api.project().broadcast
  return b?{...b,logoCredit:creditFor(b)}:defaults
 }
 function edit(key,v){
  if(read()[key]===v)return
  api.remember()
  api.project().broadcast={...read(),[key]:v,ai:read().ai?.filter(k=>k!==key)}
  sync()
 }
 function sync(){
  const p=api.project()
  picker.replaceChildren(...allStyles(p).map(d=>new Option(d.name,d.name)))
  picker.value=findStyle(p).name
  $('BoardRemove').disabled=!p.designs?.some(d=>d.name===picker.value)
  enabled.checked=!!read().enabled
  $('AvoidBoard').checked=p.avoidBoard!==false
  $('Finder').toggleAttribute('data-board',enabled.checked)
  panel.hidden=!enabled.checked
  for(const [key,input] of inputs)input.value=read()[key]
 }
 enabled.onchange=()=>edit('enabled',enabled.checked)
 $('AvoidBoard').onchange=()=>{api.remember();api.project().avoidBoard=$('AvoidBoard').checked}
 for(const [key,label,v] of fields){
  const row=document.createElement('label'),input=document.createElement('input')
  row.className='pair';row.textContent=label
  input.id='tlBoard_'+key
  const number=typeof v==='number'
  input.type=number?'number':'text'
  input.onchange=()=>{
   if(number&&(!input.value||!input.validity.valid))return sync()
   edit(key,number?+input.value:input.value.trim())
  }
  inputs.set(key,input);row.append(input)
  if(number){
   input.min=0;input.max=3600;input.step='any'
   const set=document.createElement('button')
   set.textContent='今';set.title='再生位置を秒で設定'
   set.onclick=e=>{e.preventDefault();edit(key,Math.round(api.frame()*1000/api.project().fps)/1000)}
   row.append(set)
  }else input.maxLength=48
  panel.append(row)
 }
 function state(){
  const p=api.project(),b=read()
  const {start,out,end,one,two,three,first,second,third,ai,...copy}=b
  const ms=t=>Math.round(t*1000)
  return {frame:api.frame(),fps:p.fps,durationMs:ms(p.length/p.fps),configured:!!p.broadcast,
   content:{...copy,startMs:ms(start),outMs:ms(out),endMs:ms(end),
    headlines:rowKeys.filter(([k])=>b[k]).map(([k,t])=>({text:b[k],startMs:ms(b[t])}))},
   manual:p.broadcast?fields.map(([k])=>k).filter(k=>!ai?.includes(k)&&b[k]!==''):[],
   active:findStyle(p).name,designs:allStyles(p).map(resolveStyle)}
 }
 function commit(patch){
  api.remember();Object.assign(api.project(),patch);sync()
  api.message('番組テロップを更新しました。Ctrl+Z で戻せます')
 }
 function command(name,args){
  if(name==='studio_broadcast_edit'){
   const broadcast=contentPatch(api.project(),read(),args)
   validateBroadcast(broadcast);commit({broadcast})
  }else if(name==='studio_design_edit')commit(changeStyle(api.project(),args))
  return state()
 }
 function trial({name,design,content,sample}){
  const p=api.project()
  const d=design?resolveStyle(design):findStyle(p,name)
  const b=content?contentPatch(p,read(),content,true):read()
  const demo=sample?{title:b.title||'今日の話のタネ',date:b.date||'12/17',start:-2,
   one:b.one||'名前の由来',two:b.two||'意外な使い方',three:b.three||'わたしの思い出',
   first:-2,second:-2,third:-2,out:Infinity,end:Infinity}:{}
  return {...p,designs:[{...d,name:'preview'}],boardStyle:'preview',broadcast:{...b,...demo,enabled:content?.enabled??true}}
 }
 picker.onchange=()=>commit(changeStyle(api.project(),{action:'apply',name:picker.value}))
 $('BoardExport').onclick=()=>{
  const d=findStyle(api.project()),a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}))
  a.download=d.name+'.design.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 $('BoardImport').onclick=()=>$('BoardFile').click()
 $('BoardFile').onchange=e=>{
  const f=e.target.files[0];e.target.value=''
  if(f)api.run(async()=>{
   if(f.size>16384)throw Error('デザイン JSON は 16 KB までです')
   const design=JSON.parse(await f.text())
   commit({...changeStyle(api.project(),{action:'save',design}),boardStyle:design.name})
  })
 }
 $('BoardRemove').onclick=()=>{
  const p=api.project()
  if(!p.designs?.some(d=>d.name===picker.value))return api.message('標準デザインは削除できません')
  const name=picker.value,boardStyle=allStyles(p)[0].name
  commit({...changeStyle({...p,boardStyle},{action:'delete',name}),boardStyle})
 }
 return {sync,command,trial}
}

const unit=x=>Math.max(0,Math.min(1,x))
function slide(t){
 const a=unit(t/.52)-1
 return 1+2.45*a*a*a+1.45*a*a
}
export function paintBroadcast(g,p,frame){
 const b=p.broadcast
 if(!b?.enabled)return
 const d=findStyle(p),{ink,blue,mint,coral,gold,paper}=d
 const press=d.layout==='press',game=d.layout==='arcade'
 const t=frame/p.fps,w=g.canvas.width,h=g.canvas.height
 const scale=Math.min(w/1920,h/1080),W=w/scale,H=h/scale
 g.save();g.scale(scale,scale);g.lineJoin=g.lineCap='round'
 function line(points,color,width){
  g.beginPath()
  for(let i=0;i<points.length;i+=2)g.lineTo(points[i],points[i+1])
  g.strokeStyle=color;g.lineWidth=width;g.stroke()
 }
 function box(x,y,w,h,r,c){
  g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=c;g.fill()
 }
 function dot(x,y,r,c){
  g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=c;g.fill()
 }
 function text(s,x,y,px,c,width,font=d.font,edge=0){
  g.font='900 '+px+'px "'+font+'","Noto Sans JP","Meiryo",sans-serif'
  g.textAlign='center';g.textBaseline='middle'
  if(edge){g.strokeStyle=paper;g.lineWidth=edge;g.strokeText(s,x,y,width)}
  g.fillStyle=c;g.fillText(s,x,y,width)
 }
 function shadow(on){
  g.shadowColor=on?'#13344c49':'transparent';g.shadowBlur=on?14*scale:0;g.shadowOffsetY=on?6*scale:0
 }
 function sun(x,y,r){
  for(let i=0;i<9;i++){
   const a=Math.PI*i/8,c=Math.cos(a),s=Math.sin(a)
   line([x+c*r*1.19,y-s*r*1.19,x+c*r*1.45,y-s*r*1.45],gold,r*.13)
  }
  g.beginPath();g.arc(x,y,r,Math.PI,Math.PI*2);g.fillStyle=gold;g.fill()
  line([x-r*1.12,y+5,x+r*1.12,y+5],coral,6)
 }
 function enter(time,until,y,draw){
  if(t<time||t>=until)return
  const exit=unit(1-(until-t)/.32)
  const q=unit((t-time)*1000/d.slideMs)
  const progress=d.entrance==='spring'?slide(q*.52):d.entrance==='snap'?1-(1-q)**6:q*q*(3-2*q)
  g.save();g.translate(W-d.margin+(d.margin+710)*(1-progress+exit**3),d.top+(y-50)*d.scale/100)
  g.scale(d.scale/100,d.scale/100)
  draw(t-time);g.restore()
 }
 const image=settings.brand&&b.brand===settings.brand&&logo?.complete&&logo.naturalWidth>0
 const credit=creditFor(b)
 function drawLogo(cx,cy,width){
  const height=width*logo.naturalHeight/logo.naturalWidth
  g.save();g.imageSmoothingQuality='high';shadow(true)
  g.drawImage(logo,cx-width/2,cy-height/2,width,height);g.restore()
 }
 const profile=[b.profile1,b.profile2,b.profile3,b.profile4].filter(Boolean)
 const close=boardClose(b)
 const final=unit((t-close)/.65)
 if(h>w){
  // Vertical layout keeps the presenter clear and reserves the right edge for player controls.
  const title=t<b.start?b.schedule:t>=close?b.cta:b.title
  const at=t<b.start?0:t>=close?close:b.start
  const active=rowKeys.findLast(([key,when])=>b[key]&&t>=b[when]&&t<Math.min(b.out,close))
  const rad=game?0:press?8:80
  const compact=p.subtitleStyle?.shortSafe&&!b.brand&&!b.show
  g.translate(W*.46,H*(compact ? .045 : .091))
  if(b.brand||b.show){
   shadow(true);box(-690,-82,1380,125,rad,ink);shadow(false)
   if(image)drawLogo(-478,-20,332)
   text([image?'':b.brand,b.show,b.episode?'#'+b.episode.replace(/^#/,''):''].filter(Boolean).join('　'),image?175:0,-20,64,paper,image?930:1260)
  }
  if(title){
   g.save();g.translate(p.subtitleStyle?.shortSafe&&at===0?0:1700*(1-slide(t-at)),0)
   shadow(true);box(-752,55,1504,204,rad,game?ink:paper);shadow(false)
   text(title,0,155,119,game?gold:ink,1390)
   box(-530,247,1060,15,7,game?mint:coral)
   g.restore()
  }
  if(active){
   g.translate(1700*(1-slide(t-b[active[1]])),0)
   box(-654,284,1308,145,rad,blue)
   text(b[active[0]],0,355,80,paper,1190)
  }
  g.restore();return
 }
 if(final&&profile.length){
  g.save();g.globalAlpha*=final
  const sky=g.createLinearGradient(0,0,0,H)
  sky.addColorStop(0,'#9ce9f6');sky.addColorStop(.55,'#edfefb');sky.addColorStop(1,'#ffe3bc')
  g.translate(-900*(1-final)**3,0)
  g.beginPath();g.moveTo(0,0);g.lineTo(850,0)
  g.bezierCurveTo(1030,290,740,485,844,H*.74)
  g.quadraticCurveTo(470,H*.85,0,H*.73);g.closePath()
  g.fillStyle=sky;g.fill();g.strokeStyle='#ffffffbc';g.lineWidth=12;g.stroke()
  for(let i=0;i<6;i++){
   const x=225+i*107,y=85+21*Math.sin(i+2*t)
   const r=i%2===0?11:6
   line([x-r,y,x+r,y],paper,5);line([x,y-r,x,y+r],paper,5)
  }
  for(const [i,s] of profile.entries()){
   const a=slide(t-close-.28-i*.12)
   if(a<=0)continue
   const y=credit?300+i*52:profile.length===4?331+i*53:348+i*65
   g.save();g.translate(-660*(1-a),0)
   dot(97,y,10,[coral,blue,'#079987','#ed9625'][i])
   g.font='900 34px "源暎ラテゴ v2","Noto Sans JP","Meiryo",sans-serif'
   const width=Math.min(607,g.measureText(s).width)
   text(s,128+width/2,y,34,ink,607,'源暎ラテゴ v2',6)
   g.restore()
  }
  if(credit){
   const a=unit((t-close-.35-profile.length*.12)/.32)
   g.globalAlpha*=a
   g.translate(0,12*(1-a))
   line([96,488,715,488],'#ffffffdd',3)
   text(credit,406,521,31,blue,620,'源暎ラテゴ v2',6)
  }
  g.restore()
 }
 if(image){
  const k=profile.length?final:0
  drawLogo(217+188*k,99+55*k,392+296*k)
 }else if(b.brand){
  const k=profile.length?final:0
  g.save();g.translate(202+195*k,101+89*k);g.scale(1+.85*k,1+.85*k);g.rotate(-.055)
  shadow(true);sun(-102,-9,38);shadow(false)
  const grad=g.createLinearGradient(0,-28,0,42)
  grad.addColorStop(0,d.layout==='sunrise'&&blue==='#087897'?'#09bcb9':blue)
  grad.addColorStop(1,d.layout==='sunrise'&&ink==='#123957'?'#12639a':ink)
  shadow(true);text(b.brand,0,8,72,ink,306,'源暎ぽっぷる Black',17);shadow(false)
  text(b.brand,0,8,72,grad,306,'源暎ぽっぷる Black',10)
  line([-118,58,-80,58],paper,7);line([80,58,118,58],paper,7)
  if(settings.romaji&&b.brand===settings.brand)text(settings.romaji,0,59,19,blue,154,'Arial',6)
  dot(149,-26,11,paper);dot(149,-26,7,coral)
  g.restore()
 }
 if(b.schedule)enter(0,Math.min(b.start,close),51,()=>{
  shadow(true);box(-435,0,435,95,48,paper);shadow(false)
  sun(-368,57,30);text(b.schedule,-177,49,44,ink,303)
  box(-296,79,237,5,3,coral)
 })
 const colors=[coral,blue,d.third]
 const issue=b.show+(b.episode?'   #'+b.episode.replace(/^#/,''):'')
 if(b.title)enter(b.start,close,50,elapsed=>{
  if(press){
   shadow(true);box(-610,0,610,160,2,paper);shadow(false)
   box(-610,0,610,7,0,coral)
   text(b.date||'TODAY',-536,39,29,coral,116,'Georgia')
   text(issue,-245,39,25,ink,416)
   line([-580,64,-30,64],ink,2)
   text(b.title,-305,110,51,ink,546)
   return
  }
  if(game){
   box(-590,10,600,145,0,coral);box(-600,0,600,145,0,ink)
   box(-600,0,600,9,0,mint)
   box(-577,26,115,36,0,mint)
   text(b.date||'PLAY',-520,45,26,ink,104,'Consolas')
   text(issue,-241,44,26,paper,385)
   text(b.title,-305,101,47,gold,485)
   for(let i=0;i<3;i++)box(-575+i*9,81+i*8,9,40-16*i,0,mint)
   return
  }
  shadow(true);box(-600,0,600,125,[64,26,26,64],paper);shadow(false)
  box(-510,106,490,51,[0,0,24,24],ink)
  text(issue,-267,132,27,paper,395)
  for(let i=0;i<3;i++)dot(-79+i*15,132,4,[mint,gold,coral][i])
  dot(-536,62,68,paper);dot(-536,62,61,coral)
  text(b.date||'TODAY',-536,63,37,paper,101,'Arial')
  text(b.title,-236,56,48,ink,422)
  box(-442,92,410*unit((elapsed-.21)/.35),6,3,mint)
 })
 const rows=boardRows(b,close)
 for(const [i,[label,start,stop]] of rows.entries()){

  enter(start,stop,236+i*d.spacing,elapsed=>{
   const active=!rows.slice(i+1).some(([,s])=>t>=s)
   const color=colors[i]
   if(press){
    shadow(true);box(-579,0,579,88,1,paper);shadow(false)
    box(-579,0,9,88,0,active?coral:ink)
    text('0'+(i+1),-520,42,39,active?coral:blue,68,'Georgia')
    line([-471,16,-471,72],gold,2)
    text(label,-234,44,36,ink,423)
    line([-448,76,-447+427*unit(elapsed/.55),76],active?coral:gold,2)
    return
   }
   if(game){
    const accent=active?gold:mint
    box(-571,7,578,79,0,active?coral:blue);box(-578,0,578,79,0,ink)
    box(-563,12,72,55,0,accent);text('0'+(i+1),-527,40,34,ink,62,'Consolas')
    text(label,-246,40,36,active?gold:paper,439)
    if(active)for(let j=0;j<3;j++)box(-17,11+j*21,9,11,0,accent)
    return
   }
   shadow(true);box(-561,0,561,91,[45,15,15,45],active?paper:'#f2fafbf7');shadow(false)
   box(-28,0,28,91,[0,15,15,0],active?color:'#bfdbdf')
   const a=slide(elapsed-.065)
   g.save();g.translate(-513,45);g.scale(a,a)
   dot(0,0,34,color);text('0'+(i+1),0,1,31,paper,52,'Arial');g.restore()
   g.save();g.globalAlpha*=unit((elapsed-.11)/.22)
   text(label,-252+22*(1-a),45,37,ink,414);g.restore()
   if(active)box(-436,78,368*unit((elapsed-.21)/.36),5,3,color)
  })
 }
 if(b.cta&&t>=close){
  const age=t-close
  g.save();g.translate(406,profile.length?606:335)
  const k=slide(age);g.scale(k,k)
  const hit=age>=1.5
  if(b.schedule&&profile.length)text(b.schedule,0,88,32,blue,535,'源暎ラテゴ v2',8)
  shadow(true);box(-332,-53,664,106,53,paper);shadow(false)
  box(-253,-44,506,88,44,hit?blue:coral)
  text(b.cta,0,2,43,paper,448)
  g.save();g.translate(-290,0);g.rotate(-.14)
  g.beginPath();g.moveTo(0,21);g.bezierCurveTo(-50,-9,-11,-35,0,-13);g.bezierCurveTo(11,-35,50,-9,0,21)
  g.fillStyle=hit?coral:'#efada4';g.fill();g.restore()
  g.save();g.translate(289,0);g.rotate(hit?.36*Math.sin((age-1.5)*23)*Math.exp(-(age-1.5)*3):0)
  dot(0,17,6,ink);dot(0,-20,4,ink);box(-15,-19,30,34,[15,15,0,0],hit?gold:ink)
  line([-19,14,19,14],hit?gold:ink,6)
  g.restore();g.restore()
 }
 g.restore()
}

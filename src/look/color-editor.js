import {controls,mistControls,actorControls,actorLooks,neutral,wheels,validateGrade,parseCube,toneProfiles} from './grading.js'
import {scopes} from './scopes.js'
import {airControls,palettes,harmony} from './atmosphere.js'
import {aerialControls,aerialLooks} from './aerial.js'
import {giControls,giLooks} from './indirect.js'
import {analyze,settings} from './colorist.js'

function disc(){
 const disk=document.createElement('canvas')
 disk.width=disk.height=320
 const ctx=disk.getContext('2d')
 ctx.translate(160,160)
 const ring=ctx.createConicGradient(0,0,0)
 for(let i=0;i<=12;i++)ring.addColorStop(i/12,'hsl('+(-30*i)+' 90% 64%)')
 const circle=r=>{ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2)}
 circle(148);ctx.fillStyle=ring;ctx.fill()
 const shade=ctx.createRadialGradient(0,0,0,0,0,148)
 shade.addColorStop(0,'#67717cff');shade.addColorStop(.94,'#18232f65');shade.addColorStop(.96,'#121d28');shade.addColorStop(.98,'#141b2100')
 ctx.fillStyle=shade;ctx.fill()
 ctx.strokeStyle='#eefaff44';ctx.lineWidth=1.5
 for(const r of [48,96,139]){circle(r);ctx.stroke()}
 ctx.beginPath();ctx.moveTo(-137,0);ctx.lineTo(137,0);ctx.moveTo(0,-137);ctx.lineTo(0,137);ctx.stroke()
 return disk
}
export function colorEditor($,canvas,fx,project,remember,resize,message,seek,active){
 const root=document.getElementById('timeline'),photo=id=>document.getElementById('photo'+id)
 const grade=()=>project().grade??neutral
 const renderScope=scopes(canvas,$('Scope'),$('ScopeType'))
 const inputs={},discs={}
 let enabled=false,split=false,bypass=false,exporting=false,editing,background,photoGrade
 for(const [name,[,label,tip]] of Object.entries(toneProfiles)){
  for(const menu of [$('Tone'),photo('Tone')]){
   const option=new Option(label,name);option.title=tip;menu.add(option)
  }
 }
 $('Tone').onchange=()=>{bypass=false;change('toneMapping',$('Tone').value)}
 photo('Tone').onchange=()=>photoSet({...photoGrade,toneMapping:photo('Tone').value})
 function toggle(el,on){
  el.classList.toggle('primary',on);el.setAttribute('aria-pressed',String(on))
 }
 function apply(){
  if(!active()){fx.grade(photoGrade);return}
  const compare=enabled&&split&&!exporting
  $('ToneInfo').textContent=bypass?'一時無効 ・ 補正前の ACES を表示中':compare?'左は補正前の ACES、右は選択したプロファイルとカラー補正。':toneProfiles[grade().toneMapping??'aces'][2]
  fx.grade(grade(),enabled&&bypass&&!exporting,compare?+$('Split').value/100:0)
  toggle($('Compare'),split);toggle($('Bypass'),bypass)
  $('Split').hidden=!split
  $('Guide').hidden=!compare
  $('ScopeNote').textContent=(compare?'比較中':bypass?'補正前':'sRGB')+' · 0–255'
  if(compare){
   const rect=canvas.getBoundingClientRect(),view=$('Preview').getBoundingClientRect()
   $('Guide').style.cssText='left:'+(rect.left-view.left+rect.width*+$('Split').value/100)+'px;top:'+(rect.top-view.top)+'px;height:'+rect.height+'px'
  }
 }
 function sync(){
  const g=grade()
  $('Tone').value=g.toneMapping??'aces'
  const gi=Object.keys(giControls).filter(k=>k!=='giHQ').map(k=>g[k]??neutral[k])
  for(const b of $('GiPresets').children)toggle(b,giLooks[b.textContent].every((v,i)=>v===gi[i]))
  $('GiHQ').checked=!!g.giHQ
  $('GiRefresh').disabled=!(project().actor&&gi[3]&&gi[7])
  $('GiInfo').textContent=(g.giHQ?'MP4・高解像度撮影は42サンプル。':'通常は14サンプル。')+'軽量表示では画面内の間接光を省略。'+
   (gi[3]&&gi[7]&&project().actor?'周囲の色は立ち位置・照明の変更で更新。':'周囲の色は人物の反射光に適用。')
  const values=Object.keys(aerialControls).map(k=>g[k]??neutral[k])
  const [sat,fade,start,span]=values
  $('AerialNote').textContent=fade?'カメラから '+start+' m まで '+sat+'% → '+(start+span)+' m 以遠で '+Math.round(sat*(1-fade/100))+'%':'背景全体 '+sat+'% ・ アバターの彩度は維持'
  for(const b of $('AerialPresets').children)toggle(b,aerialLooks[b.textContent].every((v,i)=>v===values[i]))
  const colors=g.airPalette??palettes.朝霞
  corners.forEach((input,i)=>input.value=colors[i])
  if(swatches!==colors){
   swatches=colors
   for(const [i,color] of colors.entries()){
    gradient.fillStyle=color;gradient.fillRect(i%2,i>>1,1,1)
   }
   $('AirGrid').style.background='center / 200% 200% url('+gradient.canvas.toDataURL()+')'
  }
  $('AirChoice').value=g.airStrength?Object.keys(palettes).find(k=>palettes[k].every((v,i)=>v===colors[i]))??'custom':''
  $('AirOff').textContent=g.airStrength?'ON':'OFF'
  toggle($('AirOff'),!!g.airStrength)
  for(const [name,input] of Object.entries(inputs)){
   const wheel=wheels.includes(name)
   const v=wheel?Math.round(g[name][2]*100):g[name]??neutral[name]
   input.value=v
   input.nextElementSibling.value=name==='exposure'?v.toFixed(2):v
   if(!wheel||!enabled)continue
   background??=disc()
   const ctx=discs[name].getContext('2d')
   ctx.clearRect(0,0,320,320);ctx.drawImage(background,0,0)
   const [x,y]=g[name]
   ctx.beginPath();ctx.arc(160+x*137,160+y*137,10,0,Math.PI*2)
   ctx.strokeStyle='#0d1219';ctx.lineWidth=8;ctx.stroke()
   ctx.strokeStyle='white';ctx.lineWidth=4;ctx.stroke()
   discs[name].title=name+'  X '+x.toFixed(2)+'  Y '+(-y).toFixed(2)+'  ・ ダブルクリックでリセット'
  }
  $('CubeName').textContent=g.lut?g.lut.name+' ・ '+g.lut.n+'³':'未設定'
  $('CubeOff').disabled=inputs.mix.disabled=!g.lut
  apply()
 }
 function set(next,group){
  if(!group||group!==editing)remember()
  editing=group
  project().grade=next
  sync()
 }
 function change(name,value,group){set({...grade(),[name]:value},group)}
 function slider(parent,name,label,min,max,step=1){
  const row=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output')
  inputs[name]=input
  row.className='pair'
  input.type='range';input.min=min;input.max=max;input.step=step;input.id='tlGrade'+name
  input.setAttribute('aria-label',label||name+' 明度')
  row.append(label,input,out);parent.append(row)
  const wheel=wheels.includes(name)
  const update=(v,group)=>change(name,wheel?[...grade()[name].slice(0,2),v/100]:v,group)
  input.oninput=()=>update(+input.value,input)
  input.onchange=input.onblur=()=>editing=null
  input.ondblclick=()=>update(wheel?0:neutral[name])
 }
 let swatches,lastStrength=30
 const gradient=document.createElement('canvas').getContext('2d')
 gradient.canvas.width=gradient.canvas.height=2
 const corners=['左上・光','右上','左下','右下・影'].map((text,i)=>{
  const label=document.createElement('label'),input=document.createElement('input')
  input.type='color';input.id='tlAirColor'+i
  label.append(input,text);$('AirGrid').append(label)
  input.oninput=()=>palette(corners.map(el=>el.value),input)
  input.onchange=input.onblur=()=>editing=null
  return input
 })
 function palette(airPalette,group){
  set({...grade(),airPalette,airStrength:grade().airStrength||30},group)
 }
 for(const name of Object.keys(palettes))$('AirChoice').add(new Option(name,name))
 const custom=new Option('カスタム','custom')
 custom.disabled=true;$('AirChoice').add(custom)
 $('AirChoice').onchange=e=>palette(palettes[e.target.value])
 $('AirOff').onclick=()=>{
  if(grade().airStrength)lastStrength=grade().airStrength
  change('airStrength',grade().airStrength?0:lastStrength)
 }
 $('Harmony').onclick=()=>palette(harmony(corners[0].value))
 $('AirFixed').onclick=()=>set({...grade(),airFollow:0,airTone:0,airCenter:0})
 $('GiHQ').onchange=e=>change('giHQ',Number(e.target.checked))
 $('GiRefresh').onclick=()=>{fx.refreshGI();message('次の描画でアバターの周囲360°を再取得します')}
 for(const [name,[label,min,max,,step]] of Object.entries(controls)){
  if(name==='giHQ')continue
  const area=Object.hasOwn(giControls,name)?'GiSliders':Object.hasOwn(aerialControls,name)?'AerialSliders':Object.hasOwn(airControls,name)?'AirSliders':Object.hasOwn(actorControls,name)?'ActorSliders':
   Object.hasOwn(mistControls,name)?'MistSliders':name==='mix'?'LutPower':'Sliders'
  slider($(area),name,label,min,max,step)
 }
 for(const [area,fields,looks] of [['GiPresets',giControls,giLooks],['AerialPresets',aerialControls,aerialLooks],['ActorPresets',actorControls,actorLooks]]){
  for(const [label,values] of Object.entries(looks)){
   const button=document.createElement('button')
   button.textContent=label
   button.onclick=()=>set({...grade(),...Object.fromEntries(Object.keys(fields).slice(0,values.length).map((k,i)=>[k,values[i]]))})
   $(area).append(button)
  }
 }
 for(const [label,diffusion,mistRadius,mistThreshold] of [['OFF',0,48,45],['薄め',22,36,55],['やわらか',48,55,40],['夢色',78,82,25]]){
  const button=document.createElement('button')
  button.textContent=label
  button.onclick=()=>set({...grade(),diffusion,mistRadius,mistThreshold})
  $('MistPresets').append(button)
 }
 for(const [i,name] of wheels.entries()){
  const el=document.createElement('section'),button=document.createElement('button'),disk=document.createElement('canvas')
  const note=document.createElement('span')
  note.textContent=['暗部','中間調','明部','全体'][i]
  button.append(name,note);button.title='このホイールをリセット'
  disk.width=disk.height=320;disk.id='tlWheel'+name;discs[name]=disk
  el.append(button,disk);$('Wheels').append(el)
  slider(el,name,'',-100,100)
  function move(e){
   if(!disk.hasPointerCapture(e.pointerId))return
   const rect=disk.getBoundingClientRect()
   const x=((e.clientX-rect.left)/rect.width-.5)*320/137,y=((e.clientY-rect.top)/rect.height-.5)*320/137
   const d=Math.max(1,Math.hypot(x,y))
   change(name,[x/d,y/d,grade()[name][2]],disk)
  }
  disk.onpointerdown=e=>{if(e.button===0){disk.setPointerCapture(e.pointerId);move(e)}}
  disk.onpointermove=move
  disk.onlostpointercapture=()=>editing=null
  button.onclick=disk.ondblclick=()=>change(name,[0,0,0])
 }
 function show(on){
  enabled=on;split=bypass=false
  root.toggleAttribute('data-color',on);toggle($('ColorTab'),on)
  $('ColorTab').textContent=on?'カラー ×':'カラー'
  resize();sync()
  if(on)message('カラー ・ 補正は全カット共通。ホイールをドラッグ、下のバーで明度調整')
  else message('タイムラインに戻りました')
 }
 $('ColorTab').onclick=()=>show(!enabled)
 $('Compare').onclick=()=>{split=!split;bypass=false;apply()}
 $('Split').oninput=apply
 $('Bypass').onclick=()=>{bypass=!bypass;split=false;apply()}
 $('Neutral').onclick=()=>{bypass=split=false;set({...neutral,toneMapping:grade().toneMapping??'aces'})}
 $('CubeOff').onclick=()=>{const {lut,...rest}=grade();set(rest)}
 $('Scrub').oninput=()=>seek(+$('Scrub').value)
 $('LookSave').onclick=()=>{
  const a=document.createElement('a')
  a.download='Morning-'+Date.now()+'.look.json'
  a.href=URL.createObjectURL(new Blob([JSON.stringify({format:'MorningLook/1',grade:grade()})],{type:'application/json'}))
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 function photoSet(g){
  photoGrade=g??{...neutral,toneMapping:'neutral'}
  photo('Tone').value=photoGrade.toneMapping??'aces'
  photo('Look').textContent=g?'撮影カラー ・ 適用中':'撮影カラー ・ 標準'
  if(!active())fx.grade(photoGrade)
 }
 $('ToPhoto').onclick=()=>{photoSet(grade());message('撮影に戻ると反映されます。撮影画面の「画質」で解除できます')}
 photo('Reset').onclick=()=>photoSet()
 function load(button,input,kind){
  button.onclick=()=>input.click()
  input.onchange=async()=>{
   const file=input.files[0];input.value=''
   if(!file)return
   const previous=project()
   try{
    if(file.size>32*1024*1024)throw Error('ファイルは32 MB以内にしてください')
    const text=await file.text()
    if(kind!=='photo'&&(!active()||project()!==previous))return
    if(kind==='cube'){
     set({...grade(),lut:parseCube(text,file.name),mix:100})
    }else{
     const data=JSON.parse(text)
     if(data?.format!=='MorningLook/1'||!data.grade)throw Error('ルックの JSON を選んでください')
     validateGrade(data.grade)
     if(kind==='photo')return photoSet(data.grade)
     set(data.grade)
    }
    message('読み込みました ・ '+file.name)
   }catch(e){
    if(kind==='photo')photo('Look').textContent='読込失敗 ・ 設定を維持'
    else message(e.message)
   }
  }
 }
 load($('CubeIn'),$('CubeFile'),'cube')
 load($('LookOpen'),$('LookFile'),'look')
 load(photo('Load'),photo('File'),'photo')
 photoSet()
 return {
  newGrade:()=>({...neutral,toneMapping:photoGrade.toneMapping??'aces'}),
  init(resetView=false){if(resetView)split=bypass=false;editing=null;sync()},
  inspect({original,...fields}){
   const current=grade(),trial=Object.keys(fields).length>0
   const next={...current,...fields}
   // Reuse the completed scene and its metering. Restore the visible view before presentation.
   try{
    fx.grade(next,!!original)
    fx.redrawPost()
    return {view:original?'original':trial?'trial':'current',current:settings(current),measured:settings(original?neutral:next),...analyze(canvas)}
   }finally{apply();fx.redrawPost()}
  },
  commit(fields){
   const next={...grade(),...fields}
   validateGrade(next)
   split=bypass=false
   set(next)
   return settings(next)
  },
  layout(){if(enabled)apply()},
  frame(n){if(enabled){$('Scrub').max=project().length;$('Scrub').value=n}},
  render(){if(enabled&&!exporting)renderScope()},
  output(value){exporting=value;apply()},
  close(){enabled=split=bypass=false;root.removeAttribute('data-color');toggle($('ColorTab'),false);$('ColorTab').textContent='カラー';fx.grade(photoGrade)}
 }
}

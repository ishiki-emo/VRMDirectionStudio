import {settings} from '../studio-settings.js'
export const validName=s=>typeof s==='string'&&!!s.trim()&&s.length<=100&&!/["\\\x00-\x1f]/.test(s)

// Curated families only. No font files or system-wide font inventory enter MCP.
export const choices=[
 ['源暎エムゴv2 Heavy','源暎エムゴv2 Heavy','太めの本文'],
 ['源暎ぽっぷる Black','源暎ぽっぷる Black','ツッコミ'],
 ['けいふぉんと','けいふぉんと','アニメ'],
 ['ラノベPOP v2','ラノベPOP v2','ポップ'],
 ['07鉄瓶ゴシック','07鉄瓶ゴシック','リアクション'],
 ['天翔 PC98','天翔 PC98','レトロゲーム'],
 ['源暎ラテゴ v2','源暎ラテゴ v2','情報番組'],
 ['源暎アンチック v6','源暎アンチック v6','漫画・心の声'],
 ['源暎ラテミン v2','源暎ラテミン v2','回想'],
 ['Yu Gothic','游ゴシック','標準'],
 ['Meiryo','メイリオ','読みやすい本文'],
 ['BIZ UDPGothic','BIZ UDPゴシック','解説'],
 ['Noto Sans JP','Noto Sans JP','シンプル'],
 ['Noto Serif JP','Noto Serif JP','物語'],
 ['Yu Mincho','游明朝','上品'],
 ['BIZ UDPMincho','BIZ UDP明朝','読み物'],
 ['UD Digi Kyokasho NP','UD デジタル 教科書体','手書き風'],
 ['HG丸ｺﾞｼｯｸM-PRO','HG丸ゴシックM-PRO','やわらかい'],
 ['MS PGothic','ＭＳ Ｐゴシック','素朴']
]
export function fontSpec(family,px,style){
 const weight=style.weight
 return weight+' '+px+'px "'+family+'","'+style.font+'","Yu Gothic","Meiryo",sans-serif'
}
let available
function curated(){
 if(available)return available
 const probe=document.createElement('canvas').getContext('2d')
 // A missing face renders differently with the two distinct fallback families.
 function measure(family,fallback){
  probe.font='48px "'+family+'",'+fallback
  return probe.measureText('WiM0123!').width
 }
 available=choices.filter(([id])=>measure(id,'serif')===measure(id,'monospace'))
 return available
}
function sample(ctx,text,id,s,width,height){
 ctx.save()
 ctx.font=fontSpec(id,34,s)
 ctx.textBaseline='middle';ctx.textAlign='center';ctx.lineJoin='round'
 ctx.lineWidth=34*s.stroke/100;ctx.strokeStyle=s.edge;ctx.fillStyle=s.fill
 ctx.translate(width/2,height/2)
 const k=Math.min(1,(width-20)/Math.max(1,ctx.measureText(text).width))
 ctx.scale(k,k)
 if(s.stroke)ctx.strokeText(text,0,0)
 ctx.fillText(text,0,0)
 ctx.restore()
}
export function checkFont(id){
 if(!curated().some(([name])=>name===id))throw Error('studio_fonts の候補にない書体です。'+id)
}
export function fontSheet(style,word){
 const fonts=curated().map(([font,label,use])=>({font,label,use}))
 const result={current:style.font,fonts}
 if(!word||!fonts.length)return result
 const sheet=document.createElement('canvas')
 sheet.width=900;sheet.height=100*Math.ceil(fonts.length/2)
 const g=sheet.getContext('2d')
 g.fillStyle='#17232f';g.fillRect(0,0,sheet.width,sheet.height)
 fonts.forEach(({font,label},i)=>{
  g.save();g.translate(i%2*450,Math.floor(i/2)*100)
  g.fillStyle='#89dfd2';g.font='16px system-ui';g.fillText((i+1)+'  '+label,16,24)
  g.translate(0,30);sample(g,word,font,style,450,62)
  g.restore()
 })
 result.jpeg=sheet.toDataURL('image/jpeg',.9).split(',')[1]
 return result
}
export function fontPicker($,style,pause,choose){
 const dialog=$('Fonts'),grid=$('FontGrid'),example=$('FontExample'),search=$('FontSearch')
 const more=$('FontScan'),info=$('FontInfo')
 const extras=new Set()
 let target,limit=48
 function update(){
  const s={...style()},current=target==='word'?$('WordFont').value||s.font:s.font
  if(target==='word'&&$('UseColor').checked)s.fill=$('WordColor').value
  const text=example.value.trim()||settings.show+'！'
  const candidates=[...curated(),...Array.from(extras,id=>[id,id,'PC 内'])]
  const query=search.value.trim().toLowerCase()
  const matches=candidates.filter(row=>row.join(' ').toLowerCase().includes(query))
  grid.replaceChildren()
  for(const [id,label,use] of matches.slice(0,limit)){
   const button=document.createElement('button'),name=document.createElement('span')
   const canvas=document.createElement('canvas'),hint=document.createElement('small')
   button.dataset.font=id;button.setAttribute('aria-pressed',String(current===id))
   name.textContent=label;hint.textContent=use
   canvas.width=360;canvas.height=64
   sample(canvas.getContext('2d'),text,id,s,360,64)
   button.append(name,hint,canvas)
   button.onclick=()=>{dialog.close();choose(target,id)}
   grid.append(button)
  }
  if(matches.length>limit){
   const next=document.createElement('button')
   next.textContent='さらに表示　＋'+Math.min(matches.length-limit,48)
   next.onclick=()=>{const pos=grid.scrollTop;limit+=48;update();grid.scrollTop=pos}
   grid.append(next)
  }
  info.textContent=matches.length+' 書体　クリックで選択'
 }
 function open(mode){
  pause();target=mode
  const words=$('Words'),word=words.value.slice(words.selectionStart,words.selectionEnd)
  $('FontTitle').textContent=mode==='word'?'単語のフォント':'共通フォント'
  example.value=Array.from((mode==='word'&&word||$('Caption').textContent||settings.show+'！').split('\n')[0]).slice(0,18).join('')
  search.value='';limit=48;update();dialog.showModal();grid.scrollTop=0
 }
 $('FontBrowse').onclick=()=>open('base')
 $('WordBrowse').onclick=()=>open('word')
 $('FontDone').onclick=()=>dialog.close()
 example.oninput=search.oninput=()=>{limit=48;update();grid.scrollTop=0}
 more.hidden=!window.queryLocalFonts
 more.onclick=async()=>{
  more.disabled=true
  try{
   const list=await window.queryLocalFonts()
   for(const {family} of list)if(validName(family)&&!choices.some(([id,label])=>id===family||label===family))extras.add(family)
   update()
   if(!list.length)info.textContent='追加のフォントが見つかりませんでした'
  }catch{info.textContent='PCの一覧は取得できませんでした。おすすめの書体は引き続き使えます。'}
  finally{more.disabled=false}
 }
}

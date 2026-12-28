export function stageHeight(fx){
 const panel=document.createElement('div')
 panel.id='stageHeight';panel.popover='auto'
 panel.innerHTML=`<div><strong>背景の高さ ・ Y</strong><button aria-label="高さ調整を閉じる">✕</button></div>
 <div><button>−1cm</button><input type="number" min="-1000" max="1000" step="0.001" aria-label="背景の高さ（m）"> m <button>＋1cm</button></div>
 <input type="range" step="0.001" aria-label="背景の上下調整">
 <div><button>床合わせ</button><button>元の位置</button></div>
 <p>＋で背景が上がり、−で下がります。</p>`
 const [close,down,up,auto,reset]=panel.querySelectorAll('button')
 const [number,range]=panel.querySelectorAll('input')
 let stage,key,value,edit,canEdit
 function sync(){
  number.value=value
  range.min=Math.min(-3,Math.floor(value)-1)
  range.max=Math.max(3,Math.ceil(value)+1)
  range.value=value
  auto.textContent='床合わせ '+stage.autoY.toFixed(3)+' m'
 }
 function apply(y){
  if(!stage)return
  value=y
  stage.setY(y);fx.refreshGI()
 }
 function commit(y){
  y=Math.round(Math.max(-1000,Math.min(1000,y))*1000)/1000
  if(Number.isFinite(y)&&y!==value&&(!edit||edit(y))){
   apply(y)
   try{localStorage.setItem(key,String(y))}catch{}
  }else stage.setY(value)
  sync()
 }
 range.oninput=()=>{
  if(canEdit&&!canEdit())return sync()
  number.value=range.value;stage.setY(range.valueAsNumber)
 }
 range.onchange=()=>commit(range.valueAsNumber)
 number.onchange=()=>commit(number.valueAsNumber)
 number.onkeydown=e=>{if(e.key==='Enter')number.blur()}
 panel.addEventListener('keydown',e=>e.stopPropagation())
 close.onclick=()=>panel.hidePopover()
 panel.onbeforetoggle=e=>{if(e.newState==='closed'&&stage)stage.setY(value)}
 down.onclick=()=>commit(value-.01);up.onclick=()=>commit(value+.01)
 auto.onclick=()=>commit(stage.autoY);reset.onclick=()=>commit(0)
 function button(id,after,container,onEdit,allowed){
  const btn=document.createElement('button')
  btn.id=id;btn.hidden=true;btn.textContent='背景高さ'
  after.after(btn)
  btn.onclick=()=>{
   if(panel.matches(':popover-open'))return panel.hidePopover()
   if(allowed&&!allowed())return
   edit=onEdit;canEdit=allowed;container.append(panel);sync();panel.showPopover()
  }
  return btn
 }
 const photo=button('stageY',document.getElementById('locationPick'),document.getElementById('studio'))
 return {button,apply,get value(){return stage?value:undefined},
  load(next,id){
   stage=next;photo.hidden=!stage
   if(!stage)return
   key='morning.stageY.'+id
   let saved
   try{saved=localStorage.getItem(key)}catch{}
   apply(saved!=null&&Number.isFinite(+saved)&&Math.abs(+saved)<=1000?+saved:stage.autoY)
  }}
}

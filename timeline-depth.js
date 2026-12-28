import {MathUtils} from 'three'
const {lerp,clamp}=MathUtils
const weight=k=>k.optical??(k.fStop?1:0)
export function validDepth(k){
 return (k.fStop===undefined||k.fStop===0||Number.isFinite(k.fStop)&&k.fStop>=.7&&k.fStop<=32)&&
  (k.optical===undefined||Number.isFinite(k.optical)&&k.optical>=0&&k.optical<=(k.fStop?1:0))&&
  (k.manualFocus===undefined||typeof k.manualFocus==='boolean')
}

export function depthControls($,fx,mark,pause,message,actor,exporting){
 const lens=fx.lens,stop=$('FStop'),preset=$('Aperture'),focus=$('Focus'),af=$('AutoFocus'),pick=$('PickFocus')
 const stops=[1,1.4,2,2.8,4,5.6,8,11,16,22]
 for(const n of stops)preset.add(new Option('F'+n,n))
 let picking=false,autoShare=0,manualPower=0,anchorDepth=1
 function arm(on){
  picking=on
  document.body.toggleAttribute('data-picking',on)
  pick.setAttribute('aria-pressed',String(on))
 }
 function show(){
  if(exporting())return
  const f=lens.fStop,meters=lens.focus.toFixed(2)
  const choice=f?(stops.includes(f)?String(f):'custom'):lens.blur?'legacy':'off'
  if(preset.value!==choice)preset.value=choice
  const label=f?f.toFixed(1):''
  if(document.activeElement!==stop&&stop.value!==label)stop.value=label
  if(document.activeElement!==focus&&focus.value!==meters)focus.value=meters
  af.disabled=!actor()
  af.setAttribute('aria-pressed',String(actor()&&!lens.manualFocus))
  const text=(f?'F'+f.toFixed(1):lens.blur?'従来':'OFF')+' · '+(actor()&&!lens.manualFocus?'AF ':'')+meters+' m'
  if($('LensDepth').textContent!==text)$('LensDepth').textContent=text
 }
 function track(headDepth){
  // The VRM head bone sits behind the face. Keep legacy shots on their original pivot.
  if(autoShare){
   const face=clamp(lerp(anchorDepth,headDepth-.075,lens.optical),.11,1000)
   lens.focus=1/(autoShare/face+manualPower)
  }
  if(autoShare&&lens.optical&&!exporting()&&document.activeElement!==focus){
   const meters=lens.focus.toFixed(2)
   if(focus.value!==meters)show()
  }
 }
 function refresh(depth){
  anchorDepth=depth
  lens.trackFocus=track
  track(depth)
  show()
 }
 function restore(a,b,t){
  const x=weight(a)*(1-t),y=weight(b)*t
  lens.optical=x+y
  // Interpolate aperture diameter and inverse distance, including transitions to AF.
  lens.fStop=x&&y?clamp((x+y)/(x/a.fStop+y/b.fStop),.7,32):x?a.fStop:y?b.fStop:0
  const legacy=1-lens.optical
  lens.blur=legacy>1e-8?clamp(((1-weight(a))*(1-t)*a.blur+(1-weight(b))*t*b.blur)/legacy,0,1):lerp(a.blur,b.blur,t)
  const ma=!actor()||a.manualFocus,mb=!actor()||b.manualFocus
  autoShare=(ma?0:1-t)+(mb?0:t)
  manualPower=(ma?(1-t)/a.focus:0)+(mb?t/b.focus:0)
  lens.manualFocus=autoShare<1
  if(!autoShare)lens.focus=!actor()&&!a.fStop&&!b.fStop?lerp(a.focus,b.focus,t):clamp(1/manualPower,.11,1000)
 }
 function aperture(f){
  lens.fStop=f;lens.optical=f?1:0
  if(!f)lens.blur=preset.value==='off'?0:lens.blur||.36
  mark()
 }
 preset.onchange=()=>aperture(Number(preset.value)||0)
 function number(input,apply){
  input.onchange=()=>{
   const n=input.valueAsNumber
   input.blur()
   if(Number.isFinite(n))apply(clamp(n,+input.min,+input.max))
   else show()
  }
  input.onblur=show
 }
 number(stop,aperture)
 function manual(distance){
  autoShare=0;lens.manualFocus=true;lens.focus=clamp(distance,.11,1000)
  arm(false);mark()
 }
 number(focus,manual)
 af.onclick=()=>{
  if(!lens.manualFocus)return manual(lens.focus)
  arm(false);autoShare=1;manualPower=0;lens.manualFocus=false;mark()
 }
 pick.onclick=()=>{
  pause();arm(!picking)
  message(picking?'ピントを合わせる場所をクリック　Esc で解除':'点指定を解除しました')
 }
 arm(false)
 return {restore,refresh,cancel(){arm(false)},get picking(){return picking},
  sample(e){
   const r=e.target.getBoundingClientRect()
   manual(fx.distance((e.clientX-r.left)/r.width,1-(e.clientY-r.top)/r.height))
   message('ピントを '+lens.focus.toFixed(2)+' m に固定しました。K で登録できます。')
  }}
}

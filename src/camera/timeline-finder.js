import {filmHeight} from '../look/post.js'
// The project stores vertical FOV. Fit the output rectangle inside the
// oriented 36 x 24 mm gate, before any lens distortion in the post pass.
export function timelineFinder($,camera,mark){
 const layer=$('Finder'),grid=$('Grid'),info=$('LensInfo'),mm=$('Focal')
 const toRad=Math.PI/180
 let aspect=1,halfHeight=12,lastGrid='thirds'
 const focal=fov=>halfHeight/Math.tan(fov*toRad/2)
 const angle=length=>2*Math.atan(halfHeight/length)/toRad
 function readout(){
  const value=focal(camera.fov)
  const h=2*Math.atan(aspect*halfHeight/value)/toRad
  const roll=camera.rotation.z/toRad
  const label=value.toFixed(1)
  if(document.activeElement!==mm&&mm.value!==label)mm.value=label
  const text=label+' mm'
  const detail='水平 '+h.toFixed(1)+'°　垂直 '+camera.fov.toFixed(1)+'°　傾き '+(Math.abs(roll)<.05?0:roll).toFixed(1)+'°'
  if($('LensMM').textContent!==text)$('LensMM').textContent=text
  if($('LensAngles').textContent!==detail)$('LensAngles').textContent=detail
 }
 function apply(value){
  if(!Number.isFinite(value)||value<=0){readout();return}
  const requested=angle(value)
  const next=Math.min(100,Math.max(10,requested))
  if(Math.abs(camera.fov-next)>1e-6){
   camera.fov=next
   mark()
   if(Math.abs(requested-next)>.00001)$('Status').textContent='画角の範囲に合わせて '+focal(next).toFixed(1)+' mm に調整しました。K で登録できます。'
  }
  readout()
 }
 mm.onchange=()=>{const n=mm.valueAsNumber;mm.blur();apply(n)}
 mm.onblur=readout
 for(const b of $('Primes').children)b.onclick=()=>apply(Number(b.value))
 function guides(){
  const mode=grid.value
  if(mode!=='off')lastGrid=mode
  const lines=$('GridLines')
  lines.hidden=mode==='off'
  lines.replaceChildren()
  if(lines.hidden)return
  const n=mode==='center'?2:mode==='quarters'?4:3
  for(let i=1;i<n;i++){
   const x=document.createElement('span'),y=document.createElement('span')
   x.style.left=y.style.top=(100*i/n)+'%'
   x.className='vertical';y.className='horizontal'
   lines.append(x,y)
  }
  lines.classList.toggle('safe',mode==='safe')
 }
 grid.onchange=guides
 guides()
 info.onclick=()=>{
  const visible=info.getAttribute('aria-pressed')!=='true'
  info.setAttribute('aria-pressed',String(visible))
  $('LensData').hidden=!visible
 }
 return {readout,toggle(){grid.value=grid.value==='off'?lastGrid:'off';guides()},
  layout(w,h,exporting){
   layer.hidden=exporting
   layer.style.width=w+'px';layer.style.height=h+'px'
   aspect=w/h
   halfHeight=filmHeight(aspect)/2
   mm.min=focal(100).toFixed(1);mm.max=focal(10).toFixed(1)
   mm.title='フルサイズ換算（36×24 mm）　'+mm.min+' ～ '+mm.max+' mm'
   readout()
  }}
}

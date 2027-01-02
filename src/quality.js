export function quality(canvas,cam,fx,mobile,resize){
 const $=id=>document.getElementById(id)
 const view=$('viewQuality'),out=$('outputSize'),passes=$('passes'),options=$('options'),modal=$('waitPhoto')
 let busy=false,cancel=false
 view.value=mobile?0:1
 const dimensions=()=>{
  const longest=+out.value,a=cam.aspect
  return longest?[Math.max(1,Math.round(longest*Math.min(1,a))),Math.max(1,Math.round(longest/Math.max(1,a)))]:[canvas.width,canvas.height]
 }
 function show(){
  passes.disabled=!+out.value
  $('dims').textContent=dimensions().join(' × ')+' px  ·  '+(+out.value?passes.value+' 回合成':'即時保存')
  $('quality').textContent='画質'+({'0':'','1920':' HD','3840':' 4K','7680':' 8K'}[out.value])
 }
 $('quality').onclick=()=>{show();options.showModal()}
 $('qualityOK').onclick=()=>options.close()
 out.onchange=passes.onchange=show
 view.onchange=()=>{resize(+view.value);show()}
 $('grain').onchange=e=>fx.grain(+e.target.checked)
 $('best').onclick=()=>{out.value=7680;passes.value=64;show()}
 $('fast').onclick=()=>{out.value=mobile?0:3840;passes.value=mobile?4:16;show()}
 out.value=mobile?0:1920;passes.value=4;show()
 $('abortPhoto').onclick=()=>cancel=true
 modal.oncancel=e=>{e.preventDefault();cancel=true}
 $('photo').onclick=async()=>{
  if(busy)return
  const [w,h]=dimensions()
  busy=true;cancel=false
  try{
   if(+out.value)modal.showModal()
   const progress=(i,n)=>{
    if(cancel)throw Error('撮影を中止しました')
    $('bar').max=n;$('bar').value=i
    $('statusPhoto').textContent=w+' × '+h+'  ·  '+(i===n?'PNG に変換中':(i+1)+' / '+n+' 回目')
   }
   const blob=+out.value?await fx.photo(w,h,+passes.value,progress):await new Promise(r=>canvas.toBlob(r,'image/png'))
   if(!blob)throw Error('PNG を作成できませんでした')
   if(cancel)return
   const a=document.createElement('a');a.href=URL.createObjectURL(blob)
   a.download='Katsuura-'+w+'x'+h+'-'+Date.now()+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }catch(e){
   $('message').textContent=e.message;setTimeout(()=>$('message').textContent='',5600)
  }finally{
   busy=false;modal.close();resize(+view.value)
  }
 }
 return {get busy(){return busy},sync(level){view.value=level;show()}}
}

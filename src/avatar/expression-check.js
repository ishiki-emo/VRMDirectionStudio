const $=id=>document.getElementById('face'+id)
const labels={
 happy:'笑顔 · Joy',angry:'怒り · Angry',sad:'悲しみ · Sad',relaxed:'微笑み · Fun',surprised:'驚き · Surprise',neutral:'普段の顔',
 aa:'あ',ih:'い',ou:'う',ee:'え',oh:'お',blink:'まばたき',blinkLeft:'左目を閉じる',blinkRight:'右目を閉じる'
}
const groups=[
 ['表情',['happy','angry','sad','relaxed','surprised','neutral']],
 ['口',['aa','ih','ou','ee','oh']],
 ['まばたき',['blink','blinkLeft','blinkRight']]
]
const looks=new Set(['lookUp','lookDown','lookLeft','lookRight'])

// Preview only. The caller restores the returned weights before the next frame,
// so nothing here reaches a take, the project or an export.
export function expressionCheck(visible){
 const box=$('Check'),values=new Map()
 let em=null,rows=new Map()
 function show(name){
  const row=rows.get(name),v=values.get(name)??0
  row.input.value=Math.round(v*100);row.output.textContent=row.input.value+'%'
  row.label.classList.toggle('on',v>0)
 }
 function note(){
  const n=values.size
  $('CheckNote').textContent=!rows.size?'この VRM には表情が登録されていません。':
   n?n+' 個を表示中 ・ 再生・収録・書き出しには入りません':'動かしている間だけ、元の表情の代わりに表示します。'
  $('CheckReset').disabled=!values.size
 }
 function reset(){
  values.clear()
  for(const name of rows.keys())show(name)
  note()
 }
 function row(name){
  const label=document.createElement('label'),text=document.createElement('span')
  const input=document.createElement('input'),output=document.createElement('output')
  label.className='pair';text.textContent=labels[name]??name;label.title=name
  Object.assign(input,{type:'range',min:0,max:100,step:1,ariaLabel:text.textContent})
  input.dataset.expression=name
  input.oninput=()=>{
   if(+input.value)values.set(name,input.value/100)
   else values.delete(name)
   show(name);note()
  }
  label.append(text,input,output);rows.set(name,{label,input,output})
  return label
 }
 function load(manager){
  const next=manager?manager.expressions.filter(e=>e.binds.length&&!looks.has(e.expressionName)).map(e=>e.expressionName):[]
  const same=manager===em&&next.length===rows.size&&next.every(n=>rows.has(n))
  em=manager??null
  if(same)return
  values.clear();rows=new Map()
  const known=new Set(groups.flatMap(g=>g[1]))
  const list=[...groups.map(([title,names])=>[title,names.filter(n=>next.includes(n))]),['この VRM 独自',next.filter(n=>!known.has(n)).sort()]]
  $('CheckRows').replaceChildren(...list.filter(g=>g[1].length).flatMap(([title,names])=>{
   const head=document.createElement('strong');head.textContent=title
   return [head,...names.map(row)]
  }))
  reset()
 }
 $('CheckReset').onclick=reset
 box.addEventListener('toggle',()=>{if(!box.open)reset()})
 return {load,apply(){
  if(!em||!values.size||!box.open||!visible())return null
  const prior=[...rows.keys()].map(n=>[n,em.getValue(n)??0])
  for(const [name] of prior)em.setValue(name,values.get(name)??0)
  return prior
 }}
}

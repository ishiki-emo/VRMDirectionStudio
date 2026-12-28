// Shared by the launcher and the dialog. Model names are single CLI values.
export function validModel(id){
 return typeof id==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,119}(?:\[1m\])?$/.test(id)
}
export function directorTarget($,vision=false){
 const engine=$('DirEngine').value,menu=$('DirModel')
 if(!menu.value)return {engine}
 const model=menu.value==='@custom'?$('DirModelId').value.trim():menu.value
 if(!validModel(model))throw Error('モデルIDを確認してください。英数字・ハイフンなどで入力します')
 if(vision&&menu.selectedOptions[0].dataset.vision==='false')throw Error('画像対応のモデルを選んでください')
 return {engine,model}
}
export function modelPicker($){
 const engine=$('DirEngine'),menu=$('DirModel'),input=$('DirModelId'),refresh=$('DirModelRefresh'),note=$('DirModelNote')
 const choices={codex:{value:'',id:''},claude:{value:'',id:''}}
 let lists={},loading=false
 function select(){
  const custom=menu.value==='@custom'
  input.hidden=!custom
  const choice=choices[engine.value]
  choice.value=menu.value;choice.id=input.value
  const list=lists[engine.value]??[]
  note.textContent=loading?'候補を確認中…':list.length?
   'CLI の保存済み候補 '+list.length+' 件 ・ 演出、構図、カラーに共通。利用可否は契約によります。':
   '保存済み候補なし ・ CLI 既定かモデルIDの直接入力を使えます。'
 }
 function draw(){
  const choice=choices[engine.value]
  menu.replaceChildren(new Option('CLI 既定',''))
  for(const {id,name,vision} of lists[engine.value]??[]){
   const option=new Option(name+(vision===false?'（テキストのみ）':''),id)
   option.title=id;option.dataset.vision=String(vision);menu.add(option)
  }
  menu.add(new Option('モデルIDを直接入力…','@custom'))
  menu.value=choice.value
  input.value=choice.id
  if(menu.selectedIndex<0){input.value=choice.value;menu.value='@custom'}
  select()
 }
 async function load(){
  if(loading)return
  loading=refresh.disabled=true;select()
  try{
   const r=await fetch('model-list',{method:'POST',headers:{'X-Studio':'director'}})
   if(!r.ok)throw Error()
   lists=await r.json()
  }catch{lists={}}
  finally{loading=refresh.disabled=false;draw()}
 }
 engine.onchange=draw;menu.onchange=select;input.oninput=select;refresh.onclick=load
 return ()=>{if(!lists.codex)load();else draw()}
}

import {VRMExpression,VRMExpressionManager,VRMExpressionMorphTargetBind} from '@pixiv/three-vrm'

export const vowels=['aa','ih','ou','ee','oh']
const aliases=[
 ['a','aa','あ','ア','vrcvaa','visemeaa'],
 ['i','ih','い','イ','vrcvih','visemeih'],
 ['u','ou','う','ウ','vrcvou','visemeou'],
 ['e','ee','え','エ','vrcve','visemee'],
 ['o','oh','お','オ','vrcvoh','visemeoh']
]
function guess(keys,i){
 const clean=keys.map(s=>s.normalize('NFKC').toLowerCase().replace(/[\s_:.\-]/g,''))
 for(const prefix of ['fclmth','mouth','mth','lip','']){
  const index=clean.findIndex(name=>aliases[i].some(s=>name===prefix+s))
  if(index>=0)return index
 }
 return i===0?clean.findIndex(s=>['jawopen','mouthopen','口開け'].includes(s)):-1
}

// Collect before the studio attaches outline and reflection meshes. A single
// glTF mesh can be split into primitives for skin, teeth, tongue and eyes.
export function mouthRig(vrm,parser,store){
 const em=vrm.expressionManager??=new VRMExpressionManager()
 const original=vowels.map(name=>{
  const expr=em.getExpression(name)
  return {expr,binds:expr?[...expr.binds]:[]}
 })
 const groups=new Map()
 vrm.scene.traverse(m=>{
  if(!m.isMesh||!m.morphTargetInfluences?.length)return
  const ref=parser.associations.get(m)
  const index=ref?.meshes??parser.associations.get(m.parent)?.meshes
  const def=parser.json.meshes?.[index]
  const n=m.morphTargetInfluences.length
  const id=index===undefined?'node-'+groups.size:'mesh-'+index
  if(!groups.has(id)){
   const keys=Array.from({length:n},(_,i)=>def?.extras?.targetNames?.[i]??def?.primitives?.[ref?.primitives??0]?.extras?.targetNames?.[i]??String(i))
   for(const [name,i] of Object.entries(m.morphTargetDictionary??{}))if(i<n&&name!==String(i))keys[i]=name
   groups.set(id,{id,name:def?.name||m.name||m.parent?.name||id,keys,primitives:[]})
  }
  groups.get(id).primitives.push(m)
 })
 function suggest(group){
  return {mesh:group.id,keys:vowels.map((_,i)=>{
   const bind=original[i].binds.find(b=>b.primitives?.some(m=>group.primitives.includes(m))&&Number.isInteger(b.index)&&b.index>=0&&b.index<group.keys.length)
   return bind?.index??guess(group.keys,i)
  })}
 }
 function valid(v){
  const g=groups.get(v?.mesh)
  return g&&Array.isArray(v.keys)&&v.keys.length===5&&v.keys.every(k=>Number.isInteger(k)&&k>=-1&&k<g.keys.length)
 }
 let current
 function assign(value){
  if(value&&!valid(value))throw Error('口パクのメッシュまたはシェイプキーが不正です')
  const group=groups.get(value?.mesh)
  vowels.forEach((name,i)=>{
   let expr=em.getExpression(name)
   if(expr){
    expr.clearAppliedWeight()
    for(const b of [...expr.binds])expr.deleteBind(b)
   }
   if(!group){
    if(original[i].expr)for(const b of original[i].binds)expr.addBind(b)
    else if(expr)em.unregisterExpression(expr)
    return
   }
   const index=value.keys[i]
   if(index<0)return
   if(!expr){expr=new VRMExpression(name);em.registerExpression(expr)}
   const primitives=group.primitives.filter(m=>index<m.morphTargetInfluences.length)
   const old=original[i].binds.find(b=>b.index===index&&b.primitives?.some(m=>primitives.includes(m)))
   expr.addBind(new VRMExpressionMorphTargetBind({primitives,index,weight:old?.weight??1}))
  })
  current=value
 }
 if(valid(store?.mouth))assign(store.mouth)
 const bound=[...groups.values()].filter(g=>original.some(o=>o.binds.some(b=>b.primitives?.some(m=>g.primitives.includes(m)))))
 return {groups,suggest,assign,bound,get current(){return current},
  async save(){
   if(!store)return '保存領域がないため、この画面だけに反映します'
   await store.saveMouth(current)
   return store.where+'に保存しました'
  }}
}

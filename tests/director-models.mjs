import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {modelLists} from '../server/director-models.mjs'
import {generate} from '../server/director-cli.mjs'
const root=await mkdtemp(join(tmpdir(),'studio-model-test-'))
try{
 const env={CODEX_HOME:root,CLAUDE_CONFIG_DIR:root}
 assert.deepEqual(await modelLists(env),{codex:[],claude:[]})
 await writeFile(join(root,'models_cache.json'),JSON.stringify({models:[
  {slug:'a',visibility:'list',input_modalities:['text'],instructions:'private'},
  {slug:'b',visibility:'hide'},{slug:'--bad',visibility:'list'}]}))
 const dir=join(root,'cache','model-catalog')
 await mkdir(dir,{recursive:true})
 for(const [i,surface] of ['cc','cc','ccd'].entries()){
  await writeFile(join(dir,i+'.json'),JSON.stringify({fetchedAt:i,catalog:{surface,state:{id:'private'},config:{models:[
   {id:'model-'+i,name:'Test',section:'main',capabilities:{mm_images:true}}
  ]}}}))
 }
 assert.deepEqual(await modelLists(env),{codex:[{id:'a',name:'a',vision:false}],claude:[{id:'model-1',name:'Test',vision:true}]})
}finally{await rm(root,{recursive:true,force:true})}
const request={style:'standard',note:'',cues:[{startMs:0,endMs:2000,text:'sample'}],camera:true,captions:false}
const result={rows:[{cue:1,shot:'keep',word:'',tone:'mint',enter:'none'}]}
for(const engine of ['claude','codex']){
 for(const model of ['--other','x --model','',{},'bad\n'])await assert.rejects(generate({...request,engine,model},new AbortController().signal),/モデルID/)
 for(const model of [undefined,'sample-1.2']){
  const response=await generate({...request,engine,model},new AbortController().signal,(exe,args,opts)=>{
   assert.equal(args.includes('--model'),!!model)
   if(model)assert.equal(args[args.indexOf('--model')+1],model)
   const file=engine==='codex'?args[args.indexOf('--output-last-message')+1]:''
   return spawn(process.execPath,['-e',`
    const fs=require('fs'),[out,json]=process.argv.slice(1)
    fs.readFileSync(0)
    if(out)fs.writeFileSync(out,json)
    else console.log(JSON.stringify({structured_output:JSON.parse(json)}))
   `,file,JSON.stringify(result)],opts)
  })
  assert.deepEqual(response,result)
 }
}
console.log('PASS model filtering, newest CLI catalog, defaults and both --model arguments')

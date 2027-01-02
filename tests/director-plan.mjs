import './example-config.mjs'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import {generate,promptFor,parseReply,directorPrompt} from '../server/director-cli.mjs'
import {directorSkill,planSchema} from '../src/director/director-plan.js'
const a={engine:'codex',style:'standard',note:'テスト "$()"',camera:true,captions:true,cues:[{text:'こんにちは',startMs:0,endMs:1500,private:'excluded'}]}
const plan={rows:[{cue:1,shot:'left',word:'こんにちは',tone:'pink',enter:'pop'}]}
const shorts={...a,shortPlan:true,skill:directorSkill}
const prompt=await directorPrompt(shorts)
assert(prompt.includes('3案')&&prompt.includes('こんにちは')&&!prompt.includes('excluded'))
const ideas=['なぜ？','懐かしい！','どっち？'].map(hook=>({hook,order:[1],style:'standard',angle:'問い',reason:'答えを回収'}))
assert.deepEqual(parseReply('codex',JSON.stringify({ideas}),1,shorts),{ideas})
assert.deepEqual(parseReply('claude',JSON.stringify({structured_output:{ideas}}),1,shorts),{ideas})
for(const invalid of [ideas.slice(1),[ideas[0],...ideas.slice(0,2)],...[[1,1],[0],[2],[],['1']].map(order=>[{...ideas[0],order},...ideas.slice(1)])])
 assert.throws(()=>parseReply('codex',JSON.stringify({ideas:invalid}),1,shorts))
assert.equal(await directorPrompt(a),promptFor(a))
await assert.rejects(directorPrompt({...a,skill:'../../README.md'}),/スキル/)
const sync={...a,spots:true,se:true}
assert(!planSchema(sync).properties.rows.items.properties.beat.enum.includes('spot'))
assert(planSchema({...sync,skill:directorSkill}).properties.rows.items.properties.beat.enum.includes('spot'))
assert(!promptFor(a).includes('excluded'))
assert.throws(()=>promptFor({...a,engine:'unknown'}))
assert.throws(()=>parseReply('codex',JSON.stringify({rows:[...plan.rows,...plan.rows]}),1))
for(const engine of ['codex','claude']){
 let tmp
 const answer=await generate({...a,engine,skill:directorSkill},new AbortController().signal,(exe,args,opts)=>{
  tmp=opts.cwd
  assert.equal(exe.replace(/\.exe$/,''),engine)
  assert(!args.some(x=>x.includes('こんにちは')))
  assert(!opts.shell)
  const codex=engine==='codex'
  assert(args.includes(codex?'--ignore-user-config':'--strict-mcp-config'))
  const output=codex?args[args.indexOf('--output-last-message')+1]:''
  const schema=args[args.indexOf(codex?'--output-schema':'--json-schema')+1]
  const script="const fs=require('fs');const [output,schema,p]=process.argv.slice(1);"+
   "if(!JSON.parse(output?fs.readFileSync(schema):schema).properties.rows)process.exit(1);"+
   "const input=fs.readFileSync(0,'utf8');if(!input.includes('こんにちは')||!input.includes('# 番組ディレクター')||input.includes('name: morning-director'))process.exit(2);"+
   "if(output)fs.writeFileSync(output,p);else console.log(JSON.stringify({structured_output:JSON.parse(p)}))"
  return spawn(process.execPath,['-e',script,output,schema,JSON.stringify(plan)],opts)
 })
 assert.deepEqual(answer,plan)
 assert(!existsSync(tmp))
}
console.log('PASS synthetic CLI transports, validation, cleanup')

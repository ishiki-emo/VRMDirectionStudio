import assert from 'node:assert/strict'
import {spawn,execFileSync} from 'node:child_process'
import {generate} from '../server/director-cli.mjs'
import {gradeValues,proposedGrade,checkGradeReply,proposedLight,lightValues,skinLevel,gradePrompt} from '../src/director/director-grade.js'
import {neutral,parseCube} from '../src/look/grading.js'

const jpeg=execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','color=c=blue:s=320x180','-frames:v','1','-f','mjpeg','pipe:1']).toString('base64')
const lut=parseCube('LUT_3D_SIZE 2\n'+'0 0 0\n'.repeat(8),'private.cube')
const original={...neutral,lut,Gain:[.2,0,.1],sat:190}
const legacy={...original}
for(const k of ['actorFill','actorPaint','actorColor','actorBlush'])delete legacy[k]
assert.equal(gradeValues(legacy).actorFill,0)
assert.equal(proposedGrade(legacy,{changes:[{field:'actorFill',delta:48}],reason:'顔の影'}).grade.actorFill,48)
const answer={changes:[{field:'sat',delta:15}],reason:'彩度を上げる'}
const {grade}=proposedGrade(original,answer)
assert.equal(original.sat,190)
assert.equal(grade.sat,200)
assert.equal(grade.lut,lut)
assert.equal(grade.Gain,original.Gain)
for(const changes of [[{field:'lut',delta:0}],[{field:'exposure',delta:1}],answer.changes.concat(answer.changes)]){
 assert.throws(()=>checkGradeReply({...answer,changes}))
}
for(const engine of ['codex','claude']){
 const a={engine,jpeg,review:true,color:true,count:1,note:'朝',values:gradeValues(original)}
 const r=await generate(a,new AbortController().signal,(exe,args,opts)=>{
  const out=engine==='codex'?args[args.indexOf('--output-last-message')+1]:''
  return spawn(process.execPath,['-e',`
   const fs=require('fs'),[out,json]=process.argv.slice(1),q=fs.readFileSync(0,'utf8')
   if(!q.includes('RGB parade')||q.includes('private.cube')||!q.includes('190'))process.exit(1)
   if(out)fs.writeFileSync(out,json)
   else console.log(JSON.stringify({type:'result',structured_output:JSON.parse(json)}))
  `,out,JSON.stringify(answer)],opts)
 })
 assert.deepEqual(r,answer)
}
const light={azimuth:0,altitude:18,sunPower:109,penumbra:32,modelEV:-1.1,gain:81,widthR:59,fill:27,tint:'#ffb769',rim:true}
const both={reason:'縁の橙を消す',rimTint:'#FFF1E0',changes:[{field:'gain',delta:-20},{field:'modelEV',delta:.3},{field:'mid',delta:12},{field:'sunPower',delta:0}]}
const lit=proposedLight(light,both)
assert.deepEqual(lit.lighting,{...light,gain:61,modelEV:-.8,tint:'#fff1e0'});assert.equal(lit.labels.length,3);assert.equal(light.gain,81)
const mid=proposedGrade({...neutral,Gamma:[.1,.2,.05]},both).grade
assert.deepEqual(mid.Gamma,[.1,.2,.17]);assert(!('gain' in mid));assert.deepEqual(neutral.Gamma,[0,0,0])
assert.throws(()=>checkGradeReply({...both,rimTint:'cream'}))
const ask={engine:'claude',jpeg,count:1,note:'',values:gradeValues()}
assert(gradePrompt({...ask,light:lightValues(light)}).includes('#ffb769')&&gradePrompt(ask).includes('Lights are not editable'))
assert.throws(()=>gradePrompt({...ask,light:{...lightValues(light),gain:900}}))
const skin=new Uint8ClampedArray(40*40*4);for(let i=0;i<1600;i++)skin.set(i%40<20?[230,195,170,255]:[250,248,245,255],i*4)
assert.equal(skinLevel(skin,40,40,{x:.5,y:.5,rx:.3,ry:.3}),79);assert.equal(skinLevel(skin,40,40,null),null)
console.log('PASS color CLI transports, limits, retained LUT and wheels')

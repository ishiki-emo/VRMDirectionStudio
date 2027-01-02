import {catalog} from '../text/overlay-clips.js'
import {presets} from '../audio/se-catalog.js'
import {angles,sizes,flows,checkCuts} from './director-flow.js'

export const directorSkill='morning-director'
export const zoomMoves=['crash','double','bounce','recoil','creep','deadpan','twist']
export const styles={standard:'番組の標準',soft:'穏やか',comic:'コミカル'}
export const moves={whipOut:'高速引き',snapIn:'急寄り',roll:'傾けてツッコミ',cutLeft:'左へカット',cutRight:'右へカット',orbitLeft:'左へ回り込み',orbitRight:'右へ回り込み'}
export const shots={keep:'',base:'基本構図',left:'左から',right:'右から',close:'寄り',wide:'引き',punch:'傾けて寄り'}
export const youtubeShots={...shots,close:'顔アップ',wide:'引きカット',left:'左斜めカット',right:'右へ回り込み',punch:'傾けてアップ',reaction:'表情の大アップ',push:'一気に寄る'}
export const tones={gold:'#FFDA70',pink:'#FFA8CA',mint:'#80F5D2',blue:'#9DDAFF',red:'#FF8879'}
export const enters=['none','pop','fade','rise','wave','impact','type']
const choice=values=>({type:'string',enum:values})
const fields={cue:{type:'integer'},shot:choice(Object.keys(shots)),word:{type:'string'},tone:choice(Object.keys(tones)),enter:choice(enters)}
const obj=properties=>({type:'object',additionalProperties:false,required:Object.keys(properties),properties})
const integer={type:'integer'},string={type:'string'}
export function sounds(a){
 return [...presets.filter(s=>!s.file||a.library),...(a.imports??[])]
}
export function fxTypes(a){
 return Object.keys(catalog).filter(t=>t!=='lensFlash'||a.lenses)
}
export function planSchema(a={}){
 const row={...fields}
 if(a.flow)row.shot=choice(['keep'])
 else if(a.camera&&a.youtube)row.shot=choice(Object.keys(youtubeShots))
 if(a.se)row.se=choice(['none',...sounds(a).map(s=>String(s.id))])
 if(a.fx)row.fx=choice(['none',...fxTypes(a)])
 if(a.se||a.fx)row.beat=choice(a.skill===directorSkill&&a.camera&&a.spots?['start','middle','end','spot']:['start','middle','end'])
 const plan={rows:{type:'array',items:obj(row)}}
 if(a.flow)plan.cuts={type:'array',items:obj({cue:integer,offsetMs:integer,angle:choice(Object.keys(angles)),size:choice(Object.keys(sizes)),move:choice(Object.keys(flows)),look:{type:'boolean'}})}
 if(a.camera&&a.spots)plan.spots={type:'array',items:obj({cue:integer,offsetMs:integer,durationMs:integer,move:choice(a.flow?zoomMoves:[...Object.keys(moves),...a.youtube?zoomMoves:[]])})}
 if(a.board)plan.board=obj({title:string,startCue:integer,headlines:{type:'array',items:obj({cue:integer,text:string})},outCue:integer})
 return obj(plan)
}
export function checkPlan(result,n,a={}){
 const spec=planSchema(a).properties
 const required=spec.rows.items.properties
 const bad=()=>{throw Error('演出案の形式または字幕番号が不正です。再生成してください')}
 const rows=result?.rows
 const validCue=i=>Number.isInteger(i)&&i>=1&&i<=n
 const label=s=>typeof s==='string'&&s.trim()&&s.length<=48&&!/[\x00-\x1f]/.test(s)
 if(!result||Object.keys(result).some(k=>!Object.hasOwn(spec,k)))bad()
 if(a.flow)checkCuts(result.cuts,n,a.cues,bad)
 if(result.spots!==undefined){
  if(!Array.isArray(result.spots)||result.spots.length>Math.min(60,n*3))bad()
  for(const s of result.spots){
   if(!s||Object.keys(s).length!==4||!validCue(s.cue)||!Number.isSafeInteger(s.offsetMs)||s.offsetMs<0||
      !Number.isInteger(s.durationMs)||s.durationMs<250||s.durationMs>2000||!spec.spots.items.properties.move.enum.includes(s.move))bad()
   const c=a.cues?.[s.cue-1]
   if(c&&s.offsetMs>=c.endMs-c.startMs)bad()
  }
 }
 if(a.board){
  const b=result.board
  if(!b||Object.keys(b).length!==4||!label(b.title)||!validCue(b.startCue)||!Array.isArray(b.headlines)||b.headlines.length>3||
     (b.outCue!==0&&(!validCue(b.outCue)||b.outCue<=b.startCue)))bad()
  let prior=b.startCue-1
  for(const h of b.headlines){
   if(!h||Object.keys(h).length!==2||!validCue(h.cue)||h.cue<=prior||b.outCue&&h.cue>=b.outCue||!label(h.text))bad()
   prior=h.cue
  }
 }
 if(!Array.isArray(rows)||(!rows.length&&!a.board&&!a.flow)||rows.length>n)bad()
 const seen=new Set()
 for(const r of rows){
  if(!r||Object.keys(r).length!==Object.keys(required).length||!Number.isInteger(r.cue)||r.cue<1||r.cue>n||seen.has(r.cue))bad()
  for(const [k,s] of Object.entries(required))if(s.enum&&(typeof r[k]!=='string'||!s.enum.includes(r[k])))bad()
  if(typeof r.word!=='string'||r.word.length>100)bad()
  seen.add(r.cue)
 }
 return rows.slice().sort((a,b)=>a.cue-b.cue)
}

import {overlaySchema} from '../text/overlay-clips.js'
import {voiceRange} from '../audio/voice-range.js'
const number={type:'integer',minimum:0}
const fields={cueStartMs:number,lastCueStartMs:number,startMs:number,endMs:number,from:number,to:number}
export const shortTool={
 name:'studio_short',
 description:'Read studio_state and all studio_subtitles on the master. Plan or build a separate 9:16 timeline (up to 180 seconds) from ordered source cuts. Cuts use cueStartMs and optional lastCueStartMs inclusive (trimmed to where the voice really starts and ends), startMs/endMs, or from/to frames with exclusive end. plan only checks timing. build switches to the new short. Use master or short to switch without rebuilding. Rebuild only with explicit permission to replace vertical edits. Does not save or publish.',
 inputSchema:{type:'object',additionalProperties:false,required:['action'],properties:{
  action:{type:'string',enum:['plan','build','master','short']},
  style:{type:'string',enum:['inherit','pop'],description:'Build only. Default inherit. pop replaces vertical camera and hits with centered portrait shots and splits captions into short timed phrases.'},
  cuts:{type:'array',minItems:1,maxItems:100,items:{type:'object',properties:fields,additionalProperties:false}},
  pictures:{type:'array',maxItems:12,description:'Build with style pop only. Extra stickers by asset id (studio_overlays) and master time inside a cut. Each gets a picture beat: subject above, presenter below. Stickers already on the master inside a cut are carried over automatically.',items:{type:'object',additionalProperties:false,required:['asset','startMs','endMs'],properties:{asset:{type:'integer',minimum:1},startMs:number,endMs:number,
   ...Object.fromEntries(['enter','idle','exit'].map(k=>[k,overlaySchema[k]]))}}},
  title:{type:'string',maxLength:48,description:'Vertical headline. Omit to inherit, empty to hide.'},
  overwrite:{type:'boolean',description:'Allow replacing the existing short and its edits. Never replaces master.'}
 }}
}
export function checkShort(args){
 const fail=()=>{throw Error('ショートの操作・区間・タイトルを確認してください')}
 if(!args||!Object.hasOwn(args,'action')||!shortTool.inputSchema.properties.action.enum.includes(args.action)||
  Object.keys(args).some(k=>!Object.hasOwn(shortTool.inputSchema.properties,k)))fail()
 if(['master','short'].includes(args.action)){
  if(Object.keys(args).length!==1)fail()
  return
 }
 const {cuts,title,overwrite,pictures}=args
 if(pictures!==undefined&&(args.style!=='pop'||!Array.isArray(pictures)||pictures.length>12||pictures.some(x=>!x||typeof x!=='object'||
  Object.entries(x).some(([k,v])=>['enter','idle','exit'].includes(k)?!overlaySchema[k].enum.includes(v):!['asset','startMs','endMs'].includes(k)||!Number.isSafeInteger(v)||v<0)||
  !(x.asset>0)||!(x.endMs>x.startMs))))fail()
 if(args.style!==undefined&&(args.action!=='build'||!['inherit','pop'].includes(args.style)))fail()
 if(!Array.isArray(cuts)||!cuts.length||cuts.length>100||
  title!==undefined&&(typeof title!=='string'||title.length>48||/[\r\n]/.test(title))||
  overwrite!==undefined&&(typeof overwrite!=='boolean'||args.action!=='build'))fail()
 for(const c of cuts){
  if(!c||typeof c!=='object'||Object.entries(c).some(([k,v])=>!Object.hasOwn(fields,k)||!Number.isSafeInteger(v)||v<0))fail()
  const keys=Object.keys(c).sort().join(',')
  if(!['cueStartMs','cueStartMs,lastCueStartMs','endMs,startMs','from,to'].includes(keys))fail()
 }
}
export function resolveCuts(p,cuts,voice){
 const frame=ms=>Math.round(ms*p.fps/1000)
 function cue(ms){
  const matches=p.subtitles?.filter(c=>c.startMs===ms)
  if(matches?.length!==1)throw Error('字幕を特定できません。startMs と endMs で指定してください')
  return matches[0]
 }
 return cuts.map(c=>{
  if(c.from!==undefined)return {from:c.from,to:c.to}
  if(c.startMs!==undefined)return {from:frame(c.startMs),to:frame(c.endMs)}
  const a=cue(c.cueStartMs),b=cue(c.lastCueStartMs??c.cueStartMs)
  if(a.startMs>b.startMs)throw Error('字幕の順番を確認してください')
  const [from,to]=voiceRange(voice,a.startMs/1000,b.endMs/1000)
  return {from:frame(from*1000),to:Math.min(p.length,frame(to*1000))}
 })
}

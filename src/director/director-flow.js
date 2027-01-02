import {PerspectiveCamera,Euler,Quaternion,Vector3} from 'three'
import {boardClose} from '../text/broadcast-tools.js'

// One continuous move per shot, joined by cuts. Distances are for a 30 degree
// lens and an actor scale of 1, measured from the approved 2026-12-24 episode.
export const angles={front:'正面',left:'左から',right:'右から',farLeft:'反対側（左）',farRight:'斜め右'}
export const sizes={wide:'引き',medium:'胸上',close:'寄り',tight:'見せ場の寄り'}
export const flows={push:'じわっと寄る',orbit:'ゆるく回り込む',pull:'ゆっくり引く'}
const yaws={front:0,left:-13,right:11,farLeft:-22,farRight:18}
const depths={wide:1.85,medium:1.5,close:1.28,tight:1.1}
const rad=Math.PI/180
const mix=(a,b,t)=>a+(b-a)*Math.min(1,Math.max(0,t))

export function checkCuts(cuts,n,cues,bad){
 if(!Array.isArray(cuts)||!cuts.length||cuts.length>60)bad()
 for(const c of cuts){
  if(!c||Object.keys(c).length!==6||!Number.isInteger(c.cue)||c.cue<1||c.cue>n||!Number.isSafeInteger(c.offsetMs)||c.offsetMs<0||
     !Object.hasOwn(angles,c.angle)||!Object.hasOwn(sizes,c.size)||!Object.hasOwn(flows,c.move)||typeof c.look!=='boolean')bad()
  const q=cues?.[c.cue-1]
  if(q&&c.offsetMs>=q.endMs-q.startMs)bad()
 }
}
// Horizontal position of the head, -1..1. Titles sit on the right, the
// closing profile on the left.
function side(b,from,to,depth){
 if(!b?.enabled)return -.08
 const close=boardClose(b)
 if((from+to)/2>=close)return .34
 if(b.title&&b.start<to-.4&&close>from)return -mix(.28,.42,(depth-1)/.85)
 return depth>1.35?-.22:-.08
}
function pose(yaw,depth,x,scale,aspect){
 const q=new Quaternion().setFromEuler(new Euler(0,yaw*rad,0,'YXZ'))
 const half=Math.tan(15*rad)*depth
 // Keep room above the hair or a hat while two subtitle lines fit below.
 const pos=new Vector3(-x*half*aspect,-(.08*depth-.1),depth).multiplyScalar(scale).applyQuaternion(q)
 return {pos:pos.toArray(),rot:q.toArray(),fov:30,focus:depth*scale}
}
export function flowKeys(p,cuts,geometry,style='standard'){
 const {aspect,scale=1,gaze=false}=geometry
 const base=p.base,cam=new PerspectiveCamera()
 cam.rotation.order='YXZ';cam.quaternion.fromArray(base.rot)
 const facing=geometry.yaw??cam.rotation.y/rad
 const pace={soft:.75,standard:1,comic:1.15}[style]
 const manual=p.keys.filter(k=>!k.director),keys=[],changes=[]
 let skipped=0
 const shots=[]
 for(const c of cuts.slice().sort((a,b)=>a.cue-b.cue||a.offsetMs-b.offsetMs)){
  const cue=p.subtitles[c.cue-1],at=shots.length?Math.round((cue.startMs+c.offsetMs)*p.fps/1000):0
  // Shorter shots read as a mistake, not a rhythm.
  if(at>=p.length-p.fps||shots.length&&at-shots.at(-1).at<p.fps*1.2){skipped++;continue}
  shots.push({...c,at})
 }
 let previous
 for(const [i,s] of shots.entries()){
  const last=i===shots.length-1
  const end=last?Math.max(s.at+p.fps,Math.min(p.length,Math.round(p.length-p.fps*1.5))):shots[i+1].at-1
  const seconds=(end-s.at)/p.fps
  const cue=p.subtitles[s.cue-1]
  const note=labels=>changes.push({cue:s.cue,time:(s.at/p.fps).toFixed(2),labels,text:cue.text,color:'#80F5D2'})
  if(manual.some(k=>k.at>=s.at&&k.at<=end)){skipped++;note('カット見送り ・ 手動キーを保護');previous=null;continue}
  let depth=depths[s.size],yaw=yaws[s.angle]
  // A cut to nearly the same picture looks like a dropped frame.
  if(previous&&Math.abs(previous.yaw-yaw)<8&&Math.abs(previous.depth/depth-1)<.16)depth=depth>previous.depth?previous.depth*1.2:depth>1.2?previous.depth*1.22:previous.depth*.82
  depth=Math.min(2.05,Math.max(1.08,depth))
  const travel=Math.min(.24,Math.max(.05,seconds*.04))*pace
  const swing=Math.min(8,1+seconds*.9)*pace*(yaw<0?1:-1)
  let to=depth,turn=yaw
  if(s.move==='push'){to=depth-travel;turn=yaw+swing*.55}
  if(s.move==='orbit'){to=depth-travel*.55;turn=yaw+swing}
  if(s.move==='pull'){to=depth+travel;turn=yaw+swing*.3}
  to=Math.max(1,to)
  const x=side(p.broadcast,s.at/p.fps,end/p.fps,Math.min(depth,to))
  const common={ev:base.ev??0,blur:base.blur??0,fStop:0,optical:0,manualFocus:false,eyeContact:!!(s.look&&gaze),shake:base.shake,
   flow:true,director:true,source:'ai'}
  if(common.shake===undefined)delete common.shake
  keys.push({...common,at:s.at,mode:last?'ease':'linear',...pose(facing+yaw,depth,x,scale,aspect)},
   {...common,at:end,mode:last?'ease':'cut',...pose(facing+turn,to,x,scale,aspect)})
  previous={yaw:turn,depth:to}
  note(angles[s.angle]+' ・ '+sizes[s.size]+' ・ '+flows[s.move]+(common.eyeContact?' ・ カメラ目線':'')+'　'+seconds.toFixed(1)+' 秒')
 }
 return {keys:[...manual,...keys].sort((a,b)=>a.at-b.at),count:keys.length,skipped,changes}
}

import {Vector3} from 'three'
import {boardClose,boardRows,findStyle} from '../text/broadcast-tools.js'

const center=new Vector3(),anchorView=new Vector3()
function envelope(t,start,end){
 if(start>=end)return 0
 const u=Math.max(0,Math.min(1,1+(t-start)/.5,1+(end-t)/.45))
 return u*u*(3-2*u)
}

// Both corrections move the lens axis off centre by the tangent of the head's
// angle. That grows without limit as the head swings beside the camera and
// smears the whole picture, so let go once the authored shot leaves it behind.
export const release=(ndc,from,to)=>{
 const u=Math.max(0,Math.min(1,(to-Math.abs(ndc))/(to-from)))
 return u*u*(3-2*u)
}

// Apply after animation, on the projection only. Every seek starts from the
// authored lens, including the first frame after disabling the board.
export function protectBoard(cam,visitor,p,frame,anchor,hit,guide=1){
 cam.updateProjectionMatrix()
 let eyeX=0,eyeY=0
 if(hit?.landing&&p.actor&&visitor.eyes(center)){
  cam.updateMatrixWorld()
  center.applyMatrix4(cam.matrixWorldInverse)
  const depth=-center.z
  if(depth>cam.near){
   const {aim,contribution}=hit.landing
   const m=cam.projectionMatrix.elements
   // Project a 24 cm vertical reference at eye depth. Replace only this
   // impulse's zoom and approach the specified screen point with its curve.
   const base=Math.max(.2,1-contribution/hit.zoom)
   const weight=hit.landing.weight*release(Math.max(Math.abs(center.x*m[0]),Math.abs(center.y*m[5]))*base/depth,1.5,2.6)
   const target=aim.size*.02*depth/(.24*(visitor.actorScale||1))
   const end=Math.min(12,Math.max(.2,target/m[5]))
   const ratio=base+weight*(end-base)
   m[8]+=weight*(center.x*m[0]*end/depth-m[8]-(aim.x*.02-1))
   m[9]+=weight*(center.y*m[5]*end/depth-m[9]-(1-aim.y*.02))
   m[0]*=ratio;m[5]*=ratio
   eyeX=center.x*m[0]/depth
   eyeY=center.y*m[5]/depth
   cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  }
 }
 const b=p.broadcast
 if(!p.actor||!b?.enabled||p.avoidBoard===false||cam.aspect<1)return
 const t=frame/p.fps,close=boardClose(b)
 let weight=b.title?envelope(t,b.start,close):0
 for(const [,start,end] of boardRows(b,close))weight=Math.max(weight,envelope(t,start,end))
 weight*=guide
 if(!weight||!visitor.head(center))return

 // Reserve one stable column even when more rows slide in. The widest
 // card is 610 design pixels and the entrance spring overshoots by 7.53%.
 const d=findStyle(p),travel=d.entrance==='spring'?(d.margin+710)*.08:0
 const limit=1-(d.margin+610*d.scale/100+travel+24)/Math.max(1920,1080*cam.aspect)
 const scale=visitor.actorScale??1
 cam.updateMatrixWorld()
 const m=cam.projectionMatrix.elements
 // Judged by the neutral head, so a lively performance stays protected.
 // Panning left carries the head towards the card. Composed shots sit inside
 // .55; past that the pan is deliberate, so follow it instead of pinning the
 // head and stretching the room behind it.
 const view=anchorView.copy(anchor).applyMatrix4(cam.matrixWorldInverse)
 weight*=view.z<-cam.near?release(-view.x*m[0]/view.z-m[8],.55,1.05):0
 if(!weight)return
 let zoom=1,right=-Infinity
 // A fixed margin around the neutral head absorbs small performance
 // movements without making the background follow every nod.
 function include(radius){
  center.y+=.05*scale
  center.applyMatrix4(cam.matrixWorldInverse)
  const depth=-center.z
  if(depth<=cam.near)return
  // Perspective tangents to a sphere, including glasses and hair.
  const r=Math.min(radius*scale,depth*.95),x=center.x,a=depth*depth-r*r
  const f=.5*m[0]/a,half=f*r*Math.sqrt(a+x*x)
  right=Math.max(right,f*x*depth+half)
  zoom=Math.min(zoom,(limit-.04)/(2*half))
 }
 include(.155)
 center.copy(anchor)
 include(.19)
 if(.5+right-m[8]/2<=limit)return
 // Back off only for extreme close-ups that cannot fit between the edges.
 const shift=Math.max(0,.5+zoom*right-(m[8]+eyeX*(zoom-1))/2-limit)
 if(!shift&&zoom===1)return
 const z=1+weight*(zoom-1)
 m[0]*=z;m[5]*=z;m[8]+=2*weight*shift+eyeX*(z-1);m[9]+=eyeY*(z-1)
 cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
}

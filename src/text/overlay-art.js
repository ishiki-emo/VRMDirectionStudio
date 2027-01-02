import {Vector3} from 'three'
import {drawMedia} from './overlay-media.js'
const {sin,cos,PI}=Math,TAU=PI*2
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const frac=n=>n-Math.floor(n)
const random=n=>frac(sin(n*78.233+4.22)*43758.5453)
const paths={
 shock:'M-40 -48 L6 -21 L-1 -53 L49 -44 L29 -3 L55 13 L-35 49 L-8 7 Z',
 heart:'M0 44 C-85 -9 -31 -69 0 -31 C31 -69 85 -9 0 44 Z',
 sweat:'M0 -52 C-9 -24 -48 4 -26 32 C-11 51 25 45 30 18 Q33 1 0 -52Z',
 sparkle:'M0 -55 Q6 -5 39 0 Q6 5 0 55 Q-6 5 -39 0 Q-6 -5 0 -55',
 note:'M-19 14 L-19 -33 L41 -48 L41 17 C41 38 5 43 6 24 Q7 10 31 11 L31 -25 L-9 -15 L-9 27 C-9 48 -45 54 -44 33 Q-43 15 -19 14Z',
 surprise:'M-45 -47 L-19 -47 L-26 14 L-41 14 Z M-44 24 L-25 24 L-25 44 L-44 44 Z M-10 -22 Q-10 -53 23 -50 C57 -48 59 -14 34 1 Q26 6 26 15 L7 15 C6 -8 34 -12 27 -26 Q18 -38 11 -20 Z M6 24 L26 24 L26 44 L6 44 Z',
 anger:'M-7 -48 L7 -48 Q8 -8 48 -7 L48 7 Q8 8 7 48 L-7 48 Q-8 8 -48 7 L-48 -7 Q-8 -8 -7 -48 Z M0 -16 L-16 0 L0 16 L16 0 Z'
}
const cache={}
function icon(g,type,color){
 const path=cache[type]??=new Path2D(paths[type])
 g.lineJoin='round';g.lineCap='round'
 g.lineWidth=11;g.strokeStyle='#261729';g.stroke(path)
 g.lineWidth=6;g.strokeStyle='#fffdf5';g.stroke(path)
 g.fillStyle=color;g.fill(path,'evenodd')
 if(type==='sweat'||type==='heart'){
  g.fillStyle='#ffffffdb';g.beginPath()
  g.ellipse(-15,type==='sweat'?11:-24,4,9,.46,0,TAU);g.fill()
 }
}
function draw(g,c,X,Y,h,r,t){
 const {width:w,height:H}=g.canvas
 const time=t*c.speed/100,remain=(c.endMs-c.startMs)/1000-t
 const size=h*.14*c.size/100,angle=c.rotation*PI/180
 const alpha=c.opacity/100*clamp(Math.min(t+.033,remain)*10,0,1)
 const pop=1-Math.exp(-time*15)*cos(time*25)*.72
 const diagonal=Math.hypot(w,H),type=c.type
 g.save();g.translate(X,Y);g.rotate(angle);g.globalAlpha=alpha
 for(let i=0;i<c.count;i++){
  const a=random(i+1),b=random(i+111),d=random(i+301)
  const phase=frac(time*(.58+.32*d)+b)
  g.save();g.fillStyle=c.color
  if(type==='focus'){
   g.rotate(TAU*(i+.68*a)/c.count)
   const start=(Math.max(r*1.16,h*.20)+h*(.025+.23*frac(b-time*2.8)))*c.size/100
   const thick=h*(.002+.013*d)
   g.globalAlpha*=.42+.5*a
   g.beginPath();g.moveTo(start,0);g.lineTo(start+h*.38,thick);g.lineTo(diagonal*2,thick*3)
   g.lineTo(diagonal*2,-thick*2);g.closePath();g.fill()
  }else if(type==='speed'){
   const y=(a-.5)*diagonal
   g.globalAlpha*=.25+.7*b
   const x=(frac(d-time*(.7+b))-.7)*diagonal*1.7
   g.beginPath();g.moveTo(x,y);g.lineTo(x+size*(1+4*b),y+size*(.01+.05*d));g.lineTo(x+size*5,y);g.fill()
  }else if(type==='gloom'){
   const x=((i+a*.4)/c.count-.5)*size*2.9,y=-size*1.42
   const end=y+size*(.8+b*.97+.08*sin(time*11+a))*Math.min(1,time*5+.1)
   const gradient=g.createLinearGradient(0,y,0,end)
   gradient.addColorStop(0,c.color+'00');gradient.addColorStop(.32,c.color);gradient.addColorStop(1,c.color+'00')
   g.fillStyle=gradient;g.fillRect(x,y,(.012+.044*d)*size,end-y)
  }else if(type==='confetti'){
   const colors=[c.color,'#ff587e','#6ce8fc','#fffef4','#bd91ff']
   g.fillStyle=colors[i%colors.length]
   g.translate((a-.5)*w*1.12+size*.43*sin(time*4+TAU*b),(phase-.5)*H*1.15)
   g.rotate(time*(3+5*d)+a*TAU)
   g.fillRect(-size*.07,-size*.041,size*.14,size*.082*cos(time*7+b*8))
  }else if(type==='spiral'){
   g.scale(size/100,size/100);g.translate((i-(c.count-1)/2)*78,7*sin(time*8+i))
   g.rotate(time*6+i);g.lineCap='round';g.beginPath()
   for(let j=0;j<90;j++)g.lineTo(cos(j*.19)*j*.43,sin(j*.19)*j*.37)
   g.strokeStyle='#281837';g.lineWidth=12;g.stroke();g.strokeStyle=c.color;g.lineWidth=7;g.stroke()
  }else{
   let scale=pop
   if(type==='sparkle'){
    const theta=TAU*(i+.56*b)/c.count
    const ring=(c.anchor==='screen'?h*.25:Math.max(r*1.42,h*.21))+h*a*.16
    g.translate(cos(theta)*ring,sin(theta)*ring*.78)
    g.rotate(.25*sin(time*5+b));scale*=.15+.34*(.5+.5*sin(time*7+d*TAU))
   }else if(type==='note'||type==='heart'){
    g.translate(size*((a-.5)*1.6+.24*sin(time*4+b*TAU)),size*(.53-1.72*phase))
    g.rotate(.32*sin(time*3+i));scale*=.38+.33*d
    g.globalAlpha*=Math.min(1,phase*8,(1-phase)*5)
   }else if(type==='sweat'){
    const side=c.anchor==='left'?-1:1
    g.rotate(side*(.4+1.32*(i+.5)/c.count))
    g.translate(0,-size*(.12+.65*frac(time*1.8+a)))
    g.rotate(PI);scale*=.32+.18*d
   }else{
    g.translate((i-(c.count-1)/2)*size*1.1,0)
    g.rotate(.09*sin(time*15))
    if(type==='anger')scale*=1+.13*sin(time*15)
   }
   g.scale(size*scale/100,size*scale/100);icon(g,type,c.color)
  }
  g.restore()
 }
 g.restore()
}
import {paintBroadcast} from './broadcast.js'
export function paintOverlays(ctx,project,frame,visitor,cam,selected){
 const {width:w,height:H}=ctx.canvas,h=Math.min(w,H),ms=frame*1000/project.fps
 const v=new Vector3(),has=visitor.head(v)
 let x=w/2,y=H/2,r=0,behind=false,point
 if(has){
  v.applyMatrix4(cam.matrixWorldInverse)
  behind=v.z>=-cam.near
  r=clamp(.135*H*cam.projectionMatrix.elements[5]/(-2*v.z),.05*h,.48*h)
  v.applyMatrix4(cam.projectionMatrix)
  x=(1+v.x)*w/2;y=(1-v.y)*H/2-r*.39
 }
 for(const lane of [1,2,3,4])for(const [i,c] of (project.overlays??[]).entries()){
  if(c.type==='lensFlash'||c.lane!==lane||ms<c.startMs||ms>=c.endMs)continue
  const fixed=c.anchor==='screen'
  if(!fixed&&(!has||behind))continue
  const side=c.anchor==='left'?-1:c.anchor==='right'?1:0
  let X=fixed?w/2:x+side*(r*1.17+h*.055),Y=fixed?H/2:y-r*(side?.53:c.anchor==='head'?1.42:0)
  if(side||c.anchor==='head'){X=clamp(X,.1*h,w-.1*h);Y=clamp(Y,.1*h,H-.1*h)}
  X+=w*c.x/100;Y+=H*c.y/100
  if(c.type==='media')drawMedia(ctx,project,c,X,Y,ms)
  else draw(ctx,c,X,Y,h,fixed?0:r,(ms-c.startMs)/1000)
  if(i===selected)point={x:X/w,y:Y/H}
 }
 paintBroadcast(ctx,project,frame)
 return point
}

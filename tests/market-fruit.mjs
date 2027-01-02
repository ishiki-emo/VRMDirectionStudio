// Verify physical contact independently of the placement grid, with no browser.
import assert from 'node:assert/strict'
import * as T from 'three'
import {produce} from '../src/stage/market-fruit.js'

const ctx=new Proxy({}, {get:()=>()=>ctx})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const point=new T.Vector3()
function touches(current,previous){
 const a=new T.Triangle(),b=new T.Triangle(),line=new T.Line3()
 const read=(g,i,t)=>t.setFromAttributeAndIndices(g.attributes.position,...g.index.array.subarray(i,i+3))
 const box=new T.Box3(),other=new T.Box3()
 for(let i=0;i<current.index.count;i+=3){
  read(current,i,a)
  box.setFromPoints([a.a,a.b,a.c])
  if(!box.intersectsBox(previous.boundingBox))continue
  for(let j=0;j<previous.index.count;j+=3){
   read(previous,j,b)
   if(!box.intersectsBox(other.setFromPoints([b.a,b.b,b.c])))continue
   for(const [p,q] of [[a,b],[b,a]]){
    const plane=p.getPlane(new T.Plane())
    for(const [start,end] of [[q.a,q.b],[q.b,q.c],[q.c,q.a]]){
     if(plane.intersectLine(line.set(start,end),point)&&p.containsPoint(point))return true
    }
   }
  }
 }
 return false
}
let count=0
const below=[]
const b={
 add(g,m){
  if(!m?.userData?.fruit)return
  g.computeBoundingBox()
  assert.ok(g.boundingBox.min.y<=0||below.some(prev=>touches(g,prev)), 'floating fruit '+count)
  below.push(g);count++
 },
 cyl(){},ball(){},rod(){}
}
const fill=produce({b,standard:opts=>new T.MeshStandardMaterial(opts)})
for(let j=0;j<10;j++)for(const x of [-2.36,-2.81]){
 below.length=0
 fill(x,2.017-j*.385,j>=6,x< -2.5&&j<6,j%3!==1)
}
assert.equal(count,210)
console.log(count,'fruit in contact with the display or other fruit')


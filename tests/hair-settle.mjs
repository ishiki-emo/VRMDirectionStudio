import assert from 'node:assert/strict'
import {Object3D} from 'three'
import {hairSettle} from '../src/avatar/hair-settle.js'
const root=new Object3D(),scene=new Object3D(),head=new Object3D(),log=[]
root.add(scene);scene.add(head)
const model={scene,humanoid:{getRawBoneNode:()=>head},springBoneManager:{reset:()=>log.push('reset'),update:dt=>log.push(dt)}}
const settle=hairSettle()
head.position.y=1.4;settle(model)
for(let i=0;i<30;i++){head.rotation.y+=.2;head.position.x+=.02;root.position.z+=2;settle(model)}
assert.equal(log.length,0,'fast performance and driving keep their momentum')
head.rotation.y+=1;settle(model)
assert.equal(log[0],'reset');assert(log.length>5)
log.length=0;settle(model);assert.equal(log.length,0)
head.position.x-=.3;settle(model);assert.equal(log[0],'reset')
log.length=0;settle({...model});assert.equal(log.length,0,'a new model starts clean')
console.log('PASS hair settles after seeks and cuts only')

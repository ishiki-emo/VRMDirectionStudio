import assert from 'node:assert/strict'
import {updateWithBlink} from '../src/avatar/face-presets.js'
import {VRMExpressionManager,VRMExpression} from '@pixiv/three-vrm'

const em=new VRMExpressionManager()
for(const name of ['happy','relaxed','blink','blinkLeft','blinkRight','aa']){
 const expression=new VRMExpression(name)
 expression.addBind({applyWeight(){},clearAppliedWeight(){}})
 em.registerExpression(expression)
}
const names=['blink','blinkLeft','blinkRight','aa','happy']
const read=()=>names.map(n=>em.getValue(n))
const model={expressionManager:em,update:read}
function frame(joy,flash=0){
 em.setValue('happy',joy)
 const before=read()
 const shown=updateWithBlink(model,1/60,flash)
 assert.deepEqual(read(),before)
 assert.deepEqual(shown.slice(3),before.slice(3))
 return shown.slice(0,3)
}
em.setValue('aa',.5)
em.setValue('blinkLeft',1)
em.setValue('blinkRight',.7)
assert.deepEqual(frame(0),[0,1,.7])
assert.deepEqual(frame(0,1),[1,0,0])
assert.deepEqual(frame(.8),[0,0,0])
assert.deepEqual(frame(1,1),[0,0,0])
assert(frame(.18)[1]<1&&frame(.18)[1]>0)
em.setValue('relaxed',.9)
assert.deepEqual(frame(0),[0,1,.7])
console.log('PASS Joy, blink, flash and restoration')

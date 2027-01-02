import assert from 'node:assert/strict'
import {neutral,validateGrade,colorPipeline} from '../src/look/grading.js'
import {giControls,giLooks} from '../src/look/indirect.js'
import {check} from '../src/camera/camera-tools.js'
const legacy={...neutral}
for(const key of Object.keys(giControls))delete legacy[key]
validateGrade(legacy)
const pipeline=colorPipeline()
pipeline.apply(legacy)
assert.equal(pipeline.uniforms.grading.value,false)
for(const values of Object.values(giLooks)){
 const settings=Object.fromEntries(values.map((v,i)=>[Object.keys(giControls)[i],v]))
 validateGrade({...legacy,...settings,giHQ:1})
 check('studio_scopes',settings)
 check('studio_grade',{...settings,giHQ:1})
 pipeline.apply({...legacy,...settings})
 assert.equal(pipeline.uniforms.grading.value,false)
}
for(const bad of [{giHQ:.5},{giWorld:101},{giBounce:-1},{giRadius:0}]){
 assert.throws(()=>validateGrade({...neutral,...bad}))
 assert.throws(()=>check('studio_grade',bad))
}
console.log('PASS legacy grade, GI presets, scope fields and limits')

import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {presets,checkSE} from '../src/audio/se-catalog.js'
import {sounds} from '../src/director/director-plan.js'
import {promptFor} from '../server/director-cli.mjs'
import {withStudioSounds} from '../server/studio-sounds.mjs'

presets.forEach((s,i)=>assert.equal(s.id,-1-i))
assert.deepEqual(presets.slice(0,6).map(s=>s.name),['キラーン','ポン','ツッコミ','ピンポン','しょんぼり','シュッ'])
assert.equal(sounds({}).length,6)
assert.equal(sounds({library:true}).length,21)
checkSE({asset:-21,startMs:0})
assert.throws(()=>checkSE({asset:-22,startMs:0}))
const a={engine:'claude',style:'standard',camera:false,captions:false,se:true,note:'',cues:[{startMs:0,endMs:900,text:'テスト'}]}
assert(!promptFor(a).includes('クイズ出題1')&&!promptFor(a).includes('ジャジャーン","記念日'))
assert(promptFor({...a,library:true}).includes('ジャジャーン","記念日'))

// Missing files leave the public page untouched. Only catalogued names are embedded.
const page='<body><script>onerror=1</script>',root=fs.mkdtempSync(path.join(os.tmpdir(),'se-'))
process.env.MORNING_STUDIO_LIBRARY=root
assert.equal(withStudioSounds(page),page)
fs.mkdirSync(path.join(root,'se'))
fs.writeFileSync(path.join(root,'se','ぷよん.mp3'),'A');fs.writeFileSync(path.join(root,'se','secret.mp3'),'B')
assert.deepEqual(JSON.parse(withStudioSounds(page).match(/id="seData">(.*?)<\/script>/)[1]),{'-11':Buffer.from('A').toString('base64')})
fs.rmSync(root,{recursive:true})
if(fs.existsSync('MorningStudio.html'))assert(!fs.readFileSync('MorningStudio.html','utf8').includes('id="seData">'))
console.log('PASS sound library catalog')

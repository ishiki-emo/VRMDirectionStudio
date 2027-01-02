import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {exportName} from '../src/export/export-name.js'
import {inventory,dailyFolder} from '../server/publish-data.mjs'
const now=new Date(2026,0,5)
assert.equal(exportName(16/9,['20261225.wav'],'Lobby',now),'20261225yt')
assert.equal(exportName(9/16,['Short.wav','20261225.wav'],null,now),'20261225-Short')
assert.equal(exportName(9/16,['Short.wav',undefined,'20261225-Short.morning.json'],null,now),'20261225-Short')
assert.equal(exportName(16/9,[undefined],'Lobby',now),'Lobby')
assert.equal(exportName(16/9,['Morning-2026-12-24T17-09-45.morning.json','20269999.wav','1202612250.wav'],null,now),'20260105yt')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'daily-'))
try{
 const daily=path.join(dir,'daily');fs.mkdirSync(daily)
 fs.writeFileSync(path.join(daily,'20261225yt.mp4'),'broken')
 // An unreadable video is skipped, never fatal; a missing folder is fine.
 assert.deepEqual((await inventory(dir,dir,daily).files()).filter(f=>f.path.startsWith(daily)),[])
 await inventory(dir,dir,path.join(dir,'none')).files()
}finally{fs.rmSync(dir,{recursive:true})}
const daily=(await inventory(os.tmpdir()+'/none',os.tmpdir()+'/none',dailyFolder).files()).map(f=>path.basename(f.path)+' '+f.target)
console.log('PASS export names',daily.join(', '))

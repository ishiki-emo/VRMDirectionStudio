import {build} from 'esbuild'
import fs from 'node:fs'
import {withStudioConfig} from './studio-config.mjs'
import {withStudioLogo} from './studio-logo.mjs'
import {withStudioSounds} from './studio-sounds.mjs'
let js=(await build({entryPoints:['main.js'],bundle:true,minify:true,write:false,loader:{'.webp':'dataurl','.bin':'binary'},legalComments:'inline'})).outputFiles[0].text
js='/*!\n'+fs.readFileSync('node_modules/mp4-muxer/LICENSE','utf8')+'\n*/\n'+js
const template=fs.readFileSync('template.html','utf8').replace('<!--timeline-->',()=>fs.readFileSync('timeline.html','utf8'))
fs.writeFileSync('MorningStudio.html',template.replace('/*code*/',()=>js.replaceAll('</script','<\\/script')))
fs.appendFileSync('MorningStudio.html','\n<!--\n'+fs.readFileSync('THREE-LICENSE.txt','utf8')+fs.readFileSync('VRM-LICENSE.txt','utf8')+fs.readFileSync('node_modules/kalidokit/LICENSE.md','utf8')+'\n-->\n')
if(process.argv[2]){
 const data=fs.readFileSync(process.argv[2]).toString('base64')
 fs.writeFileSync('Emo-MorningStudio.html',withStudioConfig(withStudioSounds(withStudioLogo(fs.readFileSync('MorningStudio.html','utf8')))).replace('<script>onerror',()=>'<script type="application/octet-stream" id="personal">'+data+'</script><script>onerror'))
}

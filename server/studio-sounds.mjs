import fs from 'node:fs'
import path from 'node:path'
import {presets} from '../src/audio/se-catalog.js'

// 効果音ラボの素材は再配布不可。公開できる通常版 HTML には埋め込まず、本人用とランチャーだけに渡す。
export function withStudioSounds(html){
 const folder=path.resolve(process.env.MORNING_STUDIO_LIBRARY||'private/studio-library','se')
 const data={}
 for(const s of presets){
  const file=s.file&&path.join(folder,s.file)
  if(file&&fs.existsSync(file))data[s.id]=fs.readFileSync(file).toString('base64')
 }
 if(!Object.keys(data).length)return html
 return html.replace('<script>onerror',()=>'<script type="application/json" id="seData">'+JSON.stringify(data)+'</script><script>onerror')
}

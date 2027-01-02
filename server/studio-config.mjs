// 番組・PCごとの設定。private/studio-config.json に置き、公開しない。なくても汎用の初期値で動く。
// 書き方は examples/studio-config.example.json を参照。
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
const file=process.env.MORNING_STUDIO_CONFIG||fileURLToPath(new URL('../private/studio-config.json',import.meta.url))
function load(){
 let raw
 try{raw=fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')}
 catch(e){if(e.code==='ENOENT')return {};throw e}
 try{return JSON.parse(raw)}catch(e){throw Error('設定ファイルを読めません ・ '+file+' ・ '+e.message)}
}
const raw=load()
export const config={...raw,program:raw.program??{},library:raw.library??{}}
export const show=config.program.show||'朝の番組'
export const vrmId=config.library.vrm||'main'
export const defaultTemplate=config.library.template||'standard'
// ブラウザに渡すのは表示に使う項目だけ。フォルダやチャンネル ID は渡さない。
export function withStudioConfig(html){
 const {brand,schedule,romaji,logoCredit,director}=config.program
 const data=JSON.stringify({brand,schedule,show:config.program.show,romaji,logoCredit,director,vrm:vrmId,vrmFile:config.library.vrmFile,
  script:!!config.scriptFile,scriptLabel:config.scriptLabel,youtube:!!config.youtube}).replaceAll('<','\\u003c')
 return html.replace('<script>onerror',()=>'<script type="application/json" id="studioConfig">'+data+'</script><script>onerror')
}

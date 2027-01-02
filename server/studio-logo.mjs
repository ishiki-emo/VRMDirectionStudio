import fs from 'node:fs'
import path from 'node:path'
import {config} from './studio-config.mjs'

export function withStudioLogo(html){
 const file=path.resolve(process.env.MORNING_STUDIO_LIBRARY||'private/studio-library','logos',path.basename(config.logo||'logo.png'))
 if(!fs.existsSync(file))return html
 const data=fs.readFileSync(file).toString('base64')
 return html.replace('<script>onerror',()=>'<img hidden id="programLogo" alt="" src="data:image/png;base64,'+data+'"><script>onerror')
}

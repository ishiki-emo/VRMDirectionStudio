// studio-config.mjs が埋め込んだ表示用の設定。通常版の HTML には入らず、下の初期値を使う。
const source=typeof document==='undefined'?null:document.getElementById('studioConfig')
export const settings={brand:'',schedule:'',show:'朝の番組',romaji:'',logoCredit:'',director:'番組ディレクター',vrm:'main',vrmFile:'avatar.vrm',
 script:false,scriptLabel:'台本ファイル',youtube:false,...(source?JSON.parse(source.textContent):{})}
// <span data-setting="{show}を表示"> のような文言に番組名を入れる。
export function applySettings(root=document){
 for(const el of root.querySelectorAll('[data-setting]'))el.textContent=el.dataset.setting.replace(/\{(\w+)\}/g,(_,k)=>settings[k])
}

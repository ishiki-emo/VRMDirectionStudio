// Longest side of a still for thumbnails. Even sizes match the MP4 export.
const longest=3840
export function stillSize(ratio){
 const even=n=>Math.max(2,Math.round(n/2)*2)
 return ratio>=1?[longest,even(longest/ratio)]:[even(longest*ratio),longest]
}

// Copy now: a WebGL canvas may be cleared as soon as it is resized.
export function canvasPNG(canvas){
 const image=document.createElement('canvas')
 image.width=canvas.width;image.height=canvas.height
 image.getContext('2d').drawImage(canvas,0,0)
 return new Promise((resolve,reject)=>image.toBlob(b=>b?resolve(b):reject(Error('PNG を作成できませんでした')),'image/png'))
}

// Returns false when the clipboard was refused and the PNG was downloaded instead.
export async function copyStill(png,name){
 try{
  await navigator.clipboard.write([new ClipboardItem({'image/png':png})])
  return true
 }catch(e){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(await png);a.download=name
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  return false
 }
}

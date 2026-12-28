import {ShaderChunk} from 'three'

// Identify the actual texture, since VRoid reuses material names across designs.
const target='f80a71aca7a25380631539c7f9802774a406f55e21d4d6e0b71612afe2c3160f'
export async function identifyEyeline(parser){
 const {materials=[],textures=[],images=[]}=parser.json
 const entry=materials.find(m=>m.name?.includes('FaceEyeline'))
 const index=entry?.pbrMetallicRoughness?.baseColorTexture?.index
 const view=images[textures[index]?.source]?.bufferView
 if(view==null||!globalThis.crypto?.subtle)return
 const bytes=await parser.getDependency('bufferView',view)
 const digest=await crypto.subtle.digest('SHA-256',bytes)
 if(Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')===target)return entry.name
}

export function setupEyeline(m){
 const hide={value:1}
 Object.defineProperty(m,'hideLidTint',{get:()=>hide.value,set:v=>hide.value=v>=.5?1:0})
 const compile=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey()
 m.customProgramCacheKey=()=>key+':eyeline-mask'
 m.onBeforeCompile=(s,renderer)=>{
  compile(s,renderer)
  s.uniforms.hideLidTint=hide
  const uv=m.isMToonMaterial?'mapUv':'vMapUv'
  if(!m.isMToonMaterial)s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',ShaderChunk.map_fragment)
  // The two peach shapes sit above the lashes. Keep the dark crease that
  // crosses the lower edge, and never touch the highlights below this band.
  s.fragmentShader='uniform float hideLidTint;\n'+s.fragmentShader.replace('diffuseColor *= sampledDiffuseColor;',`
    vec2 lidUV=${uv};
    float horizontal=abs(lidUV.x-.5);
    if(hideLidTint>.5 && horizontal>.055 && horizontal<.284 &&
       lidUV.y<.239 && sampledDiffuseColor.r>.33 && sampledDiffuseColor.g>.15) discard;
    diffuseColor *= sampledDiffuseColor;`)
 }
}

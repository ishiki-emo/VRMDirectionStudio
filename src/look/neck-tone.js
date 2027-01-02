import {ShaderChunk} from 'three'

// Only the suit's Kikyo body has this combination of painted shadow and bind pose.
export function markNeck(json,m){
 if(m.isOutline||m.name!=='M_Body_mtoon')return
 const mat=json.materials?.find(entry=>entry.name===m.name)
 const tex=mat?.pbrMetallicRoughness?.baseColorTexture
 if(json.images?.[json.textures?.[tex?.index]?.source]?.name!=='Kikyo_Body_nail_2_2')return
 m.userData.suitNeck=true
}

// Work in linear light. Estimate the painted tint from G/R, preserve fine
// differences and keep the upper neck darker than the collarbone.
const correction=`
 varying vec3 vNeckBind;
 uniform float neckSoftness;
 vec3 softenNeck(vec3 c){
  float neck=smoothstep(1.245,1.295,vNeckBind.y)*(1.-smoothstep(1.425,1.46,vNeckBind.y));
  neck*=1.-smoothstep(.054,.093,length(vNeckBind.xz-vec2(0.,.014)));
  float tint=1.-smoothstep(.37,.73,c.g/max(.001,c.r));
  float underChin=smoothstep(1.285,1.399,vNeckBind.y);
  vec3 skin=c.r*mix(vec3(1.,.756,.676),vec3(.91,.64,.555),underChin);
  return mix(c,skin,neck*tint*neckSoftness);
 }
`
export function neckTone(m){
 const amount={value:.88}
 Object.defineProperty(m,'neckSoftness',{get:()=>amount.value,set:v=>amount.value=Math.max(0,Math.min(1,v))})
 const compile=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey()
 m.customProgramCacheKey=()=>key+':suit-neck'
 m.onBeforeCompile=(s,renderer)=>{
  compile(s,renderer)
  s.uniforms.neckSoftness=amount
  s.vertexShader='varying vec3 vNeckBind;\n'+s.vertexShader.replace(/void main\s*\(\s*\)\s*\{/, '$&\n vNeckBind=position;')
  // MToon already inlines its own map chunk.
  if(!m.isMToonMaterial)s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',ShaderChunk.map_fragment)
  s.fragmentShader=correction+s.fragmentShader
   .replace('diffuseColor *= sampledDiffuseColor;', 'sampledDiffuseColor.rgb=softenNeck(sampledDiffuseColor.rgb); diffuseColor *= sampledDiffuseColor;')
   .replace('texture2D( shadeMultiplyTexture, shadeMultiplyTextureUv ).rgb','softenNeck(texture2D( shadeMultiplyTexture, shadeMultiplyTextureUv ).rgb)')
 }
}

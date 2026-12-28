import {Color,Vector3,Vector4} from 'three'

export const airControls={
 airStrength:['スクリーン強度',0,100,0],airFollow:['光源に追従',0,100,65],
 airCenter:['中央を保護',0,100,67],airTone:['明暗で塗り分け',0,100,50]
}
// Top left (key), top right, bottom left, bottom right (shadow).
export const palettes={
 '朝霞':['#ffcd78','#62cfee','#ff889e','#604cbc'],
 '桜色':['#ffbdab','#ffcddd','#ea6b99','#7445ae'],
 '夏空':['#fff4ac','#4fe7de','#39b4fa','#3343a1'],
 '夕映え':['#ff932d','#ff587b','#af4582','#352eaa'],
 '月夜':['#72adff','#7152e7','#368a9a','#351362']
}
export const validPalette=a=>Array.isArray(a)&&a.length===4&&a.every(c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c))
export function harmony(key){
 const {h,s}=new Color(key).convertLinearToSRGB().getHSL({})
 const swatch=(shift,l)=>'#'+new Color().setHSL(h+shift,Math.max(.5,s),l).convertSRGBToLinear().getHexString()
 return [key,swatch(.44,.68),swatch(-.12,.59),swatch(.5,.36)]
}
export function airUniforms(){
 return {airTint:{value:palettes.朝霞.map(()=>new Color())},airParams:{value:new Vector4()},
  airLight:{value:new Vector3()},airLens:{value:new Vector4()}}
}
export function setAir(u,g,bypass){
 u.airParams.value.set(bypass?0:g.airStrength??0,g.airFollow??65,g.airCenter??67,g.airTone??50).multiplyScalar(.01)
 const colors=g.airPalette??palettes.朝霞
 u.airTint.value.forEach((c,i)=>c.set(colors[i]).convertLinearToSRGB())
}
export function orientAir(u,sun,cam){
 u.airLight.value.copy(sun).transformDirection(cam.matrixWorldInverse)
 const m=cam.projectionMatrix.elements
 u.airLens.value.set(1/m[0],1/m[5],m[8],m[9])
}
export const airShader=`
uniform vec3 airTint[4],airLight;
uniform vec4 airParams,airLens;
vec3 airScreen(vec3 c,vec2 uv){
 if(airParams.x<=0.)return c;
 vec2 q=uv*2.-1.;
 vec3 ray=normalize(vec3((q+airLens.zw)*airLens.xy,-1.));
 // Rays and the sun are in view space. This stays continuous outside the
 // frustum and through backlighting, including camera roll and off-axis zoom.
 float facing=dot(ray,airLight);
 float sunward=dot(q,airLight.xy);
 float light=smoothstep(-.85,1.15,sunward+.55*facing);
 float follow=airParams.y;
 vec2 dynamicUV=vec2(1.-light,clamp(.56*uv.y+.44*light,0.,1.));
 vec2 p=mix(uv,dynamicUV,follow);
 float y=dot(c,vec3(.2126,.7152,.0722));
 p.y=mix(p.y,smoothstep(.12,.88,y),.58*airParams.w);
 vec3 tint=mix(mix(airTint[2],airTint[3],p.x),mix(airTint[0],airTint[1],p.x),p.y);
 float edge=smoothstep(.12,1.26,length(q));
 float amount=airParams.x*mix(1.,edge,airParams.z)*mix(1.,.64+.52*light,follow);
 return 1.-(1.-c)*(1.-tint*min(1.,amount));
}
`

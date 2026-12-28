// Local synthesis. No audio files or network calls.
export function ambience(button){
 let ctx,last=-1,sea,rolling,rumble,enabled=false
 function noise(type,hz){
  const buf=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate),samples=buf.getChannelData(0)
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  const n=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),g=ctx.createGain()
  n.buffer=buf;n.loop=true;filter.type=type;filter.frequency.value=hz;g.gain.value=0
  n.connect(filter).connect(g).connect(ctx.destination);n.start()
  return g.gain
 }
 button.onclick=()=>{
  button.blur()
  if(!ctx){ctx=new AudioContext();sea=noise('bandpass',940);rolling=noise('bandpass',430);rumble=noise('lowpass',156)}
  enabled=!enabled;button.classList.toggle('on',enabled)
  if(enabled)ctx.resume();else ctx.suspend()
 }
 return (time,p,x,z)=>{
  if(!enabled)return
  const t=ctx.currentTime,near=1/(1+Math.hypot(x,z)*.12)
  const f=10*(p-8)-x,level=1/(1+.14*Math.hypot(z,Math.max(-f,f-80,0)))
  sea.setTargetAtTime((.122+.057*Math.sin(time*1.19)+.024*Math.sin(time*2.7))/(1+(z+15)*.083),t,.14)
  rolling.setTargetAtTime(level*(.31+.07*Math.sin(p*26)),t,.04)
  rumble.setTargetAtTime(level*.98,t,.08)
  let beat=Math.floor(p*2.5)
  if(p>.45&&p<20&&beat!==last){
   for(let [hz,power] of [[683,.062],[714,.042],[1415,.012],[2070,.006]]){
    const o=ctx.createOscillator(),g=ctx.createGain()
    o.frequency.value=hz;g.gain.setValueAtTime(.00001,t);g.gain.exponentialRampToValueAtTime(power*near,t+.008)
    g.gain.exponentialRampToValueAtTime(.00001,t+.61)
    o.connect(g).connect(ctx.destination);o.start();o.stop(t+.63)
   }
  }
  last=beat
 }
}

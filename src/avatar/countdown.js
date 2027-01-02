// 演技収録の開始前に、残り秒数をプレビューの中央へ大きく出す。
// 数字は画面の部品なので、映像、Spout2 送信、書き出し、保存データには入らない。
export const COUNTDOWN_SECONDS=3

export function countdown(root,preview,seconds=COUNTDOWN_SECONDS){
 const box=document.createElement('div')
 box.id='mcCount';box.hidden=true;box.setAttribute('role','timer')
 preview.append(box)
 let end=0,done,shown
 function stop(){
  done=undefined;box.hidden=true;root.removeAttribute('data-countdown')
 }
 function tick(now=performance.now()){
  if(!done)return
  const left=Math.ceil((end-now)/1000)
  if(left<=0){const fn=done;stop();fn();return}
  if(left!==shown)box.textContent=shown=left
 }
 return {
  start(fn){done=fn;shown=undefined;end=performance.now()+seconds*1000;box.hidden=false;root.setAttribute('data-countdown','');tick()},
  tick,
  // 待っている途中だったときだけ true を返す
  cancel(){const waiting=!!done;stop();return waiting},
  get active(){return !!done}
 }
}

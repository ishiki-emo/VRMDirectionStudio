// Stable negative IDs are stored in .morning.json. Nonnegative IDs refer to imports.
export const presets=[
 {id:-1,name:'キラーン',durationMs:1150,use:'決め台詞・発見・眼鏡の星。主音は開始75ms後'},
 {id:-2,name:'ポン',durationMs:250,use:'挨拶・話題の提示・字幕の登場'},
 {id:-3,name:'ツッコミ',durationMs:310,use:'オチ・驚き・勢いのある訂正'},
 {id:-4,name:'ピンポン',durationMs:710,use:'正解・お知らせ・納得'},
 {id:-5,name:'しょんぼり',durationMs:650,use:'失敗・落胆・気まずい間'},
 {id:-6,name:'シュッ',durationMs:320,use:'場面転換・素早いカット。ピークは開始120ms後'},
 // file のある音は private/studio-library/se から本人用 HTML とランチャーにだけ入る。gain は聞こえる大きさを揃える係数。
 {id:-7,name:'ジャン！',durationMs:1776,use:'題名・冒頭のつかみ',file:'ジャン！.mp3',gain:0.91},
 {id:-8,name:'ジャジャーン',durationMs:1845,use:'記念日や主役の発表。1本に1回',file:'ジャジャーン.mp3',gain:0.86},
 {id:-9,name:'ニュッ',durationMs:221,use:'見出しや画像がひょっこり登場',file:'ニュッ1.mp3',gain:1.10},
 {id:-10,name:'チーン',durationMs:3530,use:'しょんぼり・残念な結末。余韻が長い',file:'チーン1.mp3',gain:1.24},
 {id:-11,name:'ぷよん',durationMs:155,use:'かわいい一言・柔らかい動き',file:'ぷよん.mp3',gain:1.05},
 {id:-12,name:'キラッ',durationMs:989,use:'素敵な言葉・小さな発見・結びの輝き',file:'キラッ1.mp3',gain:0.80},
 {id:-13,name:'和太鼓ドン',durationMs:3349,use:'力強い断言。ピークは開始370ms後',file:'和太鼓でドン.mp3',gain:1.00},
 {id:-14,name:'ショック',durationMs:2470,use:'衝撃の事実。ピークは開始115ms後',file:'ショック1.mp3',gain:1.19},
 {id:-15,name:'ピコッ',durationMs:1001,use:'見出し・短い強調の小さな合図',file:'ピコッ.mp3',gain:0.94},
 {id:-16,name:'クイズ出題',durationMs:1649,use:'問いかけの行の頭',file:'クイズ出題1.mp3',gain:0.68},
 {id:-17,name:'クイズ正解',durationMs:1698,use:'答えや正体が明かされる瞬間',file:'クイズ正解1.mp3',gain:0.71},
 {id:-18,name:'シーン切り替え 小',durationMs:1008,use:'話題転換・カットの頭',file:'シーン切り替え1.mp3',gain:1.00},
 {id:-19,name:'シーン切り替え 大',durationMs:1896,use:'大きな場面転換。ピークは開始205ms後',file:'シーン切り替え2.mp3',gain:0.91},
 {id:-20,name:'間抜け A',durationMs:1132,use:'ゆるいオチ・ずっこけ。ピークは開始195ms後',file:'間抜け1.mp3',gain:0.99},
 {id:-21,name:'間抜け B',durationMs:1242,use:'勢いのあるずっこけ・失敗談のオチ',file:'間抜け4.mp3',gain:1.17}
]
const ms={type:'integer',minimum:0,maximum:3600000}
export const seFields={
 asset:{type:'integer',minimum:-presets.length,maximum:1000000,description:'SE id from studio_se. Negative for built-in sounds.'},
 cueStartMs:{...ms,description:'Exact startMs of an existing subtitle. Use this OR startMs.'},
 offsetMs:{type:'integer',minimum:-5000,maximum:5000,description:'Signed offset from cueStartMs only.'},
 startMs:{...ms,description:'Absolute time for visual beats, e.g. lensFlash.'},
 durationMs:{...ms,minimum:1},trimMs:ms,volume:{type:'number',minimum:0,maximum:100},
 fadeInMs:ms,fadeOutMs:ms
}
export function checkSE(c){
 if(!c||!Object.hasOwn(c,'asset')||(c.startMs===undefined)===(c.cueStartMs===undefined)||
    (c.startMs!==undefined&&c.offsetMs!==undefined))throw Error('SE の素材と開始位置を確認してください')
 for(const [key,n] of Object.entries(c)){
  const f=seFields[key]
  if(!Object.hasOwn(seFields,key)||!Number.isFinite(n)||n<f.minimum||n>f.maximum||
   (f.type==='integer'&&!Number.isSafeInteger(n)))throw Error('SE 指定が不正です '+key)
 }
}

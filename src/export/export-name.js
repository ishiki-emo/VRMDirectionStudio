// The daily videos are named 20261225yt and 20261225-Short. The day comes from
// the first dated file name (voice, then project); undated work keeps its own name.
export function exportName(ratio,sources,name,now=new Date()){
 const day=sources.map(s=>/(?:^|\D)(20\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]))(?!\d)/.exec(s??'')?.[1]).find(Boolean)
 if(!day&&name)return name
 const today=now.getFullYear()+String(now.getMonth()+1).padStart(2,'0')+String(now.getDate()).padStart(2,'0')
 return (day??today)+(ratio<1?'-Short':'yt')
}

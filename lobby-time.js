// The shader uses -1 outside the remastered lobby. Project files use stable names.
export const periods=['morning','day','evening','night']
export function timeOptions(select){
 const labels=['朝','昼','夕方','夜']
 periods.forEach((v,i)=>select.add(new Option(labels[i],v)))
}
export const lobbyTime={value:-1}

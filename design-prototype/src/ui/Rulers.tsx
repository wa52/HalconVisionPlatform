import {useMemo} from 'react'

type AxisProps={length:number;pixels:number;offset:number;scale:number;cursor?:number;vertical?:boolean}
// Keep labels about one short number apart, even when the viewport is panned off origin.
function ticks(length:number,pixels:number,offset:number,scale:number){
  const target=58/scale,base=10**Math.floor(Math.log10(target))
  const step=Math.max(1,Math.ceil(([1,2,5,10].find(n=>n*base>=target)||10)*base))
  const minor=step>=5?Math.max(1,Math.round(step/5)):1
  const start=Math.max(0,Math.ceil(-offset/scale/minor)*minor)
  const end=Math.min(pixels-1,(length-offset)/scale)
  const points=[]
  for(let n=start;n<=end&&points.length<800;n+=minor){
    const v=Math.round(offset+(n+.5)*scale)+.5
    points.push({v,n,major:n%step===0})
  }
  return points
}
export function Axis({length,pixels,offset,scale,cursor,vertical=false}:AxisProps){
  const points=useMemo(()=>ticks(length,pixels,offset,scale),[length,pixels,offset,scale])
  const marker=cursor!==undefined?offset+(cursor+.5)*scale:null
  return <svg aria-hidden className={'axis '+(vertical?'vertical':'horizontal')} width={vertical?22:length} height={vertical?length:22}>
    {points.map(({v,n,major})=><g key={n} transform={vertical?'translate(0 '+v+')':'translate('+v+' 0)'}>
      <path d={vertical?(major?'M14 0h8':'M18 0h4'):(major?'M0 14v8':'M0 18v4')} stroke={major?'#b2c1ce':'#758698'}/>
      {major&&v<length-23&&(vertical?<text x={10.5} y={3} transform="rotate(90 10.5 3)">{n}</text>:<text x={3} y={12.5}>{n}</text>)}
    </g>)}
    {marker!==null&&<path fill="#ffcc59" d={vertical?'M22 '+marker+'l-7 -4v8z':'M'+marker+' 22l-4 -7h8z'}/>}
  </svg>
}

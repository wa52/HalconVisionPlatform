import type {Mark,Rect,Region} from '../core/model'
import type {PointerEvent} from 'react'

type ScreenMark={rect:Rect;type:Mark['type'];color:string;dash?:boolean;label?:string;muted?:boolean}
type Label={x:number;y:number;w:number;text:string;color:string}
const tones={ok:'#38e3ac',bad:'#ff646e',info:'#6bb7ff',guide:'#ffcb58'}
function placeLabels(items:ScreenMark[],width:number,height:number,small:boolean){
  const labels:Label[]=[]
  for(const m of items){
    if(!m.label||width<74||height<35)continue
    const {x,y,w,h}=m.rect
    if(x+Math.max(0,w)<0||x+Math.min(0,w)>width||y+Math.max(0,h)<0||y+Math.min(0,h)>height)continue
    let text=small?m.label.split('  ')[0]:m.label
    if(text.length>30)text=text.slice(0,29)+'…'
    const len=Math.min(width-4,Math.ceil([...text].reduce((v,c)=>v+(c.charCodeAt(0)>255?12:7),0))+12)
    const left=Math.min(Math.max(x,2),width-len-2)
    const candidates=[[left,y-22],[left,y+h+3],[x+w+5,y],[x-len-4,y],[left,y+4]]
    for(const [lx,ly] of candidates){
      if(lx<1||ly<1||lx+len>width-1||ly+18>height-1)continue
      if(labels.some(l=>lx<l.x+l.w+2&&lx+len+2>l.x&&ly<l.y+21&&ly+21>l.y))continue
      labels.push({x:lx,y:ly,w:len,text,color:m.color});break
    }
  }
  return labels
}
function Shape({m,small}:{m:ScreenMark;small:boolean}){
  const {x,y,w,h}=m.rect
  const cx=x+w/2,cy=y+h/2
  const props={stroke:m.color,strokeWidth:small?1.2:1.65,fill:'none',strokeDasharray:m.dash?'6 4':undefined}
  if(m.type==='circle')return <g {...props}><ellipse cx={cx} cy={cy} rx={Math.max(0,w/2)} ry={Math.max(0,h/2)}/>{w>55&&<path d={'M'+(cx-7)+' '+cy+'h14 M'+cx+' '+(cy-7)+'v14'}/>}</g>
  if(m.type==='point')return <circle cx={x} cy={y} r={2} fill={m.color}/>
  if(m.type==='line')return <g {...props}><line x1={x} y1={y} x2={x+w} y2={y+h}/><circle cx={x} cy={y} r={2}/><circle cx={x+w} cy={y+h} r={2}/></g>
  const t=Math.min(11,Math.max(1,Math.min(w,h)*.24))
  return <g {...props}><rect x={x} y={y} width={w} height={h} fill={m.color} fillOpacity={m.muted?0:0.035}/>
    {!m.dash&&!small&&<path strokeWidth={2.6} d={['M',x,y+t,'v',-t,'h',t,'M',x+w-t,y,'h',t,'v',t,'M',x+w,y+h-t,'v',t,'h',-t,'M',x+t,y+h,'h',-t,'v',-t].join(' ')}/>}
  </g>
}
export function Overlay({marks,rois,selectedId,scale,x,y,width,height,small,live,editable,onDrag,showLabels}:{
  marks:Mark[];rois:Region[];selectedId?:string;scale:number;x:number;y:number;width:number;height:number;small:boolean;live?:Rect;editable:boolean
  onDrag:(e:PointerEvent<SVGElement>,key:string,r:Region)=>void;showLabels:boolean
}){
  const project=(r:Rect)=>({x:x+r.x*scale,y:y+r.y*scale,w:r.w*scale,h:r.h*scale})
  const shapes:ScreenMark[]=marks.map(m=>({rect:project(m.rect),type:m.type,label:m.label,color:tones[m.tone||'ok'],dash:m.dashed}))
  const ordered=rois.filter(r=>r.enabled&&r.w>0&&r.h>0).sort((a,b)=>Number(a.id===selectedId)-Number(b.id===selectedId))
  const frames=ordered.map(r=>({type:'rect' as const,rect:project(live&&r.id===selectedId?live:r),color:r.id===selectedId?'#ffcc59':'#83ceff',label:r.name,dash:r.id!==selectedId,muted:true}))
  // Mount a matching region and its score together to keep small apertures unobstructed.
  const merged=frames.map(frame=>{
    const r=frame.rect
    const match=shapes.find(s=>s.label&&s.label.split('  ')[0]===frame.label&&s.rect.x+s.rect.w/2>=r.x&&s.rect.x+s.rect.w/2<r.x+r.w&&s.rect.y+s.rect.h/2>=r.y&&s.rect.y+s.rect.h/2<r.y+r.h)
    if(!match)return frame
    const combined={...frame,label:match.label,color:match.color}
    match.label=undefined
    return combined
  })
  const labels=showLabels?placeLabels([...merged,...shapes],width,height,small):[]
  return <svg width={width} height={height} className="overlay" aria-label="检测与区域叠加">
    <g className="geometry">{shapes.map((m,i)=><Shape key={i} m={m} small={small}/>)}</g>
    {ordered.map((r,i)=>{
      const m=frames[i],{x,y,w,h}=m.rect
      const handles=[['nw',x,y],['ne',x+w,y],['se',x+w,y+h],['sw',x,y+h],...(w>32&&h>32?[['n',x+w/2,y],['s',x+w/2,y+h],['e',x+w,y+h/2],['w',x,y+h/2]]:[])] as [string,number,number][]
      return <g key={r.id} data-roi={r.id}><Shape m={m} small={small}/>
        {editable&&!r.locked&&<rect x={x} y={y} width={w} height={h} className="roi-move" onPointerDown={e=>onDrag(e,'move',r)}/>}
        {editable&&!r.locked&&selectedId===r.id&&handles.map(([key,hx,hy])=><rect key={key} data-grip={key} x={hx-4.5} y={hy-4.5} width="9" height="9" rx="1" fill="#ffcc59" stroke="#422d09" strokeWidth={1} style={{cursor:key+'-resize',pointerEvents:'all'}} onPointerDown={e=>onDrag(e,key,r)}/>)}
      </g>
    })}
    {live&&!selectedId&&<Shape small={false} m={{rect:project(live),type:'rect',color:'#ffcc59',dash:true}}/>}
    {labels.map((l,i)=><g key={i} transform={'translate('+l.x+' '+l.y+')'}>
      <rect width={l.w} height={18} fill="#0d1d24" opacity=".94" rx={2.5}/><text x={6} y={13} fill={l.color} fontWeight="600" fontSize={small?10:11.5}>{l.text}</text>
    </g>)}
  </svg>
}

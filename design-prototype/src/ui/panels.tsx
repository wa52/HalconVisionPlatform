import {useState,useLayoutEffect,useRef,type ReactNode,type PointerEvent as ReactPointer} from 'react'
import {PanelLeftClose,PanelRightClose,PanelBottomClose,PanelRightOpen,PanelLeftOpen,PanelBottomOpen} from 'lucide-react'
import {Btn} from './kit'
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v))
type Side='left'|'right'|'bottom'
type Config={size:number;hidden:boolean}
const key=(id:string)=>'hv-layout-1/'+id
const readers=new Set<()=>void>()
const openers=new Map<string,()=>void>()
export function revealPane(id:string){
  openers.get(id)?.()
}
export function resetLayout(){
  try{Object.keys(localStorage).filter(k=>k.startsWith('hv-layout-1/')).forEach(k=>localStorage.removeItem(k))}catch{/* optional */}
  for(const reset of readers)reset()
}
function usePanel(id:string,initial:number,min:number,max:number,collapseAt:number){
  const [saved,setSaved]=useState<Config|undefined>(()=>{
    try{
      const value=JSON.parse(localStorage.getItem(key(id))||'null')
      if(value&&Number.isFinite(value.size))return {size:clamp(value.size,min,max),hidden:!!value.hidden}
    }catch{/* ephemeral mode */}
  })
  const size=saved||{size:clamp(initial,min,max),hidden:innerWidth<collapseAt}
  useLayoutEffect(()=>{
    const reset=()=>setSaved(undefined)
    readers.add(reset)
    return ()=>{readers.delete(reset)}
  },[])
  const update=(patch:Partial<Config>)=>{
    const config={...size,...patch}
    try{localStorage.setItem(key(id),JSON.stringify(config))}catch{/* storage unavailable */}
    setSaved(config)
  }
  useLayoutEffect(()=>{
    openers.set(id,()=>{if(size.hidden)update({hidden:false})})
    return ()=>{openers.delete(id)}
  },[id,size.hidden,size.size])
  return {size,update}
}
export function Pane({name,side,id,initial,min,max,children,collapseAt=0,header,actions,className=''}:{
  name:string;side:Side;id:string;initial:number;min:number;max:number;children:ReactNode;collapseAt?:number;header?:ReactNode;actions?:ReactNode;className?:string
}){
  const {size,update}=usePanel(id,initial,min,max,collapseAt)
  const bottom=side==='bottom'
  const [limit,setLimit]=useState(max)
  const ref=useRef<HTMLElement>(null)
  useLayoutEffect(()=>{
    const host=ref.current!.parentElement!
    const measure=()=>{
      const space=bottom?host.clientHeight:host.clientWidth
      const reserve=bottom?210:Math.min(474,Math.max(320,space*0.45))
      const others=Array.from(host.children).filter(c=>c!==ref.current&&c.classList.contains('pane')&&!c.classList.contains('bottom'))
      const used=others.reduce((sum,c)=>sum+c.getBoundingClientRect().width,0)
      setLimit(Math.max(min,Math.min(max,space-reserve-used)))
    }
    const ro=new ResizeObserver(measure)
    ro.observe(host);for(const el of host.children)if(el.classList.contains('pane')&&el!==ref.current)ro.observe(el)
    measure();return ()=>ro.disconnect()
  },[bottom,min,max])
  const direction=side==='left'?1:-1
  const amount=clamp(size.size,min,limit)
  const resize=(n:number)=>update({size:clamp(n,min,limit)})
  function startDrag(e:ReactPointer<HTMLDivElement>){
    const base=bottom?e.clientY:e.clientX,el=e.currentTarget
    e.preventDefault();el.setPointerCapture(e.pointerId)
    el.onpointermove=ev=>resize(amount+((bottom?ev.clientY:ev.clientX)-base)*direction)
    el.onlostpointercapture=()=>{el.onpointermove=null}
  }
  const Close=side==='left'?PanelLeftClose:bottom?PanelBottomClose:PanelRightClose
  const Open=side==='left'?PanelLeftOpen:bottom?PanelBottomOpen:PanelRightOpen
  const style=bottom?{height:size.hidden?35:amount}:{width:size.hidden?36:amount}
  return <section ref={ref} aria-label={name} className={['pane',side,size.hidden?'folded':'',className].join(' ')} style={style}>
    {size.hidden?<Btn aria-label={'恢复'+name} tip={'恢复'+name} icon={Open} onClick={()=>update({hidden:false})}><span>{name}</span></Btn>:<>
      <div className="pane-head">{header||<h2>{name}</h2>}<span className="push"/>{actions}<Btn icon={Close} tip={'折叠'+name} onClick={()=>update({hidden:true})}/></div>
      <div className="pane-inner">{children}</div>
      <div className="splitter" role="separator" tabIndex={0} aria-label={'调整'+name+'尺寸'} aria-valuenow={Math.round(amount)} aria-valuemin={min} aria-valuemax={Math.round(limit)} aria-orientation={bottom?'horizontal':'vertical'} data-tip="拖动调整大小，双击恢复默认尺寸" onPointerDown={startDrag} onDoubleClick={()=>resize(initial)} onKeyDown={e=>{
        if(['ArrowLeft','ArrowUp','ArrowDown','ArrowRight','Home','End'].includes(e.key)){
          e.preventDefault()
          resize(e.key==='Home'?min:e.key==='End'?limit:amount+direction*(['ArrowRight','ArrowDown'].includes(e.key)?12:-12))
        }
      }}/>
    </>}
  </section>
}

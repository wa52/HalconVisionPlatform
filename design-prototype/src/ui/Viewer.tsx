import {useEffect,useLayoutEffect,useRef,useState, type ReactNode, type PointerEvent as ReactPointer, type KeyboardEvent} from 'react'
import { BringToFront, ChevronDown, CircleOff, Crosshair, Eye, EyeOff, Hand, ImageOff, Maximize2, Minus, Plus, Scan, ScanLine, SquareDashed, X, MousePointer2,Ruler,Focus } from 'lucide-react'
import normal from '../assets/flange.png'
import missing from '../assets/flange-missing.png'
import {type Frame,type Mark,type Rect,type Region,rectOf,within} from '../core/model'
import {useStudio,notify} from '../core/store'
import {Btn,Empty,Modal} from './kit'
import {Axis} from './Rulers'
import {Overlay} from './Overlay'

export interface ViewerProps {
  frame?:Frame;marks?:Mark[];regions?:Region[];selectedId?:string
  onChange?:(r:Rect,id?:string)=>void;onSelect?:(id:string)=>void
  drawing?:string;cancel?:()=>void;styleMode?:'gray'|'blur'|'mask'|'threshold'|'raw'
  header?:ReactNode;compact?:boolean;expand?:(show:boolean)=>void;empty?:string;foot?:string;allowEdit?:boolean
  maskIndex?:number;threshold?:[number,number];extra?:ReactNode;hideLabels?:boolean;rulers?:boolean;detachable?:string;initialVisibility?:boolean
}
const clamp=(x:number,l:number,h:number)=>Math.max(l,Math.min(x,h))
interface Interaction{mode:string;x:number;y:number;dx:number;dy:number;rect?:Region;id:number}
const initialView={zoom:1,dx:0,dy:0}
export function fileUrl(key:string,files:Record<string,{url:string;key:string}[]>){
  return key==='normal'?normal:key==='missing'?missing:Object.values(files).flat().find(v=>v.key===key)?.url
}
function Processed({src,w,h,mode,threshold,marks,index}:{src:string;w:number;h:number;mode:ViewerProps['styleMode'];threshold?:[number,number];marks:Mark[];index:number}){
  const ref=useRef<HTMLCanvasElement>(null)
  const [min,max]=threshold||[0,38]
  useEffect(()=>{
    const canvas=ref.current
    if(!canvas)return
    const ctx=canvas.getContext('2d')!
    let alive=true
    if(mode==='mask'){
      ctx.fillStyle='#071017';ctx.fillRect(0,0,w,h)
      for(const [i,m] of marks.entries()){
        if(index&&index!==(m.maskIndex??i+1))continue
        const r=m.rect
        ctx.fillStyle='#e2e9ee';ctx.beginPath();ctx.arc(r.x+r.w/2,r.y+r.h/2,r.w/2,0,Math.PI*2);ctx.fill()
        ctx.fillStyle='#071017';ctx.beginPath();ctx.arc(r.x+r.w/2,r.y+r.h/2,r.w*.21,0,Math.PI*2);ctx.fill()
      }
    }else{
      const img=new Image()
      img.onload=()=>{
        if(!alive)return
        ctx.drawImage(img,0,0,w,h)
        const data=ctx.getImageData(0,0,w,h)
        for(let i=0;i<data.data.length;i+=4){
          const l=data.data[i]*.299+data.data[i+1]*.587+data.data[i+2]*.114
          data.data[i]=data.data[i+1]=data.data[i+2]=l>=min&&l<=max?255:0
        }
        ctx.putImageData(data,0,0)
      }
      img.src=src
    }
    return ()=>{alive=false}
  },[src,w,h,min,max,mode,marks,index])
  return <canvas width={w} height={h} ref={ref}/>
}
export function Viewer(props:ViewerProps){
  const [detached,detach]=useState<boolean|null>(null)
  return <><Viewport {...props} expand={props.detachable&&!props.drawing?detach:props.expand}/>
    {detached!==null&&props.detachable&&<Modal full title={props.detachable} onClose={()=>detach(null)}>
      <Viewport {...props} compact={false} header={<strong className="ellipsis">{props.frame?.name}</strong>} initialVisibility={detached} allowEdit={false} onChange={undefined} onSelect={undefined} expand={undefined} drawing={undefined} cancel={undefined} extra={undefined}/>
    </Modal>}</>
}
function Viewport({frame,marks=[],regions=[],selectedId,onSelect,onChange,drawing,cancel,styleMode='raw',header,compact=false,expand,empty,foot,allowEdit=true,maskIndex=0,threshold,extra,hideLabels,rulers=false,initialVisibility=true}:ViewerProps){
  const host=useRef<HTMLDivElement>(null)
  const [size,setSize]=useState({w:1,h:1})
  const [view,setView]=useState(initialView)
  const [cursor,moveCursor]=useState<{x:number;y:number}>()
  const [show,toggle]=useState(initialVisibility)
  const [axes,setAxes]=useState(rulers)
  const [pan,setPan]=useState(false)
  const [live,setLive]=useState<Rect>()
  const action=useRef<Interaction|null>(null)
  const liveRef=useRef<Rect|undefined>(undefined)
  const assets=useStudio(s=>s.assets)
  const src=frame&&fileUrl(frame.key,assets)
  const w=frame?.width||1,h=frame?.height||1
  const margin=compact?4:Math.min(22,size.w*.022,size.h*.04)
  const fit=Math.max(0.0001,Math.min((size.w-2*margin)/w,(size.h-2*margin)/h)),scale=view.zoom*fit
  const x=(size.w-w*scale)/2+view.dx,y=(size.h-h*scale)/2+view.dy
  const roi=regions.find(r=>r.id===selectedId&&r.enabled)
  const showAxes=rulers&&axes&&!!src
  function fitRoi(){
    if(!roi)return
    const zoom=clamp(.76*Math.min(size.w/roi.w,size.h/roi.h)/fit,.15,24)
    setView({zoom,dx:(w/2-roi.x-roi.w/2)*zoom*fit,dy:(h/2-roi.y-roi.h/2)*zoom*fit})
    toggle(true)
  }
  const canEdit=!!onChange&&allowEdit&&!drawing&&!pan&&show
  const imgStyle={width:w*scale,height:h*scale,transform:'translate('+x+'px,'+y+'px)'}
  useLayoutEffect(()=>{
    const el=host.current!
    const ro=new ResizeObserver(([item])=>setSize({w:Math.max(1,item.contentRect.width),h:Math.max(1,item.contentRect.height)}))
    ro.observe(el);return ()=>ro.disconnect()
  },[])
  function abort(){action.current=null;liveRef.current=undefined;setLive(undefined)}
  useEffect(()=>{abort();setView(initialView);moveCursor(undefined)},[frame?.space,w,h])
  useEffect(()=>{abort();if(drawing){toggle(true);setPan(false)}},[drawing])
  function zoom(factor:number,atX=size.w/2,atY=size.h/2){
    setView(old=>{
      const zoom=clamp(old.zoom*factor,.15,24),ratio=zoom/old.zoom
      return {zoom,dx:(old.dx-(atX-size.w/2))*ratio+atX-size.w/2,dy:(old.dy-(atY-size.h/2))*ratio+atY-size.h/2}
    })
  }
  useEffect(()=>{
    const el=host.current!
    function wheel(e:WheelEvent){
      if(!src)return
      e.preventDefault()
      const r=el.getBoundingClientRect()
      zoom(e.deltaY>0?1/1.16:1.16,e.clientX-r.left,e.clientY-r.top)
    }
    el.addEventListener('wheel',wheel,{passive:false})
    return ()=>el.removeEventListener('wheel',wheel)
  },[size,src])
  function position(e:{clientX:number;clientY:number}){
    const r=host.current!.getBoundingClientRect()
    return {x:Math.round((e.clientX-r.left-x)/scale),y:Math.round((e.clientY-r.top-y)/scale)}
  }
  function start(e:ReactPointer,mode:string,rect?:Region){
    if(!src||e.button>1||action.current)return
    e.preventDefault();e.stopPropagation()
    const point=position(e)
    if(mode==='draw'&&(point.x<0||point.y<0||point.x>=w||point.y>=h))return
    if(rect)onSelect?.(rect.id)
    host.current!.focus({preventScroll:true})
    host.current!.setPointerCapture(e.pointerId)
    action.current={mode,x:mode==='pan'?e.clientX:point.x,y:mode==='pan'?e.clientY:point.y,dx:view.dx,dy:view.dy,rect,id:e.pointerId}
  }
  function move(e:ReactPointer){
    if(!src)return
    const point=position(e),a=action.current
    moveCursor(point.x>=0&&point.x<w&&point.y>=0&&point.y<h?point:undefined)
    if(!a||a.id!==e.pointerId)return
    if(a.mode==='pan'){setView(v=>({...v,dx:a.dx+e.clientX-a.x,dy:a.dy+e.clientY-a.y}));return}
    const dx=point.x-a.x,dy=point.y-a.y
    let rect:Rect
    if(a.mode==='draw'){
      const sx=clamp(point.x,0,w-1),sy=clamp(point.y,0,h-1)
      rect={x:Math.min(a.x,sx),y:Math.min(a.y,sy),w:Math.abs(a.x-sx),h:Math.abs(a.y-sy)}
    }else{
      const r=a.rect!
      if(a.mode==='move')rect={...rectOf(r),x:clamp(r.x+dx,0,w-1-r.w),y:clamp(r.y+dy,0,h-1-r.h)}
      else{
        const x1=a.mode.includes('w')?clamp(r.x+dx,0,r.x+r.w-2):r.x
        const y1=a.mode.includes('n')?clamp(r.y+dy,0,r.y+r.h-2):r.y
        const x2=a.mode.includes('e')?clamp(r.x+r.w+dx,x1+2,w-1):r.x+r.w
        const y2=a.mode.includes('s')?clamp(r.y+r.h+dy,y1+2,h-1):r.y+r.h
        rect={x:x1,y:y1,w:x2-x1,h:y2-y1}
      }
    }
    liveRef.current=rect;setLive(rect)
  }
  function finish(){
    const a=action.current,r=liveRef.current
    if(a&&r&&within(r,w,h))onChange?.(r,a.rect?.id)
    else if(a?.mode==='draw')notify('请在图像内拖动绘制有效矩形','error')
    abort()
  }
  function keyboard(e:KeyboardEvent){
    if(e.key==='Escape'){abort();cancel?.();return}
    if(e.key==='+'||e.key==='=')zoom(1.25)
    if(e.key==='-')zoom(.8)
    if(e.key==='0')setView(initialView)
    if(!e.key.startsWith('Arrow'))return
    e.preventDefault()
    const n=e.shiftKey?10:1
    const dx=e.key==='ArrowLeft'?-n:e.key==='ArrowRight'?n:0,dy=e.key==='ArrowUp'?-n:e.key==='ArrowDown'?n:0
    const r=regions.find(v=>v.id===selectedId&&!v.locked)
    if(canEdit&&r&&r.enabled)onChange?.({x:clamp(r.x+dx,0,w-r.w-1),y:clamp(r.y+dy,0,h-r.h-1),w:r.w,h:r.h},r.id)
    else setView(v=>({...v,dx:v.dx+dx*10,dy:v.dy+dy*10}))
  }
  return <div className={'viewer '+(compact?'compact-viewer':'')}>
    <div className="image-tools toolbar">
      {header&&<div className="viewer-source">{header}</div>}
      <span className="push"/>
      <div className="toolset">
        {rulers&&<Btn tip="显示像素标尺" icon={Ruler} active={axes} disabled={!src} onClick={()=>setAxes(!axes)}/>}
        {roi&&onChange&&!compact&&<Btn tip="聚焦选中区域" icon={Focus} disabled={!src||!!drawing} onClick={fitRoi}/>}
        {onChange&&!compact&&<><Btn tip={pan?'切换至区域选择与编辑':'平移图像'} icon={pan?MousePointer2:Hand} active={pan} disabled={!src||!!drawing} onClick={()=>setPan(!pan)}/><i className="divider"/></>}
        <Btn tip="缩小图像" icon={Minus} disabled={!src||view.zoom<=.15} onClick={()=>zoom(.8)}/>
        {!compact&&<Btn tip="按原始像素显示" className="pct" disabled={!src} onClick={()=>setView({zoom:1/fit,dx:0,dy:0})}>{src?Math.round(scale*100)+'%':'—'}</Btn>}
        <Btn tip="放大图像" icon={Plus} disabled={!src||view.zoom>=24} onClick={()=>zoom(1.25)}/>
        <Btn tip="图像适应窗口" icon={Scan} disabled={!src} onClick={()=>setView(initialView)}/>
        {(regions.length>0||marks.length>0)&&<Btn tip={show?'隐藏图形叠加':'显示图形叠加'} icon={show?Eye:EyeOff} disabled={!src||!!drawing} onClick={()=>toggle(!show)}/>}
        {expand&&<Btn tip="独立放大图像" icon={Maximize2} onClick={()=>expand(show)} disabled={!src}/>}
      </div>
    </div>
    {extra}
    {drawing&&<div className="draw-hint"><SquareDashed size={15}/><span>{drawing} · 在图像上拖动矩形，Esc 取消</span><Btn tip="取消绘制" icon={X} onClick={cancel}/></div>}
    <div className={'stage-frame '+(showAxes?'with-axes':'')}>
    {showAxes&&<>
      <span className="axis-corner" aria-hidden>px</span>
      <Axis length={size.w} pixels={w} offset={x} scale={scale} cursor={cursor?.x}/>
      <Axis vertical length={size.h} pixels={h} offset={y} scale={scale} cursor={cursor?.y}/>
    </>}
    <div ref={host} tabIndex={0} className={'stage '+(drawing?'drawing':'')} aria-label="图像视口" onPointerDown={e=>start(e,drawing&&e.button===0?'draw':'pan')} onPointerMove={move}
      onPointerUp={finish} onPointerCancel={abort} onLostPointerCapture={abort} onPointerLeave={()=>moveCursor(undefined)} onKeyDown={keyboard}>
      {src?<><div style={imgStyle} className={'pixels '+styleMode}>
        {styleMode==='mask'||styleMode==='threshold'?<Processed src={src} w={w} h={h} mode={styleMode} threshold={threshold} marks={marks} index={maskIndex}/>:<img src={src} alt={frame?.name||'图像'} draggable="false"/>}
      </div>
      {show&&<Overlay x={x} y={y} scale={scale} width={size.w} height={size.h} small={compact} live={live}
        marks={styleMode==='mask'?[]:marks} rois={drawing?[]:regions} selectedId={drawing?undefined:selectedId} editable={canEdit} onDrag={start} showLabels={!hideLabels}/>}</>:<Empty icon={ImageOff} title={empty||'暂无当前图像'}/>}
    </div>
    </div>
    {!compact&&<div className="image-foot"><span className="ellipsis" data-tip={foot||frame?.name}>{foot||frame?.name||'等待图像'}</span>
      {frame&&<><span>{frame.corrected?'基准空间':'原图空间'}</span><span className="mono">{w} × {h}</span><span className="mono coords">{live?live.w+' × '+live.h+' px':cursor?'X '+cursor.x+'  Y '+cursor.y:'X —  Y —'}</span></>}</div>}
  </div>
}

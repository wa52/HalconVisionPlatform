import { useEffect, useRef, useState, useLayoutEffect, type ButtonHTMLAttributes,type ReactNode,type InputHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { type LucideIcon, Check, ChevronDown, CircleAlert, CircleCheck, CircleX, Inbox, Search, X, Copy, MinusCircle, LoaderCircle } from 'lucide-react'
import {notify} from '../core/store'

type ButtonProps=ButtonHTMLAttributes<HTMLButtonElement>&{icon?:LucideIcon;tip:string;active?:boolean;size?:number}
export function Btn({icon:Icon,tip,active,size=16,className='',children,...rest}:ButtonProps){
  return <button type="button" className={['btn',children?'':'square',active?'active':'',className].join(' ')} data-tip={tip} aria-label={children?undefined:tip} aria-pressed={active} {...rest}>
    {Icon&&<Icon size={size} aria-hidden/>}{children}
  </button>
}
export function Segments<T extends string>({value,options,onChange,small=false,label}:{value:T;options:readonly T[];onChange:(t:T)=>void;small?:boolean;label:string}){
  return <div role="group" className={'segments '+(small?'small':'')} aria-label={label}>
    {options.map(v=><Btn tip={v} key={v} active={v===value} onClick={()=>onChange(v)}>{v}</Btn>)}
  </div>
}
export function Tooltip(){
  const [tip,setTip]=useState<{text:string;target:HTMLElement}>()
  const ref=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    let target:HTMLElement|null=null,timer=0
    const clear=()=>{clearTimeout(timer);target=null;setTip(undefined)}
    const over=(e:PointerEvent)=>{
      if(e.pointerType==='touch')return
      const node=(e.target as HTMLElement)?.closest<HTMLElement>('[data-tip]')||null
      if(target===node)return
      clear();target=node
      if(!node)return
      timer=window.setTimeout(()=>{if(node.isConnected&&node.dataset.tip)setTip({text:node.dataset.tip,target:node})},1500)
    }
    const out=(e:PointerEvent)=>{if(target&&(!(e.relatedTarget instanceof Node)||!target.contains(e.relatedTarget)))clear()}
    document.addEventListener('pointerover',over);document.addEventListener('pointerout',out)
    document.addEventListener('pointerdown',clear,true);document.addEventListener('scroll',clear,true);document.addEventListener('keydown',clear);window.addEventListener('blur',clear)
    return ()=>{clearTimeout(timer);document.removeEventListener('pointerover',over);document.removeEventListener('pointerout',out);document.removeEventListener('pointerdown',clear,true);document.removeEventListener('scroll',clear,true);document.removeEventListener('keydown',clear);window.removeEventListener('blur',clear)}
  },[])
  useLayoutEffect(()=>{
    if(!ref.current||!tip)return
    const r=tip.target.getBoundingClientRect(),el=ref.current
    el.style.left=Math.max(6,Math.min(innerWidth-el.offsetWidth-6,r.left+r.width/2-el.offsetWidth/2))+'px'
    el.style.top=(r.bottom+el.offsetHeight+12<innerHeight?r.bottom+7:Math.max(5,r.top-el.offsetHeight-7))+'px'
  },[tip])
  return tip&&createPortal(<div className="tooltip" ref={ref} role="tooltip">{tip.text}</div>,tip.target.closest('dialog')||document.body)
}
export function Menu({icon:Icon,tip,children,label,align='left',className='',disabled=false,onlyIcon=false}:{icon?:LucideIcon;tip:string;children:ReactNode;label?:ReactNode;align?:'left'|'right';className?:string;disabled?:boolean;onlyIcon?:boolean}){
  const [open,setOpen]=useState(false)
  const ref=useRef<HTMLDivElement>(null)
  const popup=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const el=popup.current,trigger=ref.current
    if(!open||!el||!trigger)return
    const r=trigger.getBoundingClientRect()
    el.style.left=Math.max(6,Math.min(innerWidth-el.offsetWidth-6,align==='left'?r.left:r.right-el.offsetWidth))+'px'
    el.style.top=(r.bottom+el.offsetHeight+6<innerHeight?r.bottom+5:Math.max(6,r.top-el.offsetHeight-5))+'px'
    const off=(e:Event)=>{if(!trigger.contains(e.target as Node)&&!el.contains(e.target as Node))setOpen(false)}
    const close=()=>setOpen(false)
    const keys=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){close();trigger.querySelector('button')?.focus()}
      if(['ArrowDown','ArrowUp'].includes(e.key)){
        e.preventDefault()
        const items=Array.from(el.querySelectorAll<HTMLButtonElement>('button:enabled'))
        const index=items.indexOf(document.activeElement as HTMLButtonElement)
        items[(index+(e.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus()
      }
    }
    window.addEventListener('resize',close);document.addEventListener('pointerdown',off,true);document.addEventListener('focusin',off);document.addEventListener('keydown',keys)
    return ()=>{window.removeEventListener('resize',close);document.removeEventListener('pointerdown',off,true);document.removeEventListener('focusin',off);document.removeEventListener('keydown',keys)}
  },[open,align])
  return <div className={'menu '+className} ref={ref}>
    <Btn tip={tip} aria-label={tip} icon={Icon} aria-expanded={open} aria-haspopup="true" disabled={disabled} onClick={()=>setOpen(!open)} onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();setOpen(true);requestAnimationFrame(()=>popup.current?.querySelector('button')?.focus())}}}>
      {onlyIcon?null:<><span className="ellipsis">{label}</span><ChevronDown size={13}/></>}
    </Btn>
    {open&&createPortal(<div className="popup" ref={popup} aria-label={tip} onClick={e=>{if((e.target as HTMLElement).closest('button'))setOpen(false)}}>{children}</div>,ref.current?.closest('dialog')||document.body)}
  </div>
}
export function Modal({title,onClose,children,wide=false,full=false}:{title:string;onClose:()=>void;children:ReactNode;wide?:boolean;full?:boolean}){
  const ref=useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const root=ref.current!
    root.showModal()
    const field=root.querySelector<HTMLInputElement>('input:not([type=hidden]):not([type=file])')
    if(field){field.focus();field.select()}
    return ()=>root.close()
  },[])
  return <dialog ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();onClose()}} className={full?'full':wide?'wide':''}>
    <header><h2>{title}</h2><Btn tip="关闭窗口" icon={X} onClick={onClose}/></header>{children}
  </dialog>
}
export function SearchBox({value,onChange,placeholder}:{value:string;onChange:(v:string)=>void;placeholder:string}){
  return <div className="searchbox"><Search size={15}/><input aria-label={placeholder} placeholder={placeholder} value={value} onChange={e=>onChange(e.target.value)} />
    {value&&<Btn size={14} icon={X} tip="清除搜索" onClick={()=>onChange('')}/>}</div>
}
export function Badge({value,compact=false}:{value:string;compact?:boolean}){
  const ok=['OK','成功','已连接','有效'].includes(value),ng=['NG','失败','失测','未检出'].includes(value),error=['ERROR','读取错误','已取消'].includes(value),busy=value.includes('运行中')
  const Icon=ok?CircleCheck:ng?CircleX:error?CircleAlert:busy?LoaderCircle:MinusCircle
  return <span className={'badge '+(ok?'positive':ng?'negative':error?'warning':busy?'busy':'neutral')+(compact?' compact':'')}><Icon size={compact?13:15} className={busy?'spin':''} aria-hidden/>{value}</span>
}
export function Empty({title,detail,icon:Icon=Inbox,children}:{title:string;detail?:string;icon?:LucideIcon;children?:ReactNode}){
  return <div className="empty"><Icon size={28} strokeWidth={1.5}/><strong>{title}</strong>{detail&&<p>{detail}</p>}{children}</div>
}
export function Field({label,children,info,stack=false}:{label:string;children:ReactNode;info?:string;stack?:boolean}){
  return <label className={'field'+(stack?' stack':'')}><span data-tip={info||label}>{label}</span>{children}</label>
}
export function Numeric({value,unit,onValue,...rest}:Omit<InputHTMLAttributes<HTMLInputElement>,'value'|'onChange'|'type'>&{value:number;unit?:string;onValue:(v:number)=>void}){
  const [text,setText]=useState(String(value))
  const ref=useRef<HTMLInputElement>(null)
  useEffect(()=>{if(document.activeElement!==ref.current)setText(String(value))},[value])
  const commit=()=>{
    if(!text.trim()||!Number.isFinite(Number(text))){setText(String(value));notify('请输入有效数字','error');return}
    const v=Number(text)
    setText(String(value))
    if(v!==value)onValue(v)
  }
  return <div className="numeric"><input type="number" ref={ref} step="any" {...rest} value={text} onChange={e=>{const v=e.target.value;setText(v)}} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}else if(e.key==='Escape'){setText(String(value));e.stopPropagation()}}}/>{unit&&<small>{unit}</small>}</div>
}
export function TextEntry({value,onValue,...props}:Omit<InputHTMLAttributes<HTMLInputElement>,'value'|'onChange'>&{value:string;onValue:(v:string)=>void}){
  const [text,setText]=useState(value)
  useEffect(()=>setText(value),[value])
  return <input {...props} value={text} onChange={e=>setText(e.target.value)} onBlur={()=>{if(text!==value){setText(value);onValue(text)}}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}else if(e.key==='Escape'){setText(value);e.stopPropagation()}}}/>
}
export function CheckBox({label,value,onValue,disabled=false,hint}:{label:string;value:boolean;onValue:(v:boolean)=>void;disabled?:boolean;hint?:string}){
  return <label className="check" data-tip={hint||label}><input type="checkbox" checked={value} disabled={disabled} onChange={e=>onValue(e.target.checked)}/><span>{label}</span></label>
}
export function Toggle({label,value,onValue,disabled=false}:{label:string;value:boolean;onValue:(v:boolean)=>void;disabled?:boolean}){
  return <button role="switch" aria-checked={value} disabled={disabled} type="button" aria-label={label} className="toggle" data-tip={label} onClick={()=>onValue(!value)}><span/></button>
}
export function CopyValue({text}:{text:string}){
  const [done,setDone]=useState(false)
  return <Btn icon={done?Check:Copy} tip="复制完整内容" onClick={async()=>{try{await navigator.clipboard.writeText(text);setDone(true);setTimeout(()=>setDone(false),1400)}catch{notify('浏览器无法复制，请手动选择内容','error')}}}/>
}
export function Section({title,children,open=true,aside}:{title:string;children:ReactNode;open?:boolean;aside?:ReactNode}){
  const [expanded,setExpanded]=useState(open)
  return <section className="section"><div className="section-title"><button type="button" data-tip={(expanded?'折叠':'展开')+title} className="section-trigger" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}><ChevronDown size={14}/>{title}</button>{aside}</div>
    {expanded&&<div className="section-body">{children}</div>}</section>
}

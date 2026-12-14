import {memo,createContext,useContext,useEffect,useLayoutEffect,useMemo,useRef,useState,type DragEvent} from 'react'
import { Background, BackgroundVariant,BaseEdge,ReactFlow,ReactFlowProvider,Handle,Position, useReactFlow,useViewport,useUpdateNodeInternals,getBezierPath,type NodeProps,type Node,type EdgeProps,type Connection,type Edge,type Viewport } from '@xyflow/react'
import { Check, CircleAlert, CircleCheck, Copy,ClipboardPaste, ChevronDown, Focus, LoaderCircle, Minus, Plus, Redo2, Scan,ShieldCheck, Trash2, Undo2, Unplug, Workflow, Folders, LayoutGrid, LandPlot,SquareDashedMousePointer, Ban } from 'lucide-react'
import {type Endpoint,type Block,routeSignal,nodeHeight,nodeWidth,portOrder,endpointIssue} from '../core/wiring'
import {fileUrl} from '../ui/Viewer'
import {revealPane} from '../ui/panels'
import {NodeIcon,portTone} from '../ui/nodes'
import {Btn,Empty} from '../ui/kit'
import {type Step, type Result, type Flow,type Port,definitions,ports,fieldLabel,kinds,wire,getStep,pad} from '../core/model'
import {useStudio,flowOf,currentRun,read,set,addStep,notify,change,current,history,copyNodes,pasteNodes,deleteSelection} from '../core/store'
import {connectionIssue,validate,topo} from '../core/graph'

type NodeData={step:Step;index:number;row?:Result;active:boolean;linked:string[];issue:string}
type Card=Node<NodeData,'instrument'>
const names:Record<string,string>={image:'图像',preview:'预览',diameter:'直径',length:'长度',poses:'位姿',score:'评分',region:'区域',regions:'区域',mask:'掩膜',calibration:'比例',pixels:'像素',lengthMm:'毫米',circle:'圆',count:'数量',decision:'判定',objects:'目标',line:'直线',status:'状态',text:'文本',input:'输入',output:'输出'}
const preferred:Record<string,string>={'quick-match':'poses','circle-find':'diameter','object-detection':'decision','blob-analysis':'count',classification:'decision','semantic-segmentation':'mask'}
function description(p:Port){return fieldLabel(p)+' · '+p.dataType+(p.unit?' · '+p.unit:'')+(p.annotated?' · 带标注':p.requiresUnannotatedImage?' · 仅未标注图像':'')}
const CableContext=createContext<Endpoint|null>(null)
function Terminal({n,p,dir,i}:{n:Step;p:Port;dir:'in'|'out';i:number}){
  const isInput=dir==='in',from=useContext(CableContext),f=useStudio(flowOf)
  const current={node:n.id,port:p.id,input:isInput}
  const issue=from&&from.node!==n.id?endpointIssue(f,from,current):undefined
  return <Handle type={isInput?'target':'source'} position={isInput?Position.Left:Position.Right} id={p.id}
    role="button" aria-label={n.name+' · '+(isInput?'输入 ':'输出 ')+fieldLabel(p)} data-tip={issue||description(p)}
    className={['terminal',portTone(p),issue===undefined?'':issue?'incompatible':'compatible'].join(' ')} style={{top:83+i*23}}
    tabIndex={0} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.stopPropagation();e.preventDefault();e.currentTarget.click()}}}/>
}
function PortList({n,linked}:{n:Step;linked:string[]}){
  const update=useUpdateNodeInternals()
  const input=portOrder(n),output=ports(n)
  const [port,pick]=useState(preferred[n.kind]||output[0]?.id)
  const initial=linked[0]||port
  const [custom,setCustom]=useState(false)
  const chosen=output.find(p=>p.id===(custom?port:initial))||output[0]
  const remaining=output.filter(p=>linked.includes(p.id)&&p.id!==chosen?.id)
  const list=chosen?[chosen,...remaining]:[]
  const key=list.map(p=>p.id).join('|')
  useLayoutEffect(()=>{update(n.id)},[n.id,key,update])
  return <>
    <div className="port-bar" style={{minHeight:Math.max(input.length,list.length,1)*23+8}}>
      <div className="port-in">{input.length?input.map(p=><span key={p.id} data-tip={description(p)}>{names[p.id]||fieldLabel(p)}</span>):<span className="dim">输入源</span>}</div>
      <div className="port-out">
        {list.map((p,i)=>i===0&&output.length>1?<label key={p.id} className="port-switch nodrag nopan" data-tip={'选择输出端口 · '+description(p)}>
          <span>{names[p.id]||fieldLabel(p)}</span><ChevronDown size={11}/>
          <select value={p.id} aria-label={n.name+' 输出端口'} onChange={e=>{setCustom(true);pick(e.target.value)}}>{output.map(o=><option key={o.id} value={o.id}>{fieldLabel(o)} · {o.id}{o.unit?' ('+o.unit+')':''}</option>)}</select>
        </label>:<span key={p.id} data-tip={description(p)}>{names[p.id]||fieldLabel(p)}</span>)}
      </div>
    </div>
    {input.map((p,i)=><Terminal n={n} p={p} key={'in'+p.id} i={i} dir="in"/>)}
    {list.map((p,i)=><Terminal n={n} p={p} key={'out'+p.id} i={i} dir="out"/>)}
  </>
}
const Instrument=memo(function Instrument({data,selected}:NodeProps<Card>){
  const {step:n,index,row,active,linked,issue}=data
  const {zoom}=useViewport()
  const assets=useStudio(s=>s.assets)
  const thumbnail=row?.frame&&['camera-capture','image-read'].includes(n.kind)?fileUrl(row.frame.key,assets):null
  const ok=row?.state==='成功',bad=!!issue||row?.state==='失败'
  const Icon=active?LoaderCircle:bad?CircleAlert:ok?CircleCheck:Ban
  const message=issue||row?.error||row?.summary||definitions[n.kind].displayName
  return <div data-step={n.kind} className={['instrument',zoom<.77?'micro':zoom<.935?'compact':'',selected?'selected':'',active?'running':'',bad?'invalid':'',!n.enabled?'off':''].join(' ')}>
    <div className="node-line">
      {thumbnail?<img className="source-thumb" src={thumbnail} alt="" draggable={false}/>:<NodeIcon kind={n.kind} plate size={18}/>}
      <strong className="ellipsis" data-tip={n.name+' · '+definitions[n.kind].displayName}>{n.name}</strong>
      {active||bad||row||!n.enabled?<Icon size={15} data-tip={active?'正在执行':issue||row?.state||'已禁用'} className={active?'spin':bad?'bad-text':ok?'good-text':'dim'}/>:<span className="step-index">{pad(index)}</span>}
    </div>
    <div className="node-meta"><span className="ellipsis" data-tip={message}>{active?'正在执行':n.enabled?message:'已禁用'}</span>
      {row&&row.state!=='跳过'&&!active&&<small>{row.ms.toFixed(2)} ms</small>}
    </div>
    <PortList n={n} linked={linked}/>
  </div>
})
const nodeTypes={instrument:Instrument}
function SignalEdge(props:EdgeProps){
  const {sourceX,sourceY,targetX,targetY,id,style}=props
  const others=(props.data?.blocks||[]) as Block[]
  const {path,direction}=routeSignal(sourceX-9.5,sourceY,targetX+9.5,targetY,others)
  return <>
    <path d={path} fill="none" stroke="var(--canvas)" strokeWidth={5} pointerEvents="none"/>
    <BaseEdge id={id} path={path} style={style} interactionWidth={18}/>
    {direction&&<path className="wire-arrow" d="M-4,-3.4 L0,0 -4,3.4" transform={'translate('+direction[0]+' '+direction[1]+') rotate('+direction[2]+')'} fill="none" stroke={style?.stroke} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" pointerEvents="none"/>}
  </>
}
const edgeTypes={signal:SignalEdge}
const viewports=new Map<string,Viewport>()
function FlowTools({f,fit}:{f:Flow;fit:()=>void}){
  const {zoomIn,zoomOut,zoomTo}=useReactFlow()
  const {zoom}=useViewport()
  const {selection,edge,histories,clipboard}=useStudio()
  const h=histories[f.id]
  const issues=validate(f)
  function layout(){
    const order=topo(f)
    if(order.length!==f.nodes.length){notify('包含环路，不能自动排列','error');return}
    const depths=new Map<string,number>()
    const groups=new Map<number,Step[]>()
    for(const n of order){
      const d=Math.max(0,...f.edges.filter(e=>e.target===n.id).map(e=>(depths.get(e.source)||0)+1))
      depths.set(n.id,d)
      if(!groups.has(d))groups.set(d,[])
      groups.get(d)!.push(n)
    }
    change(draft=>{
      for(const [level,nodes] of groups)nodes.forEach((n,i)=>{const node=getStep(draft,n.id)!;node.x=level*282;node.y=(i-(nodes.length-1)/2)*185})
    })
    requestAnimationFrame(fit)
  }
  return <div className="toolbar flow-tools">
    <div className="toolset">
      <Btn tip="撤销（Ctrl+Z）" icon={Undo2} disabled={!h?.past.length} onClick={()=>history()}/>
      <Btn tip="重做（Ctrl+Y）" icon={Redo2} disabled={!h?.future.length} onClick={()=>history(true)}/>
      <i className="divider"/>
      <Btn tip="复制选中节点（Ctrl+C）" icon={Copy} disabled={!selection.length} onClick={copyNodes}/>
      <Btn tip="粘贴节点（Ctrl+V）" icon={ClipboardPaste} disabled={!clipboard?.ids.length} onClick={pasteNodes}/>
      <Btn tip={edge?'删除连线（Delete）':'删除选中节点（Delete）'} className="delete" icon={edge?Unplug:Trash2} disabled={!selection.length&&!edge} onClick={deleteSelection}/>
      <i className="divider"/><Btn tip="按依赖自动排列节点" icon={LayoutGrid} disabled={!f.nodes.length} onClick={layout}/>
      <Btn tip="检查流程和任务规则" className={'validate '+(issues.length?'warning':'')} icon={ShieldCheck} onClick={()=>{set({dock:'problems'});revealPane('graph-dock');notify(issues.length?'流程包含 '+issues.length+' 项问题':'流程校验通过',issues.length?'error':'ok')}}>校验{issues.length>0?' '+issues.length:''}</Btn>
    </div>
    <span className="push"/>
    <div className="toolset zoom-controls">
      <Btn tip="缩小流程画布" icon={Minus} disabled={zoom<=0.19} onClick={()=>void zoomOut()}/>
      <Btn tip="恢复画布至 100%" className="pct" onClick={()=>void zoomTo(1)}>{Math.round(zoom*100)}%</Btn>
      <Btn tip="放大流程画布" icon={Plus} disabled={zoom>=2.2} onClick={()=>void zoomIn()}/>
      <i className="divider"/><Btn tip="适应全部节点" icon={Scan} disabled={!f.nodes.length} onClick={fit}/>
    </div>
  </div>
}
function Canvas(){
  const f=useStudio(flowOf),run=useStudio(currentRun)
  const {selection,active,edge,viewportRequest,open}=useStudio()
  const rf=useReactFlow<Card>()
  const drag=useRef(false)
  const [cable,setCable]=useState<Endpoint|null>(null)
  const [moves,setMoves]=useState<Record<string,{x:number;y:number}>>({})
  const issues=useMemo(()=>validate(f),[f])
  const nodes:Card[]=useMemo(()=>f.nodes.map((n,i)=>({
    id:n.id,position:moves[n.id]||{x:n.x,y:n.y},selected:selection.includes(n.id),type:'instrument',
    ariaLabel:n.name+' 节点',data:{step:n,index:i+1,row:run?.results.find(r=>r.id===n.id),active:active===n.id,
    linked:[...new Set(f.edges.filter(e=>e.source===n.id).map(e=>e.from))],issue:issues.find(v=>v.node===n.id)?.message||''}
  })),[f,selection,run,moves,active,issues])
  const blocks=nodes.map(v=>({...v.position,id:v.id,width:nodeWidth,height:nodeHeight(f,v.data.step)}))
  const edges:Edge[]=f.edges.map(e=>{
    const focus=selection.includes(e.target)||selection.includes(e.source)
    const invalid=issues.some(v=>v.edge===e.id)
    return {id:e.id,source:e.source,target:e.target,sourceHandle:e.from,targetHandle:e.to,type:'signal',selected:e.id===edge,
      data:{blocks:blocks.filter(b=>b.id!==e.source&&b.id!==e.target)},
      animated:active===e.target,ariaLabel:getStep(f,e.source)?.name+' · '+e.from+' → '+getStep(f,e.target)?.name+' · '+e.to,style:{stroke:invalid?'var(--bad)':e.id===edge?'#d38414':focus?'var(--accent)':'#7f99ae',strokeWidth:e.id===edge?2.9:focus?2.35:1.7}}
  })
  const host=useRef<HTMLDivElement>(null)
  const viewport=useRef(rf)
  viewport.current=rf
  const auto=useRef(!viewports.has(f.id))
  function fit(){
    const box=host.current,flow=current()
    if(!box||!flow.nodes.length||!viewport.current.viewportInitialized)return
    auto.current=true
    const nodes=flow.nodes
    const widths=nodes.map(n=>n.x+nodeWidth)
    const bottoms=nodes.map(n=>n.y+nodeHeight(flow,n))
    const x1=Math.min(...nodes.map(n=>n.x)),x2=Math.max(...widths)
    const y1=Math.min(...nodes.map(n=>n.y)),y2=Math.max(...bottoms)
    const w=box.clientWidth,h=box.clientHeight,pad=Math.min(50,Math.max(21,w*.047))
    const zoom=Math.max(.18,Math.min(1.27,(w-pad*2)/(x2-x1),(h-Math.min(72,pad*1.6))/(y2-y1)))
    viewports.delete(flow.id)
    void viewport.current.setViewport({x:(w-(x1+x2)*zoom)/2,y:(h-(y1+y2)*zoom)/2,zoom})
  }
  useLayoutEffect(()=>{
    let tick=0
    const schedule=()=>{cancelAnimationFrame(tick);if(auto.current)tick=requestAnimationFrame(fit)}
    const monitor=new ResizeObserver(schedule)
    monitor.observe(host.current!)
    schedule()
    return ()=>{monitor.disconnect();cancelAnimationFrame(tick)}
  },[rf.viewportInitialized,f.id,f.nodes.length])
  useEffect(()=>{
    if(!viewportRequest||!host.current)return
    const handle=window.setTimeout(()=>{
      const id=viewportRequest.node
      const node=id&&rf.getNode(id)
      if(node){
        const {x,y,zoom}=rf.getViewport(),{width,height}=host.current!.getBoundingClientRect()
        const left=x+node.position.x*zoom,top=y+node.position.y*zoom
        if(left<0||top<0||left+210*zoom>width||top+105*zoom>height||zoom<.66){
          auto.current=false
          void rf.setCenter(node.position.x+102,node.position.y+50,{zoom:Math.max(.9,Math.min(zoom,1.12))}).then(()=>viewports.set(f.id,rf.getViewport()))
        }
      }
      if(read().viewportRequest===viewportRequest)set({viewportRequest:undefined})
    },60)
    return ()=>clearTimeout(handle)
  },[viewportRequest,rf])
  const connect=(c:Connection)=>{
    const e=wire(c.source,c.target,c.sourceHandle||'',c.targetHandle||'')
    const problem=connectionIssue(current(),e)
    if(problem){notify(problem,'error');return}
    change(d=>d.edges.push(e))
  }
  const drop=(e:DragEvent)=>{
    e.preventDefault()
    const kind=e.dataTransfer.getData('application/vision-step')
    if(!kinds.includes(kind))return
    const point=rf.screenToFlowPosition({x:e.clientX,y:e.clientY})
    addStep(kind,{x:point.x-101,y:point.y-45})
  }
  const saved=viewports.get(f.id)
  return <>
    <FlowTools f={f} fit={fit}/>
    <div className="canvas grow" ref={host} onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect='copy'}} onDrop={drop}>
      <CableContext.Provider value={cable}><ReactFlow<Card> nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        defaultViewport={saved} maxZoom={2.2} minZoom={0.18}
        onMoveEnd={(event,v)=>{if(event){auto.current=false;viewports.set(f.id,v)}}} onConnect={connect}
        onConnectStart={(_,endpoint)=>{if(endpoint.nodeId&&endpoint.handleId)setCable({node:endpoint.nodeId,port:endpoint.handleId,input:endpoint.handleType==='target'})}}
        onConnectEnd={()=>setCable(null)} onClickConnectStart={(_,endpoint)=>{if(endpoint.nodeId&&endpoint.handleId)setCable({node:endpoint.nodeId,port:endpoint.handleId,input:endpoint.handleType==='target'})}}
        onClickConnectEnd={()=>setCable(null)}
        deleteKeyCode={null} elevateEdgesOnSelect={false} multiSelectionKeyCode={['Control','Meta']} selectionKeyCode={'Shift'}
        onNodeDragStart={()=>{drag.current=true;auto.current=false;viewports.set(f.id,rf.getViewport())}}
        onNodeDragStop={(_ev,_n,group)=>{drag.current=false;change(d=>{for(const v of group){const step=getStep(d,v.id);if(step){step.x=v.position.x;step.y=v.position.y}}});setMoves({})}}
        onNodesChange={updates=>{
          const modified=new Set(read().selection)
          let touched=false
          const moved:Record<string,{x:number;y:number}>={}
          for(const c of updates){
            if(c.type==='select'){if(c.selected)modified.add(c.id);else modified.delete(c.id);touched=true}
            if(c.type==='position'&&c.position&&drag.current)moved[c.id]=c.position
            if(c.type==='position'&&c.position&&!drag.current&&c.dragging===undefined)change(d=>{const n=getStep(d,c.id);if(n&&c.position){n.x=c.position.x;n.y=c.position.y}})
          }
          if(Object.keys(moved).length)setMoves(prev=>({...prev,...moved}))
          if(touched)set({selection:[...modified],edge:'',roiId:''})
        }}
        onEdgeClick={(_,e)=>{set({edge:e.id,selection:[]});revealPane('inspector')}}
        onPaneClick={()=>{setCable(null);set({selection:[],edge:''})}} onNodeDoubleClick={(_,n)=>set({selection:[n.id],page:'image'})}
        onInit={()=>{if(auto.current)requestAnimationFrame(fit)}}>
        <Background variant={BackgroundVariant.Dots} gap={18} size={1.1} color="#c4cfd9"/>
      </ReactFlow></CableContext.Provider>
      {!f.nodes.length&&<div className="canvas-empty"><Empty icon={Workflow} title={open?'从一个节点开始':'尚未打开项目'} detail={open?'双击左侧节点，或把它拖到画布。':'打开项目，或添加节点以新建主流程。'}/></div>}
    </div>
  </>
}
export function FlowCanvas(){
  const id=useStudio(s=>s.flowId)
  return <ReactFlowProvider key={id}><Canvas/></ReactFlowProvider>
}

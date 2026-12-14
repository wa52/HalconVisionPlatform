import {useId,useMemo,useState} from 'react'
import {ArrowRight,ChevronRight} from 'lucide-react'
import {type Flow,type RecordEntry,type Step,bound,definitions,fieldLabel,fullValue,getStep,ports,valueText} from '../core/model'
import {topo} from '../core/graph'
import {Badge} from '../ui/kit'
import {NodeIcon} from '../ui/nodes'

const W=110,H=37,hGap=31,vGap=17,margin=13
function layout(f:Flow){
  const ranks=new Map<string,number>()
  const layers:Step[][]=[]
  const inputs=new Map<string,string[]>()
  for(const e of f.edges){
    const parents=inputs.get(e.target)||[]
    parents.push(e.source)
    inputs.set(e.target,parents)
  }
  for(const n of topo(f)){
    const layer=Math.max(0,...(inputs.get(n.id)||[]).map(id=>(ranks.get(id)||0)+1))
    ranks.set(n.id,layer)
    ;(layers[layer]??=[]).push(n)
  }
  const unplaced=f.nodes.filter(n=>!ranks.has(n.id))
  if(unplaced.length)layers.push(unplaced)
  const height=Math.max(1,...layers.map(items=>items.length))*(H+vGap)-vGap
  const positions=new Map<string,{x:number;y:number}>()
  layers.forEach((items,j)=>{
    items.sort((a,b)=>a.y-b.y||a.x-b.x)
    const prev=items.map(n=>{
      const sources=inputs.get(n.id)
      return sources?.length===1?positions.get(sources[0])?.y:undefined
    })
    const aligned=prev.every(y=>y!==undefined)&&new Set(prev).size===items.length
    items.forEach((n,i)=>{
      const y=aligned?prev[i]!:margin+Math.round((height+vGap)*(i+.5)/items.length-H/2)
      positions.set(n.id,{x:margin+j*(W+hGap),y})
    })
  })
  return {width:2*margin+Math.max(W,layers.length*(W+hGap)-hGap),height:2*margin+height,positions}
}

export function ArchiveMap({entry:e}:{entry:RecordEntry}){
  const {flow:f,run}=e
  const {width,height,positions}=useMemo(()=>layout(f),[f])
  const [id,select]=useState('')
  const marker=useId()
  const failed=run.results.find(r=>r.state==='失败')
  const verdict=run.tasks.find(t=>t.verdict==='NG'||t.verdict==='ERROR')
  const rule=f.tasks.find(t=>t.id===verdict?.id)?.rules[0]
  const node=getStep(f,id||failed?.id||rule?.node||'')||f.nodes.find(n=>n.kind==='object-detection')||f.nodes[0]
  if(!node)return null
  const row=run.results.find(r=>r.id===node.id)
  const shared=bound(f,node.id)
  const task=f.tasks.find(t=>t.members.includes(node.id))
  const ins=f.edges.filter(e=>e.target===node.id)
  const outs=f.edges.filter(e=>e.source===node.id)
  const links=[...ins,...outs]
  const describe=(n:Step|undefined,id:string,input=false)=>{
    const p=n&&ports(n,input?'Input':'Output').find(p=>p.id===id)
    return (n?.name||'缺失节点')+' · '+(p?fieldLabel(p):id)
  }
  return <>
    <div className="map-scroll scroll" aria-label="快照连接图">
      <div className="snapshot-map" style={{width,height}}>
        <svg aria-hidden width={width} height={height}>
          <defs><marker id={marker} viewBox="0 0 6 6" refX={5} refY={3} markerWidth={5} markerHeight={5} orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="#8297ac"/></marker></defs>
          {f.edges.map(e=>{
            const a=positions.get(e.source),b=positions.get(e.target)
            if(!a||!b)return null
            const x=a.x+W,y=a.y+H/2,X=b.x-2,Y=b.y+H/2,k=(X-x)*.5
            const d=X-x>hGap+W?'M'+x+' '+y+' h10 V5 H'+(X-10)+' V'+Y+' h10':'M'+x+' '+y+' C'+(x+k)+' '+y+' '+(X-k)+' '+Y+' '+X+' '+Y
            return <path key={e.id} d={d} stroke={links.includes(e)?'var(--accent)':'#9bafc1'} fill="none" strokeWidth={links.includes(e)?2:1.35} markerEnd={'url(#'+marker+')'}/>
          })}
        </svg>
        {f.nodes.map(n=>{
          const at=positions.get(n.id)
          if(!at)return null
          return <button key={n.id} className="map-node inline" style={{left:at.x,top:at.y,width:W,height:H}} type="button" aria-pressed={node===n} data-tip={'查看当时参数 · '+n.name} onClick={()=>select(n.id)}>
            <NodeIcon kind={n.kind} size={15}/><span className="ellipsis">{n.name}</span>
          </button>
        })}
      </div>
    </div>
    <div className="snapshot-inspector" key={node.id}>
      <div className="inline wrap"><NodeIcon kind={node.kind} size={17}/><strong data-tip={node.name} className="ellipsis">{node.name}</strong><span className="muted small">{definitions[node.kind].displayName}</span><span className="push"/>{row&&<Badge value={row.state} compact/>}</div>
      <div className="annotation">{row?.summary||'此轮未执行'}</div>
      {links.map(e=><div className="map-link" key={e.id}>
        <span>{describe(getStep(f,e.source),e.from)}</span><ArrowRight size={14}/><span>{describe(getStep(f,e.target),e.to,true)}</span>
      </div>)}
      {shared&&<div className="scope-proof">
        <div className="inline wrap"><strong>任务区域 · {shared.name}</strong><span>{task?.name} · {task?.enabled?'启用':'已停用'}</span></div>
        <div className="mono">X {shared.x}　Y {shared.y}　{shared.w} × {shared.h} px</div>
        <span>任务启用时，运行范围采用此区域。下方保留节点自身的配置值。</span>
      </div>}
      <dl className="definition-list">
        {Object.entries(node.params).map(([key,v])=>{
          const label=definitions[node.kind].parameters.find(p=>p.id===key)?.name||key
          const detail=typeof v==='object'&&v!==null&&(!Array.isArray(v)||v.length>0)
          return <div key={key} className="snapshot-field">
            <dt data-tip={key}>{label}</dt>
            <dd>{detail?<details><summary data-tip="展开此参数的存档值"><ChevronRight size={13}/>{Array.isArray(v)?v.length+' 项':'结构化参数'}</summary><pre>{fullValue(v)}</pre></details>:Array.isArray(v)?'未设置':valueText(v)}</dd>
          </div>
        })}
      </dl>
    </div>
  </>
}

import {useState} from 'react'
import {Check,ChevronDown,Plus,Search,LibraryBig, LoaderCircle, X, AlertCircle, Minus} from 'lucide-react'
import {LayerControls} from './ImageDesk'
import {Pane} from '../ui/panels'
import {Btn,Empty,SearchBox} from '../ui/kit'
import {NodeIcon} from '../ui/nodes'
import {definitions,kinds,categories,pad} from '../core/model'
import {useStudio,addStep,flowOf,currentRun,chooseNode} from '../core/store'
import {topo} from '../core/graph'

export function Library(){
  const [search,setSearch]=useState('')
  const [expanded,expand]=useState(()=>categories.filter(c=>!['测试节点','标定与单位','几何测量'].includes(c)))
  const [chosen,choose]=useState('')
  const list=kinds.filter(k=>{const d=definitions[k];return [d.displayName,d.category,d.description,d.typeId].join(' ').toLowerCase().includes(search.trim().toLowerCase())})
  const selected=chosen&&list.includes(chosen)?chosen:''
  return <Pane name="节点库" side="left" id="library" min={187} max={334} initial={innerWidth>1600?232:innerWidth<1350?199:211} collapseAt={1180}
    header={<><h2>节点库</h2><span className="count">{list.length}</span></>}>
    <div className="library-filter"><SearchBox placeholder="搜索节点或分类" value={search} onChange={setSearch}/></div>
    <div className="library-list scroll grow">
      {categories.map(c=>{
        const items=list.filter(k=>definitions[k].category===c)
        if(!items.length)return null
        const show=expanded.includes(c)||!!search.trim()
        return <div className="node-category" key={c}>
          <button className="category-name" aria-expanded={show} data-tip={(show?'折叠':'展开')+c} onClick={()=>{if(search)setSearch('');expand(expanded.includes(c)?expanded.filter(v=>v!==c):[...expanded,c])}}>
            <ChevronDown size={13}/>{c}<span className="push"/><small>{items.length}</small>
          </button>
          {show&&items.map(k=>{
            const d=definitions[k]
            return <button key={k} className={'library-row '+(selected===k?'chosen':'')} aria-pressed={selected===k} data-tip={d.description+' 双击或拖到画布。'} data-kind={k}
            draggable onDragStart={e=>{e.dataTransfer.setData('application/vision-step',k);e.dataTransfer.effectAllowed='copy';choose(k)}}
            onClick={()=>choose(k)} onDoubleClick={()=>addStep(k)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addStep(k)}}}>
              <NodeIcon kind={k} size={17}/><span className="ellipsis">{d.displayName}</span>
            </button>
          })}
        </div>
      })}
      {!list.length&&<Empty icon={Search} title="没有匹配的节点" detail="可按名称、用途或类型搜索"/>}
    </div>
    <div className="library-bottom">
      <Btn tip={selected?'添加 '+definitions[selected].displayName:'先选择需要添加的节点'} icon={Plus} disabled={!selected} className="outline" onClick={()=>selected&&addStep(selected)}>添加节点</Btn>
    </div>
  </Pane>
}
export function Steps(){
  const f=useStudio(flowOf),{selection,active}=useStudio(),run=useStudio(currentRun)
  const ordered=topo(f)
  const [query,search]=useState('')
  const list=(ordered.length===f.nodes.length?ordered:f.nodes).filter(n=>n.name.toLowerCase().includes(query.toLowerCase()))
  return <Pane name="执行步骤" side="left" min={184} initial={218} max={350} id="steps" collapseAt={1140} header={<><h2>执行步骤</h2><span className="count">{f.nodes.length}</span></>}>
    <div className="library-filter"><SearchBox placeholder="查找流程节点" value={query} onChange={search}/></div>
    <div className="steps scroll grow">
      {list.map(n=>{
        const row=run?.results.find(r=>r.id===n.id),Icon=active===n.id?LoaderCircle:row?.state==='成功'?Check:row?.state==='失败'?AlertCircle:Minus
        return <button type="button" key={n.id} data-tip={n.name+' · '+(row?.summary||definitions[n.kind].description)} className={'step '+(selection.includes(n.id)?'chosen':'')} aria-pressed={selection.includes(n.id)} onClick={()=>chooseNode(n.id)}>
          <span className="step-num">{pad(ordered.indexOf(n)+1)}</span>
          <NodeIcon kind={n.kind} size={17}/>
          <div><strong className="ellipsis">{n.name}</strong><span className="ellipsis">{row?row.ms.toFixed(2)+' ms':n.enabled?'待运行':'已禁用'}</span></div>
          <Icon size={14} className={active===n.id?'spin':row?.state==='成功'?'good-text':row?.state==='失败'?'bad-text':''}/>
        </button>
      })}
      {!list.length&&<Empty title={query?'没有匹配的节点':'流程尚无步骤'} detail="通过流程编排添加节点"/>}
    </div>
    <LayerControls/>
  </Pane>
}

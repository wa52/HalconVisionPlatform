import {useState} from 'react'
import {ArrowDown,ArrowUp,ChevronRight,Columns2,Copy,Image as ImageIcon,Layers3,PanelTop,Plus,SlidersHorizontal,TableProperties,Trash2} from 'lucide-react'
import {type Content,type Layer,type Panel,type Step,type Flow,makeContent,makeLayer,getStep,fieldLabel,ports,pad,uid} from '../core/model'
import {change,currentRun,flowOf,notify,set,useStudio} from '../core/store'
import {imageOutputs,layerChoices,overlaySources,sameSpace,contentData} from '../core/display'
import {Pane} from '../ui/panels'
import {Badge,Btn,CheckBox,Empty,Field,Numeric,Section,TextEntry} from '../ui/kit'
import {NodeIcon} from '../ui/nodes'
import {DisplayItem} from './Monitor'

const labels:Content['view'][]=['图像','输出参数','检测结果']
function move<T>(list:T[],index:number,offset:number){
  if(index>=0&&index+offset>=0&&index+offset<list.length)list.splice(index+offset,0,...list.splice(index,1))
}
function LayerRow({c,node:n,patch}:{c:Content;node:Step;patch:(action:(d:Content)=>void)=>void}){
  const run=useStudio(currentRun)
  const layer=c.layers.find(l=>l.node===n.id)
  const selected=!!layer
  const fields=layerChoices(n)
  const compatible=!run||sameSpace(run.results.find(r=>r.id===c.node)?.frame,run.results.find(r=>r.id===n.id)?.frame)
  const update=(work:(l:Layer)=>void)=>patch(d=>{const l=d.layers.find(a=>a.node===n.id);if(l)work(l)})
  const [show,expand]=useState(false)
  return <div className={'layer-row '+(selected?'selected':'')}>
    <div className="inline">
      <CheckBox label={n.name} hint={n.name+' · 用作叠加层'} value={selected} disabled={!compatible&&!selected} onValue={on=>patch(d=>{if(on)d.layers.push(makeLayer(n.id));else d.layers=d.layers.filter(l=>l.node!==n.id)})}/>
      <span className="push"/><NodeIcon kind={n.kind} size={16}/>
    </div>
    {layer&&<><div className="layer-switches">
      <CheckBox label="图形" hint={n.name+' · 叠加轮廓与标记'} value={layer.geometry} onValue={v=>update(l=>{l.geometry=v})}/>
      <CheckBox label="判定" hint={n.name+' · 显示关联结论'} value={layer.decision} onValue={v=>update(l=>{l.decision=v})}/>
      {fields.length>0&&<button type="button" data-tip={'选择 '+n.name+' 的输出字段'} aria-expanded={show} className="inline more-fields" onClick={()=>expand(!show)}>字段 {layer.fields.length}<ChevronRight size={13}/></button>}
    </div>
    {show&&<div className="layer-fields">{fields.map(field=>
      <CheckBox label={field.label} hint={field.label+' · '+field.id} key={field.id} value={layer.fields.includes(field.id)} onValue={v=>update(l=>{
        if(v)l.fields.push(field.id);else l.fields=l.fields.filter(x=>x!==field.id)
      })}/>
    )}</div>}</>}
    {!compatible&&<div className="annotation">本轮来源不符或未取得图像</div>}
  </div>
}
function ContentForm({content:c,patch}:{content:Content;patch:(fn:(draft:Content)=>void)=>void}){
  const f=useStudio(flowOf),run=useStudio(currentRun)
  const {n,count}=contentData(f,c,run)
  const options=n?(c.view==='图像'?imageOutputs(n):ports(n)):[]
  const layers=overlaySources(f,c.node)
  return <>
    <Section title="显示内容">
      <Field label="源节点"><select aria-label="显示源节点" value={n?.id||''} onChange={e=>{
        const next=getStep(f,e.target.value)!
        const initial=makeContent(next)
        if(!imageOutputs(next).length&&initial.view==='图像')initial.view='输出参数'
        if(imageOutputs(next).length){initial.view='图像';initial.port=imageOutputs(next)[0].id}
        patch(d=>Object.assign(d,initial,{id:d.id}))
      }}>
        <option value="" disabled>选择节点</option>{f.nodes.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
      </select></Field>
      <Field label="视图"><select aria-label="显示视图" value={c.view} onChange={e=>patch(d=>{
        d.view=e.target.value as Content['view'];d.index=1;d.port=d.view==='图像'&&n?imageOutputs(n)[0]?.id||'全部':'全部'
      })}>{labels.map(label=><option key={label} disabled={label==='图像'&&(!n||!imageOutputs(n).length)}>{label}</option>)}</select></Field>
      <Field label="输出字段"><select aria-label="显示输出字段" value={c.port} onChange={e=>patch(d=>{d.port=e.target.value;d.index=1})}>
        <option value="全部">{c.view==='图像'?'首个图像输出':'全部'}</option>
        {options.map(p=><option value={p.id} key={p.id}>{fieldLabel(p)}</option>)}
      </select></Field>
      {(count>1||c.index>1)&&<Field label="图像序号"><select aria-label="图像序号" value={c.index} onChange={e=>patch(d=>{d.index=Number(e.target.value)})}>
        {Array.from({length:count},(_,i)=><option value={i+1} key={i}>{Array.isArray(n?.params.rois)?n.params.rois.filter(r=>r.enabled)[i]?.name||i+1:i+1}</option>)}
      </select></Field>}
    </Section>
    {c.view==='图像'&&<Section title={'图层 · '+c.layers.length}>
      <p className="annotation">同一来源、帧和坐标空间的图形可共同显示。</p>
      {layers.map(node=><LayerRow key={node.id} node={node} c={c} patch={patch}/>)}
      {c.layers.filter(l=>!layers.some(n=>n.id===l.node)).map(l=>
        <div key={l.node} className="inline"><span className="ellipsis">{getStep(f,l.node)?.name||'源已移除'} · 空间不符</span><span className="push"/><Btn tip="移除失效图层" icon={Trash2} onClick={()=>patch(d=>{d.layers=d.layers.filter(x=>x.node!==l.node)})}/></div>
      )}
    </Section>}
  </>
}
export function DisplaySettings(){
  const s=useStudio(),flow=flowOf(s),run=currentRun(s)
  const [selected,choose]=useState({panel:'',content:''})
  const panel=flow.panels.find(p=>p.id===selected.panel)||flow.panels[0]
  const content=panel?.contents.find(c=>c.id===selected.content)||panel?.contents[0]
  const panelIndex=flow.panels.indexOf(panel),itemIndex=panel?.contents.indexOf(content)
  const base=flow.nodes.find(n=>imageOutputs(n).some(p=>!p.annotated))||flow.nodes[0]
  const patchPanel=(cb:(p:Panel)=>void)=>change(f=>cb(f.panels.find(p=>p.id===panel.id)!))
  const patch=(cb:(c:Content)=>void)=>patchPanel(p=>cb(p.contents.find(c=>c.id===content.id)!))
  const pick=(p:Panel,c?:Content)=>choose({panel:p.id,content:c?.id||''})
  function createPanel(){
    const p:Panel={id:uid(),name:'显示面板 '+(flow.panels.length+1),contents:base?[makeContent(base)]:[]}
    change(f=>f.panels.push(p));pick(p)
  }
  function add(){
    const next=flow.nodes.find(n=>!panel.contents.some(c=>c.node===n.id)&&imageOutputs(n).length)||base
    if(!next)return notify('请先添加一个节点','error')
    const c=makeContent(next)
    patchPanel(p=>p.contents.push(c));pick(panel,c)
  }
  return <div className="workspace display-settings">
    <Pane side="left" id="display-tree" name="显示面板" min={194} initial={236} max={356} collapseAt={1010} actions={<Btn tip="添加显示面板" icon={Plus} onClick={createPanel}/>}>
      <div className="display-tree">
        {flow.panels.map((p,i)=><div key={p.id} className={'display-panel-item '+(p===panel?'chosen':'')}>
          <button className="inline display-panel-name" data-tip={p.name} onClick={()=>pick(p)}><PanelTop size={16}/><strong className="ellipsis">{p.name||'未命名'}</strong><span className="push"/><span className="mono">{pad(p.contents.length)}</span></button>
          {p.contents.map(c=><button key={c.id} className={'inline display-content '+(content===c?'chosen':'')} onClick={()=>pick(p,c)} data-tip={getStep(flow,c.node)?.name+' · '+c.view}>
            {c.view==='图像'?<ImageIcon size={15}/>:<TableProperties size={15}/>}<span className="ellipsis">{getStep(flow,c.node)?.name||'未绑定'}</span><span className="push"/><small>{c.view}</small>
          </button>)}
          {p===panel&&<Btn className="add-content" icon={Plus} tip="向此面板添加显示内容" disabled={!base} onClick={add}>添加内容</Btn>}
        </div>)}
      </div>
      {!panel&&<Empty title="尚无显示面板" detail="点击上方加号建立显示布局。"/>}
    </Pane>
    <main className="main-col">
      <div className="pane-head">
        <Layers3 size={16}/><h2>内容预览</h2>{run&&<small className="muted">第 {run.seq} 轮</small>}
        <span className="push"/>
        {content&&<>
          <Btn tip="内容上移" icon={ArrowUp} disabled={itemIndex===0} onClick={()=>patchPanel(p=>move(p.contents,itemIndex,-1))}/>
          <Btn tip="内容下移" icon={ArrowDown} disabled={itemIndex===panel.contents.length-1} onClick={()=>patchPanel(p=>move(p.contents,itemIndex,1))}/>
          <Btn tip="移除当前内容" icon={Trash2} className="delete" onClick={()=>patchPanel(p=>p.contents.splice(itemIndex,1))}/>
        </>}
      </div>
      {content?<DisplayItem key={content.id+content.port+content.node+content.index} flow={flow} run={run} title={panel.name} content={content}/>:<Empty icon={PanelTop} title={panel?'此面板还没有显示内容':'请先建立显示布局'} detail={base?'用左侧面板树选择图像和对应的输出。':'向当前流程添加图像源或算法节点。'}/>}
    </main>
    <Pane side="right" id="display-layers" name="显示设置" min={288} initial={332} max={494} collapseAt={820}>
      {panel?<><Section title="面板设置" aside={<>
        <Btn tip="面板上移" icon={ArrowUp} disabled={panelIndex===0} onClick={()=>change(f=>move(f.panels,panelIndex,-1))}/>
        <Btn tip="面板下移" icon={ArrowDown} disabled={panelIndex===flow.panels.length-1} onClick={()=>change(f=>move(f.panels,panelIndex,1))}/>
        <Btn tip="移除整个面板" icon={Trash2} className="delete" onClick={()=>{change(f=>f.panels.splice(panelIndex,1));notify('显示面板已移除，可按 Ctrl+Z 撤销')}}/>
      </>}>
        <Field label="面板名称"><TextEntry aria-label="面板名称" value={panel.name} onValue={v=>patchPanel(p=>{p.name=v.trim()||'显示面板'})}/></Field>
      </Section>
      {content&&<ContentForm key={content.id} content={content} patch={patch}/>}</>:<Empty title="请选择显示面板"/>}
    </Pane>
  </div>
}

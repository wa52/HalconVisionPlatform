import {useState} from 'react'
import {Plus, Trash2, SquareDashed, PencilRuler, Check, Link2, ListChecks, CircleAlert, SlidersHorizontal, Scan, GitBranch, ShieldCheck, CornerDownRight, ArrowUpRight, X, CheckCircle2, ChevronRight} from 'lucide-react'
import {type Flow,type Task,type TaskRegion,type Rule,type RuleKind,type Rect,type Step, getStep,newRule,uid,fieldLabel,ports,sourcePorts,canBind,pad} from '../core/model'
import {useStudio,flowOf,currentRun,set,change,notify,navigate,goToNode} from '../core/store'
import {validate} from '../core/graph'
import {expectation,ruleReadings} from '../core/decision'
import {Pane} from '../ui/panels'
import {Btn,Badge,CheckBox,Empty,Field,Numeric,Section,Segments,TextEntry,Toggle} from '../ui/kit'
import {NodeIcon} from '../ui/nodes'
import {Viewer} from '../ui/Viewer'
import {useFrame} from './ImageDesk'
import {Coordinates} from './Regions'
import {rowKey} from './Results'

const kinds: Record<RuleKind,string>={NumberRange:'数值范围',TextEquals:'文本相等',BooleanTrue:'布尔为真',DetectionDecision:'检测判定',MatchStatus:'匹配状态'}
const editTask=(task:Task,mutate:(t:Task)=>void)=>change(f=>mutate(f.tasks.find(t=>t.id===task.id)!))
function updateRegion(region:TaskRegion,update:Partial<TaskRegion>){
  change(f=>{Object.assign(f.regions.find(r=>r.id===region.id)!,update)})
}
function suggest(prefix:string,all:{name:string}[]){
  let i=1;while(all.some(t=>t.name===prefix+' '+i))i++
  return prefix+' '+i
}
function RuleEditor({rule:r,task:t,index}:{rule:Rule;task:Task;index:number}){
  const f=useStudio(flowOf)
  const nodes=f.nodes.filter(n=>t.members.includes(n.id))
  const node=nodes.find(n=>n.id===r.node)
  const options=node?ports(node):[]
  const port=options.find(p=>p.id===r.port)
  const patch=(values:Partial<Rule>)=>editTask(t,d=>Object.assign(d.rules[index],values))
  const selectNode=(id:string)=>patch({...newRule(getStep(f,id)),id:r.id})
  return <div className="rule">
    <div className="flex rule-title"><span className="counter">{pad(index+1)}</span><strong>{kinds[r.kind]}</strong><span className="push"/><Btn tip="移除这条规则" icon={Trash2} className="delete" size={14} onClick={()=>editTask(t,x=>x.rules.splice(index,1))}/></div>
    <div className="pair-grid">
      <Field label="判定节点" stack><select aria-label="判定节点" value={node?r.node:''} onChange={e=>selectNode(e.target.value)}>
        <option value="" disabled>选择节点</option>{nodes.map(n=><option key={n.id} value={n.id}>{n.name}</option>)}
      </select></Field>
      <Field label="输出字段" stack><select aria-label="输出字段" value={port?r.port:''} onChange={e=>{
        const id=e.target.value
        const p=options.find(o=>o.id===id)!
        if(id==='status'||id==='decision')patch({...newRule(node),id:r.id,port:id,pointer:'/Code',kind:id==='decision'?'DetectionDecision':node?.kind==='quick-match'?'MatchStatus':'TextEquals'})
        else patch({port:id,kind:p.dataType==='number'?'NumberRange':p.dataType==='bool'?'BooleanTrue':'TextEquals',pointer:''})
      }}>
        <option value="" disabled>选择输出</option>{options.map(p=><option key={p.id} value={p.id}>{fieldLabel(p)}{p.unit?' ('+p.unit+')':''}</option>)}
      </select></Field>
    </div>
    <Field label="判定方式"><select aria-label="判定方式" value={r.kind} onChange={e=>{
      const kind=e.target.value as RuleKind
      patch({kind,...(['DetectionDecision','MatchStatus'].includes(kind)&&!r.pointer?{pointer:'/Code'}:{})})
    }}>{Object.entries(kinds).map(([key,t])=><option key={key} value={key}>{t}</option>)}</select></Field>
    <Field label="子字段" info="使用 JSON Pointer，如 /Code。标量留空。"><TextEntry aria-label="子字段" placeholder="标量留空" value={r.pointer} onValue={pointer=>patch({pointer})}/></Field>
    {r.kind==='NumberRange'&&<div className="pair-grid">
      <Field stack label="下限（含）"><Numeric aria-label="规则下限" unit={port?.unit} value={r.min} onValue={min=>patch({min})}/></Field>
      <Field stack label="上限（含）"><Numeric aria-label="规则上限" unit={port?.unit} value={r.max} onValue={max=>patch({max})}/></Field>
    </div>}
    {r.kind==='TextEquals'?<Field label="期望文本"><TextEntry aria-label="期望文本" value={r.expected} onValue={expected=>patch({expected})}/></Field>:
     r.kind!=='NumberRange'&&<div className="rule-check"><Check size={14}/>通过条件 <code>{expectation(r)}</code></div>}
  </div>
}
function TaskForm({task:t}:{task:Task}){
  const f=useStudio(flowOf)
  const supported=f.nodes.filter(n=>canBind(n)&&!f.regions.some(r=>r.source===n.id))
  const region=f.regions.find(r=>r.id===t.region)
  const origin=region&&getStep(f,region.source)
  const owned=supported.filter(n=>f.tasks.some(x=>x.id!==t.id&&x.members.includes(n.id)))
  const available=supported.filter(n=>!owned.includes(n))
  const toggle=(n:Step,value:boolean)=>editTask(t,d=>{
    if(value){
      d.members.push(n.id)
      if(!d.rules.length)d.rules.push(newRule(n))
    }else{
      d.members=d.members.filter(id=>id!==n.id)
      d.rules=d.rules.filter(r=>r.node!==n.id)
    }
  })
  const issues=validate(f).filter(i=>i.task===t.id||(!i.task&&i.message.includes('任务')))
  return <>
    <Section title="任务设置">
      <Field label="任务名称"><TextEntry aria-label="任务名称" value={t.name} onValue={name=>editTask(t,d=>{d.name=name.trim()})}/></Field>
      <Field label="绑定区域"><select aria-label="绑定区域" value={t.region} onChange={e=>{editTask(t,d=>{d.region=e.target.value});set({regionId:e.target.value})}}>
        <option disabled value="">选择区域</option>{f.regions.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}
      </select></Field>
      <div className="flex"><Segments label="任务要求" value={t.required?'必检':'可选'} options={['必检','可选']} onChange={v=>editTask(t,d=>{d.required=v==='必检';if(d.required)d.enabled=true})}/>
        <span className="push"/><span className="muted small">启用</span><Toggle label="启用任务" value={t.enabled} disabled={t.required} onValue={v=>editTask(t,d=>{d.enabled=v})}/></div>
    </Section>
    {issues.length>0&&<div className="inline-error"><CircleAlert size={15}/><span>{issues[0].message}。修正后可运行。</span></div>}
    <Section title={'算法分支 · '+t.members.length}>
      {origin&&<div className="task-path"><NodeIcon kind={origin.kind}/><span className="ellipsis" data-tip={origin.name}>{origin.name}</span><ChevronRight size={13}/><span className="ellipsis" data-tip={region?.name}>{region?.name}</span></div>}
      {supported.length===0?<p className="annotation">请在流程中添加并连接支持区域限定的算法节点。</p>:
        <div className="members">{available.map(n=>{
          const owner=f.tasks.find(x=>x.id!==t.id&&x.members.includes(n.id))
          return <div className="member" key={n.id}>
            <CheckBox label={n.name} hint={owner?'已绑定到'+owner.name:'选择分支节点 '+n.name} value={t.members.includes(n.id)} disabled={!!owner||(!n.enabled&&!t.members.includes(n.id))} onValue={value=>toggle(n,value)}/>
            {owner?<small className="ellipsis" data-tip={owner.name}>{owner.name}</small>:<NodeIcon kind={n.kind} size={15}/>}
          </div>
        })}{owned.length>0&&<details className="assigned disclosure">
          <summary><ChevronRight size={14}/>已分配给其他任务 · {owned.length}</summary>
          {owned.map(n=><div className="member" key={n.id}><NodeIcon kind={n.kind} size={14}/><span className="ellipsis" data-tip={n.name}>{n.name}</span><span className="push"/><small className="ellipsis">{f.tasks.find(x=>x.members.includes(n.id))?.name}</small></div>)}
        </details>}</div>}
    </Section>
    <Section title={'判定规则 · '+t.rules.length} aside={<Btn icon={Plus} tip="添加判定规则" disabled={!t.members.length} onClick={()=>editTask(t,d=>d.rules.push(newRule(getStep(f,t.members.at(-1)!))))}/>}>
      {t.rules.map((rule,i)=><RuleEditor rule={rule} index={i} task={t} key={rule.id}/>)}
      {!t.rules.length&&<p className="annotation">选择分支后，为每个末端节点至少设置一条规则。</p>}
    </Section>
  </>
}
function RegionForm({r,draw}:{r:TaskRegion;draw:()=>void}){
  const f=useStudio(flowOf)
  const sources=sourcePorts(f)
  const frame=useFrame(getStep(f,r.source))
  return <>
    <Section title="区域定义">
      <Field label="区域名称"><TextEntry aria-label="区域名称" value={r.name} onValue={name=>updateRegion(r,{name:name.trim()})}/></Field>
      <Field label="图像来源" stack><select aria-label="区域图像来源" value={r.source+':'+r.port} onChange={e=>{const [source,port]=e.target.value.split(':');updateRegion(r,{source,port})}}>
        {sources.map(({node,port})=><option key={node.id+port.id} value={node.id+':'+port.id}>{node.name} / {fieldLabel(port)}</option>)}
      </select></Field>
      <p className="annotation">只列出分支外的未标注图像。坐标以原图像素中心为准。</p>
    </Section>
    <Section title="矩形范围" aside={<Btn tip="重绘任务区域" icon={SquareDashed} disabled={!frame} onClick={draw}/>}>
      <Coordinates r={r} width={frame?.width} height={frame?.height} onValue={next=>updateRegion(r,next)}/>
    </Section>
    <Section title="使用此区域的任务">
      {f.tasks.filter(t=>t.region===r.id).map(t=><div className="flex" key={t.id}><Link2 size={15}/><strong className="ellipsis">{t.name}</strong><span className="push"/><small>{t.required?'必检':'可选'}</small></div>)}
      {!f.tasks.some(t=>t.region===r.id)&&<p className="annotation">此区域可绑定到一个或多个独立任务。</p>}
    </Section>
  </>
}
export function Tasks(){
  const s=useStudio(),f=flowOf(s),run=currentRun(s)
  const [mode,changeMode]=useState<'task'|'region'>(()=>s.taskId?'task':'region')
  const [drawing,setDraw]=useState(false)
  const task=f.tasks.find(t=>t.id===s.taskId)||f.tasks[0]
  const region=f.regions.find(r=>r.id===(mode==='task'?task?.region:s.regionId))||f.regions[0]
  const source=getStep(f,region?.source||sourcePorts(f)[0]?.node.id||'')
  const frame=useFrame(source)
  const result=run?.tasks.find(t=>t.id===task?.id)
  function selectTask(t:Task){changeMode('task');setDraw(false);set({taskId:t.id,regionId:t.region})}
  function selectRegion(r:TaskRegion){changeMode('region');setDraw(false);set({regionId:r.id})}
  function addRegion(){
    const src=sourcePorts(f).find(x=>x.node.id===source?.id)||sourcePorts(f)[0]
    if(!src)return notify('请先在流程中添加未标注的图像来源','error')
    const w=frame?.width||1536,h=frame?.height||1024
    const r:TaskRegion={id:uid(),name:suggest('区域',f.regions),x:Math.floor(w*.25),y:Math.floor(h*.25),w:Math.floor(w*.5),h:Math.floor(h*.5),source:src.node.id,port:src.port.id,enabled:true}
    change(d=>d.regions.push(r));selectRegion(r)
  }
  function addTask(){
    if(!region)return notify('请先添加检测区域','error')
    const t:Task={id:uid(),name:suggest('检测任务',f.tasks),members:[],region:region.id,enabled:true,required:true,rules:[]}
    change(d=>d.tasks.push(t));selectTask(t)
  }
  function remove(){
    if(mode==='region'&&region){
      if(f.tasks.some(t=>t.region===region.id))return notify('请先解除该区域的任务引用','error')
      change(d=>{d.regions=d.regions.filter(r=>r.id!==region.id)})
      set({regionId:f.regions.find(r=>r.id!==region.id)?.id||''})
    }else if(task){
      change(d=>{d.tasks=d.tasks.filter(t=>t.id!==task.id)})
      const next=f.tasks.find(t=>t.id!==task.id)
      if(next)selectTask(next);else if(region)selectRegion(region)
    }
    notify('已从当前流程移除，可按 Ctrl+Z 撤销')
  }
  const visible=mode==='task'?f.regions.filter(r=>r.id===task?.region):f.regions.filter(r=>r.source===region?.source&&r.port===region?.port)
  const marks=mode==='task'?run?.results.filter(r=>task?.members.includes(r.id)&&frame&&r.frame?.space===frame.space).flatMap(r=>r.marks):[]
  const apply=(r:Rect,id?:string)=>{
    const dest=f.regions.find(a=>a.id===id)||region
    if(dest){updateRegion(dest,r);setDraw(false);if(mode==='region')selectRegion(dest)}
  }
  return <div className="workspace task-workspace">
    <Pane side="left" name="检测任务" id="tasks-tree" min={202} initial={242} max={368} collapseAt={1040} actions={<Btn icon={Plus} tip="新增检测任务" onClick={addTask} disabled={!f.regions.length||f.tasks.length>=256}/>}>
      <div className="task-tree scroll">
        {f.tasks.map((t,i)=>{
          const item=run?.tasks.find(v=>v.id===t.id),r=f.regions.find(v=>v.id===t.region)
          return <button type="button" className={'task-row '+(mode==='task'&&t.id===task?.id?'chosen':'')} data-tip={t.name+' · '+(r?.name||'未绑定区域')} key={t.id} aria-pressed={mode==='task'&&t.id===task?.id} onClick={()=>selectTask(t)}>
            <div className="flex"><span className="counter">{pad(i+1)}</span><strong className="ellipsis">{t.name||'未命名'}</strong><span className="push"/>{item&&<Badge value={item.verdict} compact/>}</div>
            <div className="task-row-sub"><span className="ellipsis">{r?.name||'未绑定区域'}</span><span>{t.required?'必检':t.enabled?'可选':'禁用'}</span></div>
          </button>
        })}
        {!f.tasks.length&&<Empty title="尚未配置任务" icon={ListChecks} detail={region?'添加任务并选择算法分支。':'先创建一个命名检测区域。'}/>}
      </div>
      <div className="pane-head region-head"><h2>检测区域</h2><span className="count">{f.regions.length}</span><span className="push"/><Btn tip="新增检测区域" icon={Plus} onClick={addRegion} disabled={f.regions.length>=256}/></div>
      <div className="region-tree scroll">
        {f.regions.map(r=><button key={r.id} className={'tree-region '+(r.id===region?.id?(mode==='region'?'chosen':'linked'):'')} data-tip={r.name} onClick={()=>selectRegion(r)}>
          <SquareDashed size={16}/><div className="grow"><strong className="ellipsis">{r.name||'未命名'}</strong><span className="mono">{r.w} × {r.h} px</span></div>
          <small data-tip="绑定任务数量">{f.tasks.filter(t=>t.region===r.id).length}</small>
        </button>)}
      </div>
    </Pane>
    <main className="main-col">
      <Viewer key={source?.id} frame={frame} marks={marks} regions={visible} selectedId={region?.id} onSelect={id=>{if(mode==='region')selectRegion(f.regions.find(r=>r.id===id)!)}}
        drawing={drawing?'绘制 '+region?.name:undefined} cancel={()=>setDraw(false)}
        onChange={region&&s.phase==='idle'?apply:undefined} header={<div className="inline"><SquareDashed size={16}/><strong className="ellipsis">{region?.name||'区域预览'}</strong><ChevronRight size={13}/><span className="muted ellipsis">{source?.name||'未绑定'}</span></div>} empty="未取得区域的图像来源"/>
      <Pane name="本轮任务判定" side="bottom" id="task-results" min={128} initial={216} max={450} header={<><h2>本轮任务判定</h2>{run&&<Badge value={run.verdict}/>}</>}>
        {run?.tasks.length?<div className="table-wrap"><table className="task-evaluation"><thead><tr><th>任务</th><th>本轮值</th><th>期望 / 公差</th><th>结论</th><th>说明</th></tr></thead><tbody>
          {run.tasks.map(t=>{
            const item=f.tasks.find(v=>v.id===t.id)!
            const readings=ruleReadings(f,run,t)
            return <tr key={t.id} tabIndex={0} data-row="verdict" onClick={()=>selectTask(item)} onKeyDown={rowKey(()=>selectTask(item))} className={mode==='task'&&t.id===task?.id?'selected':''}>
              <td>{item.name}</td><td className="mono" data-tip={readings.map(v=>v.detail).join(' · ')}>{readings.map(v=>v.current).join(' / ')||'—'}</td><td>{readings.map(v=>v.expected).join(' / ')}</td><td><Badge value={t.verdict} compact/></td><td>{t.reasons.join(' · ')}</td></tr>
          })}
        </tbody></table></div>:<Empty icon={ShieldCheck} title={run?'未配置产品判定':'待重新运行'} detail={validate(f)[0]?.message||'按 F5 获取当前配置的判定结果。'}/>}
      </Pane>
    </main>
    <Pane name={mode==='task'?'任务属性':'区域属性'} side="right" id="task-config" initial={344} min={296} max={485} collapseAt={850}
      actions={(mode==='task'?task:region)&&<Btn tip={mode==='task'?'移除当前任务':'移除当前区域'} icon={Trash2} className="delete" onClick={remove}/>}>
      {mode==='task'&&task?<TaskForm key={task.id} task={task}/>:region?<RegionForm key={region.id} r={region} draw={()=>setDraw(true)}/>:<Empty title="先选择检测区域" detail="在左侧创建区域，配置图像来源和矩形范围。"/>}
    </Pane>
  </div>
}

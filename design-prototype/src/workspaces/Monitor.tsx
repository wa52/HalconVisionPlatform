import {useState,type ReactNode} from 'react'
import {Activity,AlertTriangle,ArrowUpRight,CheckCircle2,ChevronDown,ChevronRight,ChevronUp,CircleDashed,CircleX,ClipboardCheck,Clock3,Focus,Image as Photo,Layers3,MonitorPlay,PanelTop,SlidersHorizontal,SquareStack} from 'lucide-react'
import {type Content,type Flow,type Run,type Panel,type Result,displayTime,fieldLabel,fullValue,getStep,pad,ports,valueText} from '../core/model'
import {flowOf,useStudio,currentRun,navigate,set,goToNode} from '../core/store'
import {contentData} from '../core/display'
import {ruleReadings} from '../core/decision'
import {Btn,Badge,Empty,Modal,Section} from '../ui/kit'
import {Pane} from '../ui/panels'
import {NodeIcon} from '../ui/nodes'
import {Viewer} from '../ui/Viewer'
import {Duration,rowKey} from './Results'

function Values({row,node,fields}:{row:Result;node:string;fields:ReturnType<typeof ports>}){
  return <div className="grow-col white">
    <div className="pane-head"><NodeIcon kind={row.kind}/><h2 className="ellipsis">{node}</h2><span className="push"/><Badge value={row.state}/></div>
    <div className="table-wrap"><table className="output-table"><thead><tr><th>字段</th><th>本轮输出</th></tr></thead>
      <tbody>{fields.map(p=><tr key={p.id}><td data-tip={p.id}>{fieldLabel(p)}</td><td><pre>{fullValue(row.outputs[p.id])}{p.unit?' '+p.unit:''}</pre></td></tr>)}</tbody>
    </table>{!fields.length&&<Empty title="没有可显示的结果字段" detail={row.summary}/>}</div>
  </div>
}

function Diagnostic({row,run,flow}:{row:Result;run:Run;flow:Flow}){
  const skipped=run.results.filter(r=>r.state==='跳过'&&r.summary==='上游未完成')
  const upstream=new Set(flow.edges.filter(e=>e.target===row.id).map(e=>e.source))
  return <div className="diagnostic grow-col">
    <div className="signal-lost grow-col">
      <AlertTriangle size={34}/>
      <h1>{row.error}</h1>
      <span>#{run.seq} · {row.name} · 本轮图像不可用</span>
      <Btn icon={ArrowUpRight} tip="定位失败节点并检查参数" onClick={()=>{set({inspector:'参数'});goToNode(row.id)}}>检查节点</Btn>
    </div>
    <div className="error-trace scroll">
      <div className="pane-head"><Activity size={16}/><h2>执行中断位置</h2><span className="push"/><span className="muted">下游跳过 {skipped.length} 个节点</span></div>
      <div className="trace-items">
        {run.results.filter(r=>r.id===row.id||upstream.has(r.id)||skipped.includes(r)).map(r=>
          <div key={r.id} className={'trace-step '+(r===row?'broken':'')}><NodeIcon kind={r.kind} size={17}/><div className="grow"><strong className="ellipsis" data-tip={r.name}>{r.name}</strong><Badge value={r.state} compact/></div></div>)}
      </div>
    </div>
  </div>
}
export function DisplayItem({flow:f,run,content:c,title,full=false,compact=false,tools}:{tools?:ReactNode;flow:Flow;run?:Run;content:Content;title:string;full?:boolean;compact?:boolean}){
  const [enlarged,enlarge]=useState(false)
  const {n,row,frame,output,fields,missing,layers,marks,styleMode,count}=contentData(f,c,run)
  if(run&&row?.state==='失败'&&c.view==='图像'&&!compact&&!full)return <Diagnostic row={row} run={run} flow={f}/>
  if(!n||!row||row.state!=='成功')return <div className="display-error grow-col white">
    <Empty icon={run?AlertTriangle:MonitorPlay} title={!n?'显示源缺失':!run?'等待首轮结果':row?.error||'本轮未执行此节点'} detail={n?.name+(run?'':' · 按 F5 单次运行')}/>
  </div>
  if(c.view!=='图像')return <Values row={row} node={n.name} fields={fields}/>
  if(!output||!frame||c.index>count)return <Empty title={!frame?'当前帧不可用':'此输出或图像序号不可用'} detail="在工作配置中检查显示内容。"/>
  const labels=layers.filter(l=>l.verdict||l.values.length)
  return <div className="grow-col display-surface">
    <Viewer frame={frame} marks={marks} compact={compact} styleMode={styleMode} allowEdit={false}
      maskIndex={count>1?c.index:0}
      threshold={n.kind==='threshold'?[Number(n.params.minimum),Number(n.params.maximum)]:undefined}
      expand={!full?()=>enlarge(true):undefined}
      header={<div className="inline">{tools||<PanelTop size={16}/>}<strong className="ellipsis" data-tip={title}>{title}</strong><ChevronRight size={13}/><span className="muted ellipsis" data-tip={n.name+' · '+fieldLabel(output)}>{n.name}{count>1?' · '+c.index:''}</span></div>}/>
    {(labels.length>0||missing.length>0)&&<div className="layer-legend scroll">
      {labels.map(l=><div className="inline" key={l.node.id}>
        <NodeIcon kind={l.node.kind} size={15}/><span className="ellipsis" data-tip={l.node.name}>{l.node.name}</span>{l.verdict&&<Badge value={l.verdict} compact/>}
        {l.values.map(p=><span key={p.id} className="ellipsis" data-tip={p.label+' '+p.content}>{p.label} <b className="mono">{p.content}</b></span>)}
      </div>)}
      {missing.length>0&&<span className="ellipsis warn-text" data-tip={missing.join('、')+' · 未执行或空间不符'}>已排除 {missing.length} 个图层</span>}
    </div>}
    {enlarged&&<Modal full title={title+' · '+n.name} onClose={()=>enlarge(false)}><DisplayItem flow={f} content={c} run={run} title={title} full/></Modal>}
  </div>
}

function PanelView({panel,flow,run}:{panel:Panel;flow:Flow;run?:Run}){
  const multi=panel.contents.length>1
  const [focus,choose]=useState('')
  const focused=panel.contents.find(c=>c.id===focus)
  return <section className="monitor-panel grow-col" aria-label={panel.name}>
    {multi&&<div className="pane-head"><SquareStack size={16}/><h2 className="ellipsis" data-tip={panel.name}>{panel.name}</h2>
      <span className="push"/>
      <select aria-label={'聚焦内容 · '+panel.name} className="focus-content" value={focused?.id||''} onChange={e=>choose(e.target.value)}>
        <option value="">全部内容</option>
        {panel.contents.map((c,i)=><option key={c.id} value={c.id}>{pad(i+1)} · {getStep(flow,c.node)?.name} / {c.view}</option>)}
      </select>
    </div>}
    <div className={'display-grid grow '+(multi&&!focused?'multi':'')}>
      {(focused?[focused]:panel.contents).map((c,i)=>
        <DisplayItem flow={flow} run={run} key={c.id} content={c} compact={multi&&!focused} title={multi?c.view:panel.name}/>)}
      {!panel.contents.length&&<Empty title="此面板没有内容" detail="在工作配置中选择显示源。"/>}
    </div>
  </section>
}
function Judge({run,f}:{run?:Run;f:Flow}){
  const s=useStudio()
  const previous=!!(s.active&&run)
  const v=run?.verdict
  const tone=v==='OK'?'ok':v==='NG'?'ng':v==='ERROR'?'error':'none'
  const VerdictIcon=tone==='ok'?CheckCircle2:tone==='ng'?CircleX:tone==='error'?AlertTriangle:CircleDashed
  const required=run?.tasks.filter(t=>t.required) || []
  const passed=required.filter(t=>t.verdict==='OK').length
  const reason=run?.errors[0]||run?.tasks.find(t=>t.required&&t.verdict!=='OK')?.reasons[0]||(!required.length&&v==='ERROR'?'没有已启用的必检任务':'')
  return <>
    <div className={'judge '+tone} aria-live="polite">
      <div className="flex judge-label"><span>{previous?'上一轮判定':'产品判定'}</span><span className="push"/>{run&&<span className="mono">{displayTime(run.at)}　</span>}<span className="mono">{run?'#'+String(run.seq).padStart(4,'0'):''}</span></div>
      <div className={'judge-value '+(!v||v==='未配置'?'placeholder':'')}><VerdictIcon size={32}/>{v||(s.active?'运行中':'待运行')}</div>
      <div className="judge-summary">{reason||(!run?'等待当前配置的完整结果':v==='未配置'?'尚未建立产品判定规则':passed+' / '+required.length+' 项必检通过')}</div>
    </div>
    <div className="execution-line"><span>流程执行</span>{run?<Badge value={run.state} compact/>:'—'}<span className="push"/><Clock3 size={14}/><span className="mono">{run?run.ms.toFixed(2)+' ms':'—'}</span></div>
    {s.archiveError&&<div className="callout failure"><AlertTriangle size={15}/>{s.archiveError}</div>}
    {run&&run.tasks.length>0&&<Section title={'任务明细 · '+run.tasks.length}>
      <div className="monitor-tasks">{run.tasks.map(t=>{
        const task=f.tasks.find(x=>x.id===t.id)
        const readings=ruleReadings(f,run,t)
        return <button className="monitor-task" key={t.id} data-tip={'查看 '+t.name+' 的判定规则'} onClick={()=>{set({taskId:t.id,regionId:task?.region||''});navigate('tasks')}}>
          <span className="flex"><strong className="ellipsis">{t.name}</strong><small className="muted">{t.required?'必检':'可选'}</small><span className="push"/><Badge value={t.verdict} compact/><ChevronRight size={13}/></span>
          {readings.map(r=><span key={r.id} data-tip={r.detail} className="task-comparison">
            <span><small>实测</small> {r.current}</span>
            <span><small>期望</small> {r.expected}</span>
          </span>)}
          {t.verdict!=='OK'&&t.reasons[0]!==reason&&<span className="annotation">{Array.from(new Set(t.reasons)).join(' · ')}</span>}
        </button>
      })}</div>
    </Section>}
  </>
}
function Timings({run,f}:{run:Run;f:Flow}){
  const [selected,choose]=useState('')
  const max=Math.max(1,...run.results.map(r=>r.ms))
  const active=useStudio(s=>s.active)
  return <Section title="节点执行耗时" aside={<small className="muted">ms</small>}>
    <div className="timing-list">
      {run.results.map(r=>{
        const chosen=selected===r.id
        const name=getStep(f,r.id)?.name||r.name
        return <div key={r.id} className={chosen?'timing-chosen':''}>
          <button className="timing-row" data-tip={name+' · '+r.state+' · '+r.summary} aria-expanded={chosen} onClick={()=>choose(chosen?'':r.id)}>
            <NodeIcon kind={r.kind} size={15}/><span className="ellipsis">{name}</span>
            {active===r.id?<Badge compact value="运行中"/>:r.state==='成功'?<Duration value={r.ms} max={max}/>:<Badge value={r.state} compact/>}
          </button>
          {chosen&&<div className="timing-detail"><Badge value={r.state} compact/><span>{r.summary}</span></div>}
        </div>
      })}
    </div>
  </Section>
}
export function Monitor(){
  const s=useStudio(),f=flowOf(s),run=currentRun(s)
  const [panel,choose]=useState('')
  const single=f.panels.find(p=>p.id===panel)
  const panels=single?[single]:f.panels
  const active=getStep(f,s.active)
  function configure(){set({settingsTab:'检测显示'});navigate('settings')}
  const item=panels[0]?.contents[0]
  const singleImage=panels.length===1&&f.panels.length===1&&panels[0].contents.length===1&&item?.view==='图像'&&!!run?.results.find(r=>r.id===item?.node&&r.state==='成功'&&r.frame)
  const indicator=<span className={'run-indicator '+(s.phase==='idle'?'':'live')}><i/>{s.phase==='idle'?'待机':s.phase==='loop'?'连续运行':s.phase==='stopping'?'正在停止':'单次运行'}</span>
  const settings=<Btn tip="编辑检测显示布局" icon={SlidersHorizontal} onClick={configure}/>
  return <div className="workspace monitor">
    <main className="main-col">
      {singleImage&&item?<DisplayItem flow={f} content={item} run={run} title={panels[0].name}
        tools={<>{indicator}<i className="divider"/>{settings}</>}/>:<>
      <div className="pane-head monitor-head">
        <Activity size={17}/><h2>运行监控</h2><i className="divider"/>
        {indicator}
        {active&&<span className="ellipsis muted">{active.name}</span>}
        <span className="push"/>
        {run&&<span className="mono muted">{active?'上轮 ':''}{displayTime(run.at)}</span>}
        {panels.length>0&&f.panels.length>1&&<select aria-label="聚焦显示面板" className="focus-content" value={single?.id||''} onChange={e=>choose(e.target.value)}><option value="">全部面板</option>{f.panels.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>}
        {settings}
      </div>
      {panels.length?<div className={'panel-grid grow '+(panels.length>1?'multi':'')}>
        {panels.map(p=><PanelView key={p.id} panel={p} run={run} flow={f}/>)}
      </div>:<Empty icon={PanelTop} title="当前流程没有显示面板" detail="使用右上角的配置按钮，选择需要监控的图像、结果或参数。"/>}
      </>}
    </main>
    <Pane side="right" id="monitor-result" name="检测结果" min={290} initial={innerWidth>=1520?384:338} max={520} collapseAt={780}>
      <Judge run={run} f={f}/>
      {!!run?.results.length&&<Timings run={run} f={f}/>}
      {run?.logs.length?<Section title="本轮日志" open={false}>{run.logs.map((l,i)=><div className="annotation" key={i}>{l}</div>)}</Section>:null}
    </Pane>
  </div>
}

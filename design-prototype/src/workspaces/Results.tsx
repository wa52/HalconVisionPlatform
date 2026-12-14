import {useState,type ReactNode, type KeyboardEvent} from 'react'
import { ChevronRight, AlertTriangle, CircleCheck, ChevronDown, Filter, ArrowUpDown, ArrowUpRight, Gauge, ListChecks, Terminal, TableProperties, Clock, ClipboardCheck, ShieldCheck, Search, FileText, Check } from 'lucide-react'
import {flowOf,selected,useStudio,currentRun,chooseNode,goToNode,set,read,type DockTab} from '../core/store'
import {definitions,pad,displayTime,type Run,type Result,type Flow,type TaskResult} from '../core/model'
import {ruleReadings} from '../core/decision'
import {validate} from '../core/graph'
import {Pane,revealPane} from '../ui/panels'
import {NodeIcon} from '../ui/nodes'
import {Badge,Btn,Empty,Menu,SearchBox} from '../ui/kit'

export const rowKey=(handle:()=>void)=>(e:KeyboardEvent)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();handle()}}
export function Duration({value,max}:{value:number;max:number}){
  return <div className="duration"><span><i style={{width:(max?value/max*100:0)+'%'}}/></span><span>{value.toFixed(2)}</span></div>
}
const tabs={results:['运行结果',TableProperties],roi:['区域明细',ClipboardCheck],values:['任务判定',ListChecks],logs:['运行日志',Terminal],performance:['性能',Gauge],problems:['流程校验',ShieldCheck]} as const
function ResultsTable({run,f,filter}:{run:Run;f:Flow;filter:string}){
  const {selection,page,active}=useStudio()
  const [sort,toggle]=useState(false)
  let rows=run.results.filter(r=>filter==='全部'||r.state===filter||filter==='异常'&&(r.state!=='成功'||run.tasks.some(t=>['NG','ERROR'].includes(t.verdict)&&f.tasks.find(x=>x.id===t.id)?.members.includes(r.id))))
  if(sort)rows=rows.slice().sort((a,b)=>b.ms-a.ms)
  const max=Math.max(1,...run.results.map(r=>r.ms))
  if(!rows.length)return <Empty title={run.errors[0]||'当前筛选没有匹配记录'}/>
  return <div className="table-wrap"><table className="results-table"><thead><tr><th>#</th><th>节点</th><th>执行</th><th>结果摘要</th>
    <th className="number"><button type="button" data-tip="按耗时降序或执行顺序排列" onClick={()=>toggle(!sort)} className={'sort-time '+(sort?'sorted':'')}>耗时 (ms) <ArrowUpDown size={12}/></button></th>
  </tr></thead><tbody>
    {rows.map(row=>{
      const select=()=>chooseNode(row.id,page==='graph')
      const detail=()=>{select();set({inspector:'输出'});revealPane(page==='graph'?'inspector':'debug-inspector')}
      const name=f.nodes.find(n=>n.id===row.id)?.name||row.name
      return <tr data-row={row.kind} className={selection.includes(row.id)?'selected':''} tabIndex={0} key={row.id} aria-selected={selection.includes(row.id)} onClick={select} onDoubleClick={detail} onKeyDown={rowKey(detail)}>
        <td className="mono">{pad(run.results.indexOf(row)+1)}</td>
        <td><span className="result-name" data-tip={name+' · 双击查看完整输出'}><NodeIcon size={15} kind={row.kind}/><span className="ellipsis">{name}</span></span></td>
        <td><Badge value={active===row.id?'运行中':row.state} compact/></td>
        <td><span className={'ellipsis '+(row.error?'bad-text':'')} data-tip={row.summary}>{row.summary}</span></td>
        <td className="number"><Duration value={row.ms} max={max}/></td>
      </tr>
    })}
  </tbody></table></div>
}
export function TaskTable({run,f,selectable=true}:{run:Run;f:Flow;selectable?:boolean}){
  if(!run.tasks.length)return <Empty title="未配置产品判定" detail="先在检测任务中设置区域、分支和规则。"/>
  return <div className="table-wrap"><table className="task-table"><thead><tr><th>检测任务</th><th>类型</th><th>本轮值</th><th>期望</th><th>判定</th><th>原因</th></tr></thead>
    <tbody>{run.tasks.map(t=>{
      const task=f.tasks.find(x=>x.id===t.id)
      const readings=ruleReadings(f,run,t)
      function choose(){if(selectable)set({page:'tasks',taskId:t.id,regionId:task?.region||''})}
      return <tr key={t.id} data-row={selectable?'task':undefined} tabIndex={selectable?0:undefined} onClick={choose} onKeyDown={rowKey(choose)}>
        <td>{t.name}</td><td>{t.required?'必检':'可选'}</td>
        <td className="mono" data-tip={readings.map(v=>v.detail).join(' · ')}>{readings.map(v=>v.current).join(' / ')||'—'}</td><td>{readings.map(v=>v.expected).join(' / ')||'—'}</td>
        <td><Badge value={t.verdict} compact/></td><td>{t.reasons.join(' · ')}</td>
      </tr>
    })}</tbody>
  </table></div>
}
export function Performance({run}:{run:Run}){
  const timings=useStudio(s=>s.timings[run.signature])|| (run.state==='成功'?[run.ms]:[])
  const sorted=[...timings].sort((a,b)=>a-b)
  const slow=run.results.filter(r=>r.state!=='跳过').sort((a,b)=>b.ms-a.ms)[0]
  const values=[['本轮引擎',run.ms.toFixed(2)+' ms'],['归档写入',run.archiveMs?run.archiveMs.toFixed(2)+' ms':'未启用'],['同配置 P95',sorted.length?sorted[Math.ceil(.95*sorted.length)-1].toFixed(2)+' ms':'—'],['最慢节点',slow?slow.name+' · '+slow.ms.toFixed(2)+' ms':'—']]
  return <div className="perf scroll">
    <dl>{values.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <div className="perf-strip">{timings.map((v,i)=><i key={i} data-tip={v.toFixed(2)+' ms'} style={{height:v/Math.max(...timings,1)*100+'%'}}/>)}</div>
    <p className="annotation">同配置最近 {timings.length} 轮成功样本，最多 100 轮。原型耗时为模拟值，不包含界面绘制。</p>
  </div>
}
function Problems({f}:{f:Flow}){
  const issues=validate(f)
  return issues.length?<div className="problems scroll">{issues.map((item,i)=>
    <button type="button" key={i} data-tip={item.message} onClick={()=>{
      if(item.task||item.message.includes('任务')||item.message.includes('区域名称'))set({page:'tasks',taskId:item.task||f.tasks[0]?.id||''})
      else if(item.node)goToNode(item.node)
      else set({page:'graph'})
    }}><AlertTriangle size={15}/><span>{item.message}</span><ChevronRight size={13}/></button>)}</div>
    :<Empty title="流程校验通过" detail={'共 '+f.nodes.length+' 个节点、'+f.edges.length+' 条连接和 '+f.tasks.length+' 项任务。'} icon={CircleCheck}/>
}
interface RoiRow {
  RoiId:string;RoiName:string;ClassName?:string;Confidence?:number;Count?:number;Area?:number;InferenceMilliseconds?:number
  Objects?:{ClassName?:string;Confidence?:number}[];Decision?:{Code:string;Message:string};Status?:{Code:string;Message:string};ImageIndex?:number
}
function RoiRows({rows,node}:{rows:RoiRow[];node:string}){
  const {roiId,imageViews}=useStudio()
  const hasArea=rows.some(r=>r.Area!=null)
  const select=(id:string,index?:number)=>{
    set({roiId:id})
    const view=imageViews[node]
    if(view?.mode.startsWith('mask')&&index)set({imageViews:{...imageViews,[node]:{...view,mode:'mask'+index}}})
  }
  return <div className="table-wrap"><table className="roi-table"><thead><tr><th>区域</th><th>类型 / 目标</th><th>数量</th><th>{hasArea?'面积 (px²)':'置信度'}</th><th>{hasArea?'分割状态':'区域判定'}</th><th className="number">推理 (ms)</th></tr></thead>
    <tbody>{rows.map((r,i)=>{
      const confidence=r.Confidence??r.Objects?.[0]?.Confidence
      const name=r.ClassName||r.Objects?.map(o=>o.ClassName).filter(Boolean).join('、')||(hasArea?'分割区域':'—')
      const code=r.Decision?.Code
      const pick=()=>select(r.RoiId,r.ImageIndex)
      const chosen=roiId?roiId===r.RoiId:i===0
      return <tr key={r.RoiId} data-row="roi" tabIndex={0} aria-selected={chosen} className={chosen?'selected':''} onClick={pick} onKeyDown={rowKey(pick)}>
        <td><span className="ellipsis" data-tip={r.RoiName}>{r.RoiName}</span></td>
        <td><span className="ellipsis" data-tip={name}>{name}</span></td>
        <td className="mono">{r.Count??r.Objects?.length??(r.ClassName?1:'—')}</td>
        <td className="mono">{hasArea?r.Area:confidence!=null?(100*confidence).toFixed(1)+'%':'—'}</td>
        <td><span data-tip={r.Decision?.Message||r.Status?.Message}>{code?<Badge value={code==='OK'?'OK':code==='NOT_DETECTED'?'未检出':'NG'} compact/>:r.Status?.Message||'—'}</span></td>
        <td className="mono number">{r.InferenceMilliseconds?.toFixed(2)||'—'}</td>
      </tr>
    })}</tbody>
  </table></div>
}
export function Dock(){
  const s=useStudio(),f=flowOf(s),run=currentRun(s)
  const n=selected(s)
  const rois=run?.results.find(row=>row.id===n?.id)?.outputs.roiResults as RoiRow[]|undefined
  const perRegion=s.page==='image'&&Array.isArray(rois)&&rois.length>0
  const tab=s.dock==='roi'&&!perRegion?'results':s.dock
  const [filter,choose]=useState('全部')
  const list=Object.keys(tabs) as DockTab[]
  const problemCount=validate(f).length
  const header=<div className="dock-tabs">{list.filter(k=>(k!=='problems'||tab==='problems'||!!problemCount)&&(k!=='roi'||perRegion)).map(k=>{
    const [title,Icon]=tabs[k]
    return <button type="button" key={k} aria-label={title} onClick={()=>set({dock:k})} aria-pressed={tab===k} className={tab===k?'active':''} data-tip={title}>
      <Icon size={15}/><span>{title}</span>{k==='results'&&run?<small>{run.results.length}</small>:k==='problems'&&problemCount?<small className="bad-text">{problemCount}</small>:null}
    </button>
  })}</div>
  const actions=tab==='results'&&<Menu icon={Filter} tip="筛选运行结果" align="right" label={filter} className={filter!=='全部'?'filtered':''}>
    {['全部','成功','失败','跳过','异常'].map(v=><Btn key={v} tip={'筛选 '+v} active={v===filter} icon={v===filter?Check:Filter} onClick={()=>choose(v)}>{v}</Btn>)}
  </Menu>
  return <Pane name="结果与诊断" id={s.page+'-dock'} side="bottom" initial={Math.max(164,Math.min(296,Math.round(innerHeight*.276)))} min={125} max={580} header={header} actions={actions} className="dock">
    {s.dock==='problems'?<Problems f={f}/>:s.dock==='logs'?<div className="logs scroll">{[...s.log,...(run?.logs||[]).map(l=>displayTime(run!.at)+'  '+l)].map((l,i)=><div className="mono" key={i}>{l}</div>)}{!run&&!s.log.length&&<Empty title="暂无运行日志"/>}</div>:
    !run||s.active&&s.phase==='single'?<Empty title={s.active?'正在执行…':s.runs[f.id]?'配置已更改，待重新运行':'还没有本轮结果'} detail={s.active?'':f.nodes.length?'单次运行（F5）后可查看节点输出和耗时。':'添加并连接节点后运行流程。'}/>:
    tab==='roi'&&rois&&n?<RoiRows rows={rois} node={n.id}/>:tab==='results'?<ResultsTable run={run} f={f} filter={filter}/>:s.dock==='values'?<TaskTable run={run} f={f}/>:<Performance run={run}/>}
  </Pane>
}

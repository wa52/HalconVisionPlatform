import {useState,useRef,useLayoutEffect} from 'react'
import {AlertTriangle,ArrowUpRight,BarChart3,BookPlus,Check,ChevronLeft,ChevronRight,ClipboardPlus,Download,FileJson,FileSpreadsheet,Info,LockKeyhole,Plus,RotateCcw,Ruler,ScanLine,TableProperties,TrendingUp} from 'lucide-react'
import {type Observation,type Study,type Flow,formatNumber,pad,short,displayTime,getStep} from '../core/model'
import {fields,observation,stats,csv,report,limitation} from '../core/study'
import {download} from '../core/documents'
import {signature} from '../core/graph'
import {useStudio,currentRun,flowOf,set,showError,notify,goToNode} from '../core/store'
import {Badge,Btn,Empty,Field,Menu,Modal,Numeric,Section,TextEntry} from '../ui/kit'
import {Pane} from '../ui/panels'
import {rowKey} from './Results'
import {Segments} from '../ui/kit'
import {SelectStudySource,StudySource} from './StudySource'
import {isSampleProject} from '../core/store'

const signed=(v:number|null,digits=4)=>v===null?'—':(v>0?'+':'')+formatNumber(v,digits)
const sampleName=(n:number)=>'S-'+String(n).padStart(3,'0')
function newStudy(flow:Flow,example:boolean):Study{
  const available=fields(flow)
  const field=available.find(x=>x.unit==='mm')||available.find(x=>x.id.endsWith(':diameter'))||available[0]
  return {flow,signature:signature(flow),field:field?.id||'',unit:field?.unit||'',reference:example?(field?.unit==='mm'?18:360):0,standard:example?'FL-06 标准环规':'',observations:[]}
}
function Trend({study,selected,onSelect}:{study:Study;selected?:Observation;onSelect:(row:Observation)=>void}){
  const ref=useRef<HTMLDivElement>(null)
  const [size,resize]=useState({w:660,h:204})
  useLayoutEffect(()=>{
    const el=ref.current!
    const ro=new ResizeObserver(()=>resize({w:Math.max(el.clientWidth,320),h:Math.max(el.clientHeight,122)}))
    ro.observe(el);return ()=>ro.disconnect()
  },[])
  const list=study.observations.slice(-30)
  const delta=list.map(o=>o.value===null?null:o.value-study.reference)
  const peak=Math.max(0,...delta.map(v=>v===null?0:Math.abs(v)))||(study.unit==='mm'?0.01:1)
  const unit=Math.pow(10,Math.floor(Math.log10(peak))-1)
  const max=Math.ceil((peak/unit)*1.18/2)*2*unit
  const digits=Math.max(0,Math.min(7,-Math.floor(Math.log10(max/2))+1))
  const {w,h}=size
  const top=14,bottom=h-28,left=Math.min(110,60+digits*4),right=w-29
  const x=(i:number)=>list.length===1?(left+right)/2:left+i*(right-left)/Math.max(1,list.length-1)
  const y=(v:number)=>top+(1-v/max)/2*(bottom-top)
  const maxLabels=Math.max(2,Math.floor((right-left)/54)),stride=Math.ceil(list.length/maxLabels)
  const path=delta.map((v,i)=>v===null?'':(delta[i-1]==null?'M':'L')+x(i)+' '+y(v)).join(' ')
  return <div className="trend" ref={ref}>
    {list.length?<svg width={w} height={h} aria-label={'最近 '+list.length+' 次采样的偏差，单位 '+study.unit} role="group">
      {[1,.5,0,-.5,-1].map(m=><g key={m}>
        <line x1={left} x2={right} y1={y(m*max)} y2={y(m*max)} stroke={m?'#dfe6ec':'#73859b'} strokeDasharray={m?'':'5 4'}/>
        <text x={left-12} y={y(m*max)+4} textAnchor="end">{m?signed(m*max,digits):'0'}</text>
      </g>)}
      <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2.1" strokeLinejoin="round"/>
      {list.map((o,i)=>{
        const v=delta[i],cx=x(i),cy=y(v||0),chosen=o.id===selected?.id
        const info=o.name+' · '+(v===null?'失测':signed(v)+' '+study.unit)
        const radius=Math.max(5,Math.min(20,((right-left)/Math.max(1,list.length-1))/2))
        return <g key={o.id} tabIndex={0} role="button" aria-label={info} aria-pressed={chosen} className="plot-point" data-tip={info} onClick={()=>onSelect(o)} onKeyDown={rowKey(()=>onSelect(o))}>
          <rect x={cx-radius} y={top-6} width={radius*2} height={bottom-top+12} fill="transparent"/>
          {chosen&&<line x1={cx} x2={cx} y1={top} y2={bottom} stroke="var(--stroke)" strokeDasharray="3 3"/>}
          {v===null?<path d={'M'+(cx-4)+' '+(cy-4)+'l8 8m0 -8l-8 8'} stroke="var(--bad)" strokeWidth="2"/>:
            <><circle cx={cx} cy={cy} r={chosen?8:5} fill={chosen?'#bce8e1':'white'}/><circle cx={cx} cy={cy} r={chosen?4:3.5} fill={chosen?'var(--strong)':'white'} stroke="var(--accent)" strokeWidth="2"/></>}
          {(!(i%stride)||i===list.length-1&&stride===1)&&<text x={cx} y={h-6} textAnchor="middle">#{o.seq}</text>}
        </g>
      })}
    </svg>:<Empty icon={TrendingUp} title="从第一轮实测开始" detail="记录当前测量后，将按采样顺序绘制偏差。失测位置会断开曲线。"/>}
  </div>
}
function StatSummary({study}:{study:Study}){
  const values=stats(study.observations,study.reference)
  const metrics=[['均值',formatNumber(values.mean,4)],['平均偏差',signed(values.bias)],['样本标准差',formatNumber(values.deviation,4)],['极差',formatNumber(values.range,4)],['最大绝对误差',formatNumber(values.maxError,4)]]
  return <div className="stat-line">
    {metrics.map(([label,num])=><div key={label}><span data-tip={label==='样本标准差'?'采用 n − 1，至少需要两次有效测量':label}>{label}</span><strong>{num}</strong></div>)}
  </div>
}
const pageSize=100
export function StudyDesk(){
  const s=useStudio(),flow=flowOf(s),run=currentRun(s)
  const available=fields(flow),example=isSampleProject(s.project.id)&&['端面检测','孔径测量'].includes(flow.name)
  const saved=s.studies[flow.id]
  const study=saved&&(saved.observations.length||available.some(x=>x.id===saved.field))?saved:newStudy(flow,example)
  const choices=fields(study.observations.length?study.flow:flow)
  const observations=study.observations
  const locked=observations.length>0
  const [source,showSource]=useState(false)
  const sample=s.sampleNames[flow.id]??sampleName(observations.length+1)
  const write=(next:string)=>set(state=>({sampleNames:{...state.sampleNames,[flow.id]:next}}))
  const [id,select]=useState('')
  const [page,paginate]=useState(0)
  const [reset,confirm]=useState(false)
  const selected=observations.find(x=>x.id===id)||observations.at(-1)
  const mismatch=locked&&study.signature!==signature(flow)
  const repeated=observations.some(o=>o.id===run?.id)
  const [node,port]=study.field.split(':')
  const result=run?.results.find(n=>n.id===node)
  const value=result?.outputs[port]
  const raw=!mismatch&&run?.state==='成功'&&result?.state==='成功'&&result.frame&&!result.frame.annotated&&typeof value==='number'&&Number.isFinite(value)?value:null
  const valid=observations.filter(r=>r.value!==null).length
  const reason=s.phase!=='idle'?'等待流程结束':mismatch?'配置已更改，需新建验证':repeated?'已记录，请运行下一轮':!run?'请按 F5 运行当前流程':!sample.trim()?'请输入样本编号':!study.standard.trim()?'请输入标准件名称':raw===null?'当前测量缺失，可记录失测':''
  const update=(v:Partial<Study>)=>set(state=>({studies:{...state.studies,[flow.id]:{...study,...v}}}))
  function capture(){
    if(!study.field||!study.standard.trim()||!Number.isFinite(study.reference))return notify('请填写标准件信息并选择长度输出','error')
    try{
      const base=locked?study:{...study,flow,signature:signature(flow)}
      const row=observation(base,flow,run,sample)
      update({...base,observations:[...observations,row]})
      if(/^S-\d+$/.test(sample))write(sampleName(observations.length+2))
      select(row.id);paginate(0);showSource(false)
      notify(row.value===null?'已记录本轮失测':'本轮测量已记录','ok')
    }catch(e){showError(e)}
  }
  const pick=(o:Observation)=>{
    select(o.id)
    const i=observations.length-1-observations.indexOf(o)
    paginate(Math.floor(i/pageSize))
    requestAnimationFrame(()=>document.getElementById('sample-'+o.id)?.scrollIntoView({block:'nearest'}))
  }
  function clear(){update(newStudy(flow,example));write(sampleName(1));select('');paginate(0);confirm(false)}
  function exportReport(format:'CSV'|'JSON'){
    try{
      const name=study.standard+'-'+short(study.signature)+'.'+format.toLowerCase()
      if(format==='CSV')download(name,csv(study),'text/csv;charset=utf-8')
      else download(name,JSON.stringify(report(study),null,2))
      notify('已生成 '+format+' 演示报告','ok')
    }catch(e){showError(e)}
  }
  if(!choices.length)return <SelectStudySource flow={flow}/>
  return <div className="workspace study">
    <main className="main-col white">
      <div className="pane-head">
        <TrendingUp size={17}/><h2>测量验证</h2><i className="divider"/><span className="muted small ellipsis" data-tip={flow.name}>{flow.name}</span><span className="push"/>
        {locked&&!mismatch&&<Segments small label="验证视图" value={source?'测量来源':'偏差统计'} options={['测量来源','偏差统计']} onChange={v=>showSource(v==='测量来源')}/>}
        {locked&&<i className="divider"/>}
        <Btn tip="清空此流程的会话记录并重新选择标准件" icon={BookPlus} disabled={!locked} onClick={()=>confirm(true)}>新建验证</Btn>
        <Menu icon={Download} tip="导出验证报告" align="right" label="导出报告" disabled={!locked}>
          <Btn tip="导出统计及逐轮数据 CSV" icon={FileSpreadsheet} onClick={()=>exportReport('CSV')}>CSV 统计表</Btn>
          <Btn tip="导出含流程快照的 JSON 报告" icon={FileJson} onClick={()=>exportReport('JSON')}>JSON 完整报告</Btn>
        </Menu>
      </div>
      {!locked||source&&!mismatch?<StudySource study={study} flow={flow} run={run}/>:<>
      <div className="study-chart grow-col scroll">
        <StatSummary study={study}/>
        <div className="plot-header flex wrap"><strong>相对参考值偏差</strong><small className="muted">({study.unit})</small><span className="push"/><span className="legend-dash"/>参考线 <span className="mono">{study.reference} {study.unit}</span><span className="divider"/>最近 {Math.min(observations.length,30)} 轮</div>
        <Trend study={study} selected={selected} onSelect={pick}/>
        <div className="plot-footer inline wrap"><span>最小值 <b>{formatNumber(stats(observations,study.reference).min,4)}</b></span>
          <span>最大值 <b>{formatNumber(stats(observations,study.reference).max,4)}</b></span><span className="push"/>{selected&&<span>#{selected.seq} · {selected.value===null?'失测':signed(selected.value-study.reference)+' '+study.unit}</span>}
        </div>
      </div>
      <Pane name="逐轮记录" side="bottom" id="study-records" initial={Math.max(240,Math.round(innerHeight*.38))} min={155} max={600}
        header={<><h2>逐轮记录</h2><span className="count">{observations.length}</span><small className="muted">有效 {valid}　失测 {observations.length-valid}</small></>}
        actions={observations.length>pageSize&&<div className="inline"><Btn tip="较新记录" icon={ChevronLeft} disabled={!page} onClick={()=>paginate(page-1)}/>{page+1} / {Math.ceil(observations.length/pageSize)}<Btn tip="较早记录" icon={ChevronRight} disabled={(page+1)*pageSize>=observations.length} onClick={()=>paginate(page+1)}/></div>}>
        <div className="table-wrap"><table className="study-table"><thead><tr>
          <th>轮次</th><th>采样时间</th><th>样本 / 位置</th><th className="number">测量值 ({study.unit})</th><th className="number">偏差</th><th>状态</th><th>图像来源 / 说明</th>
        </tr></thead><tbody>{observations.slice().reverse().slice(page*pageSize,(page+1)*pageSize).map(o=>
          <tr tabIndex={0} data-row="observation" id={'sample-'+o.id} key={o.id} className={o===selected?'selected':''} onKeyDown={rowKey(()=>pick(o))} onClick={()=>pick(o)}>
            <td className="mono">#{o.seq}</td><td className="mono" data-tip={o.time}>{displayTime(o.time)}.{o.time.slice(20,23)}</td><td><span className="ellipsis" data-tip={o.name}>{o.name}</span></td><td className="mono number">{formatNumber(o.value,5)}</td>
            <td className="mono number">{o.value===null?'—':signed(o.value-study.reference,5)}</td><td><Badge value={o.value===null?'失测':'有效'} compact/></td><td><span className="ellipsis" data-tip={o.reason||o.frame?.name}>{o.reason||o.frame?.name||'—'}</span></td>
          </tr>)}
        </tbody></table></div>
      </Pane></>}
    </main>
    <Pane name="标准件与采样" id="study-inspector" side="right" min={297} initial={344} max={485} collapseAt={780}>
      <Section title="验证条件" aside={locked?<LockKeyhole size={15}/>:undefined}>
        <Field stack label="测量字段"><select aria-label="测量字段" value={study.field} disabled={locked} onChange={e=>{const choice=available.find(p=>p.id===e.target.value)!;update({field:choice.id,unit:choice.unit,reference:0})}}>
          {choices.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select></Field>
        <Field stack label="标准件名称"><TextEntry aria-label="标准件名称" value={study.standard} disabled={locked} onValue={standard=>update({standard})}/></Field>
        <Field label="参考值"><Numeric aria-label="参考值" value={study.reference} disabled={locked} unit={study.unit} onValue={reference=>update({reference})}/></Field>
        {locked?<div className="annotation">首次记录已锁定条件 · {short(study.signature)}</div>:example&&<div className="annotation">已预填示例参考值，可在首次记录前调整。</div>}
      </Section>
      {mismatch&&<div className="callout caution"><AlertTriangle size={16}/>流程或标定配置已改变。请先导出旧记录，再新建验证。</div>}
      <Section title={s.active&&run?'上轮测量':'当前测量'} aside={run&&<small className="mono muted">#{run.seq}</small>}>
        <div className="measurement"><strong>{formatNumber(raw,5)}</strong><span>{study.unit}</span><span className="push"/><span className="mono">{raw===null?'—':signed(raw-study.reference)}</span></div>
        <Field stack label="采样位置 / 样本编号"><input aria-label="采样位置或样本编号" value={sample} onChange={e=>write(e.target.value)}/></Field>
        <Btn className="primary" icon={ClipboardPlus} tip={reason||'将本轮测量加入验证记录'} disabled={s.phase!=='idle'||mismatch||!run||repeated||!sample.trim()||!study.standard.trim()} onClick={capture}>记录当前测量</Btn>
        {reason&&<p className="annotation">{reason}</p>}
      </Section>
      {selected&&<Section title="所选样本">
        <dl className="definition-list">
          <dt>编号</dt><dd>{selected.name}</dd><dt>运行 ID</dt><dd className="mono" data-tip={selected.id}>{short(selected.id)}</dd>
          <dt>采样时刻</dt><dd className="mono" data-tip={selected.time}>{new Date(selected.time).toLocaleString('zh-CN',{hour12:false})}</dd>
          {selected.frame?<><dt>图像来源</dt><dd>{selected.frame.name}</dd><dt>坐标空间</dt><dd>{selected.frame.corrected?'基准空间':'原图空间'} · {selected.frame.width} × {selected.frame.height}</dd></>:null}
          {selected.reason&&<><dt>失测原因</dt><dd className="bad-text">{selected.reason}</dd></>}
        </dl>
      </Section>}
      <div className="study-note annotation"><Info size={15}/><span>记录只保留在当前会话，关闭项目前请导出。{limitation}</span></div>
    </Pane>
    {reset&&<Modal title="新建验证记录" onClose={()=>confirm(false)}>
      <div className="modal-body">将清空此流程的 {observations.length} 条会话记录。需要保留时请先导出报告。</div>
      <div className="modal-actions"><Btn tip="取消新建" className="outline" onClick={()=>confirm(false)}>取消</Btn><Btn tip="清空记录并开始新验证" className="danger" onClick={clear}>清空并新建</Btn></div>
    </Modal>}
  </div>
}

import {ChevronRight,Crosshair,Equal,MoveUpRight,Ruler,ScanLine,X} from 'lucide-react'
import {fields} from '../core/study'
import {ancestors} from '../core/graph'
import {previewFrame} from '../core/runtime'
import {type Flow,type Run,type Step,type Study,formatNumber,getStep,ports,fieldLabel,upstream} from '../core/model'
import {useStudio,switchFlow,goToNode} from '../core/store'
import {Empty} from '../ui/kit'
import {Viewer} from '../ui/Viewer'
import {NodeIcon} from '../ui/nodes'

export function SelectStudySource({flow}:{flow:Flow}){
  const {project,phase,studies}=useStudio()
  const options=project.flows.filter(f=>f.id!==flow.id&&(fields(f).length||studies[f.id]?.observations.length))
  return <div className="workspace white study-select">
    <div className="grow-col">
      <div className="pane-head"><Ruler size={17}/><h2>测量验证</h2><i className="divider"/><span className="ellipsis" data-tip={flow.name}>{flow.name}</span></div>
      <div className="grow scroll">
        <div className="study-path">
          <div className="inline"><Crosshair size={23}/><h1>当前流程没有长度输出</h1></div>
          <p>验证需要带 px 或 mm 单位的数值字段。位置坐标、角度、面积和置信度不作为长度采样。</p>
          {options.length>0?<><h2>切换到可验证的流程</h2>
            {options.map(f=>{
              const saved=studies[f.id]
              const captions=fields(f).map(p=>p.name)
              const count=saved?.observations.length
              return <button type="button" disabled={phase!=='idle'} key={f.id} className="field-route" data-tip={'在 '+f.name+' 中'+(count?'继续验证':'选择测量字段')} onClick={()=>switchFlow(f.id)}>
                <Ruler size={18}/><div className="grow"><strong>{f.name}</strong><p>{captions.join('　')||'存在历史采样'}</p></div>
                <span>{count?count+' 条记录':captions.length+' 个长度字段'}</span><ChevronRight size={18}/>
              </button>
            })}
          </>:<><h2>准备测量来源</h2>
            <p>在流程编排中将图像连接到圆查找或几何测量。毫米验证还需连接同一帧的比例标定与长度换算。</p>
            <div className="chain-sketch inline wrap">{['image-read','circle-find','pixel-scale','length-to-mm'].map((kind,i)=>
              <span key={kind} className="inline"><NodeIcon kind={kind}/>{['图像输入','像素直径','同帧比例标定','长度换算'][i]}</span>)}</div>
          </>}
        </div>
      </div>
    </div>
  </div>
}
function Reading({node,value,unit,label}:{node:Step;value?:unknown;unit:string;label:string}){
  return <button className="reading" type="button" data-tip={'在图像调试中检查 '+node.name+' · '+label} onClick={()=>goToNode(node.id,'image')}>
    <span className="inline"><NodeIcon kind={node.kind} size={15}/><span className="ellipsis">{node.name} · {label}</span><MoveUpRight size={12}/></span>
    <span className="reading-value">{typeof value==='number'?formatNumber(value,5):'—'} <small>{unit}</small></span>
  </button>
}
export function StudySource({flow,run,study}:{flow:Flow;run?:Run;study:Study}){
  const [id,port]=study.field.split(':')
  const n=getStep(flow,id)
  const s=useStudio()
  if(!n)return <Empty title="原测量来源不可用" detail="请保留或导出已记录的样本。"/>
  const px=flow.edges.find(e=>e.target===id&&e.to==='pixels')
  const src=px&&getStep(flow,px.source)
  const scale=upstream(flow,id,'calibration')
  const result=run?.results.find(r=>r.id===id)
  const basis=run?.results.find(r=>r.id===src?.id)
  const calibration=run?.results.find(r=>r.id===scale?.id)
  const ancestorsOf=ancestors(flow,id)
  const input=flow.nodes.find(step=>ancestorsOf.has(step.id)&&['image-read','camera-capture'].includes(step.kind))
  const frame=run?result?.frame:previewFrame(flow,input,undefined)
  const direct=src||n
  const field=ports(direct).find(p=>p.id===(px?.from||port))
  const selected=ports(n).find(p=>p.id===port)
  const available=run?.state==='成功'&&result?.state==='成功'&&frame&&!frame.annotated
  const value=available?result.outputs[port]:undefined
  const marks=available?(basis?.marks||result.marks):[]
  const label=run?(s.active?'上一轮':'第')+' '+run.seq+(s.active?'':' 轮'):frame?'输入预览 · 待运行':'等待测量'
  return <div className="grow-col study-source">
    <Viewer frame={frame} marks={marks} allowEdit={false} rulers detachable="测量来源" empty={run?.errors[0]||'按 F5 获取测量帧'}
      header={<div className="inline"><ScanLine size={16}/><strong>测量来源</strong><i className="divider"/><span className="muted ellipsis">{label}</span></div>}/>
    <div className="reading-strip">
      {src&&scale&&px?<><Reading node={src} value={available?basis?.outputs[px.from]:undefined} unit="px" label={field?fieldLabel(field):px.from}/>
        <X size={15}/><Reading node={scale} value={available?calibration?.outputs.mmPerPixel:undefined} unit="mm/px" label="换算比例"/><Equal size={16}/></>:null}
      <Reading node={n} value={value} unit={study.unit} label={selected?fieldLabel(selected):port}/>
      {!src&&<div className="trace-source"><span className="muted">图像来源</span><strong className="ellipsis" data-tip={frame?.name||input?.name}>{frame?.name||input?.name||'—'}</strong></div>}
      <div className="trace-source"><span className="muted">标准件参考值</span><strong className="mono">{study.reference} {study.unit}</strong></div>
    </div>
  </div>
}

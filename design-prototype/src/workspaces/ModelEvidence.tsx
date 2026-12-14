import {Boxes,ChevronRight,Clock3,Image as Picture,ScanLine} from 'lucide-react'
import {type Flow,type Step,type Result,ports,fieldLabel,valueText,fullValue,regionsOf,upstream} from '../core/model'
import {ancestors,signature} from '../core/graph'
import {previewFrame} from '../core/runtime'
import {useStudio} from '../core/store'
import {Badge} from '../ui/kit'
import {Pane} from '../ui/panels'
import {Viewer} from '../ui/Viewer'
import {NodeIcon} from '../ui/nodes'

function OutputList({node,result}:{node:Step;result?:Result}){
  const fields=ports(node)
  return <div className="model-outputs grow-col">
    <div className="pane-head"><Boxes size={16}/><h2>{result?.state==='成功'?'本轮输出':'输出字段'}</h2><span className="count">{fields.length}</span></div>
    <div className="scroll grow">
      {fields.map(p=>{
        const value=result?.outputs[p.id]
        const label=fieldLabel(p)
        const brief=value==null?p.dataType:p.id==='modelInfo'?'演示配置':valueText(value)
        return <details key={p.id} className="model-field">
          <summary data-tip={label+' · '+p.id+' · 展开详情'}>
            <ChevronRight size={14}/><span className="ellipsis">{label}</span><span className="push"/>
            <span className="ellipsis mono">{brief}</span>
          </summary>
          <div className="field-info"><code>{p.id}</code><code>{p.dataType}{p.unit?' · '+p.unit:''}</code></div>
          {value!=null&&<pre>{fullValue(value)}</pre>}
        </details>
      })}
    </div>
  </div>
}
export function ModelEvidence({flow,node}:{flow:Flow;node:Step}){
  const s=useStudio()
  const saved=s.runs[flow.id]
  const run=saved?.signature===signature(flow)?saved:undefined
  const result=run?.results.find(r=>r.id===node.id)
  const source=upstream(flow,node.id)
  const connections=ancestors(flow,node.id)
  const input=flow.nodes.find(n=>connections.has(n.id)&&['image-read','camera-capture'].includes(n.kind))
  const previous=run?.results.find(r=>r.id===source?.id)
  const preview=run?undefined:previewFrame(flow,input,undefined)
  const frame=result?.frame||previous?.frame||preview
  const regions=regionsOf(flow,node).filter(r=>r.enabled)
  const direct=source&&source===input
  const title=run?'第 '+run.seq+' 轮 · '+flow.name:'输入预览 · '+flow.name
  const editing=s.flowId===flow.id
  return <Pane className="model-insights" name="绑定检查" side="bottom" id="model-evidence" initial={Math.max(240,innerHeight-418)} min={206} max={1300}
    header={<><ScanLine size={17}/><h2>绑定检查</h2><i className="divider"/><NodeIcon kind={node.kind} size={16}/><strong className="ellipsis" data-tip={node.name}>{node.name}</strong>
    {result&&<><Badge compact value={result.state}/><span className="inline mono muted small"><Clock3 size={13}/>{result.ms.toFixed(2)} ms</span></>}</>}
    actions={<small className="muted ellipsis" data-tip={title}>{title}</small>}>
    <div className="model-inspect-grid">
      <Viewer frame={frame} allowEdit={false} marks={result?.marks} regions={run||direct?regions:[]} detachable={'绑定检查 · '+node.name}
        header={<div className="inline"><Picture size={15}/><strong className="ellipsis" data-tip={source?.name}>{preview?'源图预览':source?.name||'图像输入'}</strong></div>}
        empty={result?.error||(!source?'未连接图像输入':'没有可用的本轮输入')}/>
      <OutputList node={node} result={result}/>
    </div>
    <div className={'model-caption inline wrap '+(result?.error?'bad-text':'')}>
      <span>{result?.error||result?.summary||(saved?'配置已更改，结果已失效':editing?'未运行 · 按 F5 查看当前流程的演示输出':'选择「在节点中配置」切换到该流程，运行后可核对输出')}</span>
      <span className="push"/><span>{!regions.length?'全图':regions.length+' 个启用区域'}</span>
      <i className="divider"/><span>{frame?.corrected?'基准空间':frame?'原图空间':'无帧'}</span>
    </div>
  </Pane>
}

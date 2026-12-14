import {useRef,useState} from 'react'
import {Archive as ArchiveIcon,ArrowDown,ArrowRight,Box,Boxes,Check,ChevronDown,ChevronLeft,ChevronRight,CircleAlert,Clock3,Database,Download,FileCheck2,FileJson2,Filter,Folder,FolderOpen,History,Info,KeyRound,Link2,LockKeyhole,RefreshCcw,Settings2,ShieldCheck,ShieldQuestion,Table2,Workflow} from 'lucide-react'
import {type RecordEntry,type Resource,displayTime,getStep,short,fullValue,fieldLabel,ports,pad} from '../core/model'
import {useStudio,notify,set,read,changeProject,showError,reloadHistory} from '../core/store'
import {download} from '../core/documents'
import {ruleReadings} from '../core/decision'
import {ArchiveMap} from './ArchiveMap'
import {Pane} from '../ui/panels'
import {Badge,Btn,CheckBox,CopyValue,Empty,Field,Menu,Modal,SearchBox,Section,Toggle} from '../ui/kit'
import {NodeIcon} from '../ui/nodes'
import {rowKey} from './Results'
import {scenarioNames} from '../core/fixtures'

const formatDate=(at:string)=>{
  const t=new Date(at)
  return [t.getFullYear(),pad(t.getMonth()+1),pad(t.getDate())].join('-')
}
const pagesize=50
const tabs=[['历史结果',Table2],['流程快照',Workflow],['资源身份',KeyRound]] as const
type Tab=typeof tabs[number][0]
const label=(entry:RecordEntry)=>entry.error?'读取错误':entry.run.verdict
function Preferences({close}:{close:()=>void}){
  const s=useStudio(),prefs=s.project.archive
  const [enabled,toggle]=useState(prefs.enabled)
  const [name,write]=useState(prefs.directory)
  const names=Array.from(new Set(s.archive.map(i=>i.directory)))
  const valid=!!name.trim()&&name.trim().length<=120
  const accept=()=>{
    if(!valid||s.phase!=='idle')return
    changeProject(p=>{p.archive={enabled,directory:name.trim()}})
    set({archiveError:'',...(!enabled&&s.scenario==='archiveError'?{scenario:'normal' as const,runs:{}}:{})})
    notify('归档配置已应用，保存项目后可恢复','ok')
    close()
  }
  return <Modal title="归档设置" onClose={close}>
    <form onSubmit={e=>{e.preventDefault();accept()}}>
      <div className="modal-body">
        <div className="inline"><ArchiveIcon size={17}/><h2>自动归档</h2><span className="push"/><Toggle value={enabled} onValue={toggle} label="自动归档"/></div>
        <Field stack label="归档目录">
          <input value={name} onChange={e=>write(e.target.value)} list="archive-directories" aria-label="归档目录" maxLength={120} placeholder="输入名称或选择已有目录"/>
        </Field>
        <datalist id="archive-directories">{names.map(v=><option key={v} value={v}/>)}</datalist>
        <div className="callout"><Info size={16}/>此目录是本浏览器内的逻辑分组。保留每轮完整结果和配置，不写入正式归档，不打包原图和模型。</div>
      </div>
      <div className="modal-actions"><Btn tip="取消设置" className="outline" onClick={close}>取消</Btn><Btn tip="应用当前项目的归档设置" type="submit" className="primary" disabled={!valid||s.phase!=='idle'}>应用设置</Btn></div>
    </form>
  </Modal>
}
function Results({entry:e}:{entry:RecordEntry}){
  const {flow,run}=e
  return <>
    <div className="archive-intro">
      <div className="flex"><strong className="ellipsis" data-tip={flow.name}>{flow.name}</strong><span className="push"/><Badge value={run.verdict}/></div>
      <div className="flex wrap"><span>{formatDate(run.at)} {displayTime(run.at)}</span><i className="divider"/><span>演示 · {scenarioNames[run.scenario]}</span></div>
      <dl className="definition-list">
        <dt>项目</dt><dd>{e.project}</dd>
        <dt>运行 ID</dt><dd className="inline"><code data-tip={run.id} className="ellipsis">{run.id}</code><CopyValue text={run.id}/></dd>
        <dt>流程执行</dt><dd className="inline wrap"><Badge value={run.state} compact/><span className="mono">{run.ms.toFixed(2)} ms</span><span className="muted">#{run.seq}</span></dd>
      </dl>
    </div>
    {run.errors.map((reason,i)=><div className="callout failure" key={i}><CircleAlert size={15}/>{reason}</div>)}
    <Section title={'历史任务 · '+run.tasks.length}>
      {run.tasks.length?run.tasks.map(task=><div key={task.id} className="history-task">
        <div className="inline"><strong className="ellipsis" data-tip={task.name}>{task.name}</strong><small className="muted">{task.required?'必检':'可选'}</small><span className="push"/><Badge value={task.verdict} compact/></div>
        {ruleReadings(flow,run,task).map(r=><div className="task-comparison" key={r.id} data-tip={r.detail}><span><small>实测</small> {r.current}</span><span><small>期望</small> {r.expected}</span></div>)}
        {task.verdict!=='OK'&&<div className="annotation">{[...new Set(task.reasons)].join(' · ')}</div>}
      </div>):<p className="annotation">该轮没有配置产品判定。</p>}
    </Section>
    <Section title={'节点输出 · '+run.results.length}>
      {run.results.map(r=><details className="archive-disclosure" key={r.id}>
        <summary data-tip={r.name+' · 展开完整输出'}><ChevronRight size={14}/><NodeIcon kind={r.kind} size={15}/><b className="ellipsis">{r.name}</b><span className="push"/><Badge value={r.state} compact/><span className="mono">{r.ms.toFixed(2)} ms</span></summary>
        <div className="annotation">{r.summary}</div>
        <pre>{fullValue(r.outputs)}</pre>
      </details>)}
    </Section>
    <Section title="本轮日志" open={false}>{run.logs.map((line,i)=><div className="annotation" key={i}>{line}</div>)}</Section>
  </>
}
function Snapshot({entry}:{entry:RecordEntry}){
  const f=entry.flow
  return <>
    <div className="archive-intro">
      <div className="flex"><h2 className="ellipsis" data-tip={f.name}>{f.name}</h2><span className="push"/><span className="mono">{short(entry.run.signature)}</span></div>
      <div className="flex wrap">{f.nodes.length} 个节点　{f.edges.length} 条连接　{f.tasks.length} 项任务</div>
      <p className="annotation">执行时的配置副本，只读查看。快照不含原图或模型，不能直接复现本轮检测。</p>
    </div>
    <ArchiveMap entry={entry}/>
    <Section title="命名区域与判定规则" open={false}><pre>{fullValue({regions:f.regions,tasks:f.tasks})}</pre></Section>
    <Section title="完整流程快照" open={false}><pre>{fullValue(f)}</pre></Section>
  </>
}
function Identity({resource:r}:{resource:Resource}){
  const [comparison,feedback]=useState('')
  const fileInput=useRef<HTMLInputElement>(null)
  const [busy,loading]=useState(false)
  async function compare(file:File){
    if(file.size>200*1024*1024)return feedback('文件超过 200 MB，未做比对')
    loading(true)
    try{
      const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
      const sha=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('').toUpperCase()
      feedback(file.name+' · '+(sha===r.loaded?'与加载身份相同':'与加载身份不同')+' · '+sha)
    }catch{feedback('无法计算此文件的摘要')}
    finally{loading(false)}
  }
  return <Section title={r.role}>
    <strong className="resource-name">{r.name}</strong>
    <div className="fingerprint"><span>执行加载时 · SHA-256</span><code>{r.loaded||'未取得'}</code></div>
    <div className="fingerprint"><span>归档观察时 · SHA-256</span><code>{r.observed||'未取得'}</code></div>
    <p className="annotation">{r.message}</p>
    {r.loaded&&<>
      <Btn tip="选择本机文件，仅在浏览器内计算字节摘要" icon={FileCheck2} className="outline" disabled={busy} onClick={()=>fileInput.current?.click()}>{busy?'计算摘要中':'比对本机文件'}</Btn>
      <input ref={fileInput} type="file" hidden aria-label="比对本机文件" onChange={e=>{const file=e.target.files?.[0];if(file)void compare(file);e.target.value=''}}/>
      {comparison&&<div className="annotation">{comparison}</div>}
    </>}
  </Section>
}
function Identities({entry}:{entry:RecordEntry}){
  return <>
    <div className="archive-intro"><div className="inline"><ShieldCheck size={17}/><h2>资源身份</h2></div>
      <p className="annotation">本机比对只检查所选文件的字节一致性。模拟归档未重新读取磁盘，加载值与观察值取自同一份图像字节。</p>
    </div>
    {entry.resources.length?entry.resources.map((r,i)=><Identity resource={r} key={i}/>):<Empty title="没有取得资源身份" detail="未完成加载的图像和未执行的节点没有可比对的指纹。"/>}
  </>
}
function Details({entry,tab,open}:{entry?:RecordEntry;tab:Tab;open:(value:Tab)=>void}){
  if(!entry)return <Empty icon={ArchiveIcon} title="请选择一条历史记录" detail="历史查看不会改变正在编辑的流程。"/>
  if(entry.error)return <Empty icon={CircleAlert} title="记录无法校验" detail={entry.error+'。此记录不作为历史检测结果。'}/>
  return <>
    <div className="tabline">{tabs.map(([name,Icon])=><Btn icon={Icon} tip={name} key={name} active={tab===name} onClick={()=>open(name)}>{name}</Btn>)}</div>
    <div className="history-content scroll" key={entry.run.id+tab}>
      {tab==='历史结果'?<Results entry={entry}/>:tab==='流程快照'?<Snapshot entry={entry}/>:<Identities entry={entry}/>}
    </div>
  </>
}
export function ArchiveDesk(){
  const s=useStudio(),prefs=s.project.archive
  const [dialog,show]=useState(false),[busy,refreshing]=useState(false)
  const [p,go]=useState(0),[q,search]=useState(''),[filter,apply]=useState('全部')
  const [id,select]=useState(''),[tab,open]=useState<Tab>('历史结果')
  const [scope,range]=useState('本页'),[execution,status]=useState('全部')
  const byPage=scope==='本页'
  const archive=s.archive.filter(e=>e.directory===prefs.directory&&e.projectId===s.project.id)
  const matches=(e:RecordEntry)=>(filter==='全部'||label(e)===filter)&&(execution==='全部'||!e.error&&execution===e.run.state)&&(e.error?'读取错误':[
    e.project,e.flow.name,e.run.id,e.run.state,e.run.verdict,'#'+e.run.seq,formatDate(e.run.at),displayTime(e.run.at),scenarioNames[e.run.scenario]
  ].join(' ')).toLowerCase().includes(q.trim().toLowerCase())
  const listing=byPage?archive:archive.filter(matches)
  const pages=Math.max(1,Math.ceil(listing.length/pagesize)),page=Math.min(p,pages-1)
  const current=listing.slice(page*pagesize,(page+1)*pagesize)
  const rows=byPage?current.filter(matches):current
  const changed=()=>{if(!byPage)go(0);select('')}
  const entry=rows.find(e=>e.run.id===id)||rows[0]
  async function refresh(){
    refreshing(true)
    try{await reloadHistory();go(0);select('');notify('已刷新当前项目的本地归档','ok')}
    catch(e){showError(e)}finally{refreshing(false)}
  }
  return <div className="workspace archive">
    <main className="main-col white">
      <div className="pane-head">
        <ArchiveIcon size={17}/><h2>运行归档</h2><i className="divider"/>
        <div className="archive-location inline"><Folder size={15}/><span className="ellipsis" data-tip={'浏览器内目录 · '+prefs.directory}>{prefs.directory}</span></div>
        <span className="push"/>
        <Btn icon={Settings2} tip="设置归档目录和自动归档" disabled={s.phase!=='idle'} onClick={()=>show(true)}>{prefs.enabled?'自动归档已开启':'自动归档关闭'}</Btn>
        <Btn icon={RefreshCcw} tip="刷新归档" disabled={busy} onClick={()=>void refresh()}/>
      </div>
      <div className="archive-filters flex wrap">
        <select aria-label="归档检索范围" value={scope} onChange={e=>{range(e.target.value);go(0);select('')}}>
          <option>本页</option><option>当前目录</option>
        </select>
        <SearchBox value={q} onChange={value=>{changed();search(value)}} placeholder="筛选项目、流程、日期或运行 ID"/>
        <select value={execution} aria-label="筛选流程执行状态" onChange={e=>{changed();status(e.target.value)}}>
          <option value="全部">执行状态</option><option value="成功">执行成功</option><option value="失败">执行失败</option>
        </select>
        <Menu tip="按历史产品判定筛选" icon={Filter} align="right" label={filter==='全部'?'产品判定':filter}>
          {['全部','OK','NG','ERROR','未配置','读取错误'].map(v=><Btn key={v} icon={filter===v?Check:Filter} tip={'历史结论 '+v} active={filter===v} onClick={()=>{changed();apply(v)}}>{v}</Btn>)}
        </Menu>
      </div>
      {s.archiveError&&<div className="callout failure"><CircleAlert size={17}/>{s.archiveError}，上轮结果仍可在运行监控查看。</div>}
      {busy?<Empty title="读取本地归档中…"/>:rows.length?<div className="table-wrap" key={page}>
        <table className="archive-table"><thead><tr><th>完成时间</th><th>轮次</th><th>项目</th><th>流程</th><th>执行</th><th>产品判定</th><th className="number">耗时 (ms)</th><th>运行 ID</th></tr></thead>
          <tbody>{rows.map(e=>{
            const pick=()=>select(e.run.id)
            return <tr key={e.run.id} data-row="archive" tabIndex={0} aria-selected={entry===e} className={entry===e?'selected':''} onClick={pick} onKeyDown={rowKey(pick)}>
              <td className="mono"><span data-tip={e.run.at}>{e.error?'—':<><span className="muted">{formatDate(e.run.at).slice(5)}</span> {displayTime(e.run.at)}</>}</span></td>
              <td className="mono muted">{e.error?'—':'#'+e.run.seq}</td>
              <td><span className="ellipsis" data-tip={e.error||e.project}>{e.error?'不可读取':e.project}</span></td>
              <td><span className="ellipsis" data-tip={!e.error?e.flow.name:''}>{e.error?'—':e.flow.name}</span></td>
              <td>{e.error?'—':<Badge value={e.run.state} compact/>}</td>
              <td><Badge value={label(e)} compact/></td>
              <td className="mono number">{e.error?'—':e.run.ms.toFixed(2)}</td>
              <td className="mono"><span data-tip={!e.error?e.run.id:''}>{e.error?'—':short(e.run.id)}</span></td>
            </tr>
          })}</tbody>
        </table>
      </div>:<Empty icon={History} title={archive.length?scope+'没有匹配记录':'当前目录没有历史记录'} detail={archive.length?'调整筛选条件或切换页码。':'开启自动归档，完整运行一轮以保存记录。'}/>}
      <div className="archive-pages inline wrap">
        <span>{byPage?'本页 '+rows.length+' / '+current.length:'匹配 '+listing.length} 条</span><span className="divider"/><span>{archive.length} 条记录</span>
        <span className="push"/>
        <Btn tip="上一页归档" icon={ChevronLeft} disabled={busy||page===0} onClick={()=>go(page-1)}/>
        <span className="mono">{page+1} / {pages}</span>
        <Btn tip="下一页归档" icon={ChevronRight} disabled={busy||page>=pages-1} onClick={()=>go(page+1)}/>
      </div>
    </main>
    <Pane name="只读归档" side="right" id="archive-details" initial={Math.min(548,Math.max(394,innerWidth*.337))} min={350} max={734} collapseAt={840}
      header={<><LockKeyhole size={15}/><h2>只读归档</h2></>}
      actions={entry&&!entry.error&&<Btn icon={Download} tip="下载此轮原型归档 JSON" onClick={()=>download('HV-'+short(entry.run.id)+'.design-run.json',JSON.stringify({format:'halconvision-design-archive/1',entry},null,2))}/>}>
      <Details entry={entry} tab={tab} open={open}/>
    </Pane>
    {dialog&&<Preferences close={()=>{show(false);go(0);select('')}}/>}
  </div>
}

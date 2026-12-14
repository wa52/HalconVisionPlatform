import {useEffect, type ReactNode} from 'react'
import { Archive,Boxes,Camera,CameraOff,Check,ChevronRight,CircleHelp,CirclePlus,Copy,Download,FileInput,FilePlus2,FolderArchive,FolderOpen,FolderSync,GitFork,Image,Layers,LayoutTemplate,ListChecks,LoaderCircle,MonitorPlay,Network,Pencil,Play,Repeat2,Ruler,Save,Settings2,Square,Trash2,Unplug,Upload,Workflow,FlaskConical,Clock3,X,TriangleAlert,FileJson,PanelTopClose } from 'lucide-react'
import mark from '../assets/mark.png'
import {Btn,Menu,Badge} from './kit'
import {useStudio,flowOf,currentRun,read,dialog,navigate,set,switchFlow,persist,showError,history,copyNodes,pasteNodes,deleteSelection,notify} from '../core/store'
import {start,stop,setScenario} from '../core/runtime'
import {scenarioNames} from '../core/fixtures'
import {type Workspace,type Scenario} from '../core/model'
import {download,serialize,zipped} from '../core/documents'
import {resetLayout} from './panels'

const nav=[
  ['graph','流程编排',Workflow],['image','图像调试',Image],['tasks','检测任务',ListChecks],['monitor','运行监控',MonitorPlay],
  ['study','测量验证',Ruler],['archive','运行归档',Archive],['settings','工作配置',Settings2]
] as const
function Navigation(){
  const {page,open}=useStudio()
  return <nav className="rail" aria-label="工作空间">
    {nav.map(([id,name,Icon],i)=><div className={i===3||i===6?'nav-gap':''} key={id}>
      <Btn icon={Icon} size={21} tip={name} active={id===page} aria-current={id===page?'page':undefined} onClick={()=>navigate(id)} disabled={!open&&id!=='graph'}><span>{name}</span></Btn>
    </div>)}
    <span className="push"/><Btn tip="关于与快捷键" icon={CircleHelp} size={19} onClick={()=>dialog('about')}/>
  </nav>
}
function ProjectMenu(){
  const {project:p,open,dirty,phase}=useStudio()
  const busy=phase!=='idle'
  return <div className="project-area">
    <Menu tip={'项目文件 · '+(open?p.name:'未打开项目')} label={<>{open?p.name:'项目文件'}{dirty&&<i className="dirty" aria-label="有未保存的更改"/>}</>} className="file-menu" icon={FolderOpen}>
      <span className="menu-label">项目文件</span>
      <Btn icon={FilePlus2} tip="创建空白项目" disabled={busy} onClick={()=>dialog('newProject')}>新建项目</Btn>
      <Btn icon={FolderOpen} tip="打开本机已保存的原型项目" disabled={busy} onClick={()=>dialog('open')}>打开项目</Btn>
      <Btn icon={FileInput} tip="读取原型文件或正式配置副本" disabled={busy} onClick={()=>dialog('openFile')}>从文件导入</Btn>
      <Btn icon={Pencil} tip="更改项目名称" disabled={!open||busy} onClick={()=>dialog('renameProject')}>重命名项目</Btn>
      <hr/>
      <Btn icon={FileJson} tip="下载独立的原型 JSON 文件" disabled={!open} onClick={()=>download(p.name+'.design.json',serialize({...p,defaultId:read().flowId}))}>导出项目文件</Btn>
      <Btn icon={FolderArchive} tip="下载原型配置包，不包含图像与模型" disabled={!open} onClick={()=>download(p.name+'.design.zip',zipped({...p,defaultId:read().flowId}),'application/zip')}>导出项目包</Btn>
      <Btn icon={FolderSync} tip="从 ZIP 包读取项目配置" disabled={busy} onClick={()=>dialog('importZip')}>导入项目包</Btn>
      <hr/>
      <Btn icon={Boxes} tip="打开内置法兰样例" disabled={busy} onClick={()=>dialog('reset')}>载入演示项目</Btn>
      <Btn icon={PanelTopClose} tip="关闭项目并回到空白工作台" disabled={!open||busy} onClick={()=>dialog('close')}>关闭项目</Btn>
    </Menu>
    <Btn icon={Save} tip="保存项目至此浏览器（Ctrl+S）" disabled={!open} onClick={()=>void persist().catch(showError)}/>
  </div>
}
function FlowMenu(){
  const {project:p,open,phase}=useStudio(),f=useStudio(flowOf)
  return <div className="flow-area">
    <ChevronRight size={14} className="dim"/>
    <Menu icon={GitFork} tip={'流程管理 · '+f.name} label={open?f.name:'无流程'} disabled={!open||phase!=='idle'} className="flow-menu">
      <span className="menu-label">项目流程 · {p.flows.length}</span>
      {p.flows.map(r=><Btn key={r.id} tip={r.name} active={r.id===f.id} icon={r.id===f.id?Check:Network} onClick={()=>switchFlow(r.id)}><span className="ellipsis">{r.name}</span></Btn>)}
      <hr/>
      <Btn tip="新建空白流程" icon={CirclePlus} onClick={()=>dialog('newFlow')}>新建流程</Btn>
      <Btn tip="复制完整流程并重建引用" icon={Copy} onClick={()=>dialog('copyFlow')}>复制流程</Btn>
      <Btn tip="重命名当前流程" icon={Pencil} onClick={()=>dialog('renameFlow')}>重命名流程</Btn>
      <Btn tip="导入流程副本" icon={Upload} onClick={()=>dialog('importFlow')}>导入流程</Btn>
      <Btn tip="下载当前流程配置" icon={Download} onClick={()=>download(f.name+'.flow.design.json',serialize(f))}>导出流程</Btn>
      <hr/><Btn tip="移除当前流程，项目至少保留一个流程" icon={Trash2} disabled={p.flows.length<2} onClick={()=>dialog('removeFlow')}>移除流程</Btn>
    </Menu>
  </div>
}
function Runner(){
  const {scenario,phase,open,project}=useStudio(),f=useStudio(flowOf)
  const running=phase!=='idle',locked=!open||running
  return <div className="runner">
    <Menu tip="选择演示情景，所有推理和设备均为模拟" align="right" className="demo-menu" label={<><b>演示</b><span> · {scenarioNames[scenario]}</span></>} icon={FlaskConical} disabled={locked}>
      <span className="menu-label">模拟输入 · 不连接 HALCON</span>
      {Object.entries(scenarioNames).filter(([id])=>id!=='ambiguous'||f.nodes.some(n=>n.kind==='quick-match')).filter(([id])=>id!=='archiveError'||project.archive.enabled).map(([id,name])=>
        <Btn key={id} tip={'切换至'+name+'情景'} onClick={()=>setScenario(id as Scenario)} active={scenario===id} icon={scenario===id?Check:Layers}>{name}</Btn>)}
    </Menu>
    <i className="divider"/>
    <Btn icon={phase==='single'?LoaderCircle:Play} className="primary run-single" tip="单次运行（F5）" aria-label="单次运行" onClick={()=>start()} disabled={locked}>{phase==='single'?'运行中':'单次运行'}</Btn>
    <Btn icon={Repeat2} className="outline run-loop" active={phase==='loop'} tip="连续运行（F6）" aria-label="连续运行" onClick={()=>start(true)} disabled={locked}>{phase==='loop'?'连续运行中':'连续运行'}</Btn>
    <Btn icon={Square} className="outline stop" tip="停止运行（F7）" aria-label="停止运行" onClick={stop} disabled={!running||phase==='stopping'}/>
  </div>
}
function StatusBar(){
  const s=useStudio(),run=useStudio(currentRun)
  const busy=s.phase!=='idle'
  return <footer className="statusbar">
    {s.notice?<div className={'notice '+s.notice.tone} role="status">
      {s.notice.tone==='error'?<TriangleAlert size={15}/>:<Check size={15}/>}<span data-tip={s.notice.message}>{s.notice.message}</span>
      <Btn icon={X} tip="关闭通知" size={13} onClick={()=>set({notice:undefined})}/>
    </div>:<div className="status-main"><i className={'lamp '+(s.phase==='idle'?'idle':'')}/><span className="ellipsis" data-tip={s.activity}>{s.activity}</span></div>}
    {s.open&&<><i className="divider"/><span className="status-device">{s.camera.connected?<Camera size={14}/>:<CameraOff size={14}/>}{s.camera.connected?'演示相机已连接':'相机未连接'}</span>
    <span className="status-archive"><Archive size={13}/>{s.archiveError?'归档异常':s.project.archive.enabled?'自动归档':'归档关闭'}</span></>}
    <span className="push"/>
    {s.open&&run&&<>{busy&&<span>上轮</span>}<span className="mono round">#{String(run.seq).padStart(4,'0')}</span><span className="mono timing"><Clock3 size={13}/>{run.ms.toFixed(2)} ms</span><span className="status-exec">执行{run.state}</span><i className="divider"/></>}
    <span className="verdict">产品判定 <Badge value={busy?'运行中':run?.verdict||(!s.open?'未打开':s.runs[s.flowId]?'待重新运行':'未运行')} compact/></span>
  </footer>
}
export function useKeys(){
  useEffect(()=>{
    function handler(e:KeyboardEvent){
      const s=read(),editing=(e.target as Element)?.closest('input,textarea,select,[contenteditable=true]')
      const executionKey=['F5','F6','F7'].includes(e.key)
      const saveKey=(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'
      if(executionKey||saveKey)e.preventDefault()
      if(e.key==='F7'){stop();return}
      if(document.querySelector('dialog[open]'))return
      if(e.key==='Escape'&&s.draw){set({draw:undefined});notify('已取消绘制');return}
      if(!s.open||e.repeat)return
      const cmd=e.ctrlKey||e.metaKey
      if((executionKey||saveKey)&&editing instanceof HTMLElement)editing.blur()
      if(saveKey){void persist().catch(showError);return}
      if(executionKey){start(e.key==='F6');return}
      if(editing)return
      if(s.page==='graph'||s.page==='image'||s.page==='tasks'||s.page==='settings'){
        if(cmd&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();history(e.shiftKey||e.key.toLowerCase()==='y')}
        else if(s.page==='graph'){
          if(cmd&&e.key.toLowerCase()==='c'&&!window.getSelection()?.toString()){e.preventDefault();copyNodes()}
          if(cmd&&e.key.toLowerCase()==='v'){e.preventDefault();pasteNodes()}
          if(e.key==='Delete'){e.preventDefault();deleteSelection()}
        }
      }
    }
    const before=(e:BeforeUnloadEvent)=>{const s=read();if(s.dirty||s.phase!=='idle'||Object.values(s.studies).some(x=>x.observations.length)){e.preventDefault();e.returnValue=true}}
    window.addEventListener('keydown',handler);window.addEventListener('beforeunload',before)
    return ()=>{window.removeEventListener('keydown',handler);window.removeEventListener('beforeunload',before)}
  },[])
}
export function Shell({children}:{children:ReactNode}){
  useKeys()
  const {phase,progress,importNote}=useStudio()
  return <div className="app">
    <header className="topbar">
      <div className="identity" data-tip="HalconVisionPlatform · 工业视觉检测平台"><img src={mark} alt=""/><strong>HalconVisionPlatform</strong></div>
      <i className="divider"/><ProjectMenu/><FlowMenu/><span className="push"/><Runner/>
      <i className="divider small-divider"/><Btn className="layout-btn" icon={LayoutTemplate} tip="恢复默认面板布局" onClick={()=>{resetLayout();notify('已恢复默认布局')}}/>
      {phase!=='idle'&&<div className="progress-track"><i style={{width:progress*100+'%'}}/></div>}
    </header>
    <div className="body"><Navigation/><div className="workarea">
      {importNote&&<div className="import-note"><TriangleAlert size={15}/><span>{importNote}</span><Btn icon={X} tip="关闭导入提示" onClick={()=>set({importNote:''})}/></div>}
      {children}
    </div></div><StatusBar/>

  </div>
}

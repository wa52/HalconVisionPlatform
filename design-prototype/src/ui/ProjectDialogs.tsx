import {useState,useEffect} from 'react'
import {FileText,FolderOpen,AlertTriangle,Download,HardDrive,Check,Upload} from 'lucide-react'
import {Btn,Modal,Field,Empty} from './kit'
import { useStudio,flowOf,dialog,read,enterProject,addFlow,changeProject,resetDemo,addStep,switchFlow,notify, type DialogName, persist} from '../core/store'
import {listSaved,loadSaved} from '../core/storage'
import { emptyProject, uid } from '../core/model'
import {download,serialize,parseFlow,parseProject,unpack,errorMessage} from '../core/documents'
import mark from '../assets/mark.png'

const titles:Record<DialogName,string>={
  newProject:'新建项目',newFlow:'新建流程',open:'打开项目',openFile:'从文件导入',importZip:'导入项目包',importFlow:'导入流程',
  renameFlow:'重命名流程',renameProject:'重命名项目',copyFlow:'复制流程',removeFlow:'移除流程',close:'关闭项目',reset:'载入演示项目',about:'关于与快捷键',viewer:'独立图像查看器',report:'导出报告'
}
const help=[['Ctrl + S','保存至此浏览器'],['F5 / F6 / F7','单次运行、连续运行、停止'],['双击或拖放','从节点库加入画布'],['Ctrl + 单击','多选节点'],['Ctrl + C / V','复制、粘贴节点和内部连线'],['Ctrl + Z / Y','撤销、重做流程编辑'],['Delete','删除所选节点或连线'],['拖动端口','从输出连接到兼容输入'],['滚轮 / 拖动','缩放、平移当前画布或图像'],['Esc','取消绘制或关闭对话框']]
export function ProjectDialogs(){
  const kind=useStudio(s=>s.dialog)
  if(!kind||kind==='viewer'||kind==='report')return null
  if(kind==='about')return <Modal title={titles.about} onClose={()=>dialog()}>
    <div className="modal-body"><div className="about"><img src={mark} width="38" alt=""/><div><h3>HalconVisionPlatform</h3><span className="muted">工业视觉检测平台 · 交互原型 1.0</span></div></div>
    <p className="callout">合成工件与演示数据。未连接 HALCON、推理模型或物理相机。所有工程编辑只在原型副本中进行。</p>
    {help.map(([key,name])=><div className="shortcut" key={key}><span>{name}</span><kbd>{key}</kbd></div>)}
    <p className="annotation">节点画布采用 React Flow · 组件图标采用 Lucide</p>
    </div>
  </Modal>
  return <ProjectAction kind={kind} key={kind}/>
}
function ProjectAction({kind}:{kind:DialogName}){
  const s=useStudio(),f=flowOf(s)
  const [text,setText]=useState(kind==='renameFlow'?f.name:kind==='renameProject'?s.project.name:kind==='copyFlow'?f.name+' 副本':'')
  const [file,setFile]=useState<File>()
  const [error,setError]=useState(''),[pending,setPending]=useState(false)
  const [saved,setSaved]=useState<Awaited<ReturnType<typeof listSaved>>>()
  const [choice,setChoice]=useState('')
  const [saveFirst,setSaveFirst]=useState(s.dirty)
  useEffect(()=>{if(kind==='open')listSaved().then(items=>{setSaved(items);setChoice(items[0]?.id||'')}).catch(e=>setError(errorMessage(e)))},[kind])
  const naming=['newProject','newFlow','copyFlow','renameFlow','renameProject'].includes(kind)
  const leaving=['newProject','open','openFile','importZip','reset','close'].includes(kind)
  const needsFile=['openFile','importFlow','importZip'].includes(kind)
  const name=text.trim()
  const title=titles[kind]
  async function submit(){
    if(pending)return
    setError('');setPending(true)
    try{
      if(naming&&(!name||name.length>120))throw Error('请输入 1–120 个字符的名称')
      if(naming&&kind.includes('Flow')&&s.project.flows.some(x=>(kind!=='renameFlow'||x.id!==f.id)&&x.name===name))throw Error('流程名称已存在')
      if(needsFile&&(!file||file.size>16*1024*1024))throw Error('请选择不超过 16 MB 的配置文件')
      if(leaving&&saveFirst&&s.dirty)await persist()
      switch(kind){
        case 'newProject':{
          const p=emptyProject(name),pending=s.pendingKind
          await enterProject(p)
          if(pending)addStep(pending)
          await persist()
          break
        }
        case 'open':{
          const loaded=await loadSaved(choice)
          if(!loaded)throw Error('没有可打开的记录')
          await enterProject(loaded,{saved:true});break
        }
        case 'openFile':case 'importZip':{
          const p=kind==='openFile'?parseProject(await file!.text()):unpack(new Uint8Array(await file!.arrayBuffer()))
          p.id=uid()
          await enterProject(p,{note:'已导入独立副本。外部路径仅作配置参考，模型、相机、模板和基准需在原型中重新确认。'});break
        }
        case 'importFlow':{
          const copy=parseFlow(await file!.text())
          let name=copy.name
          for(let i=2;s.project.flows.some(x=>x.name===name);i++)name=copy.name+' '+i
          addFlow(name,copy);break
        }
        case 'renameProject':changeProject(p=>{p.name=name});break
        case 'newFlow':addFlow(name);break
        case 'copyFlow':addFlow(name,f);break
        case 'renameFlow':changeProject(p=>{p.flows.find(x=>x.id===f.id)!.name=name});break
        case 'removeFlow':{
          const target=s.project.flows.find(x=>x.id!==f.id)
          if(!target)throw Error('至少保留一个流程')
          switchFlow(target.id)
          changeProject(p=>{p.flows=p.flows.filter(x=>x.id!==f.id);if(p.defaultId===f.id)p.defaultId=target.id});break
        }
        case 'close':await enterProject(emptyProject('未打开项目'),{closed:true});break
        case 'reset':await resetDemo(); break
      }
      dialog();notify(title+'完成','ok')
    }catch(e){setError(errorMessage(e))}
    finally{setPending(false)}
  }
  const lost=(leaving&&Object.values(s.studies).some(x=>x.observations.length))||(kind==='removeFlow'&&s.studies[f.id]?.observations.length)
  return <Modal title={title} onClose={()=>{if(!pending)dialog()}}>
    <form onSubmit={e=>{e.preventDefault();void submit()}}>
      <div className="modal-body">
        {naming&&<Field label={kind.includes('Flow')?'流程名称':'项目名称'} stack><input maxLength={120} value={text} onChange={e=>setText(e.target.value)} autoFocus placeholder={kind.includes('Flow')?'例如 侧面检测':'例如 减速器端盖'}/></Field>}
        {kind==='newProject'&&<p className="helptext"><HardDrive size={15}/>保存在此浏览器中，自动创建主流程。{s.pendingKind?'创建后将继续添加节点。':''}</p>}
        {kind==='open'&&(!saved?<p>正在读取项目…</p>:saved.length?<div className="option-list">{saved.map(p=><Btn key={p.id} active={choice===p.id} tip={p.name} onClick={()=>setChoice(p.id)} icon={FolderOpen}><span className="ellipsis">{p.name}</span><small>{new Date(p.date).toLocaleString('zh-CN')}</small></Btn>)}</div>:<Empty title="尚无本地项目" detail="使用顶部保存按钮建立一份可重开的快照。"/>)}
        {needsFile&&<><label className="file-drop"><Upload size={23}/><strong>{file?.name||'选择配置文件'}</strong><input type="file" aria-label={title} accept={kind==='importZip'?'.zip':'.json,.hvproj'} onChange={e=>setFile(e.target.files?.[0])}/></label>
          <p className="annotation">{kind==='importZip'?'仅提取 ZIP 内的单份配置，不导入原图和模型。':kind==='importFlow'?'支持原型 JSON 和 .flow.json，自动重映射节点、区域与任务。':'支持 .design.json 和单文件 .hvproj v1 / v2。正式项目只读，导入后使用独立副本。'}</p></>}
        {kind==='close'&&<p>关闭当前项目并结束本次设备会话。已保存的项目仍可重新打开。</p>}
        {kind==='reset'&&<p>打开 FL-06 精密法兰的独立副本，包含端面检测、孔径测量与定位复检三个流程。保存副本会保留之前的项目。</p>}
        {kind==='removeFlow'&&<p>确定移除“{f.name}”和它的节点、任务、显示配置吗？此操作无法撤销。</p>}
        {leaving&&s.dirty&&<label className="check callout"><input type="checkbox" checked={saveFirst} onChange={e=>setSaveFirst(e.target.checked)}/>先保存当前项目的未保存更改</label>}
        {lost?<p className="error-box"><AlertTriangle size={16}/>当前会话的测量记录将清空，请先导出需要保留的报告。</p>:null}
        {error&&<p role="alert" className="error-box">{error}</p>}
      </div>
      <div className="modal-actions"><Btn tip="取消并返回" disabled={pending} onClick={()=>dialog()}>取消</Btn><Btn type="submit" className={kind==='removeFlow'?'danger':'primary'} tip={title} icon={Check} disabled={pending||!!(kind==='open'&&!choice)||needsFile&&!file}>{pending?'处理中…':title}</Btn></div>
    </form>
  </Modal>
}

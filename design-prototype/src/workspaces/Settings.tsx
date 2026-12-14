import {useEffect,useRef,useState} from 'react'
import {ArrowUpRight,Blocks,Camera,CameraOff,CircleHelp,Cpu,Database,FileInput,FolderOpen,Info,Layers3,MonitorCog,Plug,PlugZap,RefreshCw,Search,Unplug,Usb,Video} from 'lucide-react'
import {type Step,type Frame,type Camera as CameraState,definitions,getStep,step} from '../core/model'
import {demoModels} from '../core/fixtures'
import {useStudio,change,flowOf,read,set,goToNode,notify,showError,type SettingsTab,switchFlow} from '../core/store'
import {inputFrame} from '../core/engine'
import {Pane} from '../ui/panels'
import {Badge,Btn,Empty,Field,Numeric,Section,SearchBox} from '../ui/kit'
import {NodeIcon} from '../ui/nodes'
import {Viewer} from '../ui/Viewer'
import {DisplaySettings} from './DisplaySettings'
import {rowKey} from './Results'
import {ModelEvidence} from './ModelEvidence'

const adapters={
  DirectShow:'Windows 摄像头',
  MediaFoundation:'Windows 媒体设备',
  GigEVision2:'GigE 工业相机',
  USB3Vision:'USB3 工业相机',
  GenICamTL:'GenICam 相机',
  RealSense:'深度相机'
}
type Adapter=keyof typeof adapters
const devicesFor=(adapter:string)=>['DirectShow','MediaFoundation'].includes(adapter)?['0','1']:[adapter+'-01',adapter+'-02']
function updateCamera(values:Partial<CameraState>){
  set(s=>({camera:{...s.camera,...values}}))
}
function CameraConfig(){
  const s=useStudio(),f=flowOf(s),camera=s.camera
  const nodes=f.nodes.filter(n=>n.kind==='camera-capture')
  const [target,select]=useState(s.selection[0])
  const node=nodes.find(n=>n.id===target)||nodes[0]
  const [pending,busy]=useState('')
  const timer=useRef<number>(0)
  const locked=!!pending||s.phase!=='idle'
  useEffect(()=>()=>clearTimeout(timer.current),[])
  function scan(adapter=camera.adapter){
    if(locked||camera.connected)return
    busy('正在扫描')
    updateCamera({adapter,devices:[],device:''})
    timer.current=window.setTimeout(()=>{
      busy('')
      if(read().project.id!==s.project.id||read().camera.adapter!==adapter)return
      const devices=devicesFor(adapter)
      updateCamera({devices,device:devices.includes(camera.device)?camera.device:devices[0]})
      notify('已发现 '+devices.length+' 个模拟设备')
    },420)
  }
  function connect(){
    if(locked)return
    if(camera.connected){
      updateCamera({connected:false})
      notify('已释放模拟相机')
      return
    }
    busy('正在连接')
    timer.current=window.setTimeout(()=>{
      busy('')
      if(read().phase!=='idle'||read().camera!==camera)return
      if(read().scenario==='error')return notify('演示取像超时，未建立连接','error')
      updateCamera({connected:true})
      notify('已连接模拟设备并取得首帧','ok')
    },460)
  }
  const same=node&&node.params.interface===camera.adapter&&node.params.device===camera.device&&node.params.grabTimeoutMs===camera.timeout
  function apply(){
    if(!node)return
    change(flow=>Object.assign(getStep(flow,node.id)!.params,{interface:camera.adapter,device:camera.device,grabTimeoutMs:camera.timeout}))
    notify('已写入 '+node.name+'，保存项目后可恢复配置','ok')
  }
  const stub=step('camera-capture',0,0,'模拟采集',{interface:camera.adapter,device:camera.device})
  const frame:Frame|undefined=camera.connected?inputFrame(stub,{scenario:s.scenario==='missing'?'missing':'normal',seq:s.seq,camera:camera.adapter+'/'+camera.device}):undefined
  return <div className="workspace camera-workspace">
    <Pane name="采集通道" side="left" id="camera-config" initial={336} min={294} max={486} collapseAt={700}>
      <Section title="相机接口">
        <Field label="采集接口" stack>
          <select aria-label="采集接口" value={camera.adapter} disabled={locked||camera.connected} onChange={e=>scan(e.target.value)}>
            {Object.entries(adapters).map(([name,t])=><option key={name} value={name}>{name} · {t}</option>)}
          </select>
        </Field>
        <div className="inline"><span>模拟设备</span><span className="push"/><Btn tip="扫描此接口下的模拟设备" className="outline" icon={RefreshCw} disabled={locked||camera.connected} onClick={()=>scan()}>扫描</Btn></div>
        {camera.devices.length?<div className="device-list" aria-label="设备列表">
          {camera.devices.map((d,i)=><button type="button" key={d} data-tip={'选择模拟设备 '+d} disabled={locked||camera.connected} aria-pressed={camera.device===d} className={'device-row '+(camera.device===d?'chosen':'')} onClick={()=>updateCamera({device:d})}>
            <Camera size={19}/><span className="grow"><strong className="ellipsis">{i?'侧视工位':'顶视工位'}</strong><span className="mono ellipsis">{camera.adapter} / {d}</span></span><i/>
          </button>)}
        </div>:<p className="annotation">{pending||'扫描当前接口，选择要连接的模拟设备。'}</p>}
        <Field label="采集超时"><Numeric aria-label="采集超时" min={1} step={1} max={60000} unit="ms" value={camera.timeout} disabled={locked||camera.connected} onValue={v=>updateCamera({timeout:v})}/></Field>
        <Btn className={camera.connected?'outline':'primary'} tip={camera.connected?'释放模拟设备并清空预览':'模拟连接并获取第一帧'} icon={camera.connected?Unplug:PlugZap}
          disabled={locked||!camera.devices.includes(camera.device)||(camera.timeout<=0||camera.timeout>60000||!Number.isInteger(camera.timeout))} onClick={connect}>
          {pending||(camera.connected?'断开连接':'连接并预览')}
        </Btn>
      </Section>
      <Section title="节点绑定">
        {node?<><Field label="采集节点"><select aria-label="采集节点" value={node.id} onChange={e=>select(e.target.value)}>{nodes.map(n=><option key={n.id} value={n.id}>{n.name}</option>)}</select></Field>
          <span className="annotation">当前配置 · {String(node.params.interface)} / {String(node.params.device)} · {String(node.params.grabTimeoutMs)} ms</span>
          <Btn tip="写入选中采集节点的接口、设备和超时" icon={Plug} className="outline" disabled={locked||same||!camera.connected} onClick={apply}>{same?'已匹配当前通道':'应用到采集节点'}</Btn></>
          :<p className="annotation">当前流程使用其他输入。连接后，从节点库添加的相机采集节点将继承此通道。</p>}
      </Section>
    </Pane>
    <main className="main-col">
      {frame?<Viewer frame={frame} header={<div className="inline"><Video size={17}/><strong>模拟首帧</strong><Badge value="已连接" compact/></div>}/>:<div className="grow-col">
        <div className="pane-head"><Video size={16}/><h2>采集预览</h2><span className="push"/><Badge value={pending||'未连接'}/></div>
        <div className="camera-standby grow">
          <div className="guide-corners"><CameraOff size={36} strokeWidth={1.25}/></div>
          <strong>{pending||'等待模拟相机'}</strong><p>{camera.devices.length?'选择设备并连接，即可查看首帧。':'请先在采集通道中扫描设备。'}</p>
        </div>
      </div>}
      <div className="camera-info white">
        <div className="inline wrap"><Info size={16}/><span>仅模拟接口发现、连接与采集过程，不访问本机相机或 HALCON 驱动。</span></div>
        <div className="camera-meta">
          {[['接口类型',adapters[camera.adapter as Adapter]||camera.adapter],['设备标识',camera.devices.length?camera.device:'—'],['首帧尺寸',frame?frame.width+' × '+frame.height:'—'],['像素格式',frame?'RGB 8 bit':'—']].map(([k,v])=><div key={k}><span>{k}</span><strong>{v}</strong></div>)}
        </div>
      </div>
    </main>
  </div>
}
function ModelRegistry(){
  const s=useStudio()
  const entries=s.project.flows.flatMap(flow=>flow.nodes.filter(n=>demoModels[n.kind]).map(node=>({flow,node})))
  const [id,select]=useState(s.selection[0])
  const [query,search]=useState('')
  const filtered=entries.filter(({flow,node})=>[flow.name,node.name,node.params.modelPackage,definitions[node.kind].displayName].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const row=filtered.find(r=>r.node.id===id)||filtered.find(r=>r.flow.id===s.flowId)||filtered[0]
  const node=row?.node
  const dir=useRef<HTMLInputElement>(null),file=useRef<HTMLInputElement>(null)
  const blocked=s.phase!=='idle'
  const simulated=(n:Step)=>demoModels[n.kind].includes(String(n.params.modelPackage))
  function inspect(){
    if(!node||blocked)return
    switchFlow(row.flow.id)
    set({inspector:'参数'});goToNode(node.id)
  }
  function register(files:FileList|null){
    if(!files?.length||!node||blocked)return
    const selected=Array.from(files).find(file=>/^(model\.hdl|manifest\.json)$/i.test(file.name))
    if(!selected)return notify('请选择包含 manifest.json 或 model.hdl 的模型目录，或对应入口文件','error')
    const name=(selected.webkitRelativePath||selected.name).slice(0,320)
    switchFlow(row.flow.id)
    change(f=>{const n=getStep(f,node.id);if(n)n.params.modelPackage='本地名称 / '+name})
    notify('已登记模型入口名称，未读取模型。切回演示模型后可运行。')
  }
  return <div className="workspace model-workspace">
    <main className="main-col white">
      <div className="pane-head"><Database size={16}/><h2>项目模型绑定</h2><span className="count">{entries.length}</span><span className="push"/><SearchBox value={query} onChange={search} placeholder="搜索流程、节点或模型"/></div>
      {filtered.length?<div className="table-wrap grow"><table className="model-rows"><thead><tr><th>流程</th><th>算法节点</th><th>模型入口</th><th>设备</th><th>来源</th></tr></thead>
        <tbody>{filtered.map(item=>{
          const {flow,node:n}=item
          const choose=()=>select(n.id)
          return <tr key={flow.id+n.id} aria-selected={item===row} data-row="binding" tabIndex={0} onClick={choose} onKeyDown={rowKey(choose)} className={item===row?'selected':''}>
            <td><span className="ellipsis" data-tip={flow.name}>{flow.name}</span></td><td><span className="inline"><NodeIcon kind={n.kind}/><span className="ellipsis" data-tip={n.name}>{n.name}</span></span></td>
            <td><span className="ellipsis" data-tip={String(n.params.modelPackage||'未绑定')}>{String(n.params.modelPackage||'—')}</span></td><td className="mono">{String(n.params.deviceRuntime).toUpperCase()} · {Number(n.params.deviceIndex)}</td>
            <td>{simulated(n)?'演示':n.params.modelPackage?'仅名称':'未配置'}</td>
          </tr>
        })}</tbody>
      </table></div>:<Empty icon={Blocks} title={query?'没有匹配的绑定':'项目还没有深度学习节点'} detail={query?'尝试其他名称。':'从节点库添加目标检测、分类或语义分割节点。'}/>}
      {row&&<ModelEvidence key={row.flow.id+row.node.id} flow={row.flow} node={row.node}/>}
    </main>
    <Pane side="right" id="model-details" name="模型配置" min={300} initial={357} max={515} collapseAt={860}>
      {node?<><Section title="绑定信息">
        <div className="inline"><NodeIcon kind={node.kind} size={20}/><h2 className="ellipsis" data-tip={node.name}>{node.name}</h2></div>
        <dl className="definition-list">
          <dt>应用流程</dt><dd>{row.flow.name}</dd><dt>算法</dt><dd>{definitions[node.kind].displayName}</dd><dt>模型入口</dt><dd>{String(node.params.modelPackage||'未配置')}</dd>
          <dt>推理设备</dt><dd className="mono">{String(node.params.deviceRuntime).toUpperCase()} / {Number(node.params.deviceIndex)}</dd>
          <dt>数据来源</dt><dd>{simulated(node)?'配套演示样本':'未加载外部模型'}</dd>
        </dl>
        <Btn className="primary" icon={ArrowUpRight} tip="定位节点并编辑演示模型和设备参数" onClick={inspect} disabled={blocked}>在节点中配置</Btn>
      </Section>
      <Section title="登记外部配置">
        <p className="annotation">选择模型目录或入口文件。仅保留相对名称，不读取权重、启动推理或探测 GPU。登记后将暂停此节点的演示输出。</p>
        <div className="inline wrap">
          <Btn icon={FolderOpen} tip="仅登记所选模型目录中的入口名称" className="outline" disabled={blocked} onClick={()=>dir.current?.click()}>模型目录</Btn>
          <Btn icon={FileInput} tip="登记 manifest.json 或 model.hdl 文件名" className="outline" disabled={blocked} onClick={()=>file.current?.click()}>入口文件</Btn>
          <input type="file" ref={dir} hidden multiple {...{webkitdirectory:''}} aria-label="选择模型目录" onChange={e=>{register(e.target.files);e.target.value=''}}/>
          <input type="file" ref={file} hidden accept=".json,.hdl" aria-label="选择模型入口" onChange={e=>{register(e.target.files);e.target.value=''}}/>
        </div>
      </Section></>:<Empty title="未选择模型节点"/>}
    </Pane>
  </div>
}
const tabs=[['相机采集',Camera],['检测显示',MonitorCog],['模型配置',Blocks]] as const
export function Settings(){
  const {settingsTab:tab,flowId}=useStudio()
  return <div className="grow-col settings-workspace">
    <div className="tabline">{tabs.map(([name,Icon])=><Btn icon={Icon} tip={name} key={name} active={tab===name} onClick={()=>set({settingsTab:name})}>{name}</Btn>)}</div>
    {tab==='相机采集'?<CameraConfig key={flowId}/>:tab==='检测显示'?<DisplaySettings key={flowId}/>:<ModelRegistry/>}
  </div>
}

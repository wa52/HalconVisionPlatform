import {useRef,useState} from 'react'
import { Trash2,ArrowUpRight,Check,FileImage,FolderOpen, Link2, Camera, Cpu, Blocks, ChevronRight, MonitorDot, RefreshCcw,TriangleAlert } from 'lucide-react'
import { useStudio,flowOf,selected,param,set,read,showError,change,notify,currentRun,navigate } from '../core/store'
import { type Step,type Param, definitions, type ParamValue, getStep,ports,fieldLabel,fullValue,valueText,bound,upstream } from '../core/model'
import { baseName } from '../core/fixtures'
import {possibleInputs} from '../core/wiring'
import {wire,type Wire} from '../core/model'
import { parameterIssues } from '../core/graph'
import { importImages } from '../core/storage'
import { Btn,Field,Numeric,Section,CheckBox,Toggle,TextEntry,Empty,CopyValue,Segments,Menu } from '../ui/kit'
import { Pane } from '../ui/panels'
import { NodeIcon,portTone } from '../ui/nodes'
import { RegionEditor,TemplateEditor,ReferenceEditor } from './Regions'
import { Preview } from './ImageDesk'

const options:Record<string,Record<string,string>>={
  lineOrientation:{auto:'自动 · 矩形长边',horizontal:'水平直线',vertical:'垂直直线'},
  measureTransition:{all:'全部边缘',positive:'暗到亮',negative:'亮到暗'},deviceRuntime:{gpu:'GPU',cpu:'CPU'},
  sortBy:{original:'原始顺序','area-desc':'面积降序',row:'从上到下',column:'从左到右'},
}
const captions:Record<string,string>={
  minimumConfidence:'最低置信度',ngClassPrefix:'NG 类别前缀',maxOverlap:'NMS 最大重叠',minimumCount:'最少目标数',maximumCount:'最多目标数',maxDetections:'检测上限 / 区',
  maxObjects:'最多保留数量',minimumScore:'最低接受评分',minScore:'最小拟合评分',candidateMinimumScore:'候选评分下限',maximumMatches:'期望数量',
  candidatePositionTolerance:'候选位置容差',candidateAngleTolerance:'候选角度容差',minimumScoreGap:'最小竞争评分差',ignorePolarity:'忽略明暗反转',measureThreshold:'边缘阈值',
  referenceRadius:'参考半径',searchHalfWidth:'径向搜索半宽',numMeasures:'卡尺数量',measureLength2:'卡尺半长',measureTransition:'边缘极性',lineOrientation:'直线方向',
  showDiagnostics:'显示诊断图形',confirmed:'同平面、同成像条件且等比例',maximumObjects:'最多保留数量',maximumResidual:'最大径向残差',bright:'亮目标',deviceIndex:'设备索引',expectedClass:'期望类别',windowSize:'局部窗口',opening:'开运算 · 去噪',closing:'闭运算 · 连接断口',targetClassIds:'目标类别 ID',backgroundClassIds:'背景类别 ID'
}
const sliders=new Set(['minimumConfidence','minScore','minimumScore','maxOverlap','minimumCircularity','maximumCircularity','greediness','maximumOverlap'])
const caption=(def:Param)=>captions[def.id]||def.name.replace(/（.+）/,'')
function Parameter({n,def}:{n:Step;def:Param}){
  const id=def.id,v=n.params[id]
  const apply=(value:ParamValue)=>param(n.id,id,value)
  const name=caption(def)
  const units=def.name.includes('毫秒')?'ms':def.name.includes('像素')||def.name.includes('px')?'px':def.name.includes('（度）')?'°':id==='referenceMillimeters'?'mm':''
  if(def.dataType==='bool')return <div className="check-line"><CheckBox label={name} hint={def.name} value={Boolean(v)} onValue={apply}/></div>
  if(sliders.has(id))return <div className="range-field">
    <div className="inline"><span data-tip={def.name}>{name}</span><span className="push"/><Numeric aria-label={name} min={0} max={1} step={0.01} value={Number(v)} onValue={apply}/></div>
    <input type="range" aria-label={name+'滑块'} min={['minimumScore','minimumConfidence'].includes(id)?0.01:0} max={1} step={0.01} value={Number(v)} style={{'--fill-level':Number(v)*100+'%'} as React.CSSProperties} onChange={e=>apply(Number(e.target.value))}/>
  </div>
  if(options[id])return <Field label={name} info={def.name}><select aria-label={name} value={String(v)} onChange={e=>apply(e.target.value)}>
    {Object.entries(options[id]).map(([value,label])=><option key={value} value={value}>{label}</option>)}
  </select></Field>
  if(def.dataType==='number')return <Field label={name} info={def.name}><Numeric aria-label={name} value={Number(v)} unit={units} onValue={apply}/></Field>
  return <Field label={name} info={def.name}><TextEntry aria-label={name} placeholder={id==='expectedClass'?'留空接受全部':'输入值'} value={String(v??'')} onValue={apply}/></Field>
}
function ParameterGroup({n,ids,title,open=true,help}:{n:Step;ids:string[];title:string;open?:boolean;help?:string}){
  const defs=ids.flatMap(id=>definitions[n.kind].parameters.filter(p=>p.id===id))
  if(!defs.length)return null
  return <Section title={title} open={open}>
    {defs.map(def=><Parameter n={n} def={def} key={def.id}/>)}
    {help&&<p className="annotation">{help}</p>}
  </Section>
}
function InputFiles({n}:{n:Step}){
  const ref=useRef<HTMLInputElement>(null)
  const path=String(n.params.path),[pending,pendingSet]=useState(false)
  const files=useStudio(s=>s.assets[path])
  const staged=useStudio(s=>s.staged[n.id])
  const idle=useStudio(s=>s.phase==='idle')
  function stageFrame(key:string){
    if(!files)return
    const i=files.findIndex(v=>v.key===key)
    if(i<0||!idle)return
    set(s=>{const runs={...s.runs};delete runs[s.flowId];return {
      runs,cursors:{...s.cursors,[n.id+':'+path]:i},staged:{...s.staged,[n.id]:key},draw:undefined,activity:'已定位当前输入帧，待运行'
    }})
  }
  function pick(folder:boolean){
    const field=ref.current!;field.toggleAttribute('webkitdirectory',folder);field.multiple=folder;field.value='';field.click()
  }
  return <Section title="图像来源">
    <input ref={ref} type="file" hidden accept=".png,.jpg,.jpeg,.webp,.bmp" aria-label="导入图像文件" onChange={async e=>{
      if(!e.target.files?.length)return
      const f=flowOf(read()).id
      pendingSet(true)
      try{
        const result=await importImages([...e.target.files])
        if(read().flowId!==f){result.files.forEach(x=>URL.revokeObjectURL(x.url));return}
        set(s=>({assets:{...s.assets,[result.path]:result.files}}));param(n.id,'path',result.path);notify('已载入 '+result.files.length+' 张图像','ok')
      }catch(e){showError(e)}finally{pendingSet(false)}
    }}/>
    <div className="resource-strip"><FileImage size={17}/><span className="ellipsis" data-tip={path}>{pending?'正在读取…':path.startsWith('local:')?path.slice(path.indexOf('/')+1):path||'尚未选择图像'}</span></div>
    <div className="pair-grid"><Btn icon={FileImage} className="outline" tip="从本机读取一张图像" disabled={pending} onClick={()=>pick(false)}>选择图像</Btn><Btn icon={FolderOpen} className="outline" tip="按文件名读取文件夹，忽略子目录" disabled={pending} onClick={()=>pick(true)}>图像序列</Btn></div>
    {files&&files.length>1&&<Field stack label="指定当前帧"><select aria-label="指定当前帧" value={staged||''} disabled={!idle} onChange={e=>stageFrame(e.target.value)}>
      <option value="" disabled>按运行序列推进</option>
      {files.map((file,i)=><option key={file.key} value={file.key}>{i+1} · {file.name}</option>)}
    </select></Field>}
    {path!==baseName&&<Btn tip="切换至配套演示图像序列" icon={RefreshCcw} onClick={()=>param(n.id,'path',baseName)}>使用示例序列</Btn>}
    <span className="annotation">{files?files.length+' 张 · 按文件名逐轮读取。本机图片供预览与范围编辑，不附加模拟识别结果。':'内置图像可用顶部演示菜单切换，设备与推理均为模拟。'}</span>
  </Section>
}
import {demoModels} from '../core/fixtures'
export function ModelBinding({n}:{n:Step}){
  const p=n.params,items=demoModels[n.kind]
  const select=(value:string)=>param(n.id,'modelPackage',value)
  return <Section title="推理模型">
    <div className="model-select"><Blocks size={17}/><select aria-label="模型配置" value={String(p.modelPackage)} onChange={e=>select(e.target.value)}>
      <option value="">选择演示模型</option>{items.map(x=><option key={x}>{x}</option>)}
      {!!p.modelPackage&&!items.includes(String(p.modelPackage))&&<option value={String(p.modelPackage)}>{String(p.modelPackage)} · 仅名称</option>}
    </select></div>
    <div className="runtime-line">
      <Segments small label="推理设备" value={String(p.deviceRuntime).toUpperCase()} options={['GPU','CPU']} onChange={v=>param(n.id,'deviceRuntime',v.toLowerCase())}/>
      <span className="push"/><span className="muted">索引</span><Numeric min={0} step={1} aria-label="设备索引" value={Number(p.deviceIndex)} onValue={v=>param(n.id,'deviceIndex',v)}/>
    </div>
  </Section>
}
function Threshold({n}:{n:Step}){
  const min=Number(n.params.minimum),max=Number(n.params.maximum)
  return <Section title="灰度区间">
    <div className="gray-strip"><span style={{left:Math.min(100,Math.max(0,min/255*100))+'%',right:Math.min(100,Math.max(0,(255-max)/255*100))+'%'}}/></div>
    <div className="pair-grid">{['minimum','maximum'].map((key,i)=><Field key={key} stack label={i?'灰度上限':'灰度下限'}><Numeric value={Number(n.params[key])} min={0} max={255} step={1} onValue={v=>param(n.id,key,v)}/></Field>)}</div>
  </Section>
}
function Controls({n}:{n:Step}){
  const f=useStudio(flowOf),params=definitions[n.kind].parameters,p=n.params
  const camera=useStudio(s=>s.camera)
  const group=(ids:string[],title:string,open=true,help?:string)=><ParameterGroup n={n} ids={ids} title={title} open={open} help={help}/>
  const roi=<RegionEditor n={n}/>
  if(n.kind==='image-read')return <InputFiles n={n}/>
  if(n.kind==='camera-capture')return <><Section title="采集通道"><span className="resource-strip"><Camera size={16}/>{String(p.interface)} · {String(p.device)}</span>
    <Btn tip="配置模拟采集接口和设备" className="outline" icon={ArrowUpRight} onClick={()=>{set({settingsTab:'相机采集'});navigate('settings')}}>配置相机</Btn>
    <span className="annotation">{camera.connected&&camera.device===p.device&&camera.adapter===p.interface?'设备已连接 · 模拟':'尚未连接当前设备'} · 超时 {String(p.grabTimeoutMs)} ms</span></Section></>
  if(n.kind in demoModels)return <>
    <ModelBinding n={n}/>
    {group(['minimumConfidence','expectedClass','minimumCount','maximumCount','targetClassIds','backgroundClassIds','minimumArea','maximumArea'],'检测条件')}
    <RegionEditor n={n} id="rois"/>
    {group(['maxOverlap','maxDetections','ngClassPrefix'],'高级判定',false,n.kind==='object-detection'?'期望类别填 $roi 时按区域名称匹配。重叠区域分别计数。':'低置信度优先标红，已接受的 NG 类标蓝。')}
  </>
  if(n.kind==='quick-match')return <><TemplateEditor n={n}/>{group(['minimumScore','maximumMatches'],'接受条件',true,'期望数量必须精确满足。原始候选仅供诊断。')}{roi}
    {group(['angleStart','angleExtent','candidateLimit','candidateMinimumScore','minimumScoreGap','candidatePositionTolerance','candidateAngleTolerance','maximumOverlap','greediness','timeoutMs'],'高级匹配参数',false)}
    <RegionEditor n={n} id="acceptanceRoi"/>{group(['contrast','minimumContrast','ignorePolarity'],'建模条件',false)}
  </>
  if(n.kind==='position-correction')return <><ReferenceEditor n={n}/>{group(['limitMotion',...(p.limitMotion?['maximumTranslation','maximumRotation']:[])],'运动约束')}</>
  if(n.kind==='threshold')return <><Threshold n={n}/>{roi}</>
  if(n.kind==='pixel-scale')return <>{group(['referencePixels','referenceMillimeters'],'标准件长度')}
    <div className="scale-formula"><span>换算比例</span><strong className="mono">{Number(p.referencePixels)>0?(Number(p.referenceMillimeters)/Number(p.referencePixels)).toFixed(6):'—'} mm/px</strong></div>
    {group(['imageWidth','imageHeight','confirmed'],'成像条件',true,'仅适用于同帧、未缩放且未矫正的原图。')}</>
  if(['circle-find','straight-line-find'].includes(n.kind))return <>
    {roi}{group(['referenceRadius','searchHalfWidth','lineOrientation','measureThreshold','measureTransition','minScore'],'边缘与拟合')}
    {group(['numMeasures','measureLength2','measureSigma','minimumRadius','maximumRadius','maximumResidual'],'测量卡尺与限制',false)}
    {group(params.filter(p=>p.id.startsWith('show')).map(x=>x.id),'图形与诊断',false)}
  </>
  if(n.kind==='mean-filter')return group(['maskWidth','maskHeight'],'矩形均值核',true,'横向和纵向均采用 1–99 的奇数核，保留输入图像坐标。')
  const main=params.filter(x=>!x.advanced&&x.dataType!=='roiDraw').map(x=>x.id)
  return <>{group(main,n.kind==='blob-analysis'?'面积与排序':n.kind.includes('measure')?'测量图形':n.kind==='region-morphology'?'形态学处理':'处理条件')}
    {params.some(p=>p.id==='roi')&&roi}
    {group(params.filter(p=>p.advanced).map(x=>x.id),'高级筛选参数',false,'圆度、宽高比和面积同时满足才保留。数量为 0 时不限制。')}
    {!main.length&&<Section title="运算关系"><p className="annotation">{definitions[n.kind].description}</p>
      {ports(n,'Input').map(port=><div className="connection-line" key={port.id}><Link2 size={14}/>{fieldLabel(port)}<span className="push"/><strong className="ellipsis">{upstream(f,n.id,port.id)?.name||'未连接'}</strong></div>)}
    </Section>}
  </>
}
export function Outputs({n}:{n:Step}){
  const run=useStudio(currentRun)
  const result=run?.results.find(r=>r.id===n.id)
  if(!result||result.state!=='成功')return <Empty title={result?.error||'没有本轮有效输出'} detail="重新运行当前流程以读取端口。"/>
  return <div className="output-stack">{ports(n).map(p=><details key={p.id}>
    <summary data-tip={fieldLabel(p)+' · '+p.id}><span>{fieldLabel(p)}</span><span className="ellipsis mono">{valueText(result.outputs[p.id])}</span></summary>
    <div className="output-data"><div className="inline"><code>{p.id}</code><span className="push"/><CopyValue text={fullValue(result.outputs[p.id])}/></div><pre>{fullValue(result.outputs[p.id])}</pre></div>
  </details>)}{!ports(n).length&&<p className="annotation">本节点写入运行日志，无输出端口。</p>}</div>
}
function Ports({n}:{n:Step}){
  const f=useStudio(flowOf)
  return <>{(['Input','Output'] as const).map(dir=><Section key={dir} title={dir==='Input'?'输入端口':'输出端口'}>
    {ports(n,dir).length===0&&<span className="annotation">无</span>}
    {ports(n,dir).map(p=>{
      const attached=f.edges.filter(e=>dir==='Input'?e.target===n.id&&e.to===p.id:e.source===n.id&&e.from===p.id)
      const sources=dir==='Input'&&(p.multiple||!attached.length)?possibleInputs(f,n.id,p.id):[]
      return <div className="port-entry" key={p.id}><div><i className={portTone(p)}/><span>{fieldLabel(p)}</span>{p.required&&<small>必需</small>}<span className="push"/><code>{p.unit||p.dataType}</code></div><span>{p.id} {p.annotated?'· 带标注':p.requiresUnannotatedImage?'· 仅未标注':''}</span>
        {dir==='Input'&&(p.multiple||!attached.length)&&<select aria-label={'选择上游 · '+fieldLabel(p)} value="" disabled={!sources.length} onChange={e=>{
          const source=sources[Number(e.target.value)]
          if(source)change(flow=>flow.edges.push(wire(source.source,n.id,source.from,p.id)))
        }}>
          <option disabled value="">{sources.length?'连接兼容的输出…':'无兼容的上游输出'}</option>
          {sources.map((x,i)=><option key={i} value={i}>{x.text}</option>)}
        </select>}
        {attached.map(e=><div key={e.id}><Link2 size={12}/><span className="ellipsis">{getStep(f,dir==='Input'?e.source:e.target)?.name}</span><Btn icon={Trash2} tip="断开此连接" className="delete" onClick={()=>change(d=>{d.edges=d.edges.filter(x=>x.id!==e.id)})}/></div>)}</div>
    })}
  </Section>)}</>
}
function WireDetails({edge}:{edge:Wire}){
  const f=useStudio(flowOf),run=useStudio(currentRun)
  const source=getStep(f,edge.source)!,target=getStep(f,edge.target)!
  const out=ports(source).find(p=>p.id===edge.from),input=ports(target,'Input').find(p=>p.id===edge.to)
  const result=run?.results.find(r=>r.id===source.id)
  return <div className="wire-inspector">
    <Section title="连接路径">
      <div className="wire-endpoints">
        {([[source,out,'输出'],[target,input,'输入']] as const).map(([n,p,dir])=>
          <button key={dir} className="wire-endpoint" type="button" data-tip={'定位 '+n.name} onClick={()=>set({selection:[n.id],edge:'',inspector:'端口'})}>
            <NodeIcon kind={n.kind} plate/><div className="grow"><strong className="ellipsis">{n.name}</strong><span className="ellipsis muted">{dir} · {p?fieldLabel(p):'失效端口'}</span></div><ArrowUpRight size={15}/>
          </button>)}
      </div>
    </Section>
    <Section title="传输约束">
      <dl className="definition-list">
        <dt>数据类型</dt><dd className="mono">{out?.dataType}</dd><dt>端口</dt><dd className="mono">{edge.from} → {edge.to}</dd>
        {out?.unit&&<><dt>单位</dt><dd>{out.unit}</dd></>}
        {out?.dataType==='halcon.image'&&<><dt>图像类型</dt><dd>{out.annotated?'带标注图像':'未标注图像'}</dd></>}
        <dt>输入限制</dt><dd>{input?.required?'必需':'可选'} · {input?.multiple?'多连接':'单连接'}{input?.requiresUnannotatedImage?' · 只接受未标注图像':''}</dd>
      </dl>
    </Section>
    <Section title="本轮传输值">
      {result?.state==='成功'?<pre>{fullValue(result.outputs[edge.from])}</pre>:<p className="annotation">{result?.error||'请先运行流程，读取此连接的实际输出。'}</p>}
    </Section>
  </div>
}
export function Inspector({preview=false}:{preview?:boolean}){
  const n=useStudio(selected),f=useStudio(flowOf),{inspector,selection}=useStudio()
  const edge=useStudio(s=>preview?f.edges.find(e=>e.id===s.edge):undefined)
  const title=edge?'连接属性':'节点属性'
  const issues=n?parameterIssues(n,!!bound(f,n.id)):[]
  return <Pane name={title} side="right" id={preview?'inspector':'debug-inspector'} initial={innerWidth>=1660?374:innerWidth<=1280?304:336} min={285} max={535} collapseAt={870}
    header={<><h2>{title}</h2>{selection.length>1&&<span className="count">已选 {selection.length}</span>}</>}>
    {edge?<WireDetails edge={edge}/>:!n?<Empty title="未选择节点" detail="选择画布节点或结果行，查看图像与属性。"/>:<>
      {preview&&<Preview n={n}/>}
      <div className="inspector-name" key={n.id}>
        <NodeIcon kind={n.kind} plate size={18}/>
        <div className="grow"><TextEntry data-tip={n.name+' · 点击重命名'} aria-label="节点名称" value={n.name} onValue={value=>change(d=>{getStep(d,n.id)!.name=value.trim()||definitions[n.kind].displayName})}/>
          <div className="annotation ellipsis">{definitions[n.kind].category} / {definitions[n.kind].displayName}</div></div>
        <Toggle label="启用节点" value={n.enabled} disabled={f.tasks.some(t=>t.members.includes(n.id))} onValue={value=>change(d=>{getStep(d,n.id)!.enabled=value})}/>
      </div>
      <div className="inspector-tabs"><Segments label="节点详情" options={['参数','端口','输出']} value={inspector} onChange={inspector=>set({inspector})}/></div>
      <div className="inspector-body scroll grow" key={n.id+inspector}>
        {!!issues.length&&<div className="inline-error"><TriangleAlert size={14}/>{issues[0]}</div>}
        {inspector==='参数'?<Controls n={n}/>:inspector==='端口'?<Ports n={n}/>:<Outputs n={n}/>}
      </div>
    </>}
  </Pane>
}

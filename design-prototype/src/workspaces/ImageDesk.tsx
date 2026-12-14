import {useMemo,useState} from 'react'
import {ChevronDown,Layers3,ScanLine,Layers,Eye,Focus,X,Check} from 'lucide-react'
import {type Frame,type Flow,type Mark,type Step,type Region,type Rect,uid,regionsOf,bound,getStep,upstream,definitions,rectOf,ports,fieldLabel} from '../core/model'
import {set,currentRun,flowOf,useStudio,selected,chooseNode,change,notify,read,goToNode} from '../core/store'
import {signature,spaceFor} from '../core/graph'
import {previewFrame} from '../core/runtime'
import {Btn,Menu,Modal,Empty} from '../ui/kit'
import {Viewer,type ViewerProps} from '../ui/Viewer'
import {knownInserts} from '../core/demo-inspection'

export function useFrame(n?:Step){
  const f=useStudio(flowOf),run=useStudio(currentRun)
  const {scenario,camera,assets,cursors}=useStudio()
  return useMemo(()=>previewFrame(f,n,run),[f,n,run,scenario,camera,assets,cursors])
}
export function useStepImage(n?:Step){
  const f=useStudio(flowOf),run=useStudio(currentRun)
  const frame=useFrame(n),source=useFrame(n&&upstream(f,n.id))
  const row=run?.results.find(r=>r.id===n?.id)
  const candidate=n&&regionsOf(f,n)
  const marks=row?.marks||[]
  return {frame:frame||(!run?source:undefined),marks,row,regions:candidate||[]}
}
export function storeRectangle(n:Step,r:Rect,id?:string){
  const s=read(),f=flowOf(s),draw=s.draw
  const key=draw?.key||id
  if(draw?.sourceIdentity&&draw.sourceIdentity!==signature(f)){set({draw:undefined});notify('来源已更改，请重新开始绘制','error');return}
  if(key==='templateRoi'&&draw&&draw.templateFrame!==previewFrame(f,upstream(f,n.id),currentRun(s))?.key){notify('上游当前帧已变化，请重新示教','error');set({draw:undefined});return}
  const taskRegion=draw?.taskRegion||((!draw||key==='roi'||key==='rois')?bound(f,n.id)?.id:undefined)
  let selectedId=taskRegion||draw?.region||key
  change(d=>{
    const node=getStep(d,n.id)!
    if(taskRegion){
      const region=d.regions.find(t=>t.id===taskRegion)!
      Object.assign(region,r)
    }else if(Array.isArray(node.params.rois)){
      const list=node.params.rois
      const region=list.find(t=>t.id===(draw?.region||id))
      if(region)Object.assign(region,r)
      else{
        let i=list.length+1
        while(list.some(x=>x.name==='ROI '+i))i++
        selectedId=uid();list.push({...r,id:selectedId,name:'ROI '+i,enabled:true})
      }
    }else if(key){
      node.params[key]=rectOf(r)
      if(key==='templateRoi'&&draw)node.params.templateImage='fixed:'+draw.templateFrame+':'+uid()
    }
  })
  set({draw:undefined,roiId:selectedId||''})
  if(draw)notify((key==='templateRoi'?'固定模板已示教':'区域已更新')+'，请重新运行','ok')
}
export function Drawer(){
  const n=useStudio(selected),f=useStudio(flowOf),{draw,roiId}=useStudio(),run=useStudio(currentRun)
  const [pinned,setPinned]=useState<{node:string;extra:string[]}>()
  const [view,changeView]=useState<{node:string;value:string}>()
  const mode=draw?'input':view?.node===n?.id?view?.value||'node':'node'
  const {row,frame:nodeFrame,regions,marks}=useStepImage(n)
  const input=n&&upstream(f,n.id)
  const raw=n&&getStep(f,nodeFrame?.origin||spaceFor(f,n.id))
  const drawingSource=draw?.taskRegion?getStep(f,f.regions.find(r=>r.id===draw.taskRegion)?.source||''):input
  const upstreamFrame=useFrame(draw?drawingSource:input)
  const rawFrame=useFrame(raw)
  if(!n)return <Empty title="请选择执行步骤" detail="选中节点查看图像、输出与区域。"/>
  const inView=mode==='input',rawView=mode==='raw',isMask=mode.startsWith('mask')
  const frame=inView?upstreamFrame||(!input?nodeFrame:undefined):rawView?rawFrame:nodeFrame
  const hasInput=!!input
  const isThreshold=n.kind.includes('threshold')
  const visible=!rawView&&!inView
  const options=[['node',n.kind==='position-correction'?'矫正图':n.kind==='grayscale'||n.kind==='mean-filter'||isThreshold?'处理图':n.kind==='image-read'||n.kind==='camera-capture'?'原图':'节点预览']]
  if(hasInput)options.push(['input','上游输入'])
  if(hasInput&&input.id!==raw?.id&&raw)options.push(['raw','原图'])
  if(n.kind==='semantic-segmentation')regions.filter(r=>r.enabled).forEach((r,i)=>options.push(['mask'+(i+1),'掩膜 · '+r.name]))
  if(n.kind==='semantic-segmentation'&&regions.length===0)options.push(['mask0','掩膜 · 全图'])
  const extra=pinned?.node===n.id?pinned.extra:[]
  const candidates=(run?.results||[]).filter(r=>r.id!==n.id&&r.marks.length&&r.frame&&frame&&frame.origin===r.frame.origin&&frame.space===r.frame.space&&frame.width===r.frame.width&&frame.height===r.frame.height)
  const layers=candidates.filter(r=>extra.includes(r.id)).flatMap(r=>r.marks)
  const displayed=draw?[]:[...(visible?marks:[]),...layers]
  const editable=!!frame&&(!!draw||frame.space===nodeFrame?.space)&&!isMask
  const styleMode:ViewerProps['styleMode']=isMask?'mask':visible?(n.kind==='grayscale'?'gray':n.kind==='mean-filter'?'blur':isThreshold?'threshold':'raw'):'raw'
  const enabled=regions.filter(r=>r.enabled)
  const chosen=enabled.find(r=>r.id===roiId)||enabled[0]
  const id=chosen?.id
  const edit=(r:Rect,key?:string)=>storeRectangle(n,r,key)
  function addOverlay(k:string){setPinned({node:n!.id,extra:extra.includes(k)?extra.filter(v=>v!==k):[...extra,k]})}
  const title=<div className="debug-source"><span className="ellipsis" data-tip={n.name}>{n.name}</span><select aria-label="显示图像来源" disabled={!!draw} value={mode} onChange={e=>changeView({node:n.id,value:e.target.value})}>{options.map(([k,title])=><option key={k} value={k}>{title}</option>)}</select>
    <Menu tip="同帧同空间图形叠加" icon={Layers} label={'叠加'+(layers.length?' '+extra.length:'')} disabled={!candidates.length||!!draw||isMask}>
      <span className="menu-label">同帧 · 同空间 · 同尺寸</span>
      {candidates.map(r=><Btn tip={r.name} key={r.id} icon={extra.includes(r.id)?Check:Layers3} active={extra.includes(r.id)} onClick={()=>addOverlay(r.id)}>{r.name}</Btn>)}
    </Menu></div>
  return <Viewer key={n.id} header={title} frame={frame} styleMode={styleMode} marks={displayed}
    maskIndex={isMask?Number(mode.slice(4)):0} threshold={n.kind==='threshold'?[Number(n.params.minimum),Number(n.params.maximum)]:[90,255]}
    regions={editable&&!draw?regions:[]} selectedId={id} onSelect={id=>set({roiId:id})} onChange={editable?edit:undefined}
    drawing={draw?.name} cancel={()=>set({draw:undefined})}
    empty={row?.error||row?.state==='跳过'?'上游未完成或本轮图像无效':draw?'请先获取有效输入图像':'本轮没有可显示的图像'}
    foot={frame?(frame.name+' · '+(run?'第 '+run.seq+' 轮':'调试预览')):undefined}
    expand={()=>set({dialog:'viewer'})}/>
}
export function Preview({n}:{n:Step}){
  const {row,frame,marks,regions}=useStepImage(n)
  const s=useStudio()
  const visible=!!frame&&(!s.active||s.phase==='loop')
  return <div className="preview"><Viewer compact frame={visible?frame:undefined}
     styleMode={n.kind==='grayscale'?'gray':n.kind==='mean-filter'?'blur':'raw'}
     marks={marks} regions={marks.length?[]:regions}
     header={<h3>节点图像</h3>}
     empty={s.active?'正在取像…':row?.state==='跳过'?'上游未完成':'暂无图像'}
     expand={()=>set({dialog:'viewer'})}/>
    <div className="preview-note"><span className="ellipsis" data-tip={frame?.name}>{visible?(frame.corrected?'基准空间':'原图空间'):'等待有效图像'}</span>
      <span className="push"/>{visible&&<span className="mono">{frame.width} × {frame.height}</span>}</div>
  </div>
}
export function ImageDialog(){
  const n=useStudio(selected),{frame,marks,regions,row}=useStepImage(n)
  return <Modal title={'独立图像 · '+(n?.name||'当前节点')} full onClose={()=>set({dialog:undefined})}>
    <Viewer frame={frame} header={<strong>{frame?.name}</strong>} marks={marks} regions={marks.length?[]:regions} foot={row?.summary||'调试预览'}/>
  </Modal>
}

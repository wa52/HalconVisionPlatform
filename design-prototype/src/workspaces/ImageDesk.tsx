import {useMemo} from 'react'
import {ChevronDown,Layers3,ScanLine,Layers,Eye,Focus,X,Check} from 'lucide-react'
import {type Frame,type Flow,type Mark,type Step,type Region,type Rect,uid,regionsOf,bound,getStep,upstream,definitions,rectOf,ports,fieldLabel} from '../core/model'
import {set,currentRun,flowOf,useStudio,selected,chooseNode,change,notify,read,goToNode} from '../core/store'
import {signature,spaceFor} from '../core/graph'
import {previewFrame} from '../core/runtime'
import {Btn,Menu,Modal,Empty} from '../ui/kit'
import {Viewer,type ViewerProps} from '../ui/Viewer'
import {sameSpace} from '../core/display'
import {CheckBox,Section} from '../ui/kit'
import {NodeIcon} from '../ui/nodes'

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
  const shared=bound(f,n.id)
  const taskRegion=draw?.taskRegion||(key===shared?.id||key==='roi'||key==='rois'?shared?.id:undefined)
  if(key==='templateRoi'&&!draw){notify('固定模板只可通过重新示教更改');return}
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
function modeFor(n:Step):ViewerProps['styleMode'] {
  return n.kind==='grayscale'?'gray':n.kind==='mean-filter'?'blur':n.kind.includes('threshold')?'threshold':'raw'
}
function thresholdFor(n:Step):[number,number]{
  return n.kind==='threshold'?[Number(n.params.minimum),Number(n.params.maximum)]:[90,255]
}
const defaultView={mode:'node',extras:[] as string[]}
function changeImage(n:Step,values:Partial<typeof defaultView>){
  set(s=>({imageViews:{...s.imageViews,[n.id]:{...(s.imageViews[n.id]||defaultView),...values}}}))
}
function useSurface(){
  const s=useStudio(),n=selected(s),f=flowOf(s),run=currentRun(s),draw=s.draw
  const {row,frame:nodeFrame,regions,marks}=useStepImage(n)
  const input=n&&upstream(f,n.id)
  const raw=n&&getStep(f,nodeFrame?.origin||spaceFor(f,n.id))
  const drawingSource=draw?.taskRegion?getStep(f,f.regions.find(r=>r.id===draw.taskRegion)?.source||''):input
  const upstreamFrame=useFrame(draw?drawingSource:input)
  const rawFrame=useFrame(raw)
  const view=n?s.imageViews[n.id]||defaultView:defaultView
  const options=n?[['node',n.kind==='position-correction'?'矫正图':modeFor(n)!=='raw'?'处理图':n.kind==='image-read'||n.kind==='camera-capture'?'原图':'节点预览']]:[]
  if(input)options.push(['input','上游输入'])
  if(input&&input.id!==raw?.id&&raw)options.push(['raw','原图'])
  if(n?.kind==='semantic-segmentation'&&row?.state==='成功'){
    const outputs=row.outputs.roiResults as {ImageIndex:number;RoiName:string}[]||[]
    for(const result of outputs)options.push(['mask'+result.ImageIndex,'掩膜 · '+result.RoiName])
  }
  const mode=draw?'input':options.some(([key])=>key===view.mode)?view.mode:'node'
  const inView=mode==='input',rawView=mode==='raw',isMask=mode.startsWith('mask')
  const frame=inView?upstreamFrame||(!input?nodeFrame:undefined):rawView?rawFrame:nodeFrame
  const visible=!rawView&&!inView
  const candidates=(run?.results||[]).filter(r=>r.id!==n?.id&&r.marks.length&&sameSpace(frame,r.frame))
  const extra=candidates.filter(r=>view.extras.includes(r.id))
  const displayed=draw?[]:[...(visible?marks:[]),...(!isMask?extra.flatMap(r=>r.marks):[])]
  const editable=!!frame&&(!!draw||frame.space===nodeFrame?.space)&&!isMask
  const source=inView?drawingSource:rawView?raw:n
  const enabled=regions.filter(r=>r.enabled)
  const chosen=enabled.find(r=>r.id===s.roiId)||enabled.find(r=>!r.locked)||enabled[0]
  return {s,n,run,draw,row,options,mode,frame,regions,isMask,candidates,extra,displayed,editable,source,view,visible,chosen}
}
export function LayerControls(){
  const {n,s,frame,candidates,run,view,draw,isMask,visible,row,extra}=useSurface()
  if(!n)return null
  const toggle=(key:string)=>changeImage(n,{extras:view.extras.includes(key)?view.extras.filter(x=>x!==key):[...view.extras,key]})
  return <div className="layer-controls scroll">
    <Section title="图形叠加" aside={<small className="count">{extra.length+(visible&&row?.marks.length?1:0)}</small>}>
      {draw?<span className="annotation">绘制期间只显示来源图像。</span>:isMask?<span className="annotation">类别掩膜单独显示，切回节点预览可叠加图形。</span>:<>
        {visible&&!!row?.marks.length&&<div className="inline layer-origin"><NodeIcon kind={n.kind}/><b className="ellipsis">{n.name}</b><span className="push"/><small>当前</small></div>}
        {candidates.map(r=><div className="inline layer-choice" key={r.id}>
          <CheckBox label={getStep(flowOf(s),r.id)?.name||r.name} hint={r.name+' · 同帧图形'} value={view.extras.includes(r.id)} onValue={()=>toggle(r.id)}/>
          <span className="push"/><NodeIcon kind={r.kind} size={15}/>
        </div>)}
        {frame&&run?<span className="space-key"><Layers size={14}/>{frame.corrected?'基准空间':'原图空间'} · 同帧</span>:<span className="annotation">运行后可选择同源、同空间的图层。</span>}
      </>}
    </Section>
  </div>
}
export function Drawer(){
  const {n,s,draw,run,row,options,mode,frame,regions,isMask,displayed,editable,source,chosen}=useSurface()
  if(!n)return <Empty title="请选择执行步骤" detail="选中节点查看图像、输出与区域。"/>
  const styleMode:ViewerProps['styleMode']=isMask?'mask':source?modeFor(source):'raw'
  const title=<div className="debug-source"><span className="ellipsis" data-tip={n.name}>{n.name}</span><select aria-label="显示图像来源" disabled={!!draw} value={mode} onChange={e=>changeImage(n,{mode:e.target.value})}>{options.map(([k,title])=><option key={k} value={k}>{title}</option>)}</select></div>
  return <Viewer key={n.id} rulers header={title} frame={frame} styleMode={styleMode} marks={displayed}
    maskIndex={isMask?Number(mode.slice(4)):0} threshold={thresholdFor(source||n)}
    regions={editable&&!draw?regions:[]} selectedId={chosen?.id} onSelect={id=>set({roiId:id})}
    onChange={editable&&s.phase==='idle'&&(draw||regions.some(r=>r.enabled&&!r.locked))?(r,key)=>storeRectangle(n,r,key):undefined}
    drawing={draw?.name} cancel={()=>set({draw:undefined})}
    empty={row?.error?row.error:row?.state==='跳过'?'上游未完成或本轮图像无效':draw?'请先获取有效输入图像':'本轮没有可显示的图像'}
    foot={frame?(frame.name+' · '+(run?(s.active?'上轮 #':'#')+run.seq:'调试预览')):undefined}
    detachable={'独立图像 · '+n.name+' / '+(options.find(a=>a[0]===mode)?.[1]||'输入')}/>
}
export function Preview({n}:{n:Step}){
  const {row,frame,marks,regions}=useStepImage(n)
  const s=useStudio()
  const visible=!!frame&&(!s.active||s.phase==='loop')
  return <div className="preview"><Viewer compact frame={visible?frame:undefined}
     styleMode={modeFor(n)} threshold={thresholdFor(n)}
     marks={marks} regions={marks.length?[]:regions}
     header={<h3>节点图像</h3>}
     empty={s.active?'正在取像…':row?.state==='跳过'?'上游未完成':'暂无图像'}
     detachable={'独立图像 · '+n.name}/>
    <div className="preview-note"><span className="ellipsis" data-tip={frame?.name}>{visible?(frame.corrected?'基准空间':'原图空间'):'等待有效图像'}</span>
      <span className="push"/>{visible&&<span className="mono">{frame.width} × {frame.height}</span>}</div>
  </div>
}

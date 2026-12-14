import {Plus,Trash2,Scan,SquareDashedMousePointer,PencilRuler,LockKeyhole,ScanLine,Check,Focus, ArrowUpRight, Eye,EyeOff} from 'lucide-react'
import { type Rect,type Step, type Region, type Reference, bound, within, regionsOf, definitions, getStep, upstream, rectOf } from '../core/model'
import { useStudio,flowOf,change,navigate,set,notify,read,param,chooseNode,goToNode,currentRun, type DrawTarget } from '../core/store'
import {previewFrame,teachTemplate,teachPosition} from '../core/runtime'
import {referenceKey,signature} from '../core/graph'
import {Btn,Numeric,Section,TextEntry,Toggle,Field} from '../ui/kit'
import {storeRectangle,useFrame} from './ImageDesk'
import {fileUrl} from '../ui/Viewer'
import {width as sampleWidth,height as sampleHeight} from '../core/fixtures'

export function Coordinates({r,onValue,width=Infinity,height=Infinity}:{r:Rect;onValue:(r:Rect)=>void;width?:number;height?:number}){
  const axes=[['x','X','起始列 X'],['y','Y','起始行 Y'],['w','宽','区域宽度'],['h','高','区域高度']] as const
  return <div><div className="coordinates">{axes.map(([id,label,caption])=><label key={id}><span>{label}</span><Numeric key={id+r[id]} step={1} min={id==='w'||id==='h'?1:0} aria-label={caption} value={r[id]} onValue={value=>{
    const next={...rectOf(r),[id]:value}
    if(!within(next,width,height)){notify('坐标或尺寸无效，区域应位于图像内','error');return}
    onValue(next)
  }}/></label>)}</div>
    <div className="coords-end">终点列 {r.x+r.w} · 行 {r.y+r.h} px</div>
  </div>
}
function begin(n:Step,target:Omit<DrawTarget,'node'>){
  const s=read(),f=flowOf(s)
  if(s.phase!=='idle'){notify('请先停止运行','error');return}
  const input=upstream(f,n.id)
  if(!input||!previewFrame(f,input,currentRun(s))){notify('请先连接有效图像来源并获取当前帧','error');return}
  chooseNode(n.id);navigate('image');set({draw:{node:n.id,...target,sourceIdentity:signature(f)}})
}
function MultiRegions({n}:{n:Step}){
  const {roiId}=useStudio()
  const f=useStudio(flowOf)
  const frame=useFrame(upstream(f,n.id))
  const list=n.params.rois as Region[]
  const current=list.find(r=>r.id===roiId)||list.find(r=>r.enabled)||list[0]
  const edit=(id:string,patch:Partial<Region>)=>change(f=>{
    const regions=getStep(f,n.id)!.params.rois as Region[]
    const r=regions.find(x=>x.id===id)!
    Object.assign(r,patch)
  })
  return <Section title={'多 ROI 检测范围 · '+list.length} aside={<Btn icon={Plus} tip="新增 ROI 并绘制" disabled={list.length>=64} onClick={()=>begin(n,{key:'rois',name:'新增 ROI'})}/>}>
    {!list.length?<p className="annotation">当前检测全图。可独立绘制最多 64 个区域。</p>:<>
      <div className="region-list">
        {list.map(r=><div className={'region-row '+(r===current?'chosen':'')} key={r.id}>
          <button type="button" data-tip={'选中 '+r.name} className="ellipsis" onClick={()=>{set({roiId:r.id});navigate('image')}}><span className="region-key"/>{r.name}</button>
          <Btn tip={(r.enabled?'禁用 ':'启用 ')+r.name} size={14} icon={r.enabled?Eye:EyeOff} onClick={()=>edit(r.id,{enabled:!r.enabled})}/>
          <Btn tip={'重绘 '+r.name} size={14} icon={SquareDashedMousePointer} onClick={()=>begin(n,{key:'rois',region:r.id,name:'重绘 '+r.name})}/>
          <Btn tip={'删除 '+r.name} className="delete" icon={Trash2} size={14} onClick={()=>param(n.id,'rois',list.filter(x=>x.id!==r.id))}/>
        </div>)}
      </div>
      {current&&<><Field label="区域名称"><TextEntry aria-label="区域名称" value={current.name} onValue={name=>edit(current.id,{name})}/></Field>
      <Coordinates r={current} width={frame?.width} height={frame?.height} onValue={r=>edit(current.id,r)}/></>}
    </>}
  </Section>
}
export function RegionEditor({n,id='roi'}:{n:Step;id?:string}){
  const f=useStudio(flowOf),page=useStudio(s=>s.page)
  const shared=['roi','rois'].includes(id)?bound(f,n.id):undefined
  const frame=useFrame(shared?getStep(f,shared.source):upstream(f,n.id))
  if(id==='rois'&&!shared)return <MultiRegions n={n}/>
  const area=shared||n.params[id] as Rect
  const title=id==='acceptanceRoi'?'允许位置':n.kind==='quick-match'?'搜索范围':'检测范围'
  const draw=()=>begin(n,{key:id,taskRegion:shared?.id,name:'绘制'+(shared?.name||title)})
  return <Section title={title} aside={<div className="toolset">
    <Btn size={15} tip={shared?'重绘共享任务区域':'绘制'+title} icon={SquareDashedMousePointer} onClick={draw}/>
    {!!area&&!shared&&<Btn tip={'清除'+title} icon={Trash2} className="delete" size={15} onClick={()=>param(n.id,id,'')}/>}
  </div>}>
    {shared&&<button className="bound-region" data-tip="查看共享任务与实际生效区域" onClick={()=>{set({regionId:shared.id,taskId:f.tasks.find(t=>t.members.includes(n.id))?.id||''});navigate('tasks')}}>
      <LockKeyhole size={14}/><span className="ellipsis">{shared.name}</span><small>任务区域</small><ArrowUpRight size={14}/>
    </button>}
    {area?<Coordinates r={area} width={frame?.width} height={frame?.height} onValue={r=>storeRectangle(n,r,shared?.id||id)}/>:<span className="annotation">{['circle-find','straight-line-find'].includes(n.kind)?'请在图像上绘制搜索矩形。':'未限定范围，使用整幅图像。'}</span>}
    {shared&&page==='image'&&<span className="annotation">编辑后同步到所有使用此区域的任务。节点原有范围保留。</span>}
  </Section>
}
export function TemplateEditor({n}:{n:Step}){
  const area=n.params.templateRoi as Rect
  const assets=useStudio(s=>s.assets)
  const key=String(n.params.templateImage).startsWith('sample:')?'normal':String(n.params.templateImage).split(':')[1]
  const src=fileUrl(key,assets)
  const file=Object.values(assets).flat().find(a=>a.key===key)
  const exists=!!n.params.templateImage&&!!area&&!String(n.params.templateImage).startsWith('external:')
  return <Section title="形状模板">
    <div className="template-actions"><Btn tip="在连接的上游当前帧上框选固定模板" className="outline accent" icon={Focus} onClick={()=>teachTemplate(n)}>绘制模板</Btn>
      <span className={exists?'good-text small':'muted small'}>{exists?'已示教 · 固定':'等待示教'}</span>
      {exists&&<Btn tip="清除固定模板并使已有基准失效" icon={Trash2} className="delete" onClick={()=>change(f=>{const p=getStep(f,n.id)!.params;p.templateRoi='';p.templateImage=''})}/>}
    </div>
    {exists?<div className="template-crop">
      {src?<svg viewBox={[area.x,area.y,area.w,area.h].join(' ')} aria-label="固定模板裁剪预览"><image width={file?.width||sampleWidth} height={file?.height||sampleHeight} href={src}/></svg>:null}
      <div className="annotation">{src?'固定来源':'缺少示教资源'}<br/>列 {area.x} · 行 {area.y}<br/>{area.w} × {area.h} px</div>
    </div>:<span className="annotation">使用上游单帧。切换待检图像时不会替换模板。</span>}
  </Section>
}
export function ReferenceEditor({n}:{n:Step}){
  const f=useStudio(flowOf),ref=n.params.reference as Reference|null
  const stale=ref&&ref.signature!==referenceKey(f,n.id)
  return <Section title="位姿基准">
    <div className="template-actions"><Btn icon={ScanLine} className="outline" tip="使用本轮唯一的可信匹配位姿" onClick={()=>teachPosition(n)}>设置基准</Btn>
      <span className={'small '+(stale?'bad-text':ref?'good-text':'muted')}>{stale?'基准已过期':ref?'基准有效':'未示教'}</span>
      {ref&&<Btn icon={Trash2} tip="清除基准" className="delete" onClick={()=>param(n.id,'reference',null)}/>}
    </div>
    <p className="annotation">{ref?'行 '+ref.row.toFixed(2)+' · 列 '+ref.column.toFixed(2)+' · '+ref.angle+'° ｜ '+ref.width+' × '+ref.height:'连接同帧原图与位姿，单次运行后设置基准。'}</p>
  </Section>
}

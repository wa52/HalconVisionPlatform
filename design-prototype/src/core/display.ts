import {type Content,type Step,type Flow,type Frame,type Result,type Run,ports,fieldLabel,getStep,valueText} from './model'
import {spaceFor} from './graph'

export const imageOutputs = (node:Step) => ports(node).filter(p=>['halcon.image','halcon.region','halcon.xld'].includes(p.dataType))
export const sameSpace=(a?:Frame,b?:Frame)=>Boolean(a&&b&&a.origin===b.origin&&a.space===b.space&&a.key===b.key&&a.width===b.width&&a.height===b.height)
export function overlaySources(flow:Flow,base:string) {
  const space=spaceFor(flow,base)
  return space?flow.nodes.filter(n=>spaceFor(flow,n.id)===space):[]
}
const lineFields:Record<string,string>={'line.a.x':'起点 X','line.a.y':'起点 Y','line.b.x':'终点 X','line.b.y':'终点 Y'}
export function layerChoices(n:Step){
  const out = ports(n)
  const fields=out.filter(p=>!p.dataType.startsWith('halcon.')).map(p=>({id:p.id,label:fieldLabel(p),unit:p.unit || ''}))
  if(out.some(p=>p.id==='line'))fields.push(...Object.entries(lineFields).map(([id,label])=>({id,label,unit:'px'})))
  return fields
}
export function expanded(row:Result,field:string) {
  let value:unknown=row.outputs
  for(const part of field.split('.')){
    if(!value || typeof value!=='object'||!Object.hasOwn(value,part))return
    value=(value as Record<string,unknown>)[part]
  }
  return value
}
export const measures = new Set(['score','count','angle','length','area','diameter','centerDistance','boundaryDistance','centerToLine','boundaryToLine','signedClearance','segmentDistance','lengthMm','mmPerPixel','objects','classes','classId','className','confidence','scores','status','decision','roiResults'])
export function contentData(f:Flow,c:Content,run?:Run){
  const n=getStep(f,c.node)
  const row=run?.results.find(r=>r.id===c.node)
  const frame=row?.frame
  const output=n?imageOutputs(n).find(p=>p.id===c.port||c.port==='全部'):undefined
  const fields=n?ports(n).filter(p=>c.port==='全部'?c.view!=='检测结果'||measures.has(p.id):p.id===c.port):[]
  const missing:string[]=[]
  const layers=c.layers.flatMap(l=>{
    const node=getStep(f,l.node)
    const result=run?.results.find(r=>r.id===l.node)
    if(!node||!result||!sameSpace(frame,result.frame)||result.state!=='成功'){
      if(run&&node)missing.push(node.name)
      return []
    }
    const task=run?.tasks.find(t=>f.tasks.find(x=>x.id===t.id)?.members.includes(l.node))
    const decision=result.outputs.decision as {Code?:string}|undefined
    const verdict=l.decision?(task?.verdict||decision?.Code||''):''
    const values=layerChoices(node).filter(p=>l.fields.includes(p.id)).map(p=>({
      label:p.label,content:valueText(expanded(result,p.id))+(p.unit?' '+p.unit:''),id:p.id
    }))
    return [{node,result,verdict,values,geometry:l.geometry}]
  })
  const marks=layers.filter(l=>l.geometry).flatMap(l=>l.result.marks)
  if(output?.annotated&&row&&!layers.some(l=>l.node.id===row.id))marks.push(...row.marks)
  const mask=output?.id==='mask'
  const processed=output?.dataType==='halcon.region'
  const styleMode=mask?'mask':processed?'threshold':n?.kind==='grayscale'?'gray':n?.kind==='mean-filter'?'blur':'raw'
  const count=mask&&Array.isArray(n?.params.rois)?Math.max(1,n.params.rois.filter(r=>r.enabled).length):1
  return {n,row,frame,output,fields,missing,layers,marks:mask?row?.marks:marks,styleMode:styleMode as 'raw'|'mask'|'threshold'|'gray'|'blur',count}
}

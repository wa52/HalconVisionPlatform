import {Image,Camera,Contrast,Blend,ScanLine,ScanSearch,Focus,Crosshair,Spline,LineSquiggle,Combine,ScanEye,Ruler,Diameter,CircleDot,Ratio,Microscope,Scan,ScanFace,Shapes,Network,FileText,ArrowRightLeft,ScrollText,AlignVerticalJustifyCenter,SquareDashed,Filter, type LucideIcon} from 'lucide-react'
import {definitions,type Port} from '../core/model'

export const icons:Record<string,LucideIcon>={
 'image-read':Image,'camera-capture':Camera,grayscale:Contrast,'mean-filter':Blend,threshold:ScanLine,'automatic-threshold':Filter,'dynamic-threshold':LineSquiggle,'region-morphology':Combine,
 'quick-match':ScanSearch,'position-correction':Focus,'blob-analysis':Shapes,'straight-line-find':Spline,'circle-find':Crosshair,'circle-pair-measure':Diameter,'line-pair-measure':AlignVerticalJustifyCenter,'line-circle-measure':CircleDot,'pixel-scale':Ratio,'length-to-mm':Ruler,
 'object-detection':Scan,'classification':ScanEye,'semantic-segmentation':ScanFace,'constant-text':FileText,'pass-through':ArrowRightLeft,'log-value':ScrollText
}
export const categoryTone:Record<string,string>={'图像输入':'blue','图像处理':'cyan','定位匹配':'amber','特征检测':'teal','几何测量':'orange','标定与单位':'blue','深度学习':'violet','测试节点':'slate'}
export function NodeIcon({kind,size=16,plate=false}:{kind:string;size?:number;plate?:boolean}){
  const Icon=icons[kind]||Network
  return <span className={'node-symbol '+categoryTone[definitions[kind]?.category]+(plate?' plate':'')}><Icon size={size} strokeWidth={1.85} aria-hidden/></span>
}
export function portTone(p:Port){
  if(p.annotated)return 'amber'
  if(p.dataType==='halcon.image')return 'blue'
  if(p.dataType==='halcon.region')return 'teal'
  if(p.dataType==='number')return 'violet'
  return 'slate'
}
export const portfolio={Microscope,SquareDashed}

import {type Flow,type Wire,type Step,ports,getStep} from './model'
import {connectionIssue} from './graph'

export const portStride=23
export const nodeWidth=204
export function portOrder(step:Step){
  const input=ports(step,'Input')
  if(step.kind==='position-correction')input.sort((a,b)=>Number(b.id==='poses')-Number(a.id==='poses'))
  return input
}
export function nodeHeight(f:Flow,n:Step){
  const outputCount=new Set(f.edges.filter(e=>e.source===n.id).map(e=>e.from)).size
  return 100+Math.max(0,ports(n,'Input').length-1,outputCount-1)*portStride
}
export function possibleInputs(flow:Flow,toNode:string,to:string){
  const options: {from:string;source:string;text:string}[]=[]
  for(const step of flow.nodes){
    if(step.id===toNode)continue
    for(const port of ports(step)){
      if(!connectionIssue(flow,{id:'',source:step.id,from:port.id,target:toNode,to})){
        options.push({source:step.id,from:port.id,text:step.name+'  /  '+port.name+(port.unit?' · '+port.unit:'')})
      }
    }
  }
  return options
}
export type Endpoint = {node:string;port:string;input:boolean}
export function pair(a:Endpoint,b:Endpoint):Wire{
  const input=a.input?a:b,output=a.input?b:a
  return {id:'',source:output.node,target:input.node,from:output.port,to:input.port}
}
export function endpointIssue(flow:Flow,a:Endpoint,b:Endpoint){
  if(a.input===b.input)return '请从输出端口连接到输入端口'
  return connectionIssue(flow,pair(a,b))
}

export interface Block{x:number;y:number;width:number;height:number}
export interface SignalPath{path:string;direction?:[number,number,number]}
// The path terminates at the socket centre, independently of the 19px pointer hit area.
// For a long edge spanning other nodes, use the closest clear horizontal corridor.
export function routeSignal(x:number,y:number,u:number,v:number,blockers:Block[]):SignalPath {
  const gap=u-x,delta=v-y
  const bow=Math.min(Math.max(26,gap*.51),Math.max(12,gap*.75))
  const normalPath='M'+x+','+y+' C'+(x+bow)+','+y+' '+(u-bow)+','+v+' '+u+','+v
  const between=blockers.filter(b=>b.x+b.width>x+8&&b.x<u-8)
  const crossing=between.some(b=>{
    const left=Math.max(0,Math.min(1,(b.x-x-5)/gap)),right=Math.max(0,Math.min(1,(b.x+b.width-x+5)/gap))
    const lo=y+delta*Math.max(0,Math.min(left,right)-.14)
    const hi=y+delta*Math.min(1,Math.max(left,right)+.14)
    return Math.min(lo,hi)<b.y+b.height+6&&Math.max(lo,hi)>b.y-6
  })
  if(gap>=36&&!crossing){
    return {path:normalPath,direction:gap>=52||Math.abs(delta)>52?[(u+x)/2,(y+v)/2,Math.atan2(delta,gap-bow)*180/Math.PI]:undefined}
  }
  if(gap>0&&gap<36&&Math.abs(delta)<118)return {path:normalPath}
  const reach=Math.min(32,Math.max(15,gap/5))
  const offset=22
  const obstacles=gap<36?blockers.filter(b=>b.x+b.width>u-reach&&b.x<x+reach):between
  const raw=gap<36?Math.max(y,v)+45:(y+v)/2
  const candidates=[raw,...obstacles.flatMap(b=>[b.y-offset,b.y+b.height+offset])]
  const available=candidates.filter(ty=>!obstacles.some(b=>ty>b.y-offset+1&&ty<b.y+b.height+offset-1))
  const middle=(available.length?available:candidates).sort((a,b)=>Math.abs(a-raw)-Math.abs(b-raw))[0]
  const a=x+reach,b=u-reach
  const points=[[x,y],[a,y],[a,middle],[b,middle],[b,v],[u,v]]
  let path='M'+x+','+y
  for(let i=1;i<points.length-1;i++){
    const [cx,cy]=points[i],[px,py]=points[i-1],[nx,ny]=points[i+1]
    const corner=Math.min(13,Math.hypot(cx-px,cy-py)/2,Math.hypot(nx-cx,ny-cy)/2)
    const start=[cx-Math.sign(cx-px)*corner,cy-Math.sign(cy-py)*corner]
    const end=[cx+Math.sign(nx-cx)*corner,cy+Math.sign(ny-cy)*corner]
    path+=' L'+start.join(',')+' Q'+cx+','+cy+' '+end.join(',')
  }
  path+=' L'+u+','+v
  return {path,direction:Math.abs(b-a)>50?[(a+b)/2,middle,b>a?0:180]:undefined}
}

import {useSyncExternalStore} from 'react'
import {createRoot} from 'react-dom/client'
import mark from './assets/mark.png'
import '@xyflow/react/dist/style.css'
import './ui/base.css'
import './ui/layout.css'
import './ui/viewer.css'
import './workspaces/graph.css'
import './workspaces/details.css'
import './workspaces/operations.css'
import {Tasks} from './workspaces/Tasks'
import {Monitor} from './workspaces/Monitor'
import {Settings} from './workspaces/Settings'
import {StudyDesk} from './workspaces/Study'
import {ArchiveDesk} from './workspaces/Archive'
import {Shell} from './ui/Shell'
import {Tooltip} from './ui/kit'
import {ProjectDialogs} from './ui/ProjectDialogs'
import {Library,Steps} from './workspaces/Library'
import {FlowCanvas} from './workspaces/FlowCanvas'
import {Drawer,ImageDialog} from './workspaces/ImageDesk'
import {Dock} from './workspaces/Results'
import {Inspector} from './workspaces/Parameters'
import {useStudio,restore} from './core/store'

function Editor({image=false}:{image?:boolean}){
  return <div className="workspace editor">{image?<Steps/>:<Library/>}<main className="main-col">
    {image?<Drawer/>:<FlowCanvas/>}
    <Dock/>
  </main><Inspector preview={!image}/></div>
}
function trackWindow(render:()=>void){
  window.addEventListener('resize',render)
  return ()=>window.removeEventListener('resize',render)
}
function Workspace(){
  useSyncExternalStore(trackWindow,()=>innerWidth+'x'+innerHeight)
  const {page,loaded,flowId,project}=useStudio()
  if(!loaded)return <div className="empty">正在读取本地项目…</div>
  switch(page){
    case 'archive':return <ArchiveDesk key={project.id}/>
    case 'study':return <StudyDesk key={flowId}/>
    case 'settings':return <Settings/>
    case 'tasks':return <Tasks key={flowId}/>
    case 'monitor':return <Monitor key={flowId}/>
    default:return <Editor key={page} image={page==='image'}/>
  }
}
function App(){
  const dialog=useStudio(s=>s.dialog)
  return <><Shell><Workspace/></Shell>
    <ProjectDialogs/>{dialog==='viewer'&&<ImageDialog/>}<Tooltip/></>
}
const icon=document.createElement('link')
icon.rel='icon'
icon.href=mark
document.head.appendChild(icon)
createRoot(document.getElementById('root')!).render(<App/>)
void restore()

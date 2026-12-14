import {createRoot} from 'react-dom/client'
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
function App(){
  const {page,dialog,loaded,flowId,project}=useStudio()
  return <><Shell>{!loaded?<div className="empty">正在读取本地项目…</div>:page==='archive'?<ArchiveDesk key={project.id}/>:page==='study'?<StudyDesk key={flowId}/>:page==='settings'?<Settings/>:page==='tasks'?<Tasks key={flowId}/>:page==='monitor'?<Monitor key={flowId}/>:<Editor image={page==='image'}/>}</Shell>
    <ProjectDialogs/>{dialog==='viewer'&&<ImageDialog/>}<Tooltip/></>
}
createRoot(document.getElementById('root')!).render(<App/>)
void restore()

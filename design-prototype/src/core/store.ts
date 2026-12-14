import { create } from 'zustand'
import { produce } from 'immer'
import {
  type Asset,
  type Camera,
  type Flow,
  type Project,
  type RecordEntry,
  type Rect,
  type Run,
  type Scenario,
  type Step,
  type Study,
  type Workspace,
  type ParamValue,
  getStep,
  step,
  uid,
  definitions,
  emptyFlow,
} from './model'
import { duplicate, signature } from './graph'
import { demoProject } from './fixtures'
import { demoArchive, runDemo } from './engine'
import { loadSaved, readArchive, readAssets, releaseAssets, saveProject,sampleLedger } from './storage'
import { errorMessage } from './documents'

export type DialogName =
  | 'newProject'
  | 'open'
  | 'newFlow'
  | 'renameFlow'
  | 'copyFlow'
  | 'renameProject'
  | 'about'
  | 'viewer'
  | 'close'
  | 'reset'
  | 'report'
  | 'importZip'
  | 'openFile'
  | 'importFlow'
  | 'removeFlow'
export interface DrawTarget {
  node: string
  key: string
  region?: string
  taskRegion?: string
  name: string
  templateFrame?: string
  sourceIdentity?: string
}
export type DockTab = 'roi' | 'results' | 'values' | 'logs' | 'performance' | 'problems'
export type SettingsTab = '相机采集' | '检测显示' | '模型配置'
export type ProjectHistory = { past: Flow[]; future: Flow[] }
export type Phase = 'idle' | 'single' | 'loop' | 'stopping'
interface Studio {
  project: Project
  flowId: string
  open: boolean
  dirty: boolean
  loaded: boolean
  page: Workspace
  selection: string[]
  edge: string
  scenario: Scenario
  phase: Phase
  active: string
  progress: number
  seq: number
  runs: Record<string, Run>
  timings: Record<string, number[]>
  archive: RecordEntry[]
  archiveError: string
  sampleNames:Record<string,string>
  studies: Record<string, Study>
  assets: Record<string, Asset[]>
  cursors: Record<string, number>
  staged:Record<string,string>
  taskId: string
  regionId: string
  roiId: string
  imageViews:Record<string,{mode:string;extras:string[]}>
  draw?: DrawTarget
  settingsTab: SettingsTab
  camera: Camera
  dock: DockTab
  inspector: '参数' | '端口' | '输出'
  histories: Record<string, ProjectHistory>
  clipboard?: { flow: Flow; ids: string[] }
  dialog?: DialogName
  pendingKind?: string
  notice?: { id: string; message: string; tone: 'info' | 'error' | 'ok' }
  viewportRequest?: { id: string; node?: string }
  importNote: string
  log: string[]
  activity: string
}

const example = demoProject()
export const isSampleProject=(id:string)=>id===example.id||id.startsWith(example.id+'-')
async function loadLedger(project:Project){
  const saved=await readArchive(project)
  if(!isSampleProject(project.id))return saved
  const before=saved.at(-1)?.run.at
  const examples=await sampleLedger(project.id,(end)=>demoArchive({...example,id:project.id},end),before?Date.parse(before):Date.now())
  return [...saved,...examples].sort((a,b)=>b.run.at.localeCompare(a.run.at))
}
const lastSeq=(records:RecordEntry[],min:number)=>records.reduce((v,e)=>Math.max(v,e.run.seq),min)
export const idleCamera = (): Camera => ({
  adapter: 'DirectShow',
  device: '0',
  connected: false,
  devices: [],
  timeout: 2000,
})
function selectedFlow(p: Project) {
  return p.flows.find((f) => f.id === p.defaultId) || p.flows[0]
}
function view(f: Flow) {
  const n =
    f.nodes.find((n) => n.kind === 'object-detection') ||
    f.nodes.find((n) => n.kind === 'circle-find') ||
    f.nodes[0]
  return {
    flowId: f.id,
    selection: n ? [n.id] : [],
    edge: '',
    taskId: f.tasks[0]?.id || '',
    regionId: f.regions[0]?.id || '',
    roiId: '',
    draw: undefined,
    inspector: '参数' as const,
    dock: 'results' as const,
  }
}
export const useStudio = create<Studio>(() => ({
  project: example,
  open: true,
  dirty: false,
  loaded: false,
  page: 'graph',
  ...view(selectedFlow(example)),
  scenario: 'normal',
  phase: 'idle',
  active: '',
  progress: 0,
  seq: 128,
  runs: { [example.defaultId]: runDemo(example.flows[0], { seq: 128, scenario: 'normal', archive: true }) },
  timings: {},
  archive: [],
  archiveError: '',
  studies: {},
  sampleNames:{},
  imageViews:{},
  assets: {},
  cursors: {},  staged:{},
  settingsTab: '相机采集',
  camera: idleCamera(),
  histories: {},
  importNote: '',
  log: [],
  activity: '演示项目已载入',
}))
export const read = useStudio.getState
export const set = useStudio.setState
export const flowOf = (s: Studio) => s.project.flows.find((f) => f.id === s.flowId) || s.project.flows[0]
export const current = () => flowOf(read())
export const selected = (s: Studio) => getStep(flowOf(s), s.selection[0])
export const currentRun = (s: Studio) => {
  const r = s.runs[s.flowId]
  return r && r.signature === signature(flowOf(s)) ? r : undefined
}
export function notify(message: string, tone: 'info' | 'ok' | 'error' = 'info') {
  const id = uid()
  set((s) => ({
    notice: { id, message, tone },
    log: [...s.log, new Date().toLocaleTimeString('zh-CN', { hour12: false }) + '  ' + message].slice(-120),
  }))
  setTimeout(
    () => {
      if (read().notice?.id === id) set({ notice: undefined })
    },
    tone === 'error' ? 5500 : 2700,
  )
}
export function showError(e: unknown) {
  notify(errorMessage(e), 'error')
}
export function dialog(name?: DialogName) {
  set({ dialog: name, ...(!name ? { pendingKind: undefined } : {}) })
}
export function navigate(page: Workspace) {
  const s = read()
  if (!s.open && page !== 'graph') return
  set({ page, draw: page === 'image' ? s.draw : undefined })
}
export function chooseNode(id: string, focus = false) {
  if (!getStep(current(), id)) return
  set({
    selection: [id],
    edge: '',
    draw: undefined,
    roiId: '',
    ...(read().dock==='roi'?{dock:'results' as const}:{}),
    ...(focus ? { viewportRequest: { id: uid(), node: id } } : {}),
  })
}
export function goToNode(id: string, page: Workspace = 'graph') {
  navigate(page)
  chooseNode(id, true)
}
export function switchFlow(id: string) {
  if (read().phase !== 'idle') {
    notify('请先停止运行', 'error')
    return
  }
  const f = read().project.flows.find((f) => f.id === id)
  if (f && f.id !== read().flowId) set({ ...view(f),...(read().scenario==='ambiguous'&&!f.nodes.some(n=>n.kind==='quick-match')?{scenario:'normal' as const,runs:{}}:{}), viewportRequest: undefined, activity: '已切换流程' })
}
export function changeProject(fn: (p: Project) => void) {
  set((s) => ({
    project: produce(s.project, (p) => {
      fn(p)
    }),
    dirty: true,
  }))
}
function replace(flow: Flow, h: ProjectHistory) {
  const ids = new Set(flow.nodes.map((n) => n.id))
  set((s) => ({
    project: { ...s.project, flows: s.project.flows.map((f) => (f.id === flow.id ? flow : f)) },
    dirty: true,
    histories: { ...s.histories, [flow.id]: h },
    selection: s.selection.filter((id) => ids.has(id)),
    edge: flow.edges.some((e) => e.id === s.edge) ? s.edge : '',
  }))
}
export function change(fn: (flow: Flow) => void) {
  const s = read(),
    prev = flowOf(s)
  if (!s.open) return
  const next = produce(prev, (f) => {
    fn(f)
  })
  if (next === prev) return
  const h = s.histories[prev.id]
  replace(next, { past: [...(h?.past || []).slice(-79), prev], future: [] })
}
export function history(redo = false) {
  const f = current(),
    h = read().histories[f.id]
  const target = redo ? h?.future[0] : h?.past.at(-1)
  if (!target) return
  replace(
    target,
    redo
      ? { past: [...h.past, f], future: h.future.slice(1) }
      : { past: h.past.slice(0, -1), future: [f, ...h.future] },
  )
  set({ draw: undefined })
}
export function param(id: string, key: string, v: ParamValue) {
  change((f) => {
    const n = getStep(f, id)
    if (n) n.params[key] = v
  })
}
export function patchRect(id: string, key: string, r: Rect) {
  param(id, key, r)
}
export function addStep(kind: string, position?: { x: number; y: number }) {
  if (!read().open) {
    set({ pendingKind: kind, dialog: 'newProject' })
    return
  }
  const f = current()
  let x = position?.x ?? (f.nodes.length ? Math.max(...f.nodes.map((n) => n.x)) + 256 : 40)
  let y = position?.y ?? f.nodes.at(-1)?.y ?? 40
  while (f.nodes.some((n) => Math.abs(n.x - x) < 211 && Math.abs(n.y - y) < 102)) y += 142
  const name = definitions[kind].displayName
  const count = f.nodes.filter((n) => n.kind === kind).length
  const n = step(kind, x, y, count ? name + ' ' + (count + 1) : name)
  if (kind === 'camera-capture') {
    const c = read().camera
    Object.assign(n.params, { interface: c.adapter, device: c.device, grabTimeoutMs: c.timeout })
  }
  change((d) => d.nodes.push(n))
  chooseNode(n.id, true)
  set({ inspector: '参数' })
}
export function copyNodes() {
  const s = read()
  if (!s.selection.length) return
  set({ clipboard: { flow: current(), ids: s.selection } })
  notify('已复制 ' + s.selection.length + ' 个节点')
}
export function pasteNodes() {
  const clip = read().clipboard
  if (!clip) return
  const part = duplicate(clip.flow, clip.ids)
  let dx = 32,
    dy = 132
  while (
    part.nodes.some((n) =>
      current().nodes.some((m) => Math.abs(m.x - n.x - dx) < 210 && Math.abs(m.y - n.y - dy) < 110),
    )
  ) {
    dx += 22
    dy += 138
  }
  change((f) => {
    f.nodes.push(...part.nodes.map((n) => ({ ...n, x: n.x + dx, y: n.y + dy })))
    f.edges.push(...part.edges)
  })
  set({
    selection: part.nodes.map((n) => n.id),
    edge: '',
    viewportRequest: { id: uid(), node: part.nodes[0]?.id },
  })
}
export function deleteSelection() {
  const { selection: ids, edge } = read()
  if (edge) {
    change((f) => {
      f.edges = f.edges.filter((e) => e.id !== edge)
    })
    return
  }
  if (!ids.length) return
  if (
    current().tasks.some((t) => t.members.some((id) => ids.includes(id))) ||
    current().regions.some((r) => ids.includes(r.source))
  ) {
    notify('仍被任务或区域引用，请在检测任务中先解除绑定', 'error')
    return
  }
  change((f) => {
    f.nodes = f.nodes.filter((n) => !ids.includes(n.id))
    f.edges = f.edges.filter((e) => !ids.includes(e.source) && !ids.includes(e.target))
    for (const p of f.panels) {
      p.contents = p.contents.filter((c) => !ids.includes(c.node))
      for (const c of p.contents) c.layers = c.layers.filter((l) => !ids.includes(l.node))
    }
    f.panels = f.panels.filter((p) => p.contents.length)
  })
}
export function addFlow(name: string, copy?: Flow) {
  const f = copy ? duplicate(copy) : emptyFlow(name)
  f.name = name
  changeProject((p) => p.flows.push(f))
  switchFlow(f.id)
  navigate('graph')
}
export async function persist() {
  const s = read()
  if (!s.open) return
  const project = { ...s.project, defaultId: s.flowId }
  await saveProject(project)
  if (read().project === s.project) set({ dirty: false, project, activity: '已保存至此浏览器' })
  notify('项目已保存至此浏览器', 'ok')
}
export async function enterProject(
  p: Project,
  options: { seed?: boolean; note?: string; saved?: boolean; closed?: boolean } = {},
) {
  if (read().phase !== 'idle') throw Error('请先停止运行')
  const f = selectedFlow(p)
  const assets = await readAssets(p)
  const records = await loadLedger(p)
  const seed = !!options.seed
  const seq = lastSeq(records,isSampleProject(p.id)?128:0)
  releaseAssets(read().assets)
  set({
    project: p,
    open: !options.closed,
    dirty: !options.saved && !seed && !options.closed,
    page: 'graph',
    ...view(f),
    assets,
    archive: records,
    archiveError: '',
    histories: {},
    dialog: undefined,
    clipboard: undefined,
    draw: undefined,
    runs: seed ? { [f.id]: runDemo(f, { scenario: 'normal', seq, archive: true }) } : {},
    cursors: {},    staged:{},
    timings: {},
    studies: {},
    sampleNames:{},
    imageViews:{},
    camera: idleCamera(),
    seq,
    scenario: 'normal',
    activity: options.closed ? '等待打开项目' : seed ? '演示项目已载入' : '已打开项目',
    log: [],
    importNote: options.note || '',
    pendingKind: undefined,
    viewportRequest: undefined,
  })
}
export async function restore() {
  try {
    const saved = await loadSaved()
    if (saved) await enterProject(saved, { saved: true })
    else {
      const archive=await loadLedger(example)
      const seq=lastSeq(archive,127)+1
      set({archive,seq,runs:{[example.defaultId]:runDemo(example.flows[0],{seq,scenario:'normal',archive:true})}})
    }
  } catch (e) {
    notify('本地恢复失败 · ' + errorMessage(e), 'error')
  } finally {
    set({ loaded: true })
  }
}
export function resetDemo() {
  return enterProject({...example,id:example.id+'-'+uid()}, { seed: true })
}
export function openTemplate(n: Step) {
  chooseNode(n.id)
  navigate('image')
  set({ draw: { node: n.id, key: 'templateRoi', name: '绘制模板', sourceIdentity: signature(current()) } })
}

export async function reloadHistory() {
  const {project}=read()
  const entries=await loadLedger(project)
  if(read().project.id!==project.id)return
  const index=new Map(entries.map(e=>[e.run.id,e]))
  for(const e of read().archive)if(!index.has(e.run.id))index.set(e.run.id,e)
  set({archive:[...index.values()].sort((a,b)=>b.run.at.localeCompare(a.run.at))})
}

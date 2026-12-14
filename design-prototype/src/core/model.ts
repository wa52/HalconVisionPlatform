import catalog from './catalog.json'

export type Workspace = 'graph' | 'image' | 'tasks' | 'monitor' | 'study' | 'archive' | 'settings'
export type Scenario = 'normal' | 'missing' | 'error' | 'ambiguous' | 'cycle' | 'archiveError'
export type Verdict = 'OK' | 'NG' | 'ERROR' | '未配置' | '已跳过'
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}
export interface Region extends Rect {
  locked?: boolean
  id: string
  name: string
  enabled: boolean
}
export interface TaskRegion extends Region {
  source: string
  port: string
}
export interface Reference {
  matchId: string
  signature: string
  row: number
  column: number
  angle: number
  at: string
  width: number
  height: number
}
export type ParamValue = string | number | boolean | Region[] | Rect | Reference | null
export interface Param {
  id: string
  name: string
  dataType: string
  required: boolean
  advanced: boolean
  defaultValue?: ParamValue
}
export interface Port {
  id: string
  name: string
  direction: string
  dataType: string
  required: boolean
  multiple: boolean
  annotated: boolean
  requiresUnannotatedImage: boolean
  unit?: string
}
export interface Definition {
  typeId: string
  version: number
  category: string
  displayName: string
  description: string
  ports: Port[]
  parameters: Param[]
  imageSpace: string
  taskRoiParameterId?: string
}
export const categories = [
  '图像输入',
  '图像处理',
  '定位匹配',
  '特征检测',
  '几何测量',
  '标定与单位',
  '深度学习',
  '测试节点',
]
export const definitions: Record<string, Definition> = Object.fromEntries(
  catalog.map((d) => [d.typeId.split('.')[1], d]),
)
export const kinds = [
  'image-read',
  'camera-capture',
  'grayscale',
  'mean-filter',
  'threshold',
  'automatic-threshold',
  'dynamic-threshold',
  'region-morphology',
  'quick-match',
  'position-correction',
  'blob-analysis',
  'straight-line-find',
  'circle-find',
  'circle-pair-measure',
  'line-circle-measure',
  'line-pair-measure',
  'pixel-scale',
  'length-to-mm',
  'object-detection',
  'classification',
  'semantic-segmentation',
  'constant-text',
  'pass-through',
  'log-value',
]
export interface Step {
  id: string
  kind: string
  name: string
  x: number
  y: number
  enabled: boolean
  params: Record<string, ParamValue>
}
export interface Wire {
  id: string
  source: string
  target: string
  from: string
  to: string
}
export type RuleKind = 'NumberRange' | 'BooleanTrue' | 'TextEquals' | 'DetectionDecision' | 'MatchStatus'
export interface Rule {
  id: string
  node: string
  port: string
  kind: RuleKind
  pointer: string
  min: number
  max: number
  expected: string
}
export interface Task {
  id: string
  name: string
  region: string
  members: string[]
  required: boolean
  enabled: boolean
  rules: Rule[]
}
export interface Layer {
  node: string
  geometry: boolean
  decision: boolean
  fields: string[]
}
export interface Content {
  id: string
  node: string
  view: '图像' | '输出参数' | '检测结果'
  port: string
  index: number
  layers: Layer[]
}
export interface Panel {
  id: string
  name: string
  contents: Content[]
}
export interface Flow {
  id: string
  name: string
  nodes: Step[]
  edges: Wire[]
  regions: TaskRegion[]
  tasks: Task[]
  panels: Panel[]
}
export interface Project {
  id: string
  name: string
  flows: Flow[]
  defaultId: string
  archive: { enabled: boolean; directory: string }
}
export interface Frame {
  key: string
  name: string
  width: number
  height: number
  origin: string
  space: string
  annotated: boolean
  corrected: boolean
  sha?: string
}
export type Mark = {
  type: 'rect' | 'circle' | 'line' | 'point'
  rect: Rect
  label?: string
  tone?: 'ok' | 'bad' | 'info' | 'guide'
  dashed?: boolean
  maskIndex?: number
}
export interface Result {
  id: string
  name: string
  kind: string
  state: '成功' | '失败' | '跳过'
  ms: number
  summary: string
  outputs: Record<string, unknown>
  marks: Mark[]
  frame?: Frame
  error?: string
}
export interface TaskResult {
  id: string
  name: string
  verdict: Verdict
  required: boolean
  reasons: string[]
  values: string[]
}
export interface Run {
  id: string
  seq: number
  at: string
  flowId: string
  signature: string
  scenario: Scenario
  ms: number
  archiveMs?: number
  state: '成功' | '失败' | '已取消'
  verdict: Verdict
  results: Result[]
  tasks: TaskResult[]
  errors: string[]
  logs: string[]
}
export interface Resource {
  name: string
  role: string
  loaded?: string
  observed?: string
  message: string
}
export interface RecordEntry {
  project: string
  projectId: string
  flow: Flow
  run: Run
  directory: string
  resources: Resource[]
  error?: string
}
export interface Observation {
  id: string
  seq: number
  time: string
  name: string
  value: number | null
  reason: string
  frame?: Frame
}
export interface Study {
  field: string
  unit: string
  reference: number
  standard: string
  flow: Flow
  signature: string
  observations: Observation[]
}
export interface Asset {
  key: string
  name: string
  width: number
  height: number
  sha: string
  url: string
}
export interface Camera {
  adapter: string
  device: string
  connected: boolean
  devices: string[]
  timeout: number
}
export const uid = () => crypto.randomUUID() as string
export function emptyFlow(name = '主流程'): Flow {
  return { id: uid(), name, nodes: [], edges: [], regions: [], tasks: [], panels: [] }
}
export function emptyProject(name: string): Project {
  const flow = emptyFlow()
  return {
    id: uid(),
    name,
    flows: [flow],
    defaultId: flow.id,
    archive: { enabled: false, directory: '本地归档' },
  }
}
export function step(
  kind: string,
  x: number,
  y: number,
  name = definitions[kind].displayName,
  params: Step['params'] = {},
): Step {
  const defaults = definitions[kind].parameters.map((p) => [p.id, p.defaultValue ?? null])
  return {
    id: uid(),
    kind,
    x,
    y,
    name,
    enabled: true,
    params: { ...Object.fromEntries(defaults), ...params },
  }
}
export function wire(source: string, target: string, from = 'image', to = 'image'): Wire {
  return { id: uid(), source, target, from, to }
}
export const ports = (s: Step, dir: 'Input' | 'Output' = 'Output') =>
  definitions[s.kind].ports.filter((p) => p.direction === dir)
export const imagePorts = (s: Step) => ports(s).filter((p) => p.dataType === 'halcon.image')
export const getStep = (f: Flow, id: string) => f.nodes.find((n) => n.id === id)
export const upstream = (f: Flow, id: string, input = 'image') =>
  getStep(f, f.edges.find((e) => e.target === id && e.to === input)?.source || '')
export const bound = (f: Flow, id: string) =>
  f.regions.find((r) => r.id === f.tasks.find((t) => t.members.includes(id))?.region)
export const canBind = (n: Step) =>
  !!definitions[n.kind].taskRoiParameterId ||
  definitions[n.kind].parameters.some(
    (p) => p.dataType === 'roiList' || (p.id === 'roi' && p.dataType === 'roiDraw'),
  )
export function sourcePorts(f: Flow) {
  return f.nodes
    .filter((n) => !f.tasks.some((t) => t.members.includes(n.id)))
    .flatMap((n) =>
      imagePorts(n)
        .filter((p) => !p.annotated)
        .map((p) => ({ node: n, port: p })),
    )
}
export function rectOf(r: Rect): Rect {
  return { x: r.x, y: r.y, w: r.w, h: r.h }
}
export const within = (r: Rect, w: number, h: number) =>
  !!r &&
  [r.x, r.y, r.w, r.h].every(Number.isFinite) &&
  r.x >= 0 &&
  r.y >= 0 &&
  r.w > 0 &&
  r.h > 0 &&
  r.x + r.w <= w - 1 &&
  r.y + r.h <= h - 1
export const contains = (r: Rect, x: number, y: number) =>
  x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h
export function regionsOf(f: Flow, n: Step): Region[] {
  const shared = bound(f, n.id)
  if (Array.isArray(n.params.rois)) return shared?[shared]:n.params.rois
  return [...(shared?[shared]:[]),...(shared?['templateRoi','acceptanceRoi']:['roi', 'templateRoi', 'acceptanceRoi']).flatMap((id) =>
    n.params[id]
      ? [
          {
            ...rectOf(n.params[id] as Rect),
            id,
            locked: id==='templateRoi',
            name: id === 'roi' ? '检测范围' : id === 'templateRoi' ? '模板' : '允许位置',
            enabled: true,
          },
        ]
      : [],
  )]
}
export function newRule(n?: Step): Rule {
  const p = n ? ports(n) : []
  const preferred: Record<string, string> = {
    'circle-find': 'status',
    'straight-line-find': 'status',
    'circle-pair-measure': 'centerDistance',
    'line-circle-measure': 'boundaryToLine',
    'line-pair-measure': 'segmentDistance',
    'length-to-mm': 'lengthMm',
    'quick-match': 'status',
  }
  const port =
    preferred[n?.kind || ''] ||
    ['decision', 'count', 'area', 'status'].find((key) => p.some((v) => v.id === key)) ||
    p[0]?.id ||
    ''
  const kind =
    port === 'decision'
      ? 'DetectionDecision'
      : port === 'status'
        ? n?.kind === 'quick-match'
          ? 'MatchStatus'
          : 'TextEquals'
        : 'NumberRange'
  return {
    id: uid(),
    node: n?.id || '',
    port,
    kind,
    pointer: port === 'decision' || port === 'status' ? '/Code' : '',
    min: 0,
    max: 1,
    expected: n?.kind === 'circle-find' ? 'CIRCLE_FOUND' : 'FOUND',
  }
}
export function makeLayer(node: string): Layer {
  return { node, geometry: true, decision: true, fields: [] }
}
export function makeContent(n: Step, layers: string[] = [n.id]): Content {
  const image = imagePorts(n)[0]
  return {
    id: uid(),
    node: n.id,
    view: image ? '图像' : '输出参数',
    port: image?.id || '全部',
    index: 1,
    layers: layers.map(makeLayer),
  }
}
export const fieldLabel = (p: Port) =>
  (
    ({
      Image: '图像',
      Angle: '角度',
      Length: '长度',
      Score: '评分',
      Status: '状态',
      Region: '分割区域',
      Regions: '连通区域',
      Line: '直线',
      Lines: '直线集合',
      Count: '数量',
      EdgePoints: '边缘点',
      Overlay: '叠加图形',
      ResultImage: '结果图',
    })[p.name] || p.name
  ).replace(/（.*?）/g, '')
export const keyOf = (n: Step, p: Port) => n.id + ':' + p.id
export const short = (v: string) => v.slice(0, 8).toUpperCase()
export const pad = (v: number) => String(v).padStart(2, '0')
export const displayTime = (t: string) => new Date(t).toLocaleTimeString('zh-CN', { hour12: false })
export const formatNumber = (n: number | null, digits = 3) => (n === null ? '—' : n.toFixed(digits))
export const fullValue = (v: unknown) =>
  v == null ? '—' : typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v)
export function valueText(v: unknown): string {
  if (v == null) return '—'
  if (Array.isArray(v)) return v.length + ' 项'
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>
    return String(o.Message || o.name || o.Code || JSON.stringify(o))
  }
  return typeof v === 'number' ? String(+v.toFixed(5)) : String(v)
}

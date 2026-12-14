import { z } from 'zod'
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'
import {
  type Flow,
  type Project,
  type ParamValue,
  type Region,
  type Rect,
  definitions,
  step,
  uid,
  kinds,
} from './model'

const id = z.string().min(1).max(256)
const val = z.number().finite()
const rect = z.object({ x: val, y: val, w: val, h: val })
const region = rect.extend({ name: z.string(), enabled: z.boolean(), id })
const ref = z.object({
  matchId: z.string(),
  signature: z.string(),
  row: val,
  column: val,
  angle: val,
  at: z.string(),
  width: val,
  height: val,
})
const param = z.union([z.string(), z.boolean(), val, z.null(), rect, ref, z.array(region).max(64)])
const node = z.object({
  id,
  kind: z.string().refine((x) => kinds.includes(x)),
  x: val,
  y: val,
  name: z.string(),
  enabled: z.boolean(),
  params: z.record(z.string(), param),
})
const list = <T extends z.ZodType<{ id: string }>>(schema: T) =>
  z.array(schema).refine((xs) => new Set(xs.map((x) => x.id)).size === xs.length, '标识重复')
const rule = z.object({
  id,
  node: z.string(),
  port: z.string(),
  kind: z.enum(['NumberRange', 'BooleanTrue', 'TextEquals', 'DetectionDecision', 'MatchStatus']),
  pointer: z.string(),
  min: val,
  max: val,
  expected: z.string(),
})
const content = z.object({
  id,
  node: z.string(),
  view: z.enum(['图像', '输出参数', '检测结果']),
  port: z.string(),
  index: val,
  layers: z.array(
    z.object({ node: z.string(), geometry: z.boolean(), decision: z.boolean(), fields: z.array(z.string()) }),
  ),
})
const flowSchema = z.object({
  id,
  name: id,
  nodes: list(node),
  edges: list(z.object({ id, source: id, target: id, from: id, to: id })),
  regions: list(region.extend({ source: z.string(), port: z.string() })),
  tasks: list(
    z.object({
      id,
      name: z.string(),
      region: z.string(),
      members: z.array(z.string()),
      rules: list(rule),
      enabled: z.boolean(),
      required: z.boolean(),
    }),
  ),
  panels: list(z.object({ id, name: z.string(), contents: list(content) })),
})
const projectSchema = z.object({
  id,
  name: id,
  defaultId: id,
  flows: list(flowSchema),
  archive: z.object({ directory: z.string(), enabled: z.boolean() }),
})
const format = 'halconvision-design/1'
export const serialize = (project: Project | Flow) =>
  JSON.stringify({ format, ...('flows' in project ? { project } : { flow: project }) }, null, 2)
export const zipped = (p: Project) => zipSync({ 'project.design.json': strToU8(serialize(p)) })
type Obj = Record<string, unknown>
function obj(o: unknown): Obj {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw Error('文件结构不完整')
  return o as Obj
}
const children = (v: unknown) => (v == null ? [] : z.array(z.record(z.string(), z.unknown())).parse(v))
const rows = (o: Obj): Rect => ({
  x: Number(o.ColumnBegin),
  y: Number(o.RowBegin),
  w: Number(o.ColumnEnd) - Number(o.ColumnBegin),
  h: Number(o.RowEnd) - Number(o.RowBegin),
})
const guid = (v: unknown) =>
  String(v ?? '')
    .replaceAll('-', '')
    .toLowerCase()
function convertParam(key: string, v: unknown): ParamValue {
  if (key === 'reference') return null
  if (key === 'templateImage' && v) return 'external:template'
  if (key === 'rois')
    return children(v).map((r): Region => ({
      ...rows(r),
      id: guid(r.Id),
      name: String(r.Name),
      enabled: r.Enabled !== false,
    }))
  if (['templateRoi', 'acceptanceRoi', 'roi'].includes(key) && typeof v === 'string' && v) {
    const [y, x, y2, x2] = v.split(',').map(Number)
    return { x, y, w: x2 - x, h: y2 - y }
  }
  return param.parse(v)
}
// Import a *copy*. Absolute paths are inert labels, native models and references are never opened.
function fromWpf(o: Obj): Flow {
  if (![1, 2].includes(Number(o.SchemaVersion ?? 1)) || !Array.isArray(o.Nodes))
    throw Error('不支持的流程版本或结构')
  const nodes = children(o.Nodes).map((n) => {
    const kind = String(n.TypeId).split('.')[1]
    if (!kinds.includes(kind) || n.TypeId !== definitions[kind].typeId || (n.TypeVersion ?? 1) !== 1)
      throw Error('不支持节点 ' + n.TypeId)
    const params = Object.fromEntries(
      Object.entries(obj(n.Parameters ?? {})).map(([k, v]) => [k, convertParam(k, v)]),
    )
    if (!('rois' in params) && params.roi && definitions[kind].parameters.some((x) => x.id === 'rois')) {
      params.rois = [{ ...(params.roi as Rect), id: uid(), name: 'ROI 1', enabled: true }]
    }
    return {
      ...step(
        kind,
        Number(n.X ?? 0),
        Number(n.Y ?? 0),
        String(n.DisplayName || definitions[kind].displayName),
        params,
      ),
      id: guid(n.Id),
      enabled: n.Enabled !== false,
    }
  })
  return flowSchema.parse({
    id: guid(o.Id),
    name: o.Name,
    nodes,
    edges: children(o.Edges).map((e) => ({
      id: guid(e.Id),
      source: guid(e.FromNodeId),
      from: e.FromPortId,
      target: guid(e.ToNodeId),
      to: e.ToPortId,
    })),
    regions: children(o.InspectionRegions).map((r) => ({
      ...rows(obj(r.Bounds)),
      id: guid(r.Id),
      name: r.Name,
      source: guid(r.ImageNodeId),
      port: r.ImagePortId,
      enabled: true,
    })),
    tasks: children(o.InspectionTasks).map((t) => ({
      id: guid(t.Id),
      name: t.Name,
      region: guid(t.RegionId),
      members: z.array(z.string()).parse(t.NodeIds).map(guid),
      enabled: t.Enabled !== false,
      required: t.Required !== false,
      rules: children(t.Rules).map((r) => ({
        id: guid(r.Id),
        node: guid(r.NodeId),
        port: r.PortId,
        kind: r.Kind,
        pointer: r.Pointer ?? '',
        min: r.Minimum ?? 0,
        max: r.Maximum ?? 1,
        expected: r.Expected ?? '',
      })),
    })),
    panels: children(o.DetectionPanels).map((p, i) => ({
      id: guid(p.Id),
      name: '面板 ' + (i + 1),
      contents: (p.Contents ? children(p.Contents) : [p]).map((c) => ({
        id: guid(c.Id) || uid(),
        node: guid(c.NodeId),
        view: c.View ?? '图像',
        port: c.OutputField === '全部' && c.View === '图像' ? 'image' : c.OutputField || '全部',
        index: c.ImageIndex ?? 1,
        layers: children(c.Overlays).map((l) => ({
          node: guid(l.NodeId),
          geometry: l.ShowGeometry !== false,
          decision: l.ShowDecision !== false,
          fields: l.Fields ?? [],
        })),
      })),
    })),
  })
}
function checked(f: Flow) {
  const ids = new Set(f.nodes.map((n) => n.id))
  if (
    f.nodes.length > 1000 ||
    f.edges.length > 5000 ||
    f.edges.some((e) => !ids.has(e.source) || !ids.has(e.target))
  )
    throw Error('流程过大或连线引用不存在的节点')
  for (const n of f.nodes) {
    if (['__proto__', 'constructor', 'prototype'].includes(n.id)) throw Error('无效标识')
    const defs = definitions[n.kind].parameters
    for (const d of defs) {
      const v = n.params[d.id] ?? d.defaultValue
      if (d.dataType === 'roiDraw' && v) rect.parse(v)
      else if (d.dataType === 'roiList') z.array(region).parse(v)
      else if (d.id === 'reference' && v) ref.parse(v)
      else if (v != null && typeof v !== 'number' && typeof v !== 'string' && typeof v !== 'boolean')
        throw Error('参数类型不符 · ' + d.name)
    }
  }
  return f
}
export function parseFlow(text: string): Flow {
  const o = obj(JSON.parse(text))
  return checked(o.format === format ? flowSchema.parse(o.flow) : fromWpf(o))
}
export function parseProject(text: string): Project {
  const o = obj(JSON.parse(text))
  if (o.format !== format && (![1, 2].includes(Number(o.SchemaVersion)) || !Array.isArray(o.Flows)))
    throw Error('请打开原型项目或单文件 .hvproj 副本')
  const p = projectSchema.parse(
    o.format === format
      ? o.project
      : {
          id: uid(),
          name: o.Name,
          defaultId: guid(o.DefaultFlowId) || 'first',
          flows: children(o.Flows).map(fromWpf),
          archive: { enabled: false, directory: '本地归档' },
        },
  )
  if (!p.flows.length || p.flows.length > 100) throw Error('项目需要 1–100 个流程，旧目录项目请先转为单文件')
  p.flows.forEach(checked)
  if (!p.flows.some((f) => f.id === p.defaultId)) p.defaultId = p.flows[0].id
  return p
}
export function unpack(data: Uint8Array) {
  let files = 0
  const found = unzipSync(data, {
    filter: (file) => {
      if (!['project.design.json', 'project.json'].includes(file.name) && !file.name.endsWith('.hvproj'))
        return false
      if (++files > 1 || file.originalSize > 16 * 1024 * 1024) throw Error('项目包过大或包含多份项目')
      return true
    },
  })
  if (files !== 1) throw Error('请导入只包含一份项目清单的压缩包')
  return parseProject(strFromU8(Object.values(found)[0]))
}
export function download(name: string, content: string | Uint8Array, type = 'application/json') {
  const blob = new Blob([typeof content === 'string' ? content : Uint8Array.from(content)], { type })
  const url = URL.createObjectURL(blob),
    a = document.createElement('a')
  a.href = url
  a.download = name.replace(/[\\/:*?"<>|]/g, '_')
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1200)
}
export const errorMessage = (e: unknown) =>
  e instanceof z.ZodError
    ? '文件数据无效 · ' + e.issues[0].path.join('.')
    : e instanceof Error
      ? e.message
      : '无法读取文件'

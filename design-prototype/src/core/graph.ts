import {
  definitions,
  ports,
  within,
  getStep,
  uid,
  canBind,
  sourcePorts,
  type Flow,
  type Step,
  type Wire,
  type Reference,
  type Rect,
} from './model'

export interface Issue {
  message: string
  node?: string
  task?: string
  edge?: string
}
export function topo(flow: Pick<Flow, 'nodes' | 'edges'>) {
  const degree = new Map(flow.nodes.map((n) => [n.id, 0]))
  const next = new Map<string, string[]>()
  for (const e of flow.edges) {
    degree.set(e.target, (degree.get(e.target) || 0) + 1)
    const children = next.get(e.source) ?? []
    children.push(e.target)
    next.set(e.source, children)
  }
  const nodes = new Map(flow.nodes.map((n) => [n.id, n]))
  const order = flow.nodes.filter((n) => degree.get(n.id) === 0)
  for (const n of order) {
    for (const id of next.get(n.id) ?? []) {
      const remaining = degree.get(id)! - 1
      degree.set(id, remaining)
      if (!remaining && nodes.has(id)) order.push(nodes.get(id)!)
    }
  }
  return order
}
export function connectionIssue(flow: Flow, e: Wire, checkCycle = true): string {
  const source = getStep(flow, e.source),
    target = getStep(flow, e.target)
  if (!source || !target) return '连线引用的节点不存在'
  if (source === target) return '不能连接节点自身'
  const out = ports(source).find((p) => p.id === e.from)
  const input = ports(target, 'Input').find((p) => p.id === e.to)
  if (!out || !input) return '请将输出端口连接到输入端口'
  if (out.dataType !== 'any' && input.dataType !== 'any' && out.dataType !== input.dataType)
    return '端口类型不匹配 · ' + out.dataType + ' → ' + input.dataType
  if (input.unit && out.unit !== input.unit)
    return '单位不匹配 · 需要 ' + input.unit + '，当前为 ' + (out.unit || '未声明')
  if (input.requiresUnannotatedImage && out.annotated) return '该端口需要未标注图像，请改接原图'
  const siblings = flow.edges.filter((x) => x.id !== e.id && x.target === e.target && x.to === e.to)
  if (siblings.some((x) => x.source === e.source && x.from === e.from)) return '已存在相同连线'
  if (!input.multiple && siblings.length) return '输入端口已有连接，请先移除旧连线'
  if (checkCycle && topo({ nodes: flow.nodes, edges: [...flow.edges, e] }).length !== flow.nodes.length)
    return '连接会形成有向环'
  return ''
}
export function ancestors(f: Flow, id: string) {
  const found = new Set<string>(),
    queue = [id]
  for (const current of queue) {
    if (found.has(current)) continue
    found.add(current)
    for (const e of f.edges) if (e.target === current) queue.push(e.source)
  }
  return found
}
export function spaceFor(f: Flow, id: string): string {
  const seen = new Set<string>()
  while (!seen.has(id)) {
    seen.add(id)
    const n = getStep(f, id)
    if (!n) break
    if (n.kind === 'position-correction' || n.kind === 'image-read' || n.kind === 'camera-capture')
      return n.id
    const incoming = f.edges.filter((e) => e.target === id)
    id = (incoming.find((e) => e.to === 'image') || incoming[0])?.source || ''
  }
  return ''
}
// This is a local revision key, not an execution checksum. No source paths are used as file identities.
export function hash(text: string) {
  let a = 2166136261,
    b = 5381
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 16777619)
    b = Math.imul(b, 33) ^ text.charCodeAt(i)
  }
  return [a, b].map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('')
}
export function signature(f: Flow) {
  return hash(
    JSON.stringify([f.nodes.map((n) => [n.id, n.kind, n.params, n.enabled]), f.edges, f.regions, f.tasks]),
  )
}
export function referenceKey(f: Flow, id: string) {
  const keep = ancestors(f, id)
  keep.delete(id)
  const ordered = f.nodes.filter((n) => keep.has(n.id))
  const index = (v: string) => ordered.findIndex((n) => n.id === v)
  return hash(
    JSON.stringify([
      ordered.map((n) => {
        const task = f.tasks.find((t) => t.members.includes(n.id))
        const r = f.regions.find((x) => x.id === task?.region)
        return [n.kind, n.params, n.enabled, r && [r.x, r.y, r.w, r.h], task?.enabled]
      }),
      f.edges
        .filter((e) => keep.has(e.target) || e.target === id)
        .map((e) => [index(e.source), e.from, index(e.target), e.to]),
    ]),
  )
}
export const uniqueNames = (items: { name: string }[]) =>
  items.every((x) => x.name.trim()) &&
  new Set(items.map((x) => x.name.toLowerCase().trim())).size === items.length
export function parameterIssues(n: Step, taskBound = false) {
  const issues: string[] = []
  const p = n.params
  for (const def of definitions[n.kind].parameters) {
    const v = p[def.id]
    if (def.id === 'templateImage' || def.id === 'templateRoi' || def.id === 'reference') continue
    if (
      def.required &&
      (v == null || (typeof v === 'string' && !v.trim() && !(def.id === 'roi' && taskBound)))
    )
      issues.push('请设置' + def.name)
    if (def.dataType === 'number' && (typeof v !== 'number' || !Number.isFinite(v)))
      issues.push(def.name + ' 需要有限数值')
    if (def.dataType === 'bool' && typeof v !== 'boolean') issues.push(def.name + ' 需要布尔值')
    if (def.dataType === 'roiDraw' && v && !within(v as Rect, Infinity, Infinity))
      issues.push(def.name + ' 坐标无效')
  }
  if (Array.isArray(p.rois) && !taskBound) {
    if (p.rois.length > 64 || !uniqueNames(p.rois) || !p.rois.every((x) => within(x, Infinity, Infinity)))
      issues.push('最多 64 个有效矩形，名称不可空或重复')
    if (p.rois.length && !p.rois.some((r) => r.enabled))
      issues.push('请启用至少一个 ROI 或清空列表以使用全图')
  }
  const ranges = [
    ['minimum', 'maximum'],
    ['minimumArea', 'maximumArea'],
    ['minimumRadius', 'maximumRadius'],
    ['minimumCircularity', 'maximumCircularity'],
    ['minimumAspectRatio', 'maximumAspectRatio'],
    ['minimumCount', 'maximumCount'],
  ]
  for (const [lo, hi] of ranges) if (Number(p[lo]) > Number(p[hi])) issues.push('下限不能大于上限 · ' + lo)
  for (const key of [
    'minimumConfidence',
    'minimumScore',
    'minScore',
    'maximumOverlap',
    'greediness',
    'minimumCircularity',
    'maximumCircularity',
    'minimumScoreGap',
    'maxOverlap',
    'candidateMinimumScore',
  ]) {
    if (
      Number(p[key]) > 1 ||
      Number(p[key]) < 0 ||
      (['minimumConfidence', 'minimumScore'].includes(key) && p[key] === 0)
    )
      issues.push(key + ' 超出评分范围')
  }
  for (const key of ['windowSize', 'maskWidth', 'maskHeight'])
    if (
      key in p &&
      (!Number.isInteger(p[key]) ||
        Number(p[key]) % 2 !== 1 ||
        Number(p[key]) > 99 ||
        Number(p[key]) < (key === 'windowSize' ? 3 : 1))
    )
      issues.push('窗口尺寸须为范围内的奇数')
  if (n.kind === 'threshold' && (Number(p.minimum) < 0 || Number(p.maximum) > 255))
    issues.push('灰度范围为 0–255')
  if (n.kind === 'quick-match') {
    if (
      Number(p.candidateLimit) < 2 ||
      Number(p.maximumMatches) < 1 ||
      Number(p.maximumMatches) > 100 ||
      Number(p.candidateLimit) > 1000
    )
      issues.push('期望数量 1–100，候选上限 2–1000')
    if (
      Number(p.angleStart) + Number(p.angleExtent) > 180 ||
      Number(p.angleStart) < -180 ||
      Number(p.angleExtent) < 0
    )
      issues.push('搜索角度需在 −180° 至 180° 内')
  }
  if (n.kind === 'region-morphology' && (Number(p.radius) < 0.5 || Number(p.radius) > 100))
    issues.push('圆形半径为 0.5–100 px')
  if (
    n.kind === 'pixel-scale' &&
    (!p.confirmed ||
      ['referencePixels', 'referenceMillimeters', 'imageWidth', 'imageHeight'].some((k) => Number(p[k]) <= 0))
  )
    issues.push('需填写标准长度、原图尺寸并确认成像条件')
  if (n.kind === 'circle-find' && Number(p.minimumRadius) <= 0) issues.push('半径下限须大于零')
  for (const k of [
    'numMeasures',
    'maximumMatches',
    'candidateLimit',
    'deviceIndex',
    'maximumObjects',
    'maxDetections',
    'minimumCount',
    'maximumCount',
    'imageWidth',
    'imageHeight',
    'grabTimeoutMs',
  ]) {
    if (k in p && (!Number.isInteger(p[k]) || Number(p[k]) < 0)) issues.push(k + ' 需要非负整数')
  }
  return issues
}
export function validate(f: Flow): Issue[] {
  const list: Issue[] = []
  const add = (message: string, node?: string, task?: string) => list.push({ node, message, task })
  if (!f.nodes.length) add('流程为空，请先添加节点')
  for (const n of f.nodes) {
    for (const msg of parameterIssues(n, !!f.tasks.find((t) => t.members.includes(n.id))))
      add(n.name + ' · ' + msg, n.id)
    for (const p of ports(n, 'Input'))
      if (p.required && !f.edges.some((e) => e.to === p.id && e.target === n.id))
        add(n.name + ' · 未连接 ' + p.name, n.id)
  }
  for (const e of f.edges) {
    const problem = connectionIssue(f, e, false)
    if (problem) list.push({ message: problem, node: e.target, edge: e.id })
  }
  if (topo(f).length !== f.nodes.length) add('流程包含有向环')
  if (!uniqueNames(f.regions) || !uniqueNames(f.tasks)) add('任务和区域名称不可为空或重复')
  if (f.tasks.length > 256 || f.regions.length > 256) add('任务或区域数量超过 256')
  const sources = sourcePorts(f)
  for (const r of f.regions) {
    if (!sources.some((s) => s.node.id === r.source && s.port.id === r.port))
      add(r.name + ' · 请选择分支外的未标注图像')
    if (!within(r, Infinity, Infinity)) add(r.name + ' · 区域坐标无效')
  }
  const claimed = new Set<string>()
  for (const t of f.tasks) {
    const reject = (msg: string, node?: string) => add(t.name + ' · ' + msg, node, t.id)
    for (const id of t.members) {
      if (claimed.has(id)) reject('算法节点不能被多个任务共用', id)
      claimed.add(id)
    }
    if (!t.enabled && t.required) reject('必检任务不能禁用')
    if (!t.enabled) continue
    const region = f.regions.find((r) => r.id === t.region)
    if (!region) {
      reject('缺少区域')
      continue
    }
    if (!t.members.length || !t.rules.length) reject('请绑定算法分支并补全规则')
    const branch = {
      ...f,
      edges: f.edges.filter(
        (e) => t.members.includes(e.target) && (e.source === region.source || t.members.includes(e.source)),
      ),
    }
    for (const id of t.members) {
      const n = getStep(f, id)
      if (!n || !n.enabled || !canBind(n)) {
        reject('分支节点无效或不支持限定区域', id)
        continue
      }
      if (!ancestors(branch, id).has(region.source)) reject(n.name + ' 未接入区域图像源', id)
      for (const e of f.edges.filter((e) => e.target === id && !t.members.includes(e.source))) {
        const port = ports(n, 'Input').find((p) => p.id === e.to)
        if (
          port &&
          ['halcon.image', 'halcon.region'].includes(port.dataType) &&
          (e.source !== region.source || e.from !== region.port)
        )
          reject('分支接入了其他图像来源', id)
      }
      if (
        !f.edges.some((e) => e.source === id && t.members.includes(e.target)) &&
        !t.rules.some((r) => r.node === id)
      )
        reject(n.name + ' 缺少末端规则', id)
    }
    for (const r of t.rules) {
      const n = getStep(f, r.node)
      if (!n || !t.members.includes(r.node) || !ports(n).some((p) => p.id === r.port))
        reject('规则输出端口无效')
      if (r.pointer && !r.pointer.startsWith('/')) reject('字段路径应以 / 开头')
      if (r.kind === 'NumberRange' && (!Number.isFinite(r.min) || !Number.isFinite(r.max) || r.min > r.max))
        reject('公差范围无效')
      if (r.kind === 'TextEquals' && !r.expected.trim()) reject('需填写期望文本')
    }
  }
  return list
}

export function duplicate(source: Flow, selected?: string[]) {
  const copy = structuredClone(source)
  const nodes = copy.nodes.filter((n) => !selected || selected.includes(n.id))
  const ids = new Map(nodes.map((n) => [n.id, uid()]))
  const map = (id: string) => ids.get(id) ?? ''
  const regions = new Map(copy.regions.map((r) => [r.id, uid()]))
  copy.id = uid()
  copy.nodes = nodes.map((n) => {
    const ref = n.params.reference as Reference | null
    if (ref) n.params.reference = map(ref.matchId) ? { ...ref, matchId: map(ref.matchId) } : null
    return { ...n, id: map(n.id) }
  })
  copy.edges = copy.edges
    .filter((e) => ids.has(e.source) && ids.has(e.target))
    .map((e) => ({ ...e, id: uid(), source: map(e.source), target: map(e.target) }))
  copy.regions = copy.regions.map((r) => ({ ...r, id: regions.get(r.id)!, source: map(r.source) }))
  copy.tasks = copy.tasks.map((t) => ({
    ...t,
    id: uid(),
    members: t.members.map(map),
    region: regions.get(t.region) || '',
    rules: t.rules.map((r) => ({ ...r, id: uid(), node: map(r.node) })),
  }))
  copy.panels = copy.panels.map((p) => ({
    ...p,
    id: uid(),
    contents: p.contents.map((c) => ({
      ...c,
      id: uid(),
      node: map(c.node),
      layers: c.layers.map((l) => ({ ...l, node: map(l.node) })),
    })),
  }))
  return copy
}

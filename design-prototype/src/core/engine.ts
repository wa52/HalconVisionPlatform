import {
  type Asset,
  type Flow,
  type Frame,
  type Project,
  type RecordEntry,
  type Resource,
  type Result,
  type Run,
  type Scenario,
  type Step,
  uid,
  ports,
  within,
  bound,
  regionsOf,
  getStep,
} from './model'
import { baseName, defectName, height, sampleSha, width } from './fixtures'
import { signature, topo, validate } from './graph'
import { correction, deepLearning, match, type Simulated, type Values } from './demo-inspection'
import { measure, primitives, regionOps } from './demo-geometry'
import { decide } from './decision'

export interface Round {
  seq: number
  scenario: Scenario
  assets?: Record<string, Asset[]>
  indexes?: Record<string, number>
  camera?: string
  archive?: boolean
  at?: string
}
const durations: Record<string, number> = {
  'image-read': 2.31,
  'camera-capture': 6.14,
  grayscale: 0.81,
  'mean-filter': 1.2,
  'circle-find': 3.17,
  'straight-line-find': 2.43,
  threshold: 1.15,
  'blob-analysis': 1.65,
  'quick-match': 9.87,
  'object-detection': 16.47,
  'position-correction': 3.63,
  classification: 7.36,
  'semantic-segmentation': 19.27,
  'pixel-scale': 0.12,
  'length-to-mm': 0.05,
}
export function inputFrame(n: Step, options: Round): Frame {
  const missing = options.scenario === 'missing'
  const path = String(n.params.path ?? '')
  const asset = options.assets?.[path]?.[options.indexes?.[n.id] || 0]
  const device = n.kind === 'camera-capture'
  if (device && options.camera !== n.params.interface + '/' + n.params.device)
    throw Error('请在设备配置中连接匹配的演示相机')
  if (!device && !asset && path !== baseName && path !== defectName)
    throw Error('未绑定本地图像，请重新选择文件或使用示例图')
  const bad = missing || path === defectName
  return {
    key: asset?.key || (bad ? 'missing' : 'normal'),
    name: asset?.name || (device ? '相机模拟帧' : bad ? defectName : baseName),
    width: asset?.width || width,
    height: asset?.height || height,
    space: n.id,
    origin: n.id,
    annotated: false,
    corrected: false,
    sha: asset?.sha || (bad ? sampleSha[1] : sampleSha[0]),
  }
}
function simulate(f: Flow, n: Step, frame: Frame | undefined, input: Values, options: Round): Simulated {
  if (n.kind === 'constant-text')
    return { summary: String(n.params.value), outputs: { text: n.params.value } }
  if (n.kind === 'pass-through') return { summary: '数据已透传', outputs: { output: input.input } }
  if (n.kind === 'log-value') return { summary: '已写入日志', outputs: {} }
  if (!frame) throw Error('缺少本轮帧来源')
  if (n.kind === 'image-read' || n.kind === 'camera-capture')
    return { summary: frame.width + ' × ' + frame.height + ' px', outputs: { image: frame } }
  if (n.kind === 'grayscale' || n.kind === 'mean-filter')
    return {
      summary:
        n.kind === 'grayscale'
          ? 'Gray 8 · 单通道'
          : n.params.maskWidth + ' × ' + n.params.maskHeight + ' 均值核',
      outputs: { image: frame },
    }
  if (!['normal', 'missing'].includes(frame.key))
    throw Error('自选图像仅供预览和绘制，演示识别仅适用于配套样本')
  const shared = bound(f, n.id)
  const regions = regionsOf(f, n).filter((r) => r.enabled)
  if (regions.some((r) => !within(r, frame.width, frame.height))) throw Error('区域超出当前帧范围')
  const roi = shared || regions.find((r) => r.id === 'roi')
  const missing = frame.key === 'missing'
  switch (n.kind) {
    case 'quick-match':
      return match(n, roi, options.scenario === 'ambiguous')
    case 'position-correction':
      return correction(f, n, frame, input)
    case 'object-detection':
    case 'classification':
    case 'semantic-segmentation':
      return deepLearning(n, regions, missing)
    case 'straight-line-find':
    case 'circle-find':
      return primitives(n, roi, missing, options.seq)
    case 'automatic-threshold':
    case 'threshold':
    case 'dynamic-threshold':
    case 'region-morphology':
    case 'blob-analysis':
      return regionOps(n, roi, missing, input)
    case 'pixel-scale':
    case 'length-to-mm':
    case 'circle-pair-measure':
    case 'line-circle-measure':
    case 'line-pair-measure':
      return measure(n, input, frame)
    default:
      throw Error('缺少演示契约')
  }
}
export function runDemo(f: Flow, options: Round): Run {
  const errors = validate(f).map((i) => i.message),
    results: Result[] = [],
    logs: string[] = []
  const seq = options.seq
  options = {
    ...options,
    scenario: options.scenario === 'cycle' ? (seq % 3 ? 'normal' : 'missing') : options.scenario,
  }
  const order = errors.length ? [] : topo(f)
  for (const n of order) {
    const { id, kind, name } = n
    const row: Result = { id, kind, name, ms: 0, state: '成功', summary: '', outputs: {}, marks: [] }
    const edges = f.edges.filter((e) => e.target === id)
    const parents = edges.map((e) => results.find((r) => r.id === e.source)!)
    const task = f.tasks.find((t) => t.members.includes(id))
    const disabled = !n.enabled || (task && !task.enabled)
    if (disabled || parents.some((parent) => parent?.state !== '成功')) {
      row.state = '跳过'
      row.summary = disabled ? '已禁用' : '上游未完成'
    } else
      try {
        row.ms = +((durations[kind] || 0.64) * (1 + 0.075 * Math.sin(seq + results.length))).toFixed(2)
        const input: Values = {}
        const frames: Frame[] = []
        edges.forEach((e, i) => {
          const parent = parents[i]
          input[e.to] = parent.outputs[e.from]
          const port = ports(getStep(f, parent.id)!).find((p) => p.id === e.from)
          if (parent.frame)
            frames.push({ ...parent.frame, annotated: parent.frame.annotated || !!port?.annotated })
        })
        let frame: Frame | undefined = frames[0]
        if (n.kind === 'image-read' || n.kind === 'camera-capture') {
          if (options.scenario === 'error') throw Error('取像超时 · 未收到本轮图像')
          frame = inputFrame(n, options)
        }
        if (
          frame &&
          frames.some(
            (v) =>
              v.key !== frame!.key ||
              v.space !== frame!.space ||
              v.origin !== frame!.origin ||
              v.height !== frame!.height ||
              v.width !== frame!.width,
          )
        )
          throw Error('输入帧或坐标空间不一致')
        if (
          (task || ports(n, 'Input').some((p) => p.requiresUnannotatedImage)) &&
          frames.some((v) => v.annotated)
        )
          throw Error('需要同帧未标注图像')
        const source = bound(f, id)
        if (source && results.find((r) => r.id === source.source)?.frame?.space !== frame?.space)
          throw Error('任务区域和输入不在同一空间')
        const data = simulate(f, n, frame, input, options)
        if (frame && n.kind === 'position-correction') frame = { ...frame, corrected: true, space: id }
        row.frame = frame
        row.summary = data.summary
        row.outputs = data.outputs
        row.marks = data.marks || []
        for (const port of ports(n))
          if (port.dataType === 'halcon.image' && frame && !(port.id in row.outputs))
            row.outputs[port.id] = { ...frame, annotated: frame.annotated || port.annotated }
        if (kind === 'log-value') logs.push('数据 · ' + JSON.stringify(input.value))
      } catch (error) {
        row.state = '失败'
        row.error = (error as Error).message
        row.summary = row.error
        errors.push(name + ' · ' + row.error)
      }
    logs.push(name + ' · ' + row.state + ' · ' + row.summary)
    results.push(row)
  }
  const judgement = decide(f, results, errors.length > 0)
  if (f.tasks.length && !f.tasks.some((t) => t.enabled && t.required))
    logs.push('没有已启用的必检任务，不能形成 OK 结论')
  return {
    id: uid(),
    at: options.at || new Date().toISOString(),
    flowId: f.id,
    signature: signature(f),
    seq,
    scenario: options.scenario,
    results,
    errors,
    logs,
    state: errors.length ? '失败' : '成功',
    ms: +(results.reduce((s, r) => s + r.ms, 0) + 0.36).toFixed(2),
    archiveMs: options.archive ? 1.15 : undefined,
    ...judgement,
  }
}
export function archiveEntry(p: Project, f: Flow, run: Run): RecordEntry {
  const resources: Resource[] = []
  for (const row of run.results) {
    if (row.state !== '成功') continue
    if (row.frame?.origin === row.id)
      resources.push({
        name: row.frame.name,
        role: '输入图像',
        loaded: row.frame.sha,
        observed: row.frame.sha,
        message: '演示快照 · 来自同一份图像字节',
      })
    const n = getStep(f, row.id)!
    if (n.params.modelPackage || n.params.templateImage)
      resources.push({
        name: String(n.params.modelPackage || n.name),
        role: n.params.modelPackage ? '模型包' : '模板',
        message: '仅演示配置，无原生文件指纹',
      })
  }
  return { project: p.name, projectId: p.id, flow: f, run, directory: p.archive.directory, resources }
}
export function demoArchive(p: Project,before=Date.now()) {
  const flow = p.flows[0]
  return Array.from({ length: 56 }, (_, i) => {
    const seq = 127 - i
    const scenario = i % 17 === 8 ? 'error' : i % 6 === 1 ? 'missing' : 'normal'
    const at = new Date(before - (i + 1) * 74561).toISOString()
    const entry = archiveEntry(p, flow, runDemo(flow, { seq, scenario, at, archive: true }))
    if (i === 11) entry.error = '模拟校验错误 · 记录摘要不匹配，已隔离本条结果'
    return entry
  })
}

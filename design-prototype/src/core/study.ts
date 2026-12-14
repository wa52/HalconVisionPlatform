import { type Flow, type Observation, type Run, type Study, getStep, ports, keyOf, fieldLabel } from './model'
import { signature } from './graph'
export function fields(flow: Flow) {
  return flow.nodes.flatMap((n) =>
    ports(n)
      .filter((p) => p.dataType === 'number' && (p.unit === 'px' || p.unit === 'mm'))
      .map((p) => ({
        id: keyOf(n, p),
        name: n.name + ' · ' + fieldLabel(p) + ' (' + p.unit + ')',
        unit: p.unit!,
      })),
  )
}
export function stats(records: Observation[], reference: number) {
  const v = records.flatMap((r) => (r.value === null ? [] : [r.value]))
  const mean = v.length ? v.reduce((a, x) => a + (x - v[0]), 0) / v.length + v[0] : null
  const deviation =
    mean !== null && v.length > 1
      ? Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / (v.length - 1))
      : null
  const s = {
    total: records.length,
    valid: v.length,
    missing: records.length - v.length,
    mean,
    bias: mean === null ? null : mean - reference,
    deviation,
    min: v.length ? Math.min(...v) : null,
    max: v.length ? Math.max(...v) : null,
    range: v.length ? Math.max(...v) - Math.min(...v) : null,
    maxError: v.length ? Math.max(...v.map((x) => Math.abs(x - reference))) : null,
  }
  if (Object.values(s).some((x) => x !== null && !Number.isFinite(x)))
    throw Error('统计值溢出，请检查标准值或样本')
  return s
}
export function observation(study: Study, f: Flow, run: Run | undefined, name: string): Observation {
  if (!name.trim()) throw Error('请输入样本编号或位置')
  if (study.observations.length >= 10000) throw Error('记录已满，请导出报告并新建验证')
  if (!run || run.flowId !== f.id || study.flow.id !== f.id) throw Error('请先运行对应流程')
  if (run.signature !== study.signature || signature(f) !== study.signature)
    throw Error('配置已更改，请导出旧记录并新建验证')
  if (study.observations.some((r) => r.id === run.id)) throw Error('这一轮已记录，请重新运行')
  const [node, port] = study.field.split(':')
  const result = run.results.find((r) => r.id === node)
  const frame = result?.frame,
    raw = result?.outputs[port]
  const value =
    run.state === '成功' &&
    result?.state === '成功' &&
    frame &&
    !frame.annotated &&
    typeof raw === 'number' &&
    Number.isFinite(raw)
      ? raw
      : null
  const prior = study.observations.find((x) => x.value !== null)?.frame
  if (
    value !== null &&
    frame &&
    prior &&
    (prior.width !== frame.width ||
      prior.height !== frame.height ||
      prior.space !== frame.space ||
      prior.origin !== frame.origin ||
      prior.corrected !== frame.corrected)
  )
    throw Error('帧来源、尺寸或空间模式发生变化')
  const row = {
    id: run.id,
    seq: run.seq,
    name: name.trim(),
    time: run.at,
    value,
    reason: value === null ? run.errors[0] || '本轮没有有效长度' : '',
    frame,
  }
  stats([...study.observations, row], study.reference)
  return row
}
export const limitation = '演示数据，统计仅描述已记录的样本。同图重复计算不代表真实重复取像或标定合格。'
export function report(s: Study) {
  return {
    schemaVersion: 1,
    exportedAtUtc: new Date().toISOString(),
    limitation,
    ...s,
    statistics: stats(s.observations, s.reference),
  }
}
function cell(v: unknown) {
  if (v == null) return ''
  const t = String(v)
  return '"' + (typeof v === 'string' && /^[\s]*[=+@-]/.test(t) ? "'" : '') + t.replaceAll('"', '""') + '"'
}
export function csv(s: Study) {
  const node = getStep(s.flow, s.field.split(':')[0])
  const stats = report(s).statistics
  return (
    '\uFEFF' +
    [
      ['项目', '值'],
      ['标准件', s.standard],
      ['节点', node?.name],
      ['字段', s.field],
      ['单位', s.unit],
      ['参考值', s.reference],
      ['配置', s.signature],
      ['总数', stats.total],
      ['有效', stats.valid],
      ['失测', stats.missing],
      ['均值', stats.mean],
      ['偏差', stats.bias],
      ['样本标准差', stats.deviation],
      ['最小值', stats.min],
      ['最大值', stats.max],
      ['极差', stats.range],
      ['最大绝对误差', stats.maxError],
      ['声明', limitation],
      [],
      ['轮次', '运行 ID', '时间 UTC', '样本', '测量值', '误差', '状态', '原因', '来源', '空间'],
      ...s.observations.map((o) => [
        o.seq,
        o.id,
        o.time,
        o.name,
        o.value,
        o.value === null ? null : o.value - s.reference,
        o.value === null ? '失测' : '有效',
        o.reason,
        o.frame?.name,
        o.frame?.space,
      ]),
    ]
      .map((r) => r.map(cell).join(','))
      .join('\r\n')
  )
}

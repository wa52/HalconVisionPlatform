import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  definitions,
  kinds,
  step,
  wire,
  emptyFlow,
  type Flow,
  type Study,
  type Scenario,
} from '../src/core/model'
import { inspectionFlow, demoProject, alignmentFlow, gaugeFlow } from '../src/core/fixtures'
import { connectionIssue, duplicate, signature, validate } from '../src/core/graph'
import { runDemo } from '../src/core/engine'
import { parseProject, parseFlow, serialize, unpack, zipped } from '../src/core/documents'
import { observation, stats, csv } from '../src/core/study'
import { decide, selectValue } from '../src/core/decision'

const go = (f: Flow, scenario: Scenario = 'normal', seq = 128) => runDemo(f, { scenario, seq })
test('provider inventory is exact', () => {
  assert.deepEqual(Object.keys(definitions).sort(), kinds.slice().sort())
  assert.equal(kinds.filter((k) => definitions[k].typeId.startsWith('halcon.')).length, 21)
  assert.equal(kinds.flatMap((k) => definitions[k].parameters).length, 115)
  assert.equal(kinds.flatMap((k) => definitions[k].ports).length, 141)
})
test('end-face demo keeps process and product judgements separate', () => {
  const f = inspectionFlow()
  assert.deepEqual(validate(f), [])
  assert.equal(go(f).verdict, 'OK')
  const ng = go(f, 'missing')
  assert.equal(ng.state, '成功')
  assert.equal(ng.verdict, 'NG')
  assert.equal(ng.results.find((r) => r.kind === 'object-detection')?.outputs.count, 5)
  const err = go(f, 'error')
  assert.equal(err.verdict, 'ERROR')
  assert.ok(err.results.slice(1).every((r) => r.state === '跳过' && !r.frame))
  assert.equal(go(f).verdict, 'OK')
})
test('sole optional failure is NG only within that task; missing outputs never pass', () => {
  const f = inspectionFlow()
  f.tasks[0].required = false
  const run = go(f, 'missing')
  assert.equal(run.verdict, 'OK')
  assert.equal(run.tasks[0].verdict, 'NG')
  delete run.results.find((r) => r.kind === 'object-detection')!.outputs.decision
  assert.equal(decide(f, run.results, false).verdict, 'ERROR')
  f.tasks.forEach((t) => (t.required = false))
  assert.equal(go(f).verdict, 'ERROR')
  f.tasks[0].enabled = false
  f.tasks[0].required = true
  assert.ok(validate(f).some((x) => x.message.includes('不能禁用')))
})
test('task ownership, region and terminal rules validated', () => {
  const f = inspectionFlow()
  f.tasks[1].members.push(f.tasks[0].members[0])
  f.regions[0].source = f.tasks[0].members[0]
  const msgs = validate(f)
    .map((e) => e.message)
    .join(' ')
  assert.match(msgs, /多个任务/)
  assert.match(msgs, /末端/)
  assert.match(msgs, /未标注/)
})
test('port guards include annotations, direction, cycles, types and units', () => {
  const f = alignmentFlow()
  const [, m, c] = f.nodes
  assert.match(connectionIssue(f, wire(m.id, c.id, 'preview')), /未标注/)
  assert.match(connectionIssue(f, wire(c.id, m.id, 'transform')), /类型不匹配/)
  assert.match(connectionIssue(f, wire(f.nodes[0].id, m.id)), /相同/)
  const a = step('pass-through', 0, 0),
    b = step('pass-through', 100, 0)
  f.nodes.push(a, b)
  f.edges.push(wire(a.id, b.id, 'output', 'input'))
  assert.match(connectionIssue(f, wire(b.id, a.id, 'output', 'input')), /有向环/)
  const g = gaugeFlow()
  assert.match(connectionIssue(g, wire(g.nodes[1].id, g.nodes[3].id, 'score', 'pixels')), /单位/)
})
test('configuration signatures invalidate only when execution inputs change', () => {
  const f = inspectionFlow(),
    s = signature(f)
  f.nodes[0].x += 30
  f.nodes[0].name = '重命名'
  f.panels = []
  assert.equal(signature(f), s)
  f.nodes[2].params.minimumConfidence = 0.99
  assert.notEqual(signature(f), s)
  assert.equal(go(f).verdict, 'NG')
})
test('alignment demo has a matching baseline, and no tasks means no product verdict', () => {
  const f = alignmentFlow()
  const ok = go(f)
  assert.equal(ok.state, '成功')
  assert.equal(ok.verdict, '未配置')
  assert.equal(ok.results[3].outputs.count, 6)
  assert.equal(ok.results[4].outputs.className, null)
  assert.notEqual(ok.results[0].frame?.space, ok.results[2].frame?.space)
  const ambiguous = go(f, 'ambiguous')
  assert.equal(ambiguous.state, '失败')
  assert.deepEqual(ambiguous.results[1].outputs.poses, [])
  assert.equal(ambiguous.results[1].outputs.row, null)
  assert.equal(ambiguous.results[2].state, '失败')
  assert.equal(ambiguous.results[3].state, '跳过')
  f.nodes[1].params.minimumScore = 0.9
  assert.match(go(f).errors[0], /过期/)
})
test('duplicate remaps references and clears isolated calibration baseline', () => {
  for (const f of demoProject().flows) {
    const copy = duplicate(f)
    assert.equal(go(copy).state, '成功')
    assert.ok(copy.nodes.every((n) => !f.nodes.some((o) => o.id === n.id)))
    assert.ok(copy.panels.every((p) => p.contents.every((c) => copy.nodes.find((n) => n.id === c.node))))
  }
  const f = alignmentFlow()
  assert.equal(duplicate(f, [f.nodes[2].id]).nodes[0].params.reference, null)
})
test('project and flow files and zip restore exactly, malformed imports rejected', () => {
  const p = demoProject()
  assert.deepEqual(parseProject(serialize(p)), p)
  assert.deepEqual(unpack(zipped(p)), p)
  assert.deepEqual(parseFlow(serialize(p.flows[0])), p.flows[0])
  assert.throws(() => parseProject('{}'))
  assert.throws(() => parseProject(serialize({ ...p, flows: [] })))
  const x = {
    SchemaVersion: 2,
    Name: '副本',
    Flows: [{ Id: 'a', Name: '主流程', Nodes: [{ Id: 'b', TypeId: 'halcon.grayscale', Parameters: {} }] }],
  }
  assert.equal(parseProject(JSON.stringify(x)).flows[0].nodes[0].kind, 'grayscale')
})
test('measurement deduplication, unit conversion, stale protection, missing samples and CSV safety', () => {
  const f = gaugeFlow(),
    r = go(f)
  assert.equal(r.verdict, 'OK')
  const study: Study = {
    reference: 18,
    standard: '=unsafe',
    field: f.nodes[3].id + ':lengthMm',
    unit: 'mm',
    signature: signature(f),
    flow: structuredClone(f),
    observations: [],
  }
  const one = observation(study, f, r, 'A')
  assert.ok(Math.abs(one.value! - 18) < 0.1)
  study.observations.push(one)
  assert.throws(() => observation(study, f, r, 'B'), /已记录/)
  study.observations.push(observation(study, f, go(f, 'error'), '缺失'))
  const a = stats(study.observations, 18)
  assert.equal(a.valid, 1)
  assert.equal(a.missing, 1)
  assert.equal(a.deviation, null)
  assert.ok(csv(study).includes("'=unsafe"))
  f.nodes[2].params.imageWidth = 100
  assert.throws(() => observation(study, f, r, 'C'), /配置/)
  assert.equal(go(f).verdict, 'ERROR')
})
test('JSON pointer and ordinal range statistics', () => {
  assert.equal(selectValue({ 'a/b': [{ 'c~': 'FOUND' }] }, '/a~1b/0/c~0'), 'FOUND')
  assert.throws(() => selectValue({}, '/missing'))
  const values = [2, 4, 6].map((value) => ({ id: 'x', seq: 1, time: '', name: '', value, reason: '' }))
  assert.deepEqual(stats(values, 3), {
    total: 3,
    valid: 3,
    missing: 0,
    mean: 4,
    bias: 1,
    deviation: 2,
    min: 2,
    max: 6,
    range: 4,
    maxError: 3,
  })
})
test('plain test nodes propagate values and log without a product decision', () => {
  const f = emptyFlow()
  const a = step('constant-text', 0, 0),
    b = step('pass-through', 0, 0),
    c = step('log-value', 0, 0)
  f.nodes = [a, b, c]
  f.edges = [wire(a.id, b.id, 'text', 'input'), wire(b.id, c.id, 'output', 'value')]
  const r = go(f)
  assert.equal(r.verdict, '未配置')
  assert.ok(r.logs.some((t) => t.includes('Hello HALCON')))
})

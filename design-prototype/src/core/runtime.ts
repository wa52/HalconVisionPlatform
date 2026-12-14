import {
  type Frame,
  type Flow,
  type Step,
  type Reference,
  getStep,
  upstream,
  ports,
  type Run,
  type Scenario,
} from './model'
import {
  current,
  currentRun,
  read,
  set,
  notify,
  showError,
  openTemplate,
  chooseNode,
  navigate,
  change,
  flowOf,
} from './store'
import { archiveEntry, inputFrame, runDemo, type Round } from './engine'
import { addArchive } from './storage'
import { referenceKey, signature, validate, ancestors } from './graph'

let timer: ReturnType<typeof setTimeout> | undefined
let generation = 0
let committing = false
function options(s = read()): Round {
  const indexes: Record<string, number> = {}
  for (const n of flowOf(s).nodes) indexes[n.id] = s.cursors[n.id + ':' + n.params.path] || 0
  return {
    seq: s.seq + 1,
    assets: s.assets,
    scenario: s.scenario,
    archive: s.project.archive.enabled,
    camera: s.camera.connected ? s.camera.adapter + '/' + s.camera.device : undefined,
    indexes,
  }
}
export function previewFrame(
  f: Flow,
  n: Step | undefined,
  run: Run | undefined,
  opts = options(),
): Frame | undefined {
  if (!n) return
  if (run) return run.results.find((r) => r.id === n.id)?.frame
  if (opts.scenario === 'error') return
  const allowed = ancestors(f, n.id)
  if (!allowed.size) return
  const part = {
    ...f,
    nodes: f.nodes.filter((x) => allowed.has(x.id)),
    edges: f.edges.filter((e) => allowed.has(e.target)),
    tasks: [],
    regions: [],
  }
  if (n.kind === 'image-read' || n.kind === 'camera-capture') {
    try {
      return inputFrame(n, opts)
    } catch {
      return
    }
  }
  const result = runDemo(part, opts)
  return result.results.find((r) => r.id === n.id)?.frame
}
export function teachTemplate(n: Step) {
  const f = current(),
    s = read()
  if (s.phase !== 'idle') return notify('请先停止运行', 'error')
  const src = upstream(f, n.id)
  if (!src) return notify('请将上游图像连接到快捷匹配', 'error')
  const edge = f.edges.find((e) => e.target === n.id && e.to === 'image')
  if (ports(src).find((p) => p.id === edge?.from)?.annotated) return notify('请连接未标注的单帧图像', 'error')
  const run = currentRun(s)
  const frame = previewFrame(f, src, run)
  if (
    !frame ||
    frame.annotated ||
    (!run && (s.assets[String(getStep(f, frame.origin)?.params.path)]?.length || 0) > 1&&s.staged[frame.origin]!==frame.key)
  )
    return notify('请先在读取图像节点中指定当前帧，不能默认使用目录首图', 'error')
  openTemplate(n)
  set({ draw: { ...read().draw!, templateFrame: frame.key } })
}
export function teachPosition(n: Step) {
  const f = current(),
    run = currentRun(read()),
    match = upstream(f, n.id, 'poses'),
    src = upstream(f, n.id)
  const poseResult = run?.results.find((r) => r.id === match?.id)
  const input = run?.results.find((r) => r.id === src?.id)?.frame
  const poses = poseResult?.outputs.poses as
    { Column: number; Row: number; AngleDegrees: number }[] | undefined
  const frame = poseResult?.frame
  if (
    match?.kind !== 'quick-match' ||
    !frame ||
    !input ||
    input.annotated ||
    frame.annotated ||
    !poses ||
    poses.length !== 1 ||
    input.origin !== frame.origin ||
    input.space !== frame.space ||
    input.key !== frame.key ||
    frame.width !== input.width ||
    frame.height !== input.height
  )
    return notify('请接入同帧原图和可信位姿，单次运行后再设置基准', 'error')
  const v: Reference = {
    matchId: match.id,
    row: poses[0].Row,
    column: poses[0].Column,
    angle: poses[0].AngleDegrees,
    at: new Date().toISOString(),
    width: input.width,
    height: input.height,
    signature: referenceKey(f, n.id),
  }
  change((flow) => {
    getStep(flow, n.id)!.params.reference = v
  })
  notify('基准已设置，请重新运行', 'ok')
}
export function runtimeIssue(message: string, node?: string) {
  if (node) chooseNode(node, true)
  set({ phase: 'idle', active: '', progress: 0, dock: 'problems', activity: '运行已阻止' })
  notify(message, 'error')
}
export function start(loop = false) {
  if (!read().open || read().phase !== 'idle') return
  const token = ++generation
  const round = () => {
    if (token !== generation) return
    const s = read(),
      f = flowOf(s),
      opts = options(s),
      p = s.project
    const match = f.nodes.find(
      (n) => n.enabled && n.kind === 'quick-match' && (!n.params.templateImage || !n.params.templateRoi),
    )
    if (match) {
      set({ phase: 'idle', draw: undefined })
      chooseNode(match.id)
      teachTemplate(match)
      if (read().draw) notify('先在当前上游图像上绘制固定模板，本轮已暂停')
      return
    }
    const issues = validate(f)
    if (issues.length) {
      runtimeIssue(issues[0].message, issues[0].node)
      return
    }
    const camera = f.nodes.find((n) => n.kind === 'camera-capture' && n.enabled)
    if (camera && opts.camera !== camera.params.interface + '/' + camera.params.device) {
      runtimeIssue('请连接与采集节点一致的演示相机', camera.id)
      set({ settingsTab: '相机采集' })
      navigate('settings')
      return
    }
    const sources = f.nodes.filter((n) => n.kind === 'image-read' && n.enabled)
    if (
      loop &&
      !camera &&
      !sources.some(
        (n) =>
          !String(n.params.path).startsWith('local:') || (s.assets[String(n.params.path)]?.length || 0) > 1,
      )
    ) {
      runtimeIssue('连续运行需要示例序列、图像文件夹或已连接的演示相机')
      return
    }
    const next = { ...s.cursors }
    for (const n of sources) {
      const files = s.assets[String(n.params.path)]
      if (!files || files.length < 2) continue
      const key = n.id + ':' + n.params.path
      if ((next[key] || 0) >= files.length) {
        next[key] = 0
        opts.indexes![n.id] = 0
        if (!loop) {
          set({ cursors: next })
          notify('序列已结束，下次从第一张开始')
          return
        }
      }
      next[key] = (next[key] || 0) + 1
    }
    const run = runDemo(f, opts)
    const count = run.results.length
    set({
      phase: loop ? 'loop' : 'single',
      draw: undefined,
      archiveError: '',
      seq: run.seq,
      progress: 0,
      activity: loop ? '连续运行中' : '单次运行中',
    })
    let i = 0
    const tick = () => {
      if (token !== generation) return
      if (i < count) {
        set({ active: run.results[i].id, progress: (i + 1) / (count + 1) })
        i++
        timer = setTimeout(tick, Math.max(24, Math.min(190, 640 / Math.max(1, count))))
        return
      }
      void finish()
    }
    const finish = async () => {
      if (token !== generation) return
      const times =
        run.state === '成功'
          ? [...(read().timings[run.signature] || []), run.ms].slice(-100)
          : read().timings[run.signature] || []
      set((s) => ({
        runs: { ...s.runs, [f.id]: run },
        active: '',
        progress: 1,
        timings: { ...s.timings, [run.signature]: times },
        cursors: run.state === '成功' ? next : s.cursors,
        staged:{},
      }))
      let archiveError = ''
      if (p.archive.enabled) {
        committing = true
        try {
          if (opts.scenario === 'archiveError') throw Error('演示存储不可写')
          const entry = archiveEntry(p, f, run)
          await addArchive(entry)
          if (token === generation) set((s) => ({ archive: [entry, ...s.archive] }))
        } catch (error) {
          archiveError = '归档失败 · ' + (error as Error).message
          notify(archiveError + '，已保留本轮结果', 'error')
        } finally {
          committing = false
        }
      }
      if (token !== generation) return
      const again = loop && run.state === '成功' && !archiveError && read().phase !== 'stopping'
      const changed = run.signature !== signature(current())
      const activity =
        archiveError ||
        (changed
          ? '配置已更改，待重新运行'
          : run.state === '成功'
            ? again
              ? '连续运行中'
              : '运行完成'
            : '执行失败')
      set({ phase: again ? 'loop' : 'idle', archiveError, activity, progress: again ? 1 : 0 })
      if (again) timer = setTimeout(()=>{
        try{round()}catch(e){stop();showError(e)}
      }, 750)
      else if (run.errors.length) notify(run.errors[0], 'error')
    }
    tick()
  }
  try {
    round()
  } catch (e) {
    stop()
    showError(e)
  }
}
export function stop() {
  if (read().phase === 'idle') return
  if (committing) {
    set({ phase: 'stopping', activity: '正在完成本轮归档' })
    return
  }
  ++generation
  clearTimeout(timer)
  const s = read(),
    f = flowOf(s)
  if (s.active) {
    const incomplete: Run = {
      id: crypto.randomUUID(),
      flowId: f.id,
      signature: signature(f),
      at: new Date().toISOString(),
      scenario: s.scenario,
      seq: s.seq,
      state: '已取消',
      verdict: f.tasks.length ? 'ERROR' : '未配置',
      ms: 0,
      errors: ['本轮已取消，不形成合格结论'],
      logs: ['用户停止运行'],
      tasks: [],
      results: [],
    }
    set({ runs: { ...s.runs, [s.flowId]: incomplete } })
  }
  set({ phase: 'idle', active: '', progress: 0, activity: '已停止' })
  notify('运行已停止')
}
export function setScenario(scenario: Scenario) {
  if (read().phase !== 'idle') return
  const s = read()
  if (s.scenario === scenario) return
  set({ scenario, draw: undefined, archiveError:'', runs: {}, activity: '样本已切换，待运行' })
}

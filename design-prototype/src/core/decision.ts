import { type Flow, type Result, type TaskResult, type Rule, type Verdict,type Run,ports,valueText } from './model'

export function selectValue(v: unknown, pointer: string) {
  if (!pointer) return v
  if (!pointer.startsWith('/')) throw Error('字段路径缺少 /')
  for (const raw of pointer.slice(1).split('/')) {
    const token = raw.replaceAll('~1', '/').replaceAll('~0', '~')
    if (v == null || typeof v !== 'object' || !Object.hasOwn(v, token)) throw Error('找不到字段 ' + pointer)
    v = (v as Record<string, unknown>)[token]
  }
  return v
}
export function accepts(r: Rule, v: unknown): boolean {
  switch (r.kind) {
    case 'NumberRange':
      if (
        typeof v !== 'number' ||
        !Number.isFinite(v) ||
        !Number.isFinite(r.min) ||
        !Number.isFinite(r.max) ||
        r.min > r.max
      )
        throw Error('数值或上下限无效')
      return v >= r.min && v <= r.max
    case 'TextEquals':
      if (typeof v !== 'string' || !r.expected.trim()) throw Error('文本无效')
      return v === r.expected
    case 'BooleanTrue':
      if (typeof v !== 'boolean') throw Error('需要布尔值')
      return v
    case 'DetectionDecision':
      if (v !== 'OK' && v !== 'NOT_DETECTED' && v !== 'DETECTED_NG') throw Error('检测判定缺失或未知')
      return v === 'OK'
    case 'MatchStatus':
      if (v !== 'MATCH_OK' && v !== 'NOT_FOUND') throw Error('定位结果不可信')
      return v === 'MATCH_OK'
    default:
      throw Error('未知的规则')
  }
}
export function expectation(r: Rule) {
  return {
    NumberRange: r.min + ' – ' + r.max,
    TextEquals: r.expected,
    BooleanTrue: 'true',
    DetectionDecision: 'OK',
    MatchStatus: 'MATCH_OK',
  }[r.kind]
}
export function decide(flow: Flow, results: Result[], failed: boolean) {
  const tasks = flow.tasks.map((task): TaskResult => {
    const item: TaskResult = {
      id: task.id,
      name: task.name,
      required: task.required,
      verdict: 'OK',
      reasons: [],
      values: [],
    }
    const error = (message: string) => {
      item.verdict = 'ERROR'
      item.reasons.push(message)
    }
    if (!task.enabled) {
      if (task.required) error('必检项已禁用')
      else {
        item.verdict = '已跳过'
        item.reasons.push('可选项已禁用')
      }
      return item
    }
    if (!task.members.length || !task.rules.length) error('分支或规则为空')
    for (const id of task.members) {
      const row = results.find((n) => n.id === id)
      if (!row || row.state !== '成功') error(row?.error || '节点未完成')
      else if (
        row.kind === 'quick-match' &&
        !['MATCH_OK', 'NOT_FOUND'].includes(String((row.outputs.status as { Code: string })?.Code))
      )
        error('匹配质量不可信')
    }
    for (const rule of task.rules) {
      const row = results.find((n) => n.id === rule.node)
      if (!row || row.state !== '成功' || !task.members.includes(rule.node)) {
        error('规则来源未完成')
        item.values.push('—')
        continue
      }
      try {
        const value = selectValue(row.outputs[rule.port], rule.pointer)
        item.values.push(valueText(value))
        if (!accepts(rule, value)) {
          if (item.verdict !== 'ERROR') item.verdict = 'NG'
          const missed=row.marks.filter(m=>m.tone==='bad'&&m.label).map(m=>m.label!.split('  ')[0])
          const issue=rule.kind==='DetectionDecision'?(value==='NOT_DETECTED'?(missed.length?missed.slice(0,5).join('、')+' 未检出':'检出数量未达要求'):'检出 NG 类别')
            :rule.kind==='MatchStatus'?'没有可信匹配'
            :rule.kind==='NumberRange'&&rule.min===rule.max?'实际 '+valueText(value)+'，要求 '+rule.min
            :valueText(value)+' 不符合 '+expectation(rule)
          item.reasons.push(row.name+' · '+issue)
        }
      } catch (err) {
        error((err as Error).message)
        if (item.values.length < task.rules.indexOf(rule) + 1) item.values.push('—')
      }
    }
    if (!item.reasons.length) item.reasons.push('全部规则满足')
    return item
  })
  const verdict: Verdict = !tasks.length
    ? '未配置'
    : failed ||
        !tasks.some((t) => t.required && t.verdict !== '已跳过') ||
        tasks.some((t) => t.verdict === 'ERROR')
      ? 'ERROR'
      : tasks.some((t) => t.required && t.verdict === 'NG')
        ? 'NG'
        : 'OK'
  return { tasks, verdict }
}

/** Display only. The evaluator always tests the original scalar, never this rounded text. */
export function ruleReadings(f:Flow,run:Run,t:TaskResult){
  const task=f.tasks.find(a=>a.id===t.id)
  return (task?.rules||[]).map((rule,i)=>{
    const node=f.nodes.find(n=>n.id===rule.node)
    const row=run.results.find(r=>r.id===rule.node)
    const port=node&&ports(node).find(p=>p.id===rule.port)
    const unit=port?.unit?' '+port.unit:''
    const raw=t.values[i]??'—'
    let current=raw,expected=expectation(rule)
    const interval=(a:number,b:number)=>a===b?String(a):a+' – '+b
    if(rule.kind==='NumberRange'){
      current=raw==='—'?raw:raw+unit
      expected=interval(rule.min,rule.max)+unit
    }
    if(rule.kind==='DetectionDecision'&&rule.pointer==='/Code'){
      const count=row?.outputs.count
      if(node?.kind==='object-detection'&&typeof count==='number'){
        current=count+' 个'
        expected=interval(Number(node.params.minimumCount),Number(node.params.maximumCount))+' 个'
        if(node.params.expectedClass&&node.params.expectedClass!=='$roi')expected+=' '+String(node.params.expectedClass)
      }else{
        current=row?.state==='成功'?row.summary:raw
        expected='检测通过'
      }
    }
    if(rule.kind==='MatchStatus'&&rule.pointer==='/Code'){
      current=row?.summary||raw
      expected='可信位姿'
    }
    return {id:rule.id,current,expected,detail:(node?.name||'')+' · '+rule.port+rule.pointer+' = '+raw+'  /  '+expectation(rule)}
  })
}

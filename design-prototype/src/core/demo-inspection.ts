import {
  type Rect,
  type Mark,
  type Region,
  type Step,
  contains,
  rectOf,
  type Reference,
  type Flow,
  type Frame,
} from './model'
import { locations, width, height, demoModels } from './fixtures'
import { referenceKey } from './graph'

export type Values = Record<string, unknown>
export interface Simulated {
  summary: string
  outputs: Values
  marks?: Mark[]
}
export const status = (Code: string, Message: string) => ({ Code, Message })
const box = (x: number, y: number, r: number) => ({ x: x - r, y: y - r, w: r * 2, h: r * 2 })
export const knownInserts = locations.map(([x, y], i) => ({
  x,
  y,
  i,
  confidence: [0.981, 0.964, 0.976, 0.992, 0.958, 0.987][i],
}))
export function deepLearning(n: Step, regions: Region[], missing: boolean): Simulated {
  const p = n.params
  if (!p.modelPackage) throw Error('请选择演示模型配置')
  if (!demoModels[n.kind]?.includes(String(p.modelPackage))) throw Error('仅登记了外部模型名称，未加载权重。请选择演示模型后运行。')
  if (p.ngClassPrefix === '') throw Error('NG 类别前缀不能为空')
  const modelInfo = {
    model: p.modelPackage,
    device: String(p.deviceRuntime).toUpperCase(),
    index: p.deviceIndex,
    mode: '模拟输出，不加载模型',
  }
  const marks: Mark[] = []
  const rois: Region[] = regions.length
    ? regions
    : [{ x: 0, y: 0, w: width - 1, h: height - 1, id: 'all', name: '全图', enabled: true }]
  const codeOf = (codes: string[]) =>
    codes.includes('NOT_DETECTED') ? 'NOT_DETECTED' : codes.includes('DETECTED_NG') ? 'DETECTED_NG' : 'OK'
  const prefix = String(p.ngClassPrefix).toLowerCase()
  const entries = rois.map((r) => ({
    RoiId: r.id,
    RoiName: r.name,
    Bounds: rectOf(r),
    hits: knownInserts.filter((v) => contains(r, v.x, v.y)),
    InferenceMilliseconds: 2.58,
  }))
  if (n.kind === 'object-detection') {
    const roiResults = entries.map(({ hits, ...info }) => {
      const ExpectedClass = p.expectedClass === '$roi' ? info.RoiName : String(p.expectedClass)
      const Candidates = hits
        .filter((v) => !missing || v.i !== 1)
        .map(({ x, y, i, confidence }) => ({
          ClassId: i,
          ClassName: String(p.modelPackage).includes('by position') ? 'P' + (i + 1) : 'Insert',
          Confidence: confidence,
          Bounds: box(x, y, 51),
          position: i + 1,
        }))
        .sort((a, b) => b.Confidence - a.Confidence)
        .slice(0, Number(p.maxDetections))
      const Objects = Candidates.filter(
        (v) =>
          v.Confidence >= Number(p.minimumConfidence) &&
          (!ExpectedClass || ExpectedClass === v.ClassName || v.ClassName.toLowerCase().startsWith(prefix)),
      )
      const ng = Objects.filter((v) => v.ClassName.toLowerCase().startsWith(prefix)).length
      const code = ng
        ? 'DETECTED_NG'
        : Objects.length >= Number(p.minimumCount) && Objects.length <= Number(p.maximumCount)
          ? 'OK'
          : 'NOT_DETECTED'
      for (const h of hits) {
        const item = Objects.find((v) => v.position === h.i + 1)
        if (!item && code === 'OK') continue
        marks.push({
          type: 'rect',
          rect: item?.Bounds || box(h.x, h.y, 55),
          tone: !item ? 'bad' : item.ClassName.toLowerCase().startsWith(prefix) ? 'info' : 'ok',
          label: 'P' + (h.i + 1) + (item ? '  ' + (item.Confidence * 100).toFixed(1) + '%' : '  未检出'),
        })
      }
      const Decision = status(
        code,
        code === 'OK' ? 'OK · 检出 ' + Objects.length + ' 个' : ng ? '检出 NG' : '未检出或数量异常',
      )
      return { ...info, ExpectedClass, Candidates, Objects, Decision }
    })
    const objects = roiResults.flatMap((v) => v.Objects),
      code = codeOf(roiResults.map((v) => v.Decision.Code))
    const summary =
      objects.length +
      ' 个目标 · ' +
      (code === 'OK' ? '数量正常' : code === 'DETECTED_NG' ? '检出 NG' : '数量异常')
    return {
      summary,
      marks,
      outputs: {
        objects,
        count: objects.length,
        roiResults,
        decision: status(code, summary),
        status: status('COMPLETED', '执行完成'),
        modelInfo,
      },
    }
  }
  if (n.kind === 'classification') {
    const roiResults = entries.map(({ hits, ...info }) => {
      const bad = missing && hits.some((h) => h.i === 1)
      const Confidence = bad ? 0.953 : 0.987
      const ClassName = bad ? 'NG_Missing' : 'Normal'
      const low = Confidence < Number(p.minimumConfidence)
      const code = low ? 'NOT_DETECTED' : ClassName.toLowerCase().startsWith(prefix) ? 'DETECTED_NG' : 'OK'
      const Message = low ? '未检出' : code === 'OK' ? 'OK' : '检出 NG'
      marks.push({
        type: 'rect',
        rect: info.Bounds,
        tone: low ? 'bad' : code === 'OK' ? 'ok' : 'info',
        label: info.RoiName + '  ' + Message,
      })
      return {
        ...info,
        ClassId: bad ? 1 : 0,
        ClassName,
        Confidence,
        Scores: [
          { ClassName, Confidence },
          { ClassName: bad ? 'Normal' : 'NG_Missing', Confidence: 1 - Confidence },
        ],
        Decision: status(code, Message),
        Status: status(low ? 'LOW_CONFIDENCE' : 'CLASSIFIED', Message),
      }
    })
    const one = roiResults.length === 1 ? roiResults[0] : null
    const code = codeOf(roiResults.map((v) => v.Decision.Code))
    const summary =
      roiResults.filter((r) => r.Decision.Code === 'OK').length + ' / ' + roiResults.length + ' 区正常'
    return {
      summary,
      marks,
      outputs: {
        roiResults,
        decision: status(code, summary),
        classId: one?.ClassId ?? null,
        className: one?.ClassName ?? null,
        scores: one?.Scores ?? null,
        confidence: one?.Confidence ?? null,
        status: one?.Status ?? null,
        roi: one?.Bounds ?? null,
        modelInfo,
      },
    }
  }
  const roiResults = entries.map(({ hits, ...info }, index) => {
    const area = 5980
    const allowed =
      !String(p.backgroundClassIds).split(',').includes('1') &&
      (!p.targetClassIds || String(p.targetClassIds).split(',').includes('1'))
    const items = hits.filter(
      (h) =>
        (!missing || h.i !== 1) && allowed && area >= Number(p.minimumArea) && area <= Number(p.maximumArea),
    )
    for (const item of items)
      marks.push({ type: 'circle', rect: box(item.x, item.y, 47), tone: 'ok', label: info.RoiName,maskIndex:index+1 })
    return {
      ...info,
      ImageIndex: index + 1,
      Count: items.length,
      Area: items.length * area,
      Status: status('SEGMENTED', '区域已分割'),
      Objects: items.map((v) => ({ ClassId: 1, Row: v.y, Column: v.x, Area: area })),
    }
  })
  const count = roiResults.reduce((s, v) => s + v.Count, 0),
    area = roiResults.reduce((s, v) => s + v.Area, 0)
  return {
    summary: count + ' 个区域 · ' + area + ' px²',
    marks,
    outputs: {
      count,
      area,
      roiResults,
      objects: roiResults.flatMap((r) => r.Objects),
      classes: [{ ClassId: 1, Area: area }],
      modelInfo,
      status: status('SEGMENTED', '执行完成'),
      roi: roiResults.length === 1 ? roiResults[0].Bounds : null,
      regions: roiResults.map((r) => r.Bounds),
      mask: { count: roiResults.length, name: '逐区域类别掩膜' },
    },
  }
}

export function match(n: Step, roi: Rect | undefined, ambiguous: boolean): Simulated {
  const p = n.params
  const template = p.templateRoi as Rect
  if (!p.templateImage || !template) throw Error('请先绘制模板')
  const pose = {
    Row: template.y + template.h / 2,
    Column: template.x + template.w / 2,
    AngleDegrees: 0,
    Score: 0.976,
  }
  const candidates = ambiguous ? [pose, { ...pose, Column: pose.Column + 15, Score: 0.967 }] : [pose]
  const raw = candidates.filter((v) => !roi || contains(roi, v.Column, v.Row))
  const allowed = p.acceptanceRoi as Rect
  const qualified = raw.filter((v) => v.Score >= Number(p.minimumScore))
  let code = 'MATCH_OK',
    message = '匹配可信'
  const reject = (key: string, reason: string) => {
    code = key
    message = reason
  }
  if (Number(p.timeoutMs) < 9) reject('TIMEOUT', '搜索超时')
  else if (String(p.templateImage).startsWith('external:'))
    reject('MODEL_INVALID', '原模板不可在原型复用，请重新绘制')
  else if (
    raw.length >= Math.max(Number(p.candidateLimit), Number(p.maximumMatches) + 1) ||
    qualified.length > Number(p.maximumMatches)
  )
    reject('AMBIGUOUS', '候选数量存在歧义')
  else if (qualified.length !== Number(p.maximumMatches)) reject('NOT_FOUND', '未达到精确期望数量')
  else if (
    (allowed && !contains(allowed, pose.Column, pose.Row)) ||
    Number(p.angleStart) > 0 ||
    Number(p.angleStart) + Number(p.angleExtent) < 0
  )
    reject('OUT_OF_RANGE', '位姿超出允许范围')
  else if (ambiguous && Number(p.minimumScoreGap) >= 0.009) reject('AMBIGUOUS', '竞争评分过近')
  const ok = code === 'MATCH_OK',
    matches = ok ? qualified : []
  const marks: Mark[] = ok ? [{ rect: template, type: 'rect', label: '基准特征  0.976', tone: 'ok' }] : []
  const state = status(code, message)
  return {
    summary: ok ? '评分 0.976 · 0.00°' : message,
    marks,
    outputs: {
      matches,
      acceptedMatches: matches,
      rawCandidates: raw,
      rejectReason: ok ? null : message,
      poses: matches,
      imageResults: [{ ImageIndex: 1, Matches: matches, RawCandidates: raw, Status: state }],
      row: ok ? pose.Row : null,
      column: ok ? pose.Column : null,
      angle: ok ? 0 : null,
      score: ok ? pose.Score : null,
      count: matches.length,
      status: state,
      timing: { ModelMilliseconds: 1.31, SearchMilliseconds: 8.34, EvaluationMilliseconds: 0.11 },
      modelInfo: { identity: p.templateImage },
      overlay: marks,
    },
  }
}
export function correction(f: Flow, n: Step, frame: Frame, input: Values): Simulated {
  const r = n.params.reference as Reference | null
  const poses = input.poses as { Row: number; Column: number; AngleDegrees: number }[] | undefined
  if (!poses || poses.length !== 1) throw Error('定位未得到唯一可信位姿，已阻止矫正')
  if (!r) throw Error('请使用本轮匹配位姿设置基准')
  if (
    r.matchId !== f.edges.find((e) => e.target === n.id && e.to === 'poses')?.source ||
    r.signature !== referenceKey(f, n.id) ||
    r.width !== frame.width ||
    r.height !== frame.height
  )
    throw Error('示教基准已过期，请重新设置')
  const dy = r.row - poses[0].Row,
    dx = r.column - poses[0].Column,
    angle = r.angle - poses[0].AngleDegrees
  if (
    n.params.limitMotion &&
    (Math.hypot(dx, dy) > Number(n.params.maximumTranslation) ||
      Math.abs(angle) > Number(n.params.maximumRotation))
  )
    throw Error('位姿超出限制')
  if (dx || dy || angle) throw Error('仅演示同位基准，需在本轮重新示教')
  const eye = [1, 0, 0, 0, 1, 0]
  return {
    summary: '已对齐 · 基准空间',
    outputs: {
      offsets: { dx, dy, angle },
      validRegion: { x: 0, y: 0, w: width - 1, h: height - 1 },
      transform: { CurrentToReference: eye, ReferenceToCurrent: eye },
      status: status('CORRECTED', '对齐基准'),
    },
  }
}

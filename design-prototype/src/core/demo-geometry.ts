import { type Step, type Rect, type Frame, type Mark, contains } from './model'
import { type Simulated, type Values, status, knownInserts } from './demo-inspection'
import { bore, locations } from './fixtures'
interface Point {
  x: number
  y: number
}
interface Line {
  a: Point
  b: Point
}
interface Circle {
  Column: number
  Row: number
  Radius: number
  Diameter: number
  Circumference: number
}
function connect(a: Point, b: Point, label = ''): Mark {
  return { type: 'line', rect: { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y }, label, tone: 'guide' }
}
function pointOnLine(p: Point, l: Line, finite: boolean) {
  const dx = l.b.x - l.a.x,
    dy = l.b.y - l.a.y
  let t = ((p.x - l.a.x) * dx + (p.y - l.a.y) * dy) / (dx * dx + dy * dy)
  if (finite) t = Math.min(1, Math.max(0, t))
  return { x: l.a.x + t * dx, y: l.a.y + t * dy }
}
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const center = (c: Circle) => ({ x: c.Column, y: c.Row })
const labelLength = (x: number) => x.toFixed(2) + ' px'
export function primitives(n: Step, bounds: Rect | undefined, missing: boolean, seq: number): Simulated {
  const p = n.params
  const r = bounds || bore
  const marks: Mark[] = []
  const isCircle = n.kind === 'circle-find'
  if (!bounds) throw Error('请绘制矩形搜索范围')
  if (p.showSearchRegion) marks.push({ type: 'rect', rect: r, tone: 'guide', dashed: true })
  const ok = Number(p.measureThreshold) < 100 && Number(p.minScore) <= 0.974
  if (isCircle) {
    const ref = Number(p.referenceRadius) || Math.min(r.w, r.h) * 0.41
    const cx = r.x + r.w / 2,
      cy = r.y + r.h / 2
    const candidates = [
      [765, 503, 179.96],
      ...locations.map(([x, y], i) => [x, y, i === 1 && missing ? 38 : 48]),
    ]
    const picked = candidates
      .filter(([x, y]) => contains(r, x, y))
      .sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy))[0]
    const [x, y, base] = picked || [0, 0, 0]
    const radius = base + Math.sin(seq * 1.73) * 0.22
    if (
      !picked ||
      !ok ||
      radius < Number(p.minimumRadius) ||
      radius > Number(p.maximumRadius) ||
      Math.abs(ref - radius) > Number(p.searchHalfWidth) ||
      Number(p.maximumResidual) < 0.18
    ) {
      return {
        marks,
        summary: '未找到圆',
        outputs: {
          count: 0,
          score: null,
          diameter: null,
          circle: null,
          edgePoints: [],
          status: status('CIRCLE_NOT_FOUND', '未找到圆'),
        },
      }
    }
    const circle: Circle = {
      Row: y,
      Column: x,
      Radius: radius,
      Diameter: 2 * radius,
      Circumference: Math.PI * 2 * radius,
    }
    const edgePoints = Array.from({ length: Math.min(512, Number(p.numMeasures)) }, (_, i) => {
      const a = (i * 2 * Math.PI) / Number(p.numMeasures)
      return { Row: y + radius * Math.sin(a), Column: x + radius * Math.cos(a) }
    })
    if (p.showFittedCircle)
      marks.push({
        type: 'circle',
        rect: { x: x - radius, y: y - radius, w: 2 * radius, h: 2 * radius },
        label: 'Ø ' + labelLength(circle.Diameter),
      })
    if (p.showDiagnostics)
      for (const pt of edgePoints)
        marks.push({ type: 'point', rect: { x: pt.Column, y: pt.Row, w: 0, h: 0 }, tone: 'guide' })
    return {
      summary: 'Ø ' + labelLength(circle.Diameter),
      marks,
      outputs: {
        circle,
        score: 0.974,
        diameter: circle.Diameter,
        residualRms: 0.18,
        count: 1,
        edgePoints,
        status: status('CIRCLE_FOUND', '已找到圆'),
        overlay: marks,
      },
    }
  }
  if (!ok)
    return {
      summary: '未找到直线',
      marks,
      outputs: {
        line: null,
        lines: [],
        count: 0,
        score: null,
        length: null,
        angle: null,
        status: status('NOT_FOUND', '未找到直线'),
      },
    }
  const hor = p.lineOrientation === 'horizontal' || (p.lineOrientation === 'auto' && r.w >= r.h)
  const a = { x: hor ? r.x : r.x + r.w / 2, y: hor ? r.y + r.h / 2 : r.y }
  const b = { x: hor ? r.x + r.w : a.x, y: hor ? a.y : r.y + r.h }
  const length = distance(a, b)
  const points = Array.from({ length: Math.min(512, Number(p.numMeasures)) }, (_, i) => {
    const t = (i + 0.5) / Number(p.numMeasures)
    return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
  })
  if (p.showFittedLine) marks.push(connect(a, b, labelLength(length)))
  for (const pt of points) {
    if (p.showEdgePoints || p.showDiagnostics) marks.push({ type: 'point', rect: { ...pt, w: 0, h: 0 } })
    if (p.showMeasureRegions || p.showDiagnostics)
      marks.push({
        type: 'rect',
        rect: { x: pt.x - (hor ? 3 : 12), y: pt.y - (hor ? 12 : 3), w: hor ? 6 : 24, h: hor ? 24 : 6 },
        tone: 'guide',
      })
  }
  return {
    marks,
    summary: labelLength(length) + ' · ' + (hor ? '0°' : '90°'),
    outputs: {
      line: { a, b },
      lines: [{ a, b }],
      edgePoints: points,
      angle: hor ? 0 : 90,
      score: 0.974,
      length,
      count: 1,
      overlay: marks,
      status: status('FOUND', '已找到直线'),
    },
  }
}

export function measure(n: Step, input: Values, frame: Frame): Simulated {
  const p = n.params
  if (n.kind === 'pixel-scale') {
    if (frame.corrected || frame.annotated) throw Error('标定需要未矫正的未标注原图')
    if (p.imageWidth !== frame.width || p.imageHeight !== frame.height)
      throw Error('当前原图尺寸与标定不一致')
    if (!p.confirmed || Number(p.referencePixels) > Math.hypot(frame.width - 1, frame.height - 1))
      throw Error('标准长度或成像条件无效')
    const mmPerPixel = Number(p.referenceMillimeters) / Number(p.referencePixels)
    if (!Number.isFinite(mmPerPixel) || mmPerPixel <= 0) throw Error('标定比例必须为有限正数')
    return {
      summary: mmPerPixel.toFixed(5) + ' mm/px',
      outputs: {
        mmPerPixel,
        calibration: { mmPerPixel, width: frame.width, height: frame.height },
        status: status('PIXEL_SCALE_READY', '比例已配置'),
      },
    }
  }
  if (n.kind === 'length-to-mm') {
    const scale = input.calibration as { mmPerPixel: number }
    if (frame.corrected || frame.annotated || !scale?.mmPerPixel) throw Error('长度与标定必须来自同帧原图')
    if (input.pixels == null)
      return {
        summary: '长度缺失',
        outputs: { lengthMm: null, status: status('LENGTH_MISSING', '上游未测得长度') },
      }
    const lengthMm = Number(input.pixels) * scale.mmPerPixel
    if (!Number.isFinite(lengthMm)) throw Error('长度换算溢出')
    return {
      summary: lengthMm.toFixed(4) + ' mm',
      outputs: {
        lengthMm,
        result: { ...input, lengthMm },
        status: status('LENGTH_CONVERTED', '已换算为毫米'),
      },
    }
  }
  const marks: Mark[] = []
  let data: Values, summary: string, code: string
  if (n.kind === 'circle-pair-measure') {
    const a = input.circleA as Circle,
      b = input.circleB as Circle
    if (!a || !b) throw Error('缺少同帧圆几何')
    const x = center(a),
      y = center(b),
      d = distance(x, y)
    const boundaryDistance = Math.max(0, d - a.Radius - b.Radius, Math.abs(a.Radius - b.Radius) - d)
    const dx = (y.x - x.x) / (d || 1),
      dy = (y.y - x.y) / (d || 1)
    if (p.showCenterLine) marks.push(connect(x, y, labelLength(d)))
    if (p.showBoundaryLine && d > a.Radius + b.Radius)
      marks.push(
        connect(
          { x: x.x + a.Radius * dx, y: x.y + a.Radius * dy },
          { x: y.x - b.Radius * dx, y: y.y - b.Radius * dy },
        ),
      )
    data = { centerDistance: d, boundaryDistance }
    summary = '圆心距 ' + labelLength(d)
    code = 'CIRCLE_PAIR_MEASURED'
  } else if (n.kind === 'line-circle-measure') {
    const c = input.circle as Circle,
      l = input.line as Line
    if (!c || !l) throw Error('缺少同帧直线或圆')
    const foot = pointOnLine(center(c), l, false)
    const d = distance(center(c), foot),
      signedClearance = d - c.Radius
    if (p.showNormal) marks.push(connect(center(c), foot, labelLength(d)))
    if (p.showBoundaryLine && signedClearance > 0)
      marks.push(
        connect(foot, {
          x: foot.x + ((c.Column - foot.x) * signedClearance) / d,
          y: foot.y + ((c.Row - foot.y) * signedClearance) / d,
        }),
      )
    data = { centerToLine: d, boundaryToLine: Math.max(0, signedClearance), signedClearance, foot }
    summary =
      '净距 ' +
      labelLength(signedClearance) +
      (distance(foot, pointOnLine(foot, l, true)) > 0.001 ? ' · 延长线' : '')
    code = 'LINE_CIRCLE_MEASURED'
  } else {
    const a = input.lineA as Line,
      b = input.lineB as Line
    if (!a || !b) throw Error('缺少两条同帧线段')
    const candidates = [
      [a.a, pointOnLine(a.a, b, true)],
      [a.b, pointOnLine(a.b, b, true)],
      [b.a, pointOnLine(b.a, a, true)],
      [b.b, pointOnLine(b.b, a, true)],
    ]
    const angle = (a.a.x === a.b.x) === (b.a.x === b.b.x) ? 0 : 90
    if (angle === 90) {
      const vertical = a.a.x === a.b.x ? a : b,
        horizontal = vertical === a ? b : a
      const pt = { x: vertical.a.x, y: horizontal.a.y }
      if (
        distance(pt, pointOnLine(pt, vertical, true)) + distance(pt, pointOnLine(pt, horizontal, true)) <
        0.001
      )
        candidates.push([pt, pt])
    }
    const pair = candidates.sort((x, y) => distance(x[0], x[1]) - distance(y[0], y[1]))[0]
    const d = distance(pair[0], pair[1])
    if (p.showLines) marks.push(connect(a.a, a.b), connect(b.a, b.b))
    if (p.showConnector) marks.push(connect(pair[0], pair[1], labelLength(d)))
    data = { angle, segmentDistance: d, closest: pair }
    summary = labelLength(d) + ' · ' + angle + '°'
    code = 'LINE_PAIR_MEASURED'
  }
  return {
    summary,
    marks,
    outputs: { ...data, overlay: marks, measurement: { ...input, ...data }, status: status(code, summary) },
  }
}

export function regionOps(n: Step, roi: Rect | undefined, missing: boolean, input: Values): Simulated {
  const p = n.params
  const items = knownInserts
    .filter((v) => (!roi || contains(roi, v.x, v.y)) && (!missing || v.i !== 1))
    .map((h) => ({
      Area: 1274 + h.i * 17,
      Row: h.y,
      Column: h.x,
      Width: 42,
      Height: 41,
      Circularity: 0.919 + h.i * 0.009,
      AspectRatio: 42 / 41,
    }))
  let objects = (Array.isArray(input.region) ? (input.region as typeof items) : items).filter(
    (h) => !roi || contains(roi, h.Column, h.Row),
  )
  if (n.kind === 'blob-analysis') {
    objects = objects.filter(
      (v) =>
        v.Area >= Number(p.minimumArea) &&
        v.Area <= Number(p.maximumArea) &&
        v.Circularity >= Number(p.minimumCircularity) &&
        v.Circularity <= Number(p.maximumCircularity) &&
        v.AspectRatio >= Number(p.minimumAspectRatio) &&
        v.AspectRatio <= Number(p.maximumAspectRatio),
    )
    if (p.sortBy === 'area-desc') objects.sort((a, b) => b.Area - a.Area)
    if (p.sortBy === 'column') objects.sort((a, b) => a.Column - b.Column)
    if (p.sortBy === 'row') objects.sort((a, b) => a.Row - b.Row)
    if (p.maximumObjects) objects = objects.slice(0, Number(p.maximumObjects))
  } else if (n.kind === 'threshold' && (Number(p.minimum) > 36 || Number(p.maximum) < 20)) objects = []
  const marks: Mark[] = objects.map((h, i) => ({
    type: 'circle',
    rect: { x: h.Column - 22, y: h.Row - 22, w: 44, h: 44 },
    label: n.kind === 'blob-analysis' ? '#' + (i + 1) : undefined,
  }))
  const count = objects.length,
    area = objects.reduce((v, o) => v + o.Area, 0)
  return n.kind === 'blob-analysis'
    ? { summary: count + ' 个连通域', marks, outputs: { count, objects, regions: objects } }
    : {
        summary: area.toLocaleString('en-US') + ' px²',
        marks,
        outputs: { area, region: objects, ...(n.kind === 'region-morphology' ? { count } : {}) },
      }
}

import {
  type Flow,
  type Project,
  type Rect,
  type Region,
  type Step,
  type TaskRegion,
  type Task,
  type Rule,
  emptyFlow,
  makeContent,
  newRule,
  step,
  uid,
  wire,
} from './model'
import { referenceKey } from './graph'

export const demoModels:Record<string,string[]>={'object-detection':['FL-06 / Brass Insert','FL-06 / Insert by position'],'classification':['FL-06 / Finish'],'semantic-segmentation':['FL-06 / Surface']}
export const width = 1536,
  height = 1024
export const bore = { x: 547, y: 282, w: 438, h: 440 }
export const flange = { x: 248, y: 2, w: 1038, h: 1015 }
export const locations = [
  [965, 171],
  [1152, 500],
  [968, 834],
  [566, 835],
  [380, 500],
  [565, 170],
]
export const baseName = 'FL-06_001.png'
export const defectName = 'FL-06_002.png'
export const sampleSha = [
  '7AF5D2E2EC104B4DA32A63005AEDB71ECBDB81753E8E8C6A1127C9E0FC810B16',
  '8DAB110F2F998BD0E02E0AD11FDD53E42AB1C7BD223269270BA74D4896E1B338',
]
export const locationRegions = (): Region[] =>
  locations.map(([x, y], i) => ({
    x: x - 77,
    y: y - 76,
    w: 154,
    h: 152,
    name: 'P' + (i + 1),
    id: uid(),
    enabled: true,
  }))
export const scenarioNames = {
  normal: '完整件',
  missing: '缺少嵌件',
  error: '取像失败',
  ambiguous: '定位歧义',
  cycle: '交替样本',
  archiveError: '归档失败',
}
const source = (y: number) => step('image-read', 0, y, '读取图像', { path: baseName })
const scale = (x: number, y: number) =>
  step('pixel-scale', x, y, '比例标定', {
    referencePixels: 500,
    referenceMillimeters: 25,
    imageWidth: width,
    imageHeight: height,
    confirmed: true,
  })
function task(
  f: Flow,
  name: string,
  from: Step,
  bounds: Rect,
  regionName: string,
  nodes: Step[],
  overrides: Partial<Rule> = {},
  required = true,
) {
  const region: TaskRegion = {
    ...bounds,
    id: uid(),
    enabled: true,
    source: from.id,
    port: 'image',
    name: regionName,
  }
  const t: Task = {
    id: uid(),
    name,
    region: region.id,
    required,
    enabled: true,
    members: nodes.map((n) => n.id),
    rules: [{ ...newRule(nodes.at(-1)), ...overrides }],
  }
  f.regions.push(region)
  f.tasks.push(t)
}
function panel(f: Flow, base: Step, overlays: Step[]) {
  f.panels.push({
    id: uid(),
    name: '工件全景',
    contents: [
      makeContent(
        base,
        overlays.map((n) => n.id),
      ),
    ],
  })
}
export function inspectionFlow() {
  const f = emptyFlow('端面检测')
  const input = source(156)
  const gray = step('grayscale', 272, 0)
  const circle = step('circle-find', 544, 0, '内孔查找', {
    roi: bore,
    referenceRadius: 180,
    measureThreshold: 24,
    searchHalfWidth: 22,
    minScore: 0.82,
  })
  const detector = step('object-detection', 392, 156, '嵌件检测', {
    modelPackage: 'FL-06 / Brass Insert',
    minimumConfidence: 0.85,
    expectedClass: 'Insert',
    minimumCount: 6,
    maximumCount: 6,
    maxOverlap: 0.35,
    maxDetections: 12,
  })
  const threshold = step('threshold', 272, 312, '二值化', { minimum: 0, maximum: 38 })
  const blob = step('blob-analysis', 544, 312, 'Blob 分析', {
    minimumArea: 800,
    maximumArea: 2400,
    minimumCircularity: 0.7,
    sortBy: 'column',
  })
  f.nodes = [input, gray, detector, threshold, circle, blob]
  f.edges = [
    wire(input.id, gray.id),
    wire(gray.id, circle.id),
    wire(input.id, detector.id),
    wire(input.id, threshold.id),
    wire(threshold.id, blob.id, 'region', 'region'),
  ]
  task(f, '嵌件齐套', input, flange, '嵌件环带', [detector])
  task(f, '内孔直径', gray, bore, '中心孔', [circle], {
    kind: 'NumberRange',
    port: 'diameter',
    pointer: '',
    min: 356,
    max: 362,
  })
  task(
    f,
    '螺孔计数',
    input,
    { x: 259, y: 45, w: 1015, h: 905 },
    '螺孔阵列',
    [threshold, blob],
    { min: 6, max: 6 },
    false,
  )
  panel(f, input, [detector, circle])
  return f
}
export function gaugeFlow() {
  const f = emptyFlow('孔径测量')
  const input = source(88),
    circle = step('circle-find', 267, 0, '内孔查找', {
      roi: bore,
      referenceRadius: 180,
      searchHalfWidth: 25,
    }),
    cal = scale(267, 176)
  const mm = step('length-to-mm', 534, 88, '内径换算')
  f.nodes = [input, circle, cal, mm]
  f.edges = [
    wire(input.id, circle.id),
    wire(input.id, cal.id),
    wire(circle.id, mm.id, 'diameter', 'pixels'),
    wire(cal.id, mm.id, 'calibration', 'calibration'),
  ]
  task(f, '孔径公差', input, bore, '量规测量区', [circle, mm], { min: 17.9, max: 18.1 })
  panel(f, input, [circle, mm])
  f.panels[0].contents[0].layers[1].fields = ['lengthMm']
  return f
}
export function alignmentFlow() {
  const f = emptyFlow('定位复检')
  const input = source(118)
  const match = step('quick-match', 276, 0, '快捷匹配', {
    templateImage: 'sample:fixed-notch',
    templateRoi: { x: 700, y: 2, w: 141, h: 102 },
    minimumScore: 0.8,
  })
  const align = step('position-correction', 553, 118)
  const detection = step('object-detection', 830, -46, '六区复检', {
    modelPackage: 'FL-06 / Insert by position',
    expectedClass: '$roi',
    minimumConfidence: 0.8,
    rois: locationRegions(),
  })
  const classify = step('classification', 830, 118, '外观分类', {
    modelPackage: 'FL-06 / Finish',
    rois: locationRegions(),
    minimumConfidence: 0.7,
  })
  const seg = step('semantic-segmentation', 830, 282, '轮廓分割', {
    modelPackage: 'FL-06 / Surface',
    rois: locationRegions(),
    targetClassIds: '1',
  })
  f.nodes = [input, match, align, detection, classify, seg]
  f.edges = [
    wire(input.id, match.id),
    wire(input.id, align.id),
    wire(match.id, align.id, 'poses', 'poses'),
    ...[detection, classify, seg].map((n) => wire(align.id, n.id)),
  ]
  const rect = match.params.templateRoi as Rect
  align.params.reference = {
    signature: referenceKey(f, align.id),
    matchId: match.id,
    width,
    height,
    row: rect.y + rect.h / 2,
    column: rect.x + rect.w / 2,
    angle: 0,
    at: '2026-11-28T07:50:00Z',
  }
  panel(f, align, [detection])
  return f
}
export function demoProject(): Project {
  const main = inspectionFlow()
  return {
    id: 'demo-flange',
    name: 'FL-06 精密法兰',
    defaultId: main.id,
    flows: [main, gaugeFlow(), alignmentFlow()],
    archive: { enabled: true, directory: '法兰检测记录' },
  }
}

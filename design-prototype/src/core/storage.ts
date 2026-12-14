import { createStore, get, set, promisifyRequest, setMany, type UseStore } from 'idb-keyval'
import { type Project, type RecordEntry, type Asset, uid } from './model'
import { serialize, parseProject } from './documents'
let db: UseStore
const store = () => (db ??= createStore('hv-design-v1', 'snapshots'))
interface Saved {
  id: string
  name: string
  date: string
}
export async function saveProject(p: Project) {
  const meta: Saved = { id: p.id, name: p.name, date: new Date().toISOString() }
  await setMany(
    [
      ['project:' + p.id, serialize(p)],
      ['last', p.id],
      ['meta:' + p.id, meta],
    ],
    store(),
  )
}
export async function loadSaved(id?: string) {
  const key = id || (await get<string>('last', store()))
  const data = key && (await get<string>('project:' + key, store()))
  if (data) return parseProject(data)
}
export async function listSaved() {
  const metadata = await store()<Saved[]>('readonly', (s) =>
    promisifyRequest(s.getAll(IDBKeyRange.bound('meta:', 'meta:\uffff'))),
  )
  return metadata.sort((a, b) => b.date.localeCompare(a.date))
}
export async function addArchive(item: RecordEntry) {
  await set('archive:' + item.projectId + ':' + item.run.id, item, store())
}
export async function readArchive(p: Project) {
  const prefix = 'archive:' + p.id + ':'
  const items = await store()<RecordEntry[]>('readonly', (s) =>
    promisifyRequest(s.getAll(IDBKeyRange.bound(prefix, prefix + '\uffff'))),
  )
  return items.filter((v) => v.projectId === p.id).sort((a, b) => b.run.at.localeCompare(a.run.at))
}
/** Persist synthetic rows separately so their identities and timestamps survive reloads. */
export async function sampleLedger(projectId:string,create:(before:number)=>RecordEntry[],before:number){
  const key='sample-ledger:'+projectId
  const found=await get<RecordEntry[]>(key,store())
  if(found)return found
  const rows=create(before)
  await set(key,rows,store())
  return rows
}
export async function readAssets(p: Project) {
  const keys = [
    ...new Set(
      p.flows.flatMap((f) =>
        f.nodes
          .filter((n) => n.kind === 'image-read' && String(n.params.path).startsWith('local:'))
          .map((n) => String(n.params.path)),
      ),
    ),
  ]
  const assets: Record<string, Asset[]> = {}
  for (const path of keys) {
    const files = await get<StoredImage[]>('file:' + path, store())
    if (files?.length) assets[path] = files.map((f) => ({ ...f, url: URL.createObjectURL(f.blob) }))
  }
  return assets
}
type StoredImage = Omit<Asset, 'url'> & { blob: Blob }
export async function importImages(selected: File[]) {
  const files = selected
    .filter(
      (f) =>
        /\.(png|jpe?g|webp|bmp)$/i.test(f.name) &&
        (!f.webkitRelativePath || f.webkitRelativePath.split('/').length === 2),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
  if (!files.length) throw Error('请选择本层目录内的 PNG、JPG、WebP 或 BMP 图像')
  if (files.length > 200 || files.reduce((v, f) => v + f.size, 0) > 200 * 1024 * 1024)
    throw Error('单次预览最多 200 张、合计 200 MB')
  const data: StoredImage[] = []
  for (const file of files) {
    const bitmap = await createImageBitmap(file)
    const { width, height } = bitmap
    bitmap.close()
    if (width * height > 50000000) throw Error('单张图像最多 5000 万像素')
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
    const sha = Array.from(new Uint8Array(digest), (n) => n.toString(16).toUpperCase().padStart(2, '0')).join(
      '',
    )
    data.push({ name: file.name, key: uid(), width, height, sha, blob: file })
  }
  const path = 'local:' + uid() + '/' + (files[0].webkitRelativePath.split('/')[0] || files[0].name)
  await set('file:' + path, data, store())
  return { path, files: data.map((f) => ({ ...f, url: URL.createObjectURL(f.blob) })) }
}
export function releaseAssets(assets: Record<string, Asset[]>) {
  for (const a of Object.values(assets).flat()) URL.revokeObjectURL(a.url)
}

import {test as base,expect,type Page,type Locator} from '@playwright/test'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'

export const test=base.extend<{app:Page}>({
  app:async({page},use)=>{
    const faults:string[]=[],external:string[]=[]
    page.on('pageerror',e=>faults.push(e.message))
    page.on('console',msg=>{if(msg.type()==='error')faults.push(msg.text())})
    page.on('request',r=>{if(/^https?:/i.test(r.url()))external.push(r.url())})
    await page.goto(pathToFileURL(resolve('dist/index.html')).href)
    await expect(page.locator('.instrument')).toHaveCount(6)
    await page.evaluate(()=>document.fonts.ready.then(()=>true))
    await expect(page.locator('.statusbar .verdict')).toContainText('OK')
    await use(page)
    expect.soft(faults,'运行时错误').toEqual([])
    expect.soft(external,'离线交付不得请求外部资源').toEqual([])
  }
})
export {expect}
export const btn=(root:Page|Locator,name:string)=>root.getByRole('button',{name,exact:true})
export const nav=(page:Page,name:string)=>btn(page.locator('.rail'),name).click()
export async function popup(page:Page,control:string,name:string){
  await page.locator('.'+control+'>button').click()
  await btn(page.locator('.popup'),name).click()
}
export const project=(p:Page,name:string)=>popup(p,'file-menu',name)
export const flow=(p:Page,name:string)=>popup(p,'flow-menu',name)
export const scenario=(p:Page,name:string)=>popup(p,'demo-menu',name)
export const node=(p:Page,kind:string)=>p.locator('[data-step="'+kind+'"]')
export const box=async (l:Locator)=>{
  await expect(l).toBeVisible()
  const rect=await l.boundingBox()
  if(!rect)throw new Error('未找到可见元素')
  return rect
}
export const center=async(l:Locator)=>{
  const b=await box(l)
  return {x:b.x+b.width/2,y:b.y+b.height/2}
}
export async function drag(p:Page,element:Locator,dx:number,dy:number){
  const a=await center(element)
  await p.mouse.move(a.x,a.y);await p.mouse.down()
  await p.mouse.move(a.x+dx,a.y+dy,{steps:11});await p.mouse.up()
}
export async function link(p:Page,left:Locator,right:Locator){
  const a=await center(left),b=await center(right)
  await p.mouse.move(a.x,a.y);await p.mouse.down()
  await p.mouse.move(b.x,b.y,{steps:20});await p.mouse.up()
}
export async function enter(l:Locator,value:string){
  await l.fill(value);await l.press('Enter')
}
export async function nameDialog(page:Page,value:string){
  const d=page.locator('dialog')
  await d.locator('input:not([type=checkbox])').fill(value)
  await d.locator('button[type=submit]').click()
  await expect(d).toHaveCount(0)
}
export async function once(p:Page){
  await btn(p,'单次运行').click()
  await expect(btn(p,'单次运行')).toBeEnabled()
}
export async function add(page:Page,kind:string){
  const libraryItem=page.locator('[data-kind="'+kind+'"]')
  const amount=await node(page,kind).count()
  await libraryItem.dblclick()
  await expect(node(page,kind)).toHaveCount(amount+1)
}

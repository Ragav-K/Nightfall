import assert from 'node:assert/strict'
import {launch,button,capture} from './launch.mjs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import express from 'express'
import {attach} from '../server/transport.ts'
import {History} from '../server/history.ts'
import {setTimeout as sleep} from 'node:timers/promises'
const server=createServer(express().use(express.static('dist')))
const io=attach(server,new History(true))
server.listen(0,'127.0.0.1')
await once(server,'listening')
const browser=await launch()
const phone={width:390,height:844},wide={width:844,height:390}
let me,page
const errors=[]
const wait=async fn=>{
  for(let i=0;i<100;i++){
    if(fn())return
    await sleep(50)
  }
  throw Error('Timeout '+fn)
}
try{
  page=await browser.newPage({isMobile:true,hasTouch:true,viewport:phone})
  page.setDefaultTimeout(14000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('websocket',ws=>ws.on('framereceived',({payload})=>{
    if(typeof payload==='string'&&payload.startsWith('42["state",')){
      const state=JSON.parse(payload.slice(2))[1]
      me=state?.players.find(p=>p.id===state.me)
    }
  }))
  await page.goto('http://127.0.0.1:'+server.address().port)
  await page.locator('.nf-online').waitFor()
  await capture(page,'phone-home')
  await button(page,'Character').tap()
  assert.equal(await page.locator('.nf-portraits img').count(),12)
  await page.getByTitle('Nomad').tap()
  await page.locator('.nf-tryon canvas').waitFor()
  await capture(page,'phone-cast')
  await page.setViewportSize(wide)
  await capture(page,'wide-cast')
  await button(page,'Save character').tap()
  await button(page,'Play').tap()
  await button(page,'Start match').waitFor()
  await button(page,'Match rules').tap()
  for(let i=0;i<2;i++)await page.getByTitle('Increase Player limit').tap()
  await button(page,'Apply rules').tap()
  for(let i=6;i<12;i++)await button(page,'Add bot').tap()
  await page.locator('.nf-seat').nth(11).waitFor()
  await capture(page,'wide-lobby')
  assert.equal(me.avatar,11)
  await button(page,'Start match').tap()
  await page.locator('.nf-stick-look').waitFor()
  const cdp=await page.context().newCDPSession(page)
  const fingers=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  for(const [size,name] of [[wide,'wide'],[phone,'phone'],[{width:667,height:320},'compact']]){
    await page.setViewportSize(size)
    await sleep(350)
    const canvas=await page.locator('.nf-world canvas').boundingBox()
    assert.equal(canvas.width,size.width)
    assert.equal(canvas.height,size.height)
    const points=await page.locator('.nf-stick').evaluateAll(sticks=>sticks.map((el,id)=>{
      const r=el.getBoundingClientRect()
      return {x:r.x+r.width/2,y:r.y+r.height/2,id:id+1,fill:getComputedStyle(el).backgroundColor}
    }))
    assert.equal(points.length,2)
    assert.ok(points.every(p=>p.fill==='rgba(0, 0, 0, 0)'))
    const [a,b]=points.map(({x,y,id})=>({x,y,id}))
    await fingers('touchStart',[a,b])
    const yaw=me.yaw
    await fingers('touchMove',[{...a,y:a.y-62},{...b,x:b.x+38}])
    await wait(()=>me.sprint&&Math.abs(me.yaw-yaw)>.04)
    await capture(page,name+'-night')
    await fingers('touchEnd')
    await wait(()=>!me.moving&&!me.sprint)
    await button(page,'Toggle crouch').tap()
    await wait(()=>me.crouch)
    await button(page,'Toggle crouch').tap()
    await wait(()=>!me.crouch)
    await button(page,'Swap shoulder').tap()
    await page.locator('.nf-radar').tap()
    await page.locator('.nf-guide').waitFor()
    await capture(page,name+'-guide')
    await page.locator('.nf-session .nf-icon').first().tap()
    await page.locator('.nf-stick-look').waitFor()
    console.log(name,'multi-touch, release, crouch, shoulder and map passed')
  }
  assert.deepEqual(errors,[])
} catch(e){
  console.error(errors)
  if(page)await capture(page,'mobile-error').catch(()=>{})
  throw e
} finally{await browser.close();await io.close()}

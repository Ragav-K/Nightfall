import {MapManager} from '../shared/maps.ts'
import assert from 'node:assert/strict'
import {setTimeout as sleep} from 'node:timers/promises'
import {launch,button,capture} from './launch.mjs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import express from 'express'
import {attach} from '../server/transport.ts'
import {History} from '../server/history.ts'

const http=createServer(express().use(express.static('dist')))
const io=attach(http,new History(true))
http.listen(0,'127.0.0.1')
await once(http,'listening')
let browser,page,me,state
const errors=[]
const mobile=process.argv.includes('--mobile')
const wait=async (fn,label)=>{
  const start=Date.now()
  while(!fn()){
    if(Date.now()-start>7500)throw Error('Waiting for '+label)
    await sleep(30)
  }
}
try {
  browser=await launch()
  for(const map of MapManager.list()){
    state=me=undefined
    page=await browser.newPage(mobile?{isMobile:true,hasTouch:true,deviceScaleFactor:2,viewport:{width:844,height:390}}:{viewport:{width:1152,height:720}})
    page.setDefaultTimeout(30000)
    page.on('pageerror',err=>errors.push(err.message))
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
    page.on('websocket',ws=>ws.on('framereceived',({payload})=>{
      if(typeof payload==='string'&&payload.startsWith('42["state",')){
        state=JSON.parse(payload.slice(2))[1]
        me=state?.players.find(q=>q.id===state.me)
      }
    }))
    await page.goto('http://127.0.0.1:'+http.address().port)
    await page.locator('.nf-online').waitFor()
    await button(page,'Play').click()
    await page.locator('.nf-preview').click()
    await page.locator('.nf-map-list button').filter({hasText:map.name}).click()
    await button(page,'Select map').click()
    await wait(()=>state?.settings.map===map.id,map.name)
    await button(page,'Start match').click()
    await page.locator('.nf-night').waitFor()
    await page.getByLabel('Third-person view of '+map.name).waitFor()
    const start=me.z
    await page.keyboard.down('w')
    await wait(()=>me.z<start-.5,'walking')
    await page.keyboard.up('w')
    if(mobile){
      await page.locator('.nf-stick-look').waitFor()
      const pixels=await page.locator('.nf-world canvas').evaluate(c=>c.width*c.height)
      assert.ok(pixels>0&&pixels<=640000)
    }
    await capture(page,(mobile?'mobile-':'')+map.id)
    assert.deepEqual(errors,[])
    console.log(map.name,'passed')
    await page.close()
  }
} catch(error){
  console.error(errors)
  throw error
} finally {
  await browser?.close()
  await io.close()
}

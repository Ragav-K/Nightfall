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
const wait=async (fn,label)=>{
  const start=Date.now()
  while(!fn()){
    if(Date.now()-start>7500)throw Error('Waiting for '+label)
    await sleep(30)
  }
}
try {
  browser=await launch()
  page=await browser.newPage({viewport:{width:1152,height:720}})
  page.setDefaultTimeout(12000)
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
  await button(page,'How to Play').click()
  await page.locator('.nf-keys').waitFor()
  await page.keyboard.press('Escape')
  await button(page,'Settings').click()
  await button(page,'low').click()
  await button(page,'Done').click()
  await button(page,'Play').click()
  await button(page,'Match rules').click()
  await page.getByTitle('Increase Player limit').click({clickCount:2})
  await button(page,'Apply rules').click()
  await wait(()=>state?.settings.maxPlayers===12,'twelve seats')
  for(let i=6;i<12;i++)await button(page,'Add bot').click()
  await wait(()=>state.players.length===12,'eleven bots')
  await button(page,'Start match').click()
  await page.locator('.nf-night').waitFor()
  await capture(page,'full-room')
  assert.equal(state.players.filter(p=>p.bot).length,11)
  console.log('12 seats loaded')
  async function hold(k,until){
    await page.keyboard.down(k)
    try{await wait(until,k)}finally{await page.keyboard.up(k)}
  }
  await hold('Control',()=>me.crouch)
  await wait(()=>!me.crouch,'stand')
  await page.keyboard.press('z')
  await wait(()=>me.crouch,'toggle crouch')
  await page.keyboard.press('z')
  await wait(()=>!me.crouch,'toggle stand')
  await page.keyboard.press('v')
  // Approach slowly so a delayed snapshot cannot carry us past the locker.
  await page.keyboard.down('Control')
  await wait(()=>me.crouch,'slow approach')
  await hold('a',()=>me.x<=-4.95)
  await page.keyboard.up('Control')
  await wait(()=>!me.crouch,'stand before sprint')
  await sleep(160)
  assert.ok(Math.abs(me.x+5.25)<.55,'aligned with locker before sprint')
  await page.keyboard.down('Shift')
  await hold('s',()=>me.z>=25.3&&!me.moving)
  assert.ok(me.z<25.6,'sprinting into locker stops before its face')
  await page.keyboard.up('Shift')
  await wait(()=>state.stamina<100,'sprint drain')
  await page.locator('.nf-prompts').getByText(/Locker/).first().waitFor()
  await page.keyboard.press('c')
  await wait(()=>me.hidden,'hide')
  await capture(page,'hidden')
  await page.keyboard.press('c')
  await wait(()=>!me.hidden,'unhide')
  await hold('w',()=>me.z<=18.6&&!me.moving)
  assert.ok(me.z>18.38,'the reception desk stopped forward motion')
  await capture(page,'counter-stop')
  await page.locator('.nf-prompts').getByText(/Admission ledger/).waitFor()
  await page.keyboard.press('e')
  await wait(()=>state.evidence.length>0,'evidence')
  await page.keyboard.press('m')
  await page.locator('.nf-notes').getByText(/register lists/).waitFor()
  await capture(page,'ledger')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Tab')
  await page.locator('.nf-roster').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.nf-roster').waitFor({state:'hidden'})
  await page.keyboard.press('Escape')
  await button(page.locator('.nf-d-settings'),'Leave room').click()
  await button(page.locator('.nf-d-leave'),'Leave room').click()
  await button(page,'Play').waitFor()
  assert.deepEqual(errors,[])
  console.log('Settings, crouch, sprint, locker, ledger, evidence, roster and leave passed.')
} catch(error) {
  console.error(errors,me)
  if(page)await capture(page,'controls-failure').catch(()=>{})
  throw error
} finally {
  await browser?.close()
  await io.close()
}


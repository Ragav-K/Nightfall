import assert from 'node:assert/strict'
import {setTimeout as sleep} from 'node:timers/promises'
import {launch,button,capture} from './launch.mjs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import express from 'express'
import {attach} from '../server/transport.ts'
import {History} from '../server/history.ts'

// Real, isolated browser profiles. Use the built client and the normal transport.
// Observe the messages the browser actually receives without a privileged test API.
const host=createServer(express().use(express.static('dist')))
const io=attach(host,new History(true))
host.listen(0,'127.0.0.1')
await once(host,'listening')
const url='http://127.0.0.1:'+host.address().port
const errors=[]
const names=['Rowan','Sage','Morgan','Quinn']
const states=[]
let browser
const pages=[]
const eventually=async (test,label,timeout=20000)=>{
  const end=Date.now()+timeout
  while(!test()){
    if(Date.now()>=end)throw Error('Timed out waiting for '+label)
    await sleep(120)
  }
}
async function open(i,path=''){
  const p=await browser.newPage({viewport:{width:1024,height:680}})
  pages[i]=p
  p.setDefaultTimeout(18000)
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  p.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,320))}})
  p.on('websocket',ws=>ws.on('framereceived',({payload})=>{
    if(typeof payload==='string'&&payload.startsWith('42["state",'))states[i]=JSON.parse(payload.slice(2))[1]
  }))
  await p.addInitScript(()=>localStorage.setItem('nightfall.prefs',JSON.stringify({quality:'low',muted:true})))
  await p.goto(url+path)
  await p.locator('.nf-online').waitFor({state:'attached'})
  return p
}
const all=async fn=>Promise.all(pages.map(fn))
const phase=(name,timeout)=>eventually(()=>states.length===4&&states.filter(s=>s?.phase===name).length===4,name,timeout)
try{
  browser=await launch()
  const p=await open(0)
  await button(p,'Character').click()
  const model=p.locator('.nf-tryon canvas')
  await model.waitFor()
  await model.press('ArrowRight')
  await p.getByTitle('Cycle movement').click()
  await p.getByTitle('Toggle flashlight').click()
  await p.waitForTimeout(400)
  await capture(p,'outfit')
  await p.getByTitle('Ponytail').click()
  await p.getByTitle('Cycle movement').click()
  await p.getByTitle('Reset view').click()
  await p.waitForTimeout(400)
  await capture(p,'outfit2')
  await p.getByLabel('Display name').fill(names[0])
  await p.getByTitle('Teal').click()
  await button(p,'Save character').click()
  await button(p,'Create Room').click()
  const code=await p.getByTestId('room-code').innerText()
  assert.match(code,/^[A-Z2-9]{6}$/)
  await p.locator('.nf-preview').click()
  await p.locator('.nf-map-list button').nth(1).click()
  assert.equal(await p.locator('.nf-map-show button').isDisabled(),true)
  await p.locator('.nf-map-list button').first().click()
  await button(p,'Select map').click()
  await button(p,'Match rules').click()
  for(let n=0;n<6;n++)await p.getByTitle('Decrease Night').click()
  for(let n=0;n<6;n++)await p.getByTitle('Decrease Discussion').click()
  await button(p,'Apply rules').click()
  await Promise.all([1,2,3].map(async i=>{
    const peer=await open(i,i===1?'/?room='+code:'')
    if(i!==1)await button(peer,'Join Room').click()
    const form=peer.locator('dialog')
    if(i===1)assert.equal(await form.getByLabel('Room code').inputValue(),code)
    else await form.getByLabel('Room code').fill(code)
    await form.getByLabel('Display name').fill(names[i])
    await button(form,'Join Room').click()
    await button(peer,'Ready up').click()
  }))
  await eventually(()=>states.filter(s=>s?.players.length===4&&s.settings.map==='hospital'&&s.settings.night===30).length===4,'synchronized lobby')
  console.log('4 Chrome profiles joined by invite and code. Map and settings synchronized.')
  await button(p,'Start match').click()
  await phase('reveal')
  const roles=states.map(s=>s.role)
  assert.deepEqual(roles.slice().sort(),['Bodyguard','Detective','Doctor','Mafia'])
  for(const s of states)assert.ok(s.players.every(player=>!player.role))
  await phase('night')
  await all(p=>p.locator('.nf-night').waitFor())
  await all(p=>p.locator('.nf-world canvas').waitFor())
  const self=s=>s.players.find(q=>q.id===s.me)
  const start=self(states[0]).z
  const myId=states[0].me
  await p.keyboard.down('w')
  try{
    await eventually(()=>states.every(s=>s.players.find(q=>q.id===myId).z<start-.65),'remote movement',12000)
  }finally{await p.keyboard.up('w')}
  await p.keyboard.press('f')
  await eventually(()=>states.every(s=>!s.players.find(q=>q.id===myId).flashlight),'flashlight')
  console.log('Private roles confirmed. Movement and flashlight replicated on all clients.')
  const id=states[3].me
  await pages[3].reload()
  await pages[3].locator('.nf-night').waitFor()
  assert.equal(states[3].me,id)
  assert.equal(states[3].role,roles[3])
  await p.keyboard.press('Enter')
  await button(p,'Follow me').click()
  await eventually(()=>states.every(s=>s.messages.some(m=>m.text==='Follow me')),'nearby chat')
  await p.keyboard.press('Escape')
  console.log('Reload restored identity and role. Proximity chat delivered.')
  await phase('discussion',50000)
  await button(p,'Where were you?').click()
  await eventually(()=>states.every(s=>s.messages.some(m=>m.text==='Where were you?')),'meeting chat')
  await capture(p,'discussion')
  await phase('voting',25000)
  const mafia=roles.indexOf('Mafia')
  await all(async (peer,i)=>{
    if(i===mafia)await button(peer,'Skip').click()
    else {
      await peer.locator('.nf-person').filter({hasText:names[mafia]}).click()
      await button(peer,'Vote · '+names[mafia]).click()
    }
  })
  await phase('results')
  for(const s of states)assert.equal(s.winner,'Survivors')
  await capture(p,'results')
  console.log('Meeting chat, private ballot, results and survivor victory verified.')
  await button(p,'Rematch').click()
  await phase('reveal')
  assert.ok(states.every(s=>s.players.every(q=>q.alive)&&s.messages.length===0))
  assert.deepEqual(errors,[])
  console.log('Rematch and room reset passed. No page or console errors.')
} catch(error) {
  console.error(states.map(s=>({phase:s?.phase,players:s?.players.length,settings:s?.settings?.night})))
  if(pages[0])await capture(pages[0],'failure').catch(()=>{})
  throw error
} finally {
  await browser?.close()
  await io.close()
}


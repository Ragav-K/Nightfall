import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import express from 'express'
import {Server} from 'socket.io'
import {launch,capture} from './launch.mjs'
import {Room} from '../server/room.ts'
import {Member} from '../server/rules.ts'

// Place a practice party at known fixtures. Only the test controls the
// starting coordinates. Every cue is generated through the normal Room API.
const http=createServer(express().use(express.static('dist')))
const io=new Server(http)
const [me,victim,other,last]=['Rae','Ari','Bea','Cal'].map((name,i)=>
  new Member({name,color:i?'#4cafab':'#be4957',avatar:i},'seat'+i))
const room=new Room('ACTION',me)
for(const p of [victim,other,last]){
  room.add(p)
  room.act(p,{type:'ready',ready:true},Date.now())
}
room.act(me,{type:'start'},Date.now()-7001)
room.tick(Date.now(),0)
me.role='Mafia'
for(const p of [victim,other,last]){
  p.role='Civilian'
  Object.assign(p.view,{x:0,z:22})
}
const send=()=>io.emit('state',room.snapshot(me,Date.now()))
io.on('connection',send)
http.listen(0,'127.0.0.1')
await once(http,'listening')
const browser=await launch()
try{
  const page=await browser.newPage({viewport:{width:960,height:580}})
  await page.clock.install({time:new Date()})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const setPosition=async(x,z)=>{
    Object.assign(me.view,{x,z})
    send()
    await page.waitForTimeout(450)
  }
  const turnAround=async()=>{
    for(let i=0;i<2;i++){
      await page.mouse.move(200,250)
      await page.mouse.down()
      await page.mouse.move(742,250,{steps:6})
      await page.mouse.up()
    }
  }
  const perform=async(action,kind,ms,label=kind)=>{
    const now=Date.now()
    const outcome=room.act(me,action,now)
    assert.ok(room.snapshot(me,now).cues?.some(c=>c.kind===kind),kind+' '+outcome)
    send()
    if(kind==='kill'){
      await page.locator('.nf-night').waitFor({state:'detached',timeout:6000})
      await page.clock.runFor(32)
      await page.clock.fastForward(ms)
    }else await page.waitForTimeout(ms)
    await capture(page,'action-'+label)
    await page.locator('.nf-world canvas').waitFor({timeout:3500})
  }
  Object.assign(me.view,{x:16.3,z:-12.95})
  await page.goto('http://127.0.0.1:'+http.address().port)
  await page.locator('.nf-world canvas').waitFor()
  await page.waitForTimeout(1300)
  await perform({type:'interact',id:'oxygen'},'task',560)
  await setPosition(16,16.14)
  await perform({type:'interact',id:'store-door'},'door',280)
  await setPosition(-5.45,18.6)
  await perform({type:'interact',id:'log'},'read',560)
  await setPosition(-18.9,20)
  await perform({type:'interact',id:'brass'},'pickup',370)
  await turnAround()
  await setPosition(-18.4,24.8)
  await perform({type:'interact',id:'security'},'read',550,'cctv')
  await turnAround()
  const locker=room.map.objects.find(o=>o.kind==='hide'&&o.x===-19&&o.z===27.8)
  await setPosition(locker.x,locker.z+1.25)
  await perform({type:'inspect',id:locker.id},'search',570)
  await page.waitForTimeout(700)
  await perform({type:'hide',id:locker.id},'hide',330)
  await page.waitForTimeout(800)
  await perform({type:'hide',id:locker.id},'exit',300)
  Object.assign(victim.view,{x:.55,z:7.55})
  other.role='Traitor' // force parity to check the finishing blow before results
  await setPosition(0,9)
  // Hold the final scene while the browser encodes each screenshot. A slow
  // software renderer can otherwise outlast the entire 1.58s animation.
  await page.clock.pauseAt(new Date(Date.now()+2000))
  await perform({type:'ability',target:victim.id},'kill',230)
  await page.clock.fastForward(480)
  await capture(page,'action-fall')
  assert.equal(room.phase,'results')
  await page.clock.resume()
  await page.locator('.nf-results').waitFor({timeout:6000})
  assert.deepEqual(errors,[])
  console.log('Task, door, ledger, pickup, CCTV, search, locker, exit, strike and collapse rendered.')
}finally{
  await browser.close()
  await io.close()
}

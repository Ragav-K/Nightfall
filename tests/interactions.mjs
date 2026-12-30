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
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const setPosition=async(x,z)=>{
    Object.assign(me.view,{x,z})
    send()
    await page.waitForTimeout(450)
  }
  const perform=async(action,kind,ms)=>{
    const now=Date.now()
    const outcome=room.act(me,action,now)
    assert.ok(room.snapshot(me,now).cues?.some(c=>c.kind===kind),kind+' '+outcome)
    send()
    await page.waitForTimeout(ms)
    await capture(page,'action-'+kind)
    await page.locator('.nf-world canvas').waitFor({timeout:3500})
  }
  Object.assign(me.view,{x:16.3,z:-12.95})
  await page.goto('http://127.0.0.1:'+http.address().port)
  await page.locator('.nf-world canvas').waitFor()
  await page.waitForTimeout(1300)
  await perform({type:'interact',id:'oxygen'},'task',560)
  await setPosition(16,16.14)
  await perform({type:'interact',id:'store-door'},'door',280)
  const locker=room.map.objects.find(o=>o.kind==='hide'&&o.x===-19&&o.z===27.8)
  await setPosition(locker.x,locker.z+1.25)
  await perform({type:'hide',id:locker.id},'hide',330)
  await page.waitForTimeout(800)
  await perform({type:'hide',id:locker.id},'exit',300)
  Object.assign(victim.view,{x:.55,z:7.55})
  other.role='Traitor' // force parity to check the finishing blow before results
  await setPosition(0,9)
  await perform({type:'ability',target:victim.id},'kill',230)
  await page.waitForTimeout(480)
  await capture(page,'action-fall')
  assert.equal(room.phase,'results')
  await page.locator('.nf-results').waitFor({timeout:6000})
  assert.deepEqual(errors,[])
  console.log('Task, door, locker, exit, strike and collapse rendered.')
}finally{
  await browser.close()
  await io.close()
}

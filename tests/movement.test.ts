import test from 'node:test'
import assert from 'node:assert/strict'
import { MapManager, distance, walkable, type Point } from '../shared/maps'
import { advanceMotion, separatePlayer, speeds } from '../shared/movement'
import { Member } from '../server/rules'
import { Room } from '../server/room'

const map = MapManager.get('hospital')!
const still = {x:0,z:0}
const walk = {x:0,z:-1,sprint:false,crouch:false}
const stop = {...walk, ...still}
const origin = {x:0,z:22}
const dt = 1/15

function practice() {
  const people = [0,1,2,3].map(id=>new Member({name:'Test'+id, avatar:id, color:'#cc5566'},'guest'+id))
  const [player,other] = people
  const room = new Room('CODE23',player)
  let now = 10_000
  for (const p of people.slice(1)) {
    room.add(p)
    room.act(p,{type:'ready',ready:true},now)
  }
  const tick=()=>room.tick(now+=dt*1000,dt)
  room.act(player,{type:'start'},now)
  room.tick(now+=7000,dt)
  const send=(seq:number,dir=walk)=>room.act(player,{type:'move',yaw:0,...dir,seq},now)
  return {room,player,other,tick,send,now:()=>now}
}

test('the prediction and simulation rates produce the same acceleration, braking and travel',()=>{
  const simulate=(hz:number)=>{
    let p = {...origin,velocity:still}
    for (let i=0;i<hz;i++) p=advanceMotion(map,p,p.velocity,walk,1/hz,[])
    assert.ok(distance(p,origin)<speeds.walk && distance(p,origin)>speeds.walk-.25)
    const moving = p
    for (let i=0;i<hz/3;i++) p=advanceMotion(map,p,p.velocity,stop,1/hz,[])
    assert.ok(distance(p,moving)>.05 && distance(p,moving)<.16)
    assert.deepEqual(p.velocity,still)
    return p
  }
  const authoritative = simulate(15)
  for (const hz of [30,60,120,144]) assert.ok(distance(authoritative,simulate(hz))<1e-6)
})

test('normalized diagonal walking, sprinting and crouching use separate limits',()=>{
  for (const [sprint,crouch,limit] of [[false,false,speeds.walk],[true,false,speeds.sprint],[true,true,speeds.crouch]] as const) {
    const direction = {x:1,z:-1,sprint,crouch}
    let p = {...origin,velocity:still}
    for (let frame=0;frame<6;frame++) {
      const prev=p
      p = advanceMotion(map,p,p.velocity,direction,dt,[])
      assert.ok(distance(prev,p)<=limit*dt+1e-6)
      assert.ok(Math.abs(p.velocity.x+p.velocity.z)<1e-6)
    }
    assert.ok(Math.abs(distance(p.velocity,still)-limit)<1e-6)
  }
})

test('ghost and living movement both respect the locked morgue and cancel blocked velocity',()=>{
  const direction = {...walk,x:-1,z:0,sprint:true}
  for (const ghost of [false,true]) {
    let p = {x:-2,z:-23,velocity:still}
    for (let i=0;i<40;i++) {
      p=advanceMotion(map,p,p.velocity,direction,dt,[],ghost)
      assert.ok(p.x>-3 && walkable(map,p,[]))
    }
    assert.ok(Math.abs(p.velocity.x)<1e-5)
    for (let i=0;i<5;i++) p=advanceMotion(map,p,p.velocity,direction,dt,['morgue-door'],ghost)
    assert.ok(p.x<-3)
  }
})

test('a walking player passes around an idle peer without displacement or extra speed',()=>{
  let p:Point={x:-2,z:22}, velocity=still, nearest=Infinity
  // Give the walker enough time to cover the detour at the current pace.
  for (let frame=0;frame<Math.ceil(4.5/(speeds.walk*dt));frame++) {
    const step=advanceMotion(map,p,velocity,{...walk,x:1,z:0},dt,[])
    const next=separatePlayer(map,step,[origin],dt,[],p)
    velocity=step.velocity
    nearest=Math.min(nearest,distance(next,origin))
    assert.ok(distance(next,p)<=distance(step,p)+1e-6)
    assert.ok(walkable(map,next,[]))
    p=next
  }
  assert.ok(p.x>1 && nearest>.54)
  assert.deepEqual(origin,{x:0,z:22})
})

test('only applied input is acknowledged, and stopping a session clears velocity',()=>{
  const {room,player,other,tick,send,now}=practice()
  send(9)
  assert.equal(room.snapshot(player,now()).lastMove,undefined)
  tick()
  assert.equal(room.snapshot(player,now()).lastMove,9)
  assert.equal(room.snapshot(other,now()).lastMove,undefined)
  assert.ok(player.view.vz!<0)
  send(Number.NaN)
  tick()
  assert.equal(room.snapshot(player,now()).lastMove,9)
  room.disconnect(player,now())
  const z=player.view.z
  tick()
  assert.equal(player.view.vz,0)
  assert.equal(player.view.z,z)
  assert.equal(player.view.moving,false)
})

test('hiding, search and secret passage travel cannot carry a stale movement command',()=>{
  const {room,player,other,tick,send,now}=practice()
  const locker=map.objects.find(o=>o.kind==='hide')!
  Object.assign(player.view,{x:locker.x,z:locker.z-1.4})
  Object.assign(other.view,{x:locker.x+1,z:locker.z-1.4})
  send(1,{...walk,z:1})
  tick()
  room.act(player,{type:'hide',id:locker.id},now())
  assert.equal(player.view.hidden,locker.id)
  const concealed=room.snapshot(other,now()).players.find(p=>p.id===player.id)!
  assert.equal(concealed.vz,0)
  assert.equal(concealed.vx,0)
  send(2)
  const saved=player.view.z
  other.role='Mafia'
  room.act(other,{type:'inspect',id:locker.id},now())
  for (let i=0;i<6;i++) tick()
  assert.equal(player.view.hidden,undefined)
  assert.equal(player.view.z,saved)
  const passage=map.objects.find(o=>o.id==='duct-a')!
  Object.assign(player.view,{x:passage.x+1.5,z:passage.z})
  send(3)
  tick()
  room.act(player,{type:'interact',id:passage.id},now())
  tick()
  assert.equal(distance(player.view,passage.target!),0)
  assert.equal(player.view.vz,0)
})

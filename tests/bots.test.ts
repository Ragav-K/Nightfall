import test from 'node:test'
import assert from 'node:assert/strict'
import {Room} from '../server/room'
import {Member} from '../server/rules'
import {passingPoint,playNight} from '../server/bots'
import {MapManager,walkable} from '../shared/maps'

function practice(map:string){
  const host=new Member({name:'Host',avatar:0,color:'#334455'},'guest')
  const room=new Room('BOTS01',host)
  room.act(host,{type:'settings',settings:{map}},0)
  for(let i=0;i<4;i++)room.act(host,{type:'bot'},0)
  room.act(host,{type:'start'},1000)
  const bots=room.players.slice(1)
  host.role='Mafia'
  for(const b of bots)b.role='Civilian'
  room.tick(8000,.05)
  return {room,bots,host}
}

test('two approaching bots keep to opposite sides of an open doorway',()=>{
  const {room,bots:[left,right]}=practice('hospital')
  Object.assign(left.view,{x:8,z:20,moving:true,vx:2})
  Object.assign(right.view,{x:10,z:20,moving:true,vx:-2})
  assert.equal(passingPoint(room,left.view,right.view,[right]),undefined)
  room.openDoors.push('triage-door')
  const a=passingPoint(room,left.view,right.view,[right])
  const b=passingPoint(room,right.view,left.view,[left])
  assert.ok(a&&b&&a.z-b.z>1)
  assert.ok(walkable(room.map,a,room.openDoors)&&walkable(room.map,b,room.openDoors))
  assert.equal(passingPoint(room,left.view,right.view,[]),undefined)
})

test('bots explore every location using the normal doors, interactions and movement rules',t=>{
  let seed=39
  t.mock.method(Math,'random',()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296))
  let hides=0,keys=0,opened=0
  for(const map of MapManager.list()){
    const {room,bots}=practice(map.id)
    let ran=false,walked=false
    for(let now=8100;now<=48000;now+=100){
      room.tick(now,.1)
      for(const p of bots){
        assert.ok(walkable(room.map,p.view,room.openDoors),map.id+' left the playable area')
        if(p.view.hidden)hides++
        if(p.view.sprint)ran=true
        else if(p.view.moving)walked=true
      }
    }
    assert.ok(ran&&walked,map.id+' should show varied pace')
    assert.ok(room.completed.length>0,map.id+' should make progress')
    opened+=room.openDoors.length
    keys+=bots.filter(b=>b.keys.size).length
  }
  assert.ok(opened>0,'bots should open doors')
  assert.ok(keys>0,'bots should collect keys')
  assert.ok(hides>0,'bots should take cover')
})

test('Mafia cannot track hidden players or see through walls, and wait for an isolated target',()=>{
  const {room,host,bots:[hunter,witness,a,b]}=practice('hospital')
  hunter.role='Mafia'
  host.role='Civilian'
  Object.assign(hunter.view,{x:-8,z:22})
  Object.assign(host.view,{x:-10,z:22})
  for(const other of [witness,a,b])Object.assign(other.view,{x:1,z:24,hidden:'locker'})
  playNight(room,hunter,28000)
  assert.equal(hunter.used,false)
  Object.assign(host.view,{x:-7,z:21,hidden:'locker'})
  playNight(room,hunter,29000)
  assert.equal(hunter.used,false)
  Object.assign(witness.view,{x:-6,z:21,hidden:undefined})
  host.view.hidden=undefined
  playNight(room,hunter,30000)
  assert.equal(hunter.used,false)
  witness.view.hidden='locker'
  playNight(room,hunter,33000)
  assert.equal(hunter.used,true)
  assert.equal(host.view.alive,false)
  assert.equal(hunter.command,undefined)
})

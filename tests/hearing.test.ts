import test from 'node:test'
import assert from 'node:assert/strict'
import {glanceYaw,inView,listenForSteps} from '../server/hearing'
import {Room} from '../server/room'
import {Member} from '../server/rules'

function scene(){
  const bot=new Member({name:'Listener',avatar:0,color:'#223344'})
  const runner=new Member({name:'Runner',avatar:1,color:'#334455'},'guest')
  const room=new Room('HEAR01',bot)
  room.add(runner)
  room.phase='night'
  Object.assign(runner.view,{x:2,z:3,moving:true,sprint:true})
  return {room,bot,runner}
}

test('a sprint from behind draws a brief glance without tracking or identifying the runner',()=>{
  const {room,bot,runner}=scene()
  assert.equal(inView(bot.view,runner.view),false)
  listenForSteps(room,bot,0)
  assert.equal(glanceYaw(bot,0,0),0)
  const turning=glanceYaw(bot,200,0)
  assert.equal(inView({...bot.view,yaw:glanceYaw(bot,500,0)},runner.view),true)
  runner.view.x=-2
  listenForSteps(room,bot,300)
  assert.ok(turning>0&&turning<glanceYaw(bot,500,0))
  assert.equal(glanceYaw(bot,1000,-.3),-.3)
  assert.deepEqual(bot.path,[])
  assert.equal(bot.suspect,undefined)
  assert.equal(bot.target,undefined)
  listenForSteps(room,bot,3000)
  assert.ok(glanceYaw(bot,3500,0)<0)
})

test('no reaction to quiet, stationary, hidden, absent or distant players',()=>{
  for(const patch of [{sprint:false},{crouch:true},{moving:false},{hidden:'locker'},{alive:false},{online:false},{z:7}]){
    const {room,bot,runner}=scene()
    Object.assign(runner.view,patch)
    listenForSteps(room,bot,0)
    assert.equal(glanceYaw(bot,500,0),0,JSON.stringify(patch))
  }
})

test('walls and closed doors block footsteps until the door opens',()=>{
  const {room,bot,runner}=scene()
  const yaw=-Math.PI/2
  Object.assign(bot.view,{x:8,z:17,yaw})
  Object.assign(runner.view,{x:11,z:17})
  listenForSteps(room,bot,0)
  assert.equal(glanceYaw(bot,500,yaw),yaw)
  bot.view.z=runner.view.z=20
  listenForSteps(room,bot,1000)
  assert.equal(glanceYaw(bot,1500,yaw),yaw)
  room.openDoors.push('triage-door')
  listenForSteps(room,bot,2000)
  assert.notEqual(glanceYaw(bot,2500,yaw),yaw)
})

test('a runner ahead attracts a glance only when obscured by furniture',()=>{
  const {room,bot,runner}=scene()
  runner.view.z=-3
  listenForSteps(room,bot,0)
  assert.equal(glanceYaw(bot,500,0),0)
  room.map={...room.map,obstacles:[{x:1,z:-1.5,w:1,d:1,top:2}]}
  listenForSteps(room,bot,1000)
  assert.ok(glanceYaw(bot,1500,0)>0)
})

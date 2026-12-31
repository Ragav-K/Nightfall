import test from 'node:test'
import assert from 'node:assert/strict'
import {canSee,canSeePlayer,MapManager,walkable} from '../shared/maps'
import {Room} from '../server/room'
import {Member} from '../server/rules'

const hospital=MapManager.get('hospital')!
const left={x:-6.5,z:26.15},right={x:-4,z:26.15}

test('a locker conceals a player but is still reachable as a fixture',()=>{
  const locker=hospital.objects.find(o=>o.kind==='hide'&&o.x===-5.25)!
  for(const p of [left,right]){
    assert.ok(walkable(hospital,p,[]))
    assert.ok(canSee(hospital,p,locker,[]))
  }
  assert.equal(canSeePlayer(hospital,left,right,[]),false)
  assert.equal(canSeePlayer(hospital,right,left,[]),false)
})

test('standing players see over the reception counter, crouching players can take cover',()=>{
  const a={x:-5,z:16},b={x:-5,z:18.5}
  assert.ok(canSeePlayer(hospital,a,b,[]))
  assert.equal(canSeePlayer(hospital,a,{...b,crouch:true},[]),false)
  assert.equal(canSeePlayer(hospital,{...b,crouch:true},a,[]),false)
})

test('sight follows the hospital stairs and clips at the landings',()=>{
  const top={x:0,z:-15},bottom={x:0,z:-20}
  assert.ok(canSeePlayer(hospital,top,bottom,[]))
  assert.equal(canSeePlayer(hospital,{x:0,z:0},bottom,[]),false)
  assert.equal(canSeePlayer(hospital,{x:0,z:-36},top,[]),false)
  const block={x:0,z:-19,w:1,d:.25,top:.1}
  const stairs={...hospital,obstacles:[block]}
  assert.equal(canSeePlayer(stairs,top,bottom,[]),false)
  assert.equal(canSeePlayer(stairs,bottom,top,[]),false)
  assert.ok(canSeePlayer({...stairs,id:'school'},top,bottom,[]))
  block.top=-.7
  assert.ok(canSeePlayer(stairs,top,bottom,[]))
})

test('a locker prevents targeting, position leaks and false eyewitness accounts',()=>{
  const [attacker,victim,observer,witness]=['Ivy','Ray','Sam','Lea'].map((name,avatar)=>
    new Member({name,avatar,color:'#bc3131'}))
  const room=new Room('SIGHT1',attacker)
  for(const p of [victim,observer,witness]){
    room.add(p)
    p.role='Civilian'
  }
  attacker.role='Mafia'
  room.phase='night'
  room.round=1
  room.endsAt=100000
  Object.assign(attacker.view,left)
  Object.assign(victim.view,right)
  const act=()=>room.act(attacker,{type:'ability',target:victim.id},50000)
  const target=room.snapshot(attacker,50000).players.find(p=>p.id===victim.id)!
  assert.equal(target.hidden,'concealed')
  assert.deepEqual([target.x,target.z],[0,0])
  assert.match(act()!,/visible player/)
  assert.ok(victim.view.alive&&!attacker.used)

  // Observer sees the attacker, but the victim remains behind the locker.
  Object.assign(observer.view,right,{yaw:-Math.PI/2})
  Object.assign(victim.view,left)
  Object.assign(attacker.view,{x:-6.5,z:25})
  Object.assign(witness.view,{x:-6.5,z:23.8,yaw:Math.PI})
  assert.ok(canSeePlayer(hospital,observer.view,attacker.view,[]))
  assert.equal(act(),'Target eliminated.')
  assert.equal(observer.suspect,undefined)
  assert.equal(room.snapshot(observer,50001).cues,undefined)
  assert.equal(witness.suspect,attacker.id)
  assert.ok(room.snapshot(witness,50001).cues?.some(c=>c.kind==='kill'))
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import type { Action, Role } from '../shared/types'
import { canSee, distance, MapManager, move, walkable } from '../shared/maps'
import { Room } from '../server/room'
import { deal, defaults, Member } from '../server/rules'
import { History } from '../server/history'

function create(count = 6) {
  let now = 1_000_000
  const players = Array.from({length:count},(_,i) => new Member({
    name:'User' + i, avatar:i%4, color:'#b12516',
  }, randomUUID()))
  const room = new Room('4H8DTJ',players[0])
  players.slice(1).forEach(p => room.add(p))
  const act = (p: Member,a: Action) => room.act(p,a,now)
  const state = (p: Member) => room.snapshot(p,now)
  const tick = (ms: number) => { now += ms; room.tick(now,ms/1000) }
  const advance = () => tick(room.endsAt-now)
  const start = () => {
    players.slice(1).forEach(p => act(p,{type:'ready',ready:true}))
    assert.equal(act(players[0],{type:'start'}),undefined)
    assert.equal(room.phase,'reveal')
    advance()
    assert.equal(room.phase,'night')
  }
  return {room,players,act,state,tick,advance,start}
}

function match(...roles: Role[]) {
  const game = create(roles.length)
  game.start()
  game.players.forEach((p,i) => {
    p.role = roles[i]
    Object.assign(p.view,{x:0,z:22})
  })
  return game
}

test('host rights, map availability, readiness and Mafia limits are enforced',() => {
  const {room,players:[a,b,c,d],act,state} = create(4)
  assert.ok(act(a,{type:'start'}))
  assert.ok(act(b,{type:'settings',settings:{night:30}}))
  assert.ok(act(a,{type:'settings',settings:{map:'unknown'}}))
  assert.ok(act(a,{type:'settings',settings:{roles:['Mafia']}}))
  assert.ok(act(a,{type:'settings',settings:{roles:['Doctor','Doctor']}}))
  assert.ok(act(a,{type:'settings',settings:{night:NaN}}))
  assert.equal(act(a,{type:'settings',settings:{map:'hospital',mafia:2}}),undefined)
  assert.equal(state(b).settings.map,'hospital')
  for (const p of [b,c,d]) act(p,{type:'ready',ready:true})
  assert.ok(act(b,{type:'start'}))
  assert.ok(act(a,{type:'start'}))
  act(a,{type:'settings',settings:{mafia:1}})
  assert.equal(act(a,{type:'start'}),undefined)
  assert.equal(room.phase,'reveal')
  assert.equal(new Set(room.players.map(p => p.role)).size,4)
  assert.equal(state(a).players.some(p => p.role),false)
  assert.deepEqual(state(a).allies,[])
  assert.equal(state(a).stats,undefined)
  assert.ok(state(b).role)
})

test('role packs fill all seats and never grant instant parity',() => {
  for (let n=4;n<=12;n++) for (let i=1;2*i<n;i++) {
    const roles = deal(n,{...defaults,mafia:i,roles:['Traitor','Detective','Bodyguard','Journalist','Hacker','Doctor']})
    assert.equal(roles.length,n)
    assert.equal(roles.filter(r => r === 'Mafia').length,i)
    assert.ok(2 * roles.filter(r => r === 'Mafia' || r === 'Traitor').length < n)
  }
})

test('Mafia allies, chat, detective notes and votes remain scoped to recipients',() => {
  const {players:[a,b,c,d,e,f],state,act,tick,advance} =
    match('Mafia','Mafia','Detective','Doctor','Bodyguard','Civilian')
  assert.deepEqual(state(a).allies,[b.id])
  assert.deepEqual(state(c).allies,[])
  assert.ok(act(d,{type:'chat',channel:'mafia',text:'hello'}))
  act(a,{type:'chat',channel:'mafia',text:'private'})
  assert.equal(state(b).messages.at(-1)?.text,'private')
  assert.deepEqual(state(c).messages,[])
  act(c,{type:'ability',target:a.id})
  assert.match(state(c).notes[0],/is Mafia/)
  assert.deepEqual(state(a).notes,[])
  assert.ok(state(c).cooldown > 0)
  act(c,{type:'ability',target:d.id})
  assert.equal(state(c).notes.length,1)
  tick(800)
  f.view.z = -20
  act(b,{type:'chat',channel:'nearby',text:'hello'})
  assert.equal(state(e).messages[0].text,'hello')
  assert.deepEqual(state(f).messages,[])
  advance()
  advance()
  assert.equal(act(d,{type:'chat',channel:'meeting',text:'vote'}),undefined)
  assert.equal(state(f).messages[0].text,'vote')
  advance()
  act(c,{type:'vote',target:a.id})
  assert.equal(state(c).vote,a.id)
  assert.equal(state(d).vote,undefined)
  assert.equal(state(d).players.find(p => p.id === c.id)?.voted,true)
  assert.ok(act(c,{type:'vote',target:b.id}))
  assert.equal(state(c).vote,a.id)
})

test('doctor blocks one strike, bodyguard intercepts another, ghosts cannot interact',() => {
  const {room,players:[a,b,c,d,e,f],state,act,advance} =
    match('Mafia','Mafia','Doctor','Civilian','Bodyguard','Detective')
  act(c,{type:'ability',target:d.id})
  act(e,{type:'ability',target:f.id})
  act(a,{type:'ability',target:d.id})
  assert.equal(d.view.alive,true)
  assert.equal(c.stats.protections,1)
  act(a,{type:'ability',target:e.id})
  assert.equal(e.view.alive,true)
  act(b,{type:'ability',target:f.id})
  assert.equal(e.view.alive,false)
  assert.equal(f.view.alive,true)
  assert.equal(e.stats.protections,1)
  assert.equal(b.stats.kills,1)
  assert.equal(state(f).players.find(p => p.id === e.id)?.alive,true)
  assert.ok(act(e,{type:'chat',channel:'nearby',text:'secret'}))
  assert.ok(act(e,{type:'flashlight'}))
  advance()
  assert.equal(room.phase,'morning')
  assert.match(room.announcements.at(-1)!,/Bodyguard/)
  advance()
  assert.ok(act(e,{type:'chat',channel:'meeting',text:'secret'}))
  advance()
  assert.ok(act(e,{type:'vote',target:a.id}))
  assert.ok(act(f,{type:'vote',target:e.id}))
})

test('hidden players are redacted and protected until a nearby Mafia inspection',() => {
  const {room,players:[mafia,target,doctor],state,act,tick} =
    match('Mafia','Civilian','Doctor','Detective')
  const locker = room.map.objects.find(o => o.kind === 'hide')!
  act(target,{type:'hide',id:locker.id})
  assert.equal(target.view.hidden,undefined)
  for (const p of room.players) Object.assign(p.view,{ x:locker.x,z:locker.z-1.1 })
  tick(300)
  act(target,{type:'hide',id:locker.id})
  const hidden = state(mafia).players.find(p => p.id === target.id)!
  assert.equal(hidden.hidden,'concealed')
  assert.equal(hidden.x,0)
  assert.equal(hidden.z,0)
  assert.equal(state(target).players.find(p => p.id === target.id)!.hidden,locker.id)
  assert.ok(act(mafia,{type:'ability',target:target.id}))
  assert.ok(act(doctor,{type:'inspect',id:locker.id}))
  assert.equal(target.view.hidden,locker.id)
  act(mafia,{type:'inspect',id:locker.id})
  assert.equal(target.view.hidden,undefined)
  act(mafia,{type:'ability',target:target.id})
  assert.equal(target.view.alive,false)
})

test('ties and skips avoid exile, round resets cooldown, unique vote ends match, records and rematch reset',() => {
  const {room,players:[a,b,c,d],act,state,advance} =
    match('Mafia','Doctor','Detective','Civilian')
  const history = new History(true)
  for (const p of room.players) history.profile(p)
  room.onFinish = match => history.finish(match)
  room.config.selfProtect = false
  room.config.revealRoles = false
  act(b,{type:'ability',target:b.id})
  assert.equal(b.used,false)
  act(b,{type:'ability',target:d.id})
  assert.equal(b.used,true)
  for (const ballot of [[b,a,b,a],[b,'skip','skip',a],[b,a,a,a]]) {
    advance(); advance(); advance()
    for (const [i,target] of ballot.entries()) {
      act(room.players[i],{type:'vote',target:typeof target === 'string' ? 'skip' : target.id})
    }
    advance()
    assert.equal(b.used,false)
  }
  assert.equal(room.phase,'results')
  assert.equal(room.winner,'Survivors')
  assert.equal(room.round,3)
  assert.equal(state(a).players[2].role,'Detective')
  assert.equal(history.record(b.guest!)?.wins,1)
  assert.equal(history.record(a.guest!)?.wins,0)
  assert.ok(act(b,{type:'rematch'}))
  assert.equal(act(a,{type:'rematch'}),undefined)
  assert.equal(state(b).phase,'reveal')
  assert.equal(state(a).winner,undefined)
  assert.equal(state(a).stats,undefined)
  assert.equal(state(a).players.some(p => p.role),false)
  history.close()
})

test('Mafia win at parity, Traitor assists but cannot keep Mafia alive alone',() => {
  const {room,players:[a,b,c],act,advance,state} =
    match('Mafia','Civilian','Civilian','Doctor')
  act(a,{type:'ability',target:b.id})
  advance(); advance(); advance()
  act(a,{type:'vote',target:c.id})
  advance()
  assert.equal(room.winner,'Mafia')
  assert.equal(state(a).stats![a.id].kills,1)
  act(a,{type:'lobby'})
  assert.equal(state(a).phase,'lobby')
  assert.equal(state(a).role,undefined)
  assert.equal(state(a).players.every(p => p.alive),true)
  const second = match('Mafia','Traitor','Detective','Civilian','Bodyguard')
  const [x,y] = second.players
  assert.deepEqual(second.state(y).allies,[x.id])
  assert.deepEqual(second.state(x).allies,[])
  second.advance(); second.advance(); second.advance()
  second.act(y,{type:'vote',target:x.id})
  second.advance()
  assert.equal(second.room.winner,'Survivors')
})

test('hospital objects validate distance, key gates, ducts, shared tasks, clues and security feeds',() => {
  const {room,players:[a,b,c,d],act,state,tick} =
    match('Mafia','Civilian','Hacker','Journalist')
  const object = (id: string) => room.map.objects.find(o => o.id === id)!
  function use(id: string) {
    const o = object(id)
    const offsets = [[0,1.5],[0,-1.5],[1.5,0],[-1.5,0]]
    const stand = offsets.map(([x,z]) => ({x:o.x+x,z:o.z+z})).find(p =>
      walkable(room.map,p,room.openDoors) && canSee(room.map,p,o,room.openDoors))
    assert.ok(stand)
    Object.assign(b.view,stand)
    tick(300)
    return act(b,{type:'interact',id})
  }
  act(d,{type:'ability',target:a.id})
  assert.match(state(b).announcements[0],/Verified/)
  act(b,{type:'interact',id:'brass'})
  assert.deepEqual(state(b).keys,[])
  use('morgue-door')
  assert.deepEqual(room.openDoors,[])
  use('brass')
  assert.deepEqual(state(b).keys,['brass'])
  assert.deepEqual(state(c).keys,[])
  use('morgue-door')
  assert.deepEqual(state(c).openDoors,['morgue-door'])
  use('duct-a')
  assert.equal(distance(b.view,object('duct-a').target!),0)
  for (const obj of room.map.objects.filter(o => o.kind === 'task')) use(obj.id)
  assert.equal(b.stats.tasks,6)
  assert.equal(state(c).completed.length,6)
  assert.equal(c.battery,100)
  use('log')
  assert.deepEqual(state(b).evidence,[object('log').description])
  assert.deepEqual(state(c).evidence,[])
  tick(4000)
  use('security')
  act(c,{type:'ability',target:''})
  assert.match(state(c).notes.at(-1)!,/CCTV.*N1/)
  assert.match(state(b).notes.at(-1)!,/CCTV.*N1/)
})

test('movement is rate-limited and server-resolved against walls and locked doors',() => {
  const {room,players:[a,b],act,tick} = match('Mafia','Civilian','Doctor','Detective')
  const command: Action = {type:'move',x:1,z:0,sprint:true,crouch:false,yaw:1}
  const old = a.view.x
  act(a,{...command,x:1e9})
  tick(100)
  assert.equal(a.view.x,old)
  for (let i=0;i<50;i++) act(a,command)
  tick(100)
  assert.ok(a.view.x > old && a.view.x-old < .65)
  assert.ok(a.stamina < 100)
  const map = MapManager.get('hospital')!
  const initial = {x:-2,z:-23}
  assert.ok(move(map,initial,-4,0,[]).x > -3)
  assert.ok(move(map,initial,-4,0,['morgue-door']).x < -3)
  Object.assign(a.view,initial)
  Object.assign(b.view,{x:-4,z:-23})
  act(a,{type:'ability',target:b.id})
  assert.equal(b.view.alive,true)
  assert.equal(a.used,false)
  assert.equal(room.openDoors.length,0)
})

test('authoritative bot movement uses navigable cells and actors play through an unattended practice lobby',() => {
  const {room,act,players:[owner],tick,advance} = create(1)
  for (let i=0;i<5;i++) act(owner,{type:'bot'})
  act(owner,{type:'start'})
  advance()
  const start = room.players.slice(1).map(p => ({...p.view}))
  for (let i=0;i<90;i++) tick(67)
  const bots = room.players.slice(1)
  assert.ok(bots.some((b,i) => distance(start[i],b.view) > 4))
  assert.ok(bots.every(p => walkable(room.map,p.view,room.openDoors)))
  advance(); advance()
  tick(1000)
  tick(10000)
  assert.ok(owner.messages.length > 0)
  advance()
  tick(1000)
  tick(10000)
  assert.ok(bots.every(p => p.vote))
})

test('host migrates on disconnect, reconnect preserves role, timeout forfeits living seat',() => {
  const {room,players:[a,b],state,tick} = match('Mafia','Doctor','Civilian','Detective')
  room.disconnect(a,state(a).now)
  assert.equal(room.host,b.id)
  tick(30000)
  room.reconnect(a)
  assert.equal(state(a).role,'Mafia')
  assert.equal(a.view.online,true)
  room.disconnect(a,state(a).now)
  tick(61000)
  assert.equal(a.abandoned,true)
  assert.equal(room.winner,'Survivors')
})

test('action cues require a successful interaction and preserve the hiding location',()=>{
  const {room,players:[a,b,c],act,state,tick}=match('Mafia','Civilian','Doctor','Detective')
  const door=room.map.objects.find(o=>o.id==='morgue-door')!
  Object.assign(b.view,{x:-2,z:-23})
  act(b,{type:'interact',id:door.id})
  assert.equal(state(b).cues,undefined)
  b.keys.add('brass')
  tick(300)
  act(b,{type:'interact',id:door.id})
  assert.equal(state(b).cues?.[0].kind,'door')
  assert.equal(state(a).cues,undefined)
  tick(1800)
  const locker=room.map.objects.find(o=>o.kind==='hide'&&o.name==='Locker')!
  for(const p of [a,b,c])Object.assign(p.view,{x:locker.x,z:locker.z-1.2})
  act(b,{type:'hide',id:locker.id})
  assert.equal(state(b).cues?.[0].kind,'hide')
  assert.equal(state(a).cues,undefined)
  assert.equal(state(c).cues,undefined)
  act(a,{type:'inspect',id:locker.id})
  assert.equal(state(b).cues?.[0].kind,'exit')
  assert.equal(state(a).cues?.[0].kind,'search')
  assert.equal(state(c).cues,undefined)
  tick(1800)
  assert.equal(state(b).cues,undefined)
  assert.equal(act(a,{type:'inspect',id:locker.id}),'Empty.')
  assert.equal(state(a).cues?.[0].kind,'search')
  assert.equal(state(c).cues,undefined)
  assert.equal(state(b).cues,undefined)
  Object.assign(b.view,{x:-15.5,z:20.55})
  Object.assign(c.view,{x:-14,z:20})
  act(b,{type:'interact',id:'uplink'})
  const cue=state(c).cues![0]
  assert.equal(cue.kind,'task')
  assert.ok(cue.low)
  tick(310)
  act(b,{type:'interact',id:'uplink'})
  assert.equal(state(b).cues?.[0].at,cue.at)
  Object.assign(c.view,{x:0,z:4})
  assert.equal(state(c).cues,undefined)
})

test('nearby observers see the hand motion without inheriting keys, records or evidence',()=>{
  const {players:[a,b,c],act,state,tick}=match('Mafia','Civilian','Hacker','Detective')
  for(const [id,x,z,kind,low] of [
    ['brass',-18.9,20,'pickup',true],['log',-5.45,18.6,'read',true],['security',-18.4,24.8,'read',false]
  ] as const){
    Object.assign(a.view,{x,z})
    Object.assign(b.view,{x:x+.8,z})
    act(a,{type:'interact',id})
    const cue=state(b).cues?.[0]
    assert.equal(cue?.kind,kind)
    assert.equal(cue?.low,low)
    assert.deepEqual(state(b).keys,[])
    assert.deepEqual(state(b).evidence,[])
    assert.deepEqual(state(b).notes,[])
    tick(1800)
  }
  assert.deepEqual(state(a).keys,['brass'])
  assert.equal(state(a).evidence.length,1)
  assert.ok(state(a).notes.some(line=>line.startsWith('CCTV')))
  act(c,{type:'ability',target:c.id})
  assert.equal(state(c).cues,undefined)
})

test('strikes are witnessed at impact, blocked attacks never produce a collapse',()=>{
  const {players:[a,b,c,d,e,f],act,state,tick}=match('Mafia','Mafia','Civilian','Civilian','Doctor','Civilian')
  act(e,{type:'ability',target:c.id})
  act(a,{type:'ability',target:c.id})
  assert.equal(state(c).cues,undefined)
  Object.assign(f.view,{x:0,z:4})
  act(b,{type:'ability',target:d.id})
  assert.deepEqual(state(c).cues?.map(c=>c.kind),['kill','fall'])
  assert.equal(state(f).cues,undefined)
  Object.assign(f.view,{x:0,z:22})
  tick(100)
  assert.equal(state(f).cues,undefined)
  assert.equal(state(c).players.find(p=>p.id===d.id)?.hidden,'concealed')
  tick(1800)
  assert.equal(state(c).cues,undefined)
})

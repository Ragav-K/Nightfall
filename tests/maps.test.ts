import {landmarks} from '../shared/locations'
import {navigate} from '../server/navigation'
import test from 'node:test'
import assert from 'node:assert/strict'
import {MapManager,canSee,walkable,move,distance,type GameMap,type Point} from '../shared/maps'

/** Search actual traversable space with player-radius clearance. Verify an
 * in-range interaction point on the accessible side of each fixture. */
function flood(map:GameMap,open:string[]){
  const seen=new Set<string>()
  const queue:Point[]=[map.spawns[0]]
  const available=new Set<string>()
  const rooms=new Set<string>()
  for(let i=0;i<queue.length;i++){
    const p=queue[i]
    for(const room of map.rooms)if(Math.abs(room.x-p.x)<room.w/2&&Math.abs(room.z-p.z)<room.d/2)rooms.add(room.name)
    for(const o of map.objects)if(distance(o,p)<2.19&&canSee(map,p,o,open))available.add(o.id)
    for(const [x,z] of [[.5,0],[-.5,0],[0,.5],[0,-.5]]){
      const q={x:p.x+x,z:p.z+z}
      const id=Math.round(q.x*10)+','+Math.round(q.z*10)
      if(seen.has(id)||!walkable(map,q,open)||distance(q,move(map,p,x,z,open))>.001)continue
      seen.add(id)
      queue.push(q)
    }
  }
  return {available,rooms}
}
test('all hospital rooms and interactions are reachable, with no invalid geometry or key deadlock',()=>{
  const map=MapManager.get('hospital')!
  assert.equal(new Set(map.objects.map(o=>o.id)).size,map.objects.length)
  for(const r of [...map.walls,...map.obstacles,...map.rooms])assert.ok(r.w>0&&r.d>0)
  assert.equal(map.spawns.length,12)
  for(const p of [...map.spawns,map.meeting])assert.ok(walkable(map,p,[]))
  for(const o of map.objects)if(o.target)assert.ok(walkable(map,o.target,[]))
  const closed=flood(map,[])
  assert.ok(closed.available.has('brass'))
  assert.ok(!closed.rooms.has('Morgue')&&!closed.rooms.has('Medical records'))
  const opened=flood(map,map.objects.filter(o=>o.kind==='door').map(o=>o.id))
  assert.deepEqual(map.objects.filter(o=>!opened.available.has(o.id)).map(o=>o.name),[])
  assert.deepEqual(map.rooms.filter(r=>!opened.rooms.has(r.name)).map(r=>r.name),[])
})
test('new wings have four clear entrances and solid scanner and boiler casings',()=>{
  const map=MapManager.get('hospital')!
  for(const [x,z] of [[-14,27],[16.5,27],[0,-27],[9,-27]]){
    const end=move(map,{x,z:z-1},0,2,[])
    assert.ok(Math.abs(end.z-z-1)<.001,`blocked entrance at ${x}, ${z}`)
  }
  for(const [x,z] of [[-16,34.8],[12,-34.5],[16,-34.5],[19,-34.5]])
    assert.equal(walkable(map,{x,z},[]),false)
})
for(const id of ['school','mansion','facility','prison'])test(id+' supports a full room and reachable objectives',()=>{
  const map=MapManager.get(id)!
  assert.ok(map.available)
  assert.equal(map.spawns.length,12)
  for(const p of map.spawns)assert.ok(walkable(map,p,[]))
  for(const o of map.objects)if(o.target)assert.ok(walkable(map,o.target,[]),o.id)
  const doors=map.objects.filter(o=>o.kind==='door').map(o=>o.id)
  for(const fixture of landmarks(map)){
    assert.ok(!walkable(map,fixture,doors),fixture.kind)
    for(const p of map.props)assert.ok(Math.abs(p.x-fixture.x)>=(fixture.w+p.w)/2||
      Math.abs(p.z-fixture.z)>=(fixture.d+p.d)/2,fixture.kind+' overlaps '+p.model)
  }
  assert.equal(map.objects.filter(o=>o.kind==='passage').length,4)
  for(const goal of map.objects){
    const path=navigate(map,map.spawns[0],goal,doors)
    assert.ok(distance(path.at(-1)??map.spawns[0],goal)<=2.2,'bot route to '+goal.id)
  }
  const free=map.objects.filter(o=>o.kind==='door'&&!o.requires).map(o=>o.id)
  const closed=flood(map,free)
  assert.ok(closed.available.has('access'))
  assert.ok(!closed.rooms.has(map.restricted[0]))
  const open=flood(map,map.objects.filter(o=>o.kind==='door').map(o=>o.id))
  assert.deepEqual(map.rooms.filter(r=>!open.rooms.has(r.name)),[])
  assert.deepEqual(map.objects.filter(o=>!open.available.has(o.id)),[])
  assert.equal(new Set(map.objects.map(o=>o.id)).size,map.objects.length)
})


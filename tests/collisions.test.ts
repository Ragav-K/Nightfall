import test from 'node:test'
import assert from 'node:assert/strict'
import {
  bodyReach, clearance, distance, MapManager, move, PLAYER_RADIUS, reach, walkable,
  type GameMap, type Point,
} from '../shared/maps'
import {navigate} from '../server/navigation'

const hospital=MapManager.get('hospital')!
const allOpen=hospital.objects.filter(o=>o.kind==='door').map(o=>o.id)
const approximate=(n:number,target:number)=>assert.ok(Math.abs(n-target)<1e-5,`${n} should be close to ${target}`)
const block:GameMap={...hospital,wallTrim:0,objects:[],walls:[],obstacles:[{x:0,z:0,w:2,d:2,top:1}]}

test('sweeping stops at a solid face even at high speed and preserves diagonal sliding',()=>{
  const hit=move(block,{x:-9,z:0},26,0,[])
  approximate(hit.x,-1-PLAYER_RADIUS)
  assert.ok(walkable(block,hit,[]))
  const sliding=move(block,{x:-3,z:-.8},7,1.2,[])
  approximate(sliding.x,hit.x)
  approximate(sliding.z,.4)
  const otherAxis=move(block,{x:-.8,z:-3},1.2,7,[])
  approximate(otherAxis.z,sliding.x)
  approximate(otherAxis.x,sliding.z)
  const backingOff=move(block,sliding,-1,0,[])
  approximate(backingOff.x,sliding.x-1)
})

test('rounded corners allow close passes without cutting through on a diagonal',()=>{
  assert.ok(walkable(block,{x:1.34,z:1.34},[]))
  assert.ok(!walkable(block,{x:1.29,z:1.29},[]))
  const p=move(block,{x:-4,z:-4},10,10,[])
  approximate(p.x,-1-PLAYER_RADIUS/Math.SQRT2)
  approximate(p.z,p.x)
  assert.ok(bodyReach(block,{x:-1.5,z:-1.02},{x:-1.02,z:-1.5},[])<1)
  const inCorner={...block,obstacles:[{x:0,z:0,w:20,d:.1},{x:0,z:0,w:.1,d:20}]}
  const trapped=move(inCorner,{x:6,z:3},-14,-18,[])
  approximate(trapped.x,.05+PLAYER_RADIUS)
  approximate(trapped.z,.05+PLAYER_RADIUS)
})

test('closed doors block both sides, open doors keep their jambs and expose the centre',()=>{
  for(const o of hospital.objects.filter(o=>o.kind==='door')){
    const vertical=o.bounds!.w<1
    for(const sign of [-1,1]){
      const dx=vertical?sign:0,dz=vertical?0:sign
      const start={x:o.x-dx,z:o.z-dz},end={x:o.x+dx,z:o.z+dz}
      assert.ok(walkable(hospital,start,[]),o.name)
      assert.ok(bodyReach(hospital,start,end,[])<.5,o.name)
      assert.ok(reach(hospital,start,end,[],true)<.5,o.name)
      const through=move(hospital,start,2*dx,2*dz,[o.id])
      approximate(distance(through,end),0)
      assert.ok(!walkable(hospital,{x:o.x+.95*dz,z:o.z+.95*dx},[o.id]))
    }
  }
})

test('stairs have a clear central run and solid handrails, furniture and exit barriers',()=>{
  const bottom=move(hospital,{x:0,z:-12},0,-12,[])
  approximate(bottom.z,-24)
  for(const sign of [-1,1]){
    const side=move(hospital,{x:0,z:-17},4*sign,0,[])
    approximate(side.x,sign*(2.34-PLAYER_RADIUS))
  }
  const exit=move(hospital,hospital.meeting,0,10,[])
  assert.ok(exit.z<26)
  const chair=move(hospital,{x:0,z:6.9},-4,0,[])
  assert.ok(chair.x>-.7)
  const ledger=move(hospital,{x:-5.25,z:21},0,-8,[])
  assert.ok(ledger.z>18.38)
  assert.ok(distance(ledger,hospital.objects.find(o=>o.id==='log')!)<2.2)
})

test('camera boom passes above low furniture, retracts before descending into it and stops at cabinets',()=>{
  const start={x:0,z:3},end={x:0,z:0}
  assert.equal(reach(block,start,end,[],true,1.6,2),1)
  const fraction=reach(block,start,end,[],true,1.6,1.05)
  assert.ok(fraction>.6&&fraction<1)
  approximate(1.6-.55*fraction,1.18)
  const locker=reach(hospital,{x:-5.25,z:24},{x:-5.25,z:26.7},[],true,1.6,2)
  assert.ok(locker<.7)
})

test('practice paths respect every solid, take shortcuts and adapt to opening the morgue',()=>{
  const start=hospital.spawns[0]
  function route(goal:Point,doors:string[]){
    let previous=start
    const path=navigate(hospital,start,goal,doors)
    for(const next of path){
      assert.ok(walkable(hospital,next,doors))
      assert.equal(bodyReach(hospital,previous,next,doors),1)
      previous=next
    }
    return distance(previous,goal)
  }
  const tags=hospital.objects.find(o=>o.id==='tags')!
  assert.ok(route(tags,[])>2.2)
  assert.ok(route(tags,['morgue-door'])<1.8)
  for(const o of hospital.objects)assert.ok(route(o,allOpen)<=2.2,o.id)
  assert.equal(navigate(hospital,start,hospital.meeting).length,1)
})

test('repeated collision and sliding never leave the geometry or teleport into furniture',()=>{
  let seed=0x9653
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(const doors of [[],allOpen]){
    for(const start of hospital.spawns){
      let p=start
      for(let i=0;i<180;i++){
        const angle=random()*Math.PI*2,step=i%15===0?14:.64
        const q=move(hospital,p,Math.cos(angle)*step,Math.sin(angle)*step,doors)
        assert.ok(clearance(hospital,q,doors)>=PLAYER_RADIUS-1e-8)
        assert.ok(distance(p,q)<=step+1e-8)
        p=q
      }
    }
  }
})

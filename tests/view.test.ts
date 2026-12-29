import test from 'node:test'
import assert from 'node:assert/strict'
import {ChaseCamera} from '../src/world/camera'
import {InputBuffer, Motion, type Control} from '../src/world/motion'
import {MapManager, move, clearance, walkable, distance, PLAYER_RADIUS} from '../shared/maps'
import {elevation} from '../src/world/hospital'
import {Member} from '../server/rules'
import {Room} from '../server/room'

const map=MapManager.get('hospital')!
test('both camera shoulders clear walls and tall furniture across the hospital',()=>{
  const camera=new ChaseCamera()
  const origins=[map.meeting,...map.spawns,{x:-5.25,z:24.95},{x:0,z:-17.5},{x:0,z:-20.1}]
  for(const item of map.objects){
    for(const [x,z] of [[1,0],[0,1],[-1,0],[0,-1]]){
      const p={x:item.x+2*x,z:item.z+2*z}
      if(walkable(map,p,[]))origins.push(move(map,p,-2*x,-2*z,[]))
    }
  }
  for(const p of origins){
    for(let i=0;i<48;i++){
      if(i%24===0)camera.swap()
      const c=camera.place(map,[],elevation,p,i%2,i*Math.PI/12,[-.45,.125,.78][i%3],1,1/15)
      assert.ok(c.y>elevation(c.x,c.z))
      assert.ok(c.y<elevation(c.x,c.z)+3.01)
      for(const r of [...map.walls,...map.obstacles]){
        if('top' in r&&typeof r.top==='number'&&c.y>r.top+.10)continue
        const gap=Math.max(Math.abs(c.x-r.x)-r.w/2,Math.abs(c.z-r.z)-r.d/2)
        assert.ok(gap>.095,JSON.stringify({c,r,p}))
      }
    }
  }
})
test('local prediction and remote smoothing cannot cut through a curved corner',()=>{
  const room=new Room('ABCDEF',new Member({avatar:0,color:'#ffffff',name:'Test'},'guest'))
  const player=room.players[0]
  room.phase='night'
  const p=player.view
  Object.assign(p,{x:-1.3,z:18.65})
  const m=new Motion(p),remote=new Motion(p)
  const history=new InputBuffer()
  const control:Control={type:'move',x:-.6,z:-.8,yaw:0,sprint:true,crouch:false}
  let ms=1000,s=room.snapshot(player,ms)
  let nearest=Infinity
  for(let i=0;i<180;i++){
    ms+=1000/60
    if(i===82){control.x=0;control.z=0}
    if(i%2===0)room.act(player,history.record(control,ms),ms)
    if(i%4===0){
      room.tick(ms,1/15)
      s=room.snapshot(player,ms)
    }
    m.update(map,s,s.players[0],ms,1/60,{input:control,history,pitch:0})
    remote.update(map,s,s.players[0],ms,1/60)
    for(const body of [m,remote]){
      nearest=Math.min(nearest,clearance(map,body,[]))
      assert.ok(walkable(map,body,[]))
    }
  }
  assert.ok(nearest<PLAYER_RADIUS+.01)
  assert.ok(distance(m,p)<.01)
  assert.ok(distance(remote,p)<.01)
  assert.ok(m.effort<.01)
})


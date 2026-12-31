import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {actionDuration,actionPose,localHand,keyDepth,keyPosition,taskPresses,type ActionFrame,type ActionKind} from '../src/world/actions'
import {idlePose} from '../src/world/motion'
import {Painter} from '../src/world/paint'
import {survivor} from '../src/world/survivor'
import type {Player,Snapshot} from '../shared/types'
import {MapManager,walkable} from '../shared/maps'
import {Playback,actionTransform,doorTravel,impact} from '../src/world/playback'
import {Motion} from '../src/world/motion'

const kinds=Object.keys(actionDuration) as ActionKind[]

test('action transitions start and end on locomotion or a matched hiding pose',()=>{
  for(const kind of kinds){
    if(kind!=='exit')assert.equal(actionPose({kind,progress:0},1,0),undefined)
    if(kind!=='hide'&&kind!=='fall')assert.equal(actionPose({kind,progress:1},1,0),undefined)
  }
  for(const low of [false,true]){
    assert.deepEqual(actionPose({kind:'hide',progress:1,low},1,0),
      actionPose({kind:'exit',progress:0,low},1,0))
  }
})

test('hand targets stay in place as the upper body leans and turns',()=>{
  for(const kind of kinds)for(const progress of [.25,.45,.68]){
    const pose=actionPose({kind,progress},1,0)!
    const rotation=new T.Euler(-pose.lean,pose.twist,pose.roll,'YXZ')
    for(const hand of [pose.left,pose.right]){
      const local=localHand(hand,pose.hip,pose.twist,pose.lean,pose.roll)
      const result=new T.Vector3(local.x,local.y,local.z).applyEuler(rotation).add(pose.hip)
      assert.ok(result.distanceTo(hand)<1e-6)
    }
  }
})

test('animated rig reaches, slides doors, ducks and collapses with bounded joints',()=>{
  const scene=new T.Scene(),brush=new Painter(scene,new T.MeshBasicMaterial(),true,true)
  const player={avatar:0,color:'#be4957'} as Player
  const draw=brush.sculpt.bind(brush)
  const meshes=new Map<string,T.InstancedMesh>()
  brush.sculpt=(...args)=>{
    const n=scene.children.length
    draw(...args)
    if(scene.children.length>n)meshes.set(args[0],scene.children[n] as T.InstancedMesh)
  }
  function sample(frame:ActionFrame,clearance=1){
    brush.reset()
    survivor(brush,player,0,0,0,1,{...idlePose(),clearance},frame)
    const point=(name:string)=>{
      const matrix=new T.Matrix4()
      meshes.get(name)!.getMatrixAt(0,matrix)
      return new T.Vector3().setFromMatrixPosition(matrix)
    }
    return {left:point('glove-1'),hip:point('seat'),head:point('portrait0')}
  }
  for(const kind of kinds)for(const clearance of [.45,1.8]){
    for(let i=0;i<=30;i++){
      const {head,hip,left}=sample({kind,progress:i/30,distance:3},clearance)
      assert.ok(head.y>.18&&hip.y>.17&&left.y>.07,kind)
      assert.ok(-left.z<1&&-left.z<clearance+.02,kind)
    }
  }
  const pressed=sample({kind:'task',progress:.31})
  assert.ok(pressed.left.z<-.56)
  assert.ok(sample({kind:'door',progress:.63}).left.x<sample({kind:'door',progress:.32}).left.x-.22)
  assert.ok(sample({kind:'hide',progress:.8,low:true}).head.y<1.1)
  assert.ok(sample({kind:'kill',progress:.38}).left.z<-.72)
  assert.ok(sample({kind:'fall',progress:1}).head.y<.65)
})

test('repeated confirmations do not restart a fall or reveal its actor after fading',()=>{
  const clock=new Playback()
  const snapshot={now:1050,cues:[{at:1000,kind:'fall',actor:'victim',yaw:0}]} as Snapshot
  clock.update(snapshot,50)
  clock.update(snapshot,impact)
  assert.equal(clock.actors.get('victim')?.progress,0)
  clock.update(snapshot,impact+650)
  assert.equal(clock.actors.get('victim')?.progress,.5)
  clock.update(snapshot,impact+1400)
  clock.update(snapshot,impact+1500)
  assert.equal(clock.actors.size,0)
})

test('reaching into a closed doorway stays on the original side even from a long range',()=>{
  const clock=new Playback()
  const snapshot={now:100,cues:[{at:100,kind:'kill',actor:'a',yaw:-Math.PI/2,distance:2.8}]} as Snapshot
  const m=new Motion({x:-2,z:-23,yaw:0,flashlight:false,crouch:false} as Player)
  const map=MapManager.get('hospital')!
  clock.update(snapshot,0)
  clock.update(snapshot,310)
  const projected=actionTransform(clock.actors.get('a')!,m,map,[])
  assert.ok(walkable(map,projected,[]))
  assert.ok(projected.x< -2&&projected.x> -3)
  assert.equal(m.x,-2)
})

test('only bodies in the opening can hurry a horizontal or vertical door',()=>{
  for(const vertical of [true,false]){
    const box={x:3,z:7,w:vertical?.27:2.8,d:vertical?2.8:.27}
    const far=vertical?{x:3,z:13}:{x:18,z:7}
    assert.equal(doorTravel(box,[far],.1),.1)
    assert.ok(doorTravel(box,[far,{x:3,z:7}],.1)>.3)
  }
})

test('walking away releases the hands and facing without replaying or undoing a fixture',()=>{
  const map=MapManager.get('hospital')!
  const desk=map.props.find(p=>p.object==='oxygen')!
  const m=new Motion({x:desk.x,z:desk.z+1.25,yaw:1,flashlight:false,crouch:false} as Player)
  const clock=new Playback()
  const state={now:100,cues:[{at:100,kind:'task',actor:'a',fixture:'oxygen',yaw:0}]} as Snapshot
  clock.update(state,0)
  clock.update(state,490)
  const clip=clock.actors.get('a')!
  const start=m.z
  assert.ok(actionTransform(clip,m,map,[]).yaw<.01)
  m.z+=.26
  const partial=actionTransform(clip,m,map,[])
  assert.ok(partial.yaw>.1&&partial.yaw<.9)
  assert.ok(actionPose(clip,1,0)!.weight<.9)
  for(const z of [start+.6,start]){
    m.z=z
    clock.update(state,700)
    const pose=actionTransform(clip,m,map,[])
    assert.equal(pose.yaw,1)
    assert.equal(pose.advance,0)
    assert.equal(actionPose(clip,1,0),undefined)
    assert.equal(clock.fixtures.get('oxygen'),clip)
  }
})

test('searching low cover crouches without hiding, and a pickup draws the hand back',()=>{
  const pose=(kind:ActionKind,progress:number,low=false)=>actionPose({kind,progress,low},1,0)!
  assert.ok(pose('search',.52,true).hip.y<pose('search',.52).hip.y-.2)
  assert.ok(pose('search',.5).twist<pose('search',.7).twist)
  assert.ok(pose('pickup',.37).left.y<pose('pickup',.7).left.y-.2)
  assert.ok(pose('read',.5,true).gaze<pose('read',.5).gaze)
  assert.ok(actionPose({kind:'read',progress:.5,low:true,surface:'raised'},1,0)!.left.y>1.5)
  const pickup={kind:'pickup',progress:.37,distance:.56} as const
  assert.ok(actionPose(pickup,.48,0)!.left.z>-.48)
  assert.ok(actionPose({...pickup,surface:'worktop'},.48,0)!.left.z<-.55)
})

test('hands, switches and the three contact times use the same sequence',()=>{
  for(const [i,progress] of taskPresses.entries()){
    const pose=actionPose({kind:'task',progress},1,0)!
    assert.equal(pose.left.x,keyPosition(i))
    assert.equal(keyDepth(i,progress),1)
    assert.equal(keyDepth((i+1)%3,progress),0)
  }
})

test('an off-centre approach aligns with the worktop without moving the player',()=>{
  const map=MapManager.get('hospital')!
  const desk=map.props.find(p=>p.object==='oxygen')!
  const motion=new Motion({x:desk.x+.66,z:desk.z+1.25,yaw:.2,flashlight:false,crouch:false} as Player)
  const clock=new Playback()
  const state={now:100,cues:[{at:100,kind:'task',actor:'a',fixture:'oxygen',yaw:.2}]} as Snapshot
  clock.update(state,0)
  clock.update(state,725)
  const result=actionTransform(clock.actors.get('a')!,motion,map,[])
  assert.ok(walkable(map,result,[]))
  assert.ok(Math.abs(result.x-desk.x)<.01)
  assert.ok(Math.abs(result.yaw)<.01)
  assert.equal(motion.x,desk.x+.66)
})

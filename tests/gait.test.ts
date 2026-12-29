import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {bodyCycle,footCycle,footTarget,pace,stance,strideLength,tau} from '../src/world/gait'
import {idlePose} from '../src/world/motion'
import {Painter} from '../src/world/paint'
import {survivor} from '../src/world/survivor'
import type {Player} from '../shared/types'

test('heel strike, flat support and toe push keep the supporting sole fixed on the ground',()=>{
  for(const [run,duck] of [[0,0],[.25,0],[.5,0],[.75,0],[1,0],[0,1]]){
    const pose={...idlePose(),run}
    const span=strideLength(run,duck)
    const start=footCycle(0,run,duck).advance
    for(let i=0;i<=100;i++){
      const phase=stance(run,duck)*i/100
      const {ankle,pitch,yaw,lift}=footTarget(-1,phase,pose,1,duck,1)
      const pivot=pitch>0?.08:-.154
      const bottom=ankle.y-.086*Math.cos(pitch)-pivot*Math.sin(pitch)
      assert.ok(Math.abs(bottom)<1e-6)
      const sole=pivot*Math.cos(pitch)-.086*Math.sin(pitch)
      const world=ankle.z+sole*Math.cos(yaw)-span*phase
      assert.ok(Math.abs(world-(.018-start+pivot*Math.cos(yaw)))<1e-6)
      assert.equal(lift,0)
    }
  }
})

test('walking has double support, running has a flight phase and deeper knee compression',()=>{
  for(const run of [0,1]){
    const pose={...idlePose(),run}
    let both=0,flight=0
    for(let i=0;i<240;i++){
      const l=footCycle(i/240,run,0),r=footCycle((i/240+.5)%1,run,0)
      if(l.lift===0&&r.lift===0)both++
      if(l.lift>0&&r.lift>0)flight++
    }
    const steps=120*pace(run,0)/strideLength(run,0)
    assert.ok(run?steps>180&&steps<205:steps>130&&steps<155)
    assert.ok(run?flight>0&&both===0:flight===0&&both>0)
    const contact=bodyCycle(0,1,0,pose),middle=bodyCycle(.24*tau,1,0,pose)
    if(run)assert.ok(bodyCycle(.125*tau,1,0,pose).height<contact.height)
    else assert.ok(middle.height>contact.height)
  }
})

test('the opposite glove leads the striking foot, and swaps sides at the next step',()=>{
  const brushMaterial=new T.MeshBasicMaterial()
  const p:Player={name:'Test',avatar:0,color:'#be4957',alive:true,online:true,bot:false,
    ready:true,voted:false,id:'test',moving:true,crouch:false,sprint:false,flashlight:false,x:0,z:0,yaw:0}
  for(const run of [0,1]){
    for(const stride of [0,Math.PI]){
      const hands:number[]=[],feet:number[]=[]
      const scene=new T.Scene()
      const actor=new Painter(scene,brushMaterial,true)
      const shape=actor.sculpt.bind(actor)
      actor.sculpt=(...args)=>{
        const key=args[0],n=scene.children.length
        shape(...args)
        if(key.startsWith('hiker')||key.startsWith('glove')){
          const m=new T.Matrix4()
          ;(scene.children[n] as T.InstancedMesh).getMatrixAt(0,m)
          const positions=key.startsWith('glove')?hands:feet
          positions.push(m.elements[14])
        }
      }
      survivor(actor,p,stride,1,0,0,{...idlePose(),run})
      assert.equal(hands.length,2)
      assert.equal(feet.length,2)
      assert.ok((hands[0]-hands[1])*(feet[0]-feet[1])<0)
    }
  }
})

test('all twelve survivors fit the renderer and compact matches use fewer triangles',()=>{
  function count(compact:boolean,distant:boolean){
    const scene=new T.Scene()
    const painter=new Painter(scene,new T.MeshBasicMaterial(),true,compact)
    painter.distant=distant
    for(let avatar=0;avatar<12;avatar++){
      const player={avatar,color:'#be4957'} as Player
      survivor(painter,player,avatar*tau/12,1,0,2,{...idlePose(),run:avatar%2})
    }
    painter.upload()
    let triangles=0
    for(const mesh of scene.children as T.InstancedMesh[]){
      assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
      triangles+=mesh.count*(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3
    }
    return triangles
  }
  const full=count(false,false),close=count(true,false),far=count(true,true)
  console.log({full,close,far})
  assert.ok(close<full&&far<close)
})

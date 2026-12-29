import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Painter} from '../src/world/paint'
import {survivor} from '../src/world/survivor'
import {PLAYER_RADIUS} from '../shared/maps'
import type {Player} from '../shared/types'
import {characterNames} from '../shared/characters'
import {Member,profile} from '../server/rules'
import {Room} from '../server/room'

const scene=new T.Scene()
const brush=new Painter(scene,new T.MeshBasicMaterial(),true)
const matrix=new T.Matrix4()
const vertex=new T.Vector3()
function player(avatar:number):Player{
  return {id:'preview',name:'Scout',avatar,color:'#be4957',alive:true,online:true,bot:false,
    ready:false,voted:false,flashlight:true,crouch:false,moving:true,sprint:true,x:0,z:0,yaw:0}
}
// Validate rendered geometry rather than just the centre or the rig pivots.
test('animated boots, sleeves, backpack and torch respect nearby walls',()=>{
  let max=-Infinity,info=''
  for(const clearance of [PLAYER_RADIUS,.50,.64,.78,.9]){
    for(let frame=0;frame<144;frame++){
      const stride=(frame%16)/16*2*Math.PI
      const angle=Math.floor(frame/16)*.785
      const run=frame%3===1?1:0,duck=frame%3===2?1:0
      brush.reset()
      survivor(brush,player((frame+Math.floor(frame/12))%characterNames.length),stride,1,duck,frame*.3,{
        turn:Math.sin(stride*3),side:Math.sin(angle),forward:Math.cos(angle),clearance,
        torch:frame%5===1?0:1,pitch:frame%5===3?.78:-.45,run
      })
      brush.upload()
      for(const mesh of scene.children){
        assert.ok(mesh instanceof T.InstancedMesh)
        const attr=mesh.geometry.getAttribute('position')
        for(let i=0;i<mesh.count;i++){
          mesh.getMatrixAt(i,matrix)
          for(let j=0;j<attr.count;j++){
            vertex.fromBufferAttribute(attr,j).applyMatrix4(matrix)
            const diff=Math.sqrt(vertex.x*vertex.x+vertex.z*vertex.z)-clearance
            if(diff>max){
              max=diff;info=JSON.stringify({clearance,frame,shape:mesh.geometry.type,i,x:vertex.x,y:vertex.y,z:vertex.z})
            }
          }
        }
      }
    }
  }
  assert.ok(max<=0,'Worst protrusion '+max+'m '+info)
})
test('a full party of the most detailed avatars stays within the draw budget',()=>{
  for(let avatar=0;avatar<characterNames.length;avatar++){
    brush.reset()
    for(let i=0;i<12;i++)survivor(brush,player(avatar),0,1,0,1,{
      turn:0,side:0,forward:1,clearance:2,run:1,torch:1,pitch:.3
    })
    brush.upload()
  }
})

test('all 12 characters are selectable and bots leave room for a changed player outfit',()=>{
  assert.equal(characterNames.length,12)
  for(const [index] of characterNames.entries())assert.equal(profile(player(index))?.avatar,index)
  assert.equal(profile(player(characterNames.length)),undefined)
  const host=new Member(player(0),'human')
  const room=new Room('ABCDEF',host)
  room.act(host,{type:'settings',settings:{maxPlayers:12}},0)
  for(let i=0;i<11;i++)room.act(host,{type:'bot'},0)
  const unique=()=>new Set(room.players.map(m=>m.view.avatar)).size
  assert.equal(unique(),12)
  room.act(host,{type:'profile',profile:player(11)},0)
  assert.equal(host.view.avatar,11)
  assert.equal(unique(),12)
})


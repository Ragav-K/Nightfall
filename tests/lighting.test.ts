import test from 'node:test'
import assert from 'node:assert/strict'
import {MapManager} from '../shared/maps'
import {bakeLighting,density} from '../src/world/lighting'

test('baked lamp shadows respect wall edges, object height and light channels',()=>{
  const base=MapManager.get('school')!
  const lamp={x:0,z:0}
  const room={...base,width:12,depth:12,walls:[],obstacles:[],lighting:{...base.lighting,lamps:[lamp]}}
  const block={x:1,z:0,w:.4,d:3}
  const sample=(pixels:Uint8Array,x:number,c=1)=>pixels[4*(6*density*12*density+(6+x)*density)+c]
  const clear=bakeLighting(room)
  assert.equal(bakeLighting(room),clear)
  const wall=bakeLighting({...room,walls:[block]})
  assert.ok(sample(wall,2)<sample(clear,2)*.3)
  assert.ok(sample(wall,1,3)<sample(clear,1,3))
  const low=bakeLighting({...room,obstacles:[{...block,top:.3}]})
  assert.equal(sample(low,2),sample(clear,2))
  const red=bakeLighting({...room,lighting:{...room.lighting,lamps:[{...lamp,red:true}]}})
  assert.equal(sample(red,0),0)
  assert.ok(sample(red,0,0)>200)
})

import type {Scene} from 'three'
import type {GameMap} from '../../shared/maps'
import type {Painter} from './paint'
import {effects,signs} from './hospital'
import {furnish} from './furnish'

// Plaster, lower panels, trim, floor, route lights
const palette:Record<string,number[]>={
  mansion:[0x925555,0x603825,0xbb9455,0x704536,0xffb854],
  school:[0xcac094,0x416b58,0x966239,0x9e9981,0xf1d787],
  facility:[0x819bb2,0x304665,0x192837,0x667687,0x53e5ff],
  prison:[0x928b7c,0x605f59,0x312f30,0x777268,0xff8933]
}
const flat=()=>0
export function drawInterior(scene:Scene,b:Painter,map:GameMap){
  const [wall,panel,trim,floor,accent]=palette[map.id]
  const mansion=map.id==='mansion',school=map.id==='school',lab=map.id==='facility'
  const half=Math.PI/2
  b.box(0,-.1,0,map.width,.2,map.depth,floor,mansion?1:2)
  b.box(0,3.55,0,map.width,.2,map.depth,wall,3)
  for(const r of map.walls){
    const length=Math.max(r.w,r.d)
    b.at(r.x,0,r.z,r.w<r.d?half:0,()=>{
      b.box(0,1.73,0,length,3.46,.3,wall,1)
      b.box(0,.63,0,length,1.26,.33,panel,1)
      for(const y of [.1,1.25,3.31])b.box(0,y,0,length,.12,.38,trim)
      for(let x=1-length/2;x<length/2;x+=2){
        if(mansion)b.box(x,.68,0,.06,1.1,.37,trim)
        if(lab)b.box(x,1.86,0,.035,3,.35,trim)
      }
      if(lab)b.box(0,1.38,0,length,.035,.35,accent,4)
    })
  }
  for(const {x,z,name} of map.rooms){
    b.at(x,0,z,0,()=>{
      if(mansion){
        b.box(0,.006,0,5,.012,8,0x782432,1)
        for(const s of [-1,1]){
          b.box(s*2.32,.015,0,.07,.006,7.72,trim)
          b.box(0,.015,s*3.84,4.7,.006,.07,trim)
        }
        b.cyl(0,3.18,0,.09,.56,.09,trim)
        b.cyl(0,2.92,0,1.44,.12,1.44,trim)
        for(let k=0;k<8;k++)b.cyl(.65*Math.cos(k*half/2),3.07,.65*Math.sin(k*half/2),.1,.27,.1,accent,4)
      }else if(lab){
        for(const s of [-1,1]){
          b.cyl(s*1.7,3.18,0,.24,12,.24,trim,0,0,half)
          b.box(s*1.25,.005,0,.08,.01,12,accent)
        }
      }else if(school){
        // Chalkboards sit on the solid section beside each doorway.
        b.box(3.65,2.05,-5.83,3.86,1.74,.052,trim)
        b.box(3.65,2.05,-5.79,3.68,1.57,.031,0x183b33)
        for(let j=0;j<15;j++)b.box(2.25+j*.15,2.2,-5.765,.025,.37,.01,0xbac7a9,0,0,0,j%5===4?1.25:.04)
        for(let j=0;j<11;j++)b.box(Math.sin(j*7)*3,.012+j*.001,Math.cos(j*3)*3,.25,.002,.34,0xc9bf9e,1,j)
      }else{
        for(const s of [-1,1]){
          b.box(0,.005,s*1.25,12,.01,.1,accent)
          for(let j=0;j<14;j++)b.cyl(s*(1.8+j*.29),2.15,-5.81,.06,1.8,.06,trim)
          b.box(s*3.65,2.15,-5.84,4.15,1.83,.02,0x1e2228)
        }
        if(name.includes('yard')||name==='Yard'){
          for(const s of [-1,1])b.box(s*4,.017,0,.1,.01,9,0xd8d6ba)
          b.box(0,.017,0,8,.01,.1,0xd8d6ba)
        }
      }
    })
  }
  for(const l of map.lighting.lamps){
    b.box(l.x,3.36,l.z,1.56,.18,.52,trim)
    b.box(l.x,3.25,l.z,1.4,.06,.4,l.red?0xff4622:accent,l.flicker?5:4)
  }
  for(const o of map.objects)if(o.kind==='door')b.at(o.x,0,o.z,o.bounds!.w<1?half:0,()=>{
    for(const s of [-1,1])b.box(s*1.38,1.26,0,.13,2.55,.36,trim)
    b.box(0,2.5,0,2.85,.12,.27,trim)
  })
  for(const p of map.props)b.at(p.x,0,p.z,p.yaw,()=>furnish(b,map,p))
  signs(scene,b,map.signs,flat)
  b.upload()
  return effects(scene,map,flat)
}

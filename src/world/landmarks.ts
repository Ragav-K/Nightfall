import type {GameMap} from '../../shared/maps'
import {landmarks} from '../../shared/locations'
import type {Painter} from './paint'

const iron=0x283336,steel=0x818b89,wood=0x743e23,walnut=0x381c16,gold=0xc39546,
  ivory=0xe6d8b7,red=0x8c2823,blue=0x42697d,cyan=0x51cfe9,H=Math.PI/2
const colors=[red,blue,0x455838,0x946d37,0x6a454e]

export function drawLandmarks(b:Painter,map:GameMap){
  for(const {kind,x,z,yaw} of landmarks(map))b.at(x,0,z,yaw,()=>{
    const sides=[-1,1]
    switch(kind){
      case 'pupils':
        for(const s of sides)b.at(s*.61,0,0,0,()=>{
          b.box(0,.77,-.31,1.14,.08,.72,wood,1)
          b.box(0,.82,-.28,.36,.02,.47,ivory,0,.14*s)
          b.box(.32,.83,-.3,.024,.02,.32,gold,0,-.28)
          b.box(0,.46,.36,.68,.06,.55,wood)
          b.box(0,.86,.67,.68,.26,.06,wood,1)
          for(const a of sides)for(const t of sides){
            b.cyl(a*.46,.37,-.31+t*.27,.05,.74,.05,iron)
            b.cyl(a*.28,t>0?.49:.23,.36+t*.26,.04,t>0?.98:.46,.04,steel)
          }
        })
        break
      case 'books':case 'trophies':{
        const trophy=kind==='trophies',h=trophy?2.2:2.36
        b.box(0,h/2,-.36,2.32,h,.08,walnut)
        for(const s of sides)b.box(s*1.14,h/2,0,.1,h,.8,wood,1)
        const rows=trophy?3:4
        for(let r=0;r<=rows;r++){
          const y=.09+(h-.15)*r/rows
          b.box(0,y,0,2.25,.09,.78,wood)
          if(r===rows)break
          if(trophy)for(const j of [-1,0,1]){
            const c=j===0?gold:steel
            b.box(j*.68,y+.12,0,.38,.14,.36,walnut)
            b.cyl(j*.68,y+.25,0,.08,.2,.08,c)
            b.ball(j*.68,y+.4,0,.33,.26,.33,c)
            b.cyl(j*.68,y+.49,0,.36,.06,.36,c)
          }
          else for(let j=0;j<12;j++){
            const h=.3+((j*7+r)%5)*.04
            b.box(j*.176-.97,y+.05+h/2,.08,.16,h,.46,colors[(j+r)%5])
            if(j%3===0)b.box(j*.176-.97,y+.14,.315,.14,.026,.01,gold)
          }
        }
        break
      }
      case 'hoop':
        b.box(0,.12,-.36,1.4,.24,.83,iron)
        b.cyl(0,1.46,-.54,.16,2.9,.16,steel)
        b.box(0,2.68,-.14,1.85,1.08,.1,ivory,1)
        for(const s of sides){
          b.box(s*.39,2.61,-.08,.05,.58,.02,red)
          b.box(0,2.61+s*.28,-.08,.82,.05,.02,red)
        }
        for(let i=0;i<16;i++){
          const a=i*Math.PI/8
          b.at(0,2.33,.32,a,()=>{
            b.box(0,0,.39,.16,.05,.05,0xe34f16)
            b.cyl(0,-.24,.34,.015,.48,.015,ivory,0,0,.22)
          })
        }
        b.ball(.55,.21,.37,.42,.42,.42,0xae5022)
        break
      case 'clock':
        b.box(0,1.29,0,.84,2.58,.68,walnut,1)
        for(const y of [.12,1.66,2.61])b.box(0,y,0,1.1,.16,.8,wood)
        b.box(0,.9,.35,.56,1.32,.03,iron)
        b.cyl(0,1,.38,.04,1.15,.04,gold)
        b.cyl(0,.61,.38,.37,.05,.37,gold,0,0,H)
        b.cyl(0,2.15,.36,.78,.06,.78,ivory,0,0,H)
        for(let j=0;j<12;j++)b.box(.33*Math.sin(j*Math.PI/6),2.15+.33*Math.cos(j*Math.PI/6),.397,.03,.065,.01,walnut,0,0,0,-j*Math.PI/6)
        b.box(.1,2.2,.4,.26,.035,.01,iron,0,0,0,.45)
        b.box(-.06,2.02,.4,.035,.31,.01,iron,0,0,0,-.45)
        break
      case 'piano':
        b.box(0,.74,-.45,2.22,1.48,.65,walnut,1)
        b.box(0,1.52,-.45,2.3,.08,.76,wood)
        b.box(0,.77,.06,2.24,.14,.48,walnut)
        for(let i=0;i<35;i++){
          b.box(-1.02+i*.06,.85,.1,.057,.04,.35,ivory)
          if(![2,6].includes(i%7))b.box(-.99+i*.06,.89,.025,.035,.06,.2,iron)
        }
        for(const s of sides)b.cyl(s*1.04,.37,.23,.09,.74,.09,walnut)
        b.box(0,.41,.64,1.19,.15,.39,red)
        for(const s of sides)b.box(s*.5,.18,.64,.08,.36,.32,wood)
        break
      case 'table':
        b.box(0,.82,0,2.46,.12,1.24,wood,1)
        b.box(0,.89,0,2.46,.02,.38,red)
        for(const s of sides)for(const t of sides){
          b.cyl(s*1.05,.4,t*.48,.13,.8,.13,walnut)
          b.cyl(s*.65,.91,t*.4,.37,.04,.37,ivory)
        }
        for(const j of [-1,0,1]){
          b.cyl(j*.28,1.13,0,.08,.46,.08,ivory)
          b.ball(j*.28,1.42,0,.05,.13,.05,0xffb535,4)
        }
        break
      case 'casks':
        for(const [x,y] of [[-.54,.56],[.54,.56],[0,1.5]]){
          b.cyl(x,y,0,1.04,1.24,1.04,wood,1,0,H)
          for(const s of sides)b.cyl(x,y,s*.51,1.08,.09,1.08,iron,0,0,H)
          b.cyl(x,y-.26,.64,.12,.11,.12,gold,0,0,H)
        }
        break
      case 'pod':
        b.cyl(0,1.7,0,1.46,3.34,1.46,blue)
        for(const y of [.3,3.04]){
          b.cyl(0,y,0,1.81,.59,1.81,iron,1)
          b.cyl(0,y,0,1.83,.082,1.83,cyan,4)
        }
        for(let j=0;j<8;j++)b.at(0,0,0,j*Math.PI/4,()=>{
          b.box(0,1.65,.74,.11,2.3,.15,steel)
          b.box(0,1.65,.825,.032,1.91,.02,cyan,4)
        })
        break
      case 'rack':
        for(const s of sides){
          b.box(s*.58,1.26,0,1.13,2.52,.93,iron)
          for(let j=0;j<10;j++){
            b.box(s*.58,.22+j*.23,.46,1,.18,.07,0x465364)
            b.box(s*.58-.32,.22+j*.23,.497,.14,.038,.015,j%3?cyan:red,4)
          }
        }
        break
      case 'console':
        b.box(0,.47,0,2.25,.94,1.14,iron,1)
        b.box(0,.98,0,2.38,.1,1.28,steel)
        for(const s of sides){
          b.box(s*.57,1.43,-.34,1.09,.76,.18,iron)
          b.box(s*.57,1.43,-.24,.98,.63,.03,0x123346,4)
          for(let j=0;j<7;j++){
            const h=.08+(j*3%7)*.06
            b.box(s*.57-.36+j*.12,1.17+h/2,-.216,.08,h,.02,j===2?gold:cyan,4)
          }
          b.box(s*.57,1.05,.26,.88,.05,.37,iron)
          for(let j=0;j<4;j++)b.box(s*.57,1.08,.14+.08*j,.78,.015,.046,steel)
        }
        break
      case 'turbine':
        b.box(0,.25,0,2.45,.5,1.55,iron)
        b.cyl(0,1,0,1.72,1.55,1.72,steel,1,0,H)
        b.cyl(0,1,.78,1.48,.06,1.48,iron,0,0,H)
        for(let j=0;j<12;j++)b.at(0,1,.83,0,()=>b.box(0,.38,0,.17,.58,.04,steel,0,0,.33),0,j*Math.PI/6)
        b.cyl(0,1,.85,.43,.1,.43,gold,0,0,H)
        break
      case 'bunks':
        for(const y of [.41,1.51]){
          b.box(0,y,0,2.36,.1,1.12,iron)
          b.box(0,y+.13,0,2.26,.16,1.08,0x777f6c,1)
          b.box(.5,y+.24,0,1.22,.07,1.08,blue,1)
          b.ball(-.85,y+.26,0,.52,.2,.93,ivory)
        }
        for(const s of sides)for(const t of sides)b.cyl(s*1.15,1.03,t*.56,.08,2.06,.08,steel)
        for(let j=0;j<4;j++)b.box(.9,.39+j*.35,.57,.52,.05,.06,steel)
        b.cyl(.65,.94,.57,.06,1.86,.06,steel)
        break
      case 'bars':
        for(let j=-6;j<=6;j++)b.cyl(j*.19,1.72,0,.065,3.44,.065,iron)
        for(const y of [.16,1.17,2.38,3.29])b.box(0,y,0,2.46,.13,.12,steel,1)
        b.box(.83,1.23,0,.48,.42,.26,iron)
        b.cyl(.78,1.2,.14,.11,.04,.11,gold,0,0,H)
        break
      case 'washer':
        for(const s of sides){
          b.box(s*.58,.69,0,1.14,1.38,1.1,steel,1)
          b.cyl(s*.58,.59,.56,.85,.09,.85,iron,0,0,H)
          b.cyl(s*.58,.59,.61,.65,.02,.65,0x273944,0,0,H)
          b.box(s*.58,1.21,.56,.94,.18,.04,ivory)
          b.cyl(s*.58+.29,1.21,.59,.14,.06,.14,iron,0,0,H)
        }
        break
      case 'weights':
        b.box(0,.48,.11,.56,.15,1.36,walnut)
        for(const s of sides){
          b.box(0,.21,s*.43,.36,.42,.1,iron)
          b.box(s*.77,.55,-.42,.09,1.1,.09,steel)
          b.cyl(s*.97,1.1,-.42,.61,.29,.61,iron,0,0,0,H)
        }
        b.cyl(0,1.1,-.42,.06,2.4,.06,steel,0,0,0,H)
    }
  })
}

import type {GameMap,Prop} from '../../shared/maps'
import {Painter} from './paint'
import {keyDepth,keyPosition,pickupLift,taskPresses} from './actions'

const steel=0xb3b8b3,iron=0x56605e,black=0x202424,pale=0xeee8d4,blue=0x427573,brass=0xcb9d64
const half=Math.PI/2
function cross(b:Painter,x:number,y:number,z:number,s:number){
  b.box(x,y,z,s,s*.29,.016,0xd73926)
  b.box(x,y,z,s*.29,s,.016,0xd73926)
}

function bookcase(b:Painter,w:number,h:number,d:number,meds:boolean){
  b.box(0,h*.5,-d*.45,w,h,.1,iron)
  for(const x of [-1,1])b.box(x*(w*.5-.05),h*.5,0,.08,h,d,steel)
  const sections=Math.max(1,Math.floor(w/1.25))
  for(let i=1;i<sections;i++)b.box(-w*.5+i*w/sections,h*.5,0,.06,h,d,steel)
  for(let i=0;i<6;i++){
    b.box(0,.15+i*.39,0,w,.055,d,steel)
    if(i===5)break
    const count=Math.floor(w/(meds?.22:.29))
    for(let j=0;j<count;j++){
      const k=i*3+j,x=((j+.5)/count-.5)*(w-.1)
      if(k%7===3)continue
      if(meds&&k%3===0){
        b.cyl(x,.28,.12,.13,.2,.13,brass)
        b.cyl(x,.398,.12,.11,.04,.11,pale)
        b.cyl(x,.28,.12,.136,.09,.136,pale)
      }else{
        const ht=.22+.035*(k%4)
        b.box(x,.18+i*.39+ht*.5,.06,meds?.16:.245,ht,d*.7,[0x9c6246,0xa8ab9a,0x687977,0x927f64,0x979f87][k%5])
        if(k%2===0)b.box(x,.26+i*.39,.065+d*.35,.14,.064,.011,pale)
      }
    }
  }
}

function wheels(b:Painter,w:number,d:number,h:number){
  for(const x of [-1,1])for(const z of [-1,1]){
    const xx=x*(w*.5-.097),zz=z*(d*.5-.11)
    b.cyl(xx,h/2+.04,zz,.051,h-.08,.051,steel)
    b.cyl(xx,.081,zz,.16,.083,.16,black,0,0,0,half)
    b.cyl(xx,.081,zz,.08,.09,.08,steel,0,0,0,half)
  }
}
function bed(b:Painter,w:number,d:number,model:string){
  const cot=model==='bed',sheet=cot?0xbecfc4:0x879a8a
  wheels(b,w,d,.66)
  b.box(0,.57,0,w,.1,d,iron)
  b.box(0,.66,0,w*.97,.155,d*.93,sheet)
  b.box(0,.78,-d*.30,w*.75,.135,.46,pale,0,-.14,-.07)
  if(model==='gurney'||model==='slab'){
    b.ball(-.06,.82,-.72,.36,.32,.42,0x978f7c)
    b.ball(0,.88,-.13,.7,.44,1.08,0x9f9580)
    b.ball(0,.82,.54,.52,.34,1.08,0x9f9580)
    for(const i of [-.29,.08,.37])b.box(0,1.05-.23*Math.abs(i),i,.61,.035,.08,0x958970,0,0,0,.013)
  }else{
    b.box(0,.763,.32,w*.98,.071,d*.58,0x668e88)
    b.box(0,.805,-.25,w*.98,.08,.26,0x769494,0,.055)
    b.box(-w*.49,.6,.31,.032,.35,d*.57,0x617f79)
  }
  for(const side of [-1,1]){
    const z=side*(d*.5-.03)
    for(const x of [-1,1])b.cyl(x*(w*.5-.065),.76,z,.046,.59,.046,steel)
    b.box(0,1.03,z,w-.08,.053,.053,steel)
    b.box(0,.858,z,w-.18,.21,.041,cot?0x779d91:iron)
    for(const i of [-1,1])b.cyl(side*(w/2-.033),.77,i*d*.27,.034,.413,.034,iron)
    b.cyl(side*(w/2-.033),.97,0,.042,d*.55,.042,steel,0,0,half)
  }
  if(cot){
    b.cyl(.54,1.24,-.78,.028,1.48,.028,steel)
    b.box(.54,1.97,-.78,.31,.035,.025,steel)
    b.box(.42,1.79,-.78,.14,.27,.085,0xc0ccc1)
    b.box(.42,1.795,-.73,.095,.085,.014,0x608181)
    b.cyl(.42,1.45,-.78,.008,.44,.008,0x909d89)
  }
}

function crt(b:Painter,x:number,y:number,z:number,scale:number){
  b.box(x,y,z,.82*scale,.59*scale,.52*scale,0x4e524d)
  b.box(x,y,z+.25*scale,.716*scale,.47*scale,.067*scale,0x111f22)
  b.box(x,y,z+.29*scale,.68*scale,.43*scale,.02,0x38615e,4)
  for(let i=-3;i<=3;i++)b.box(x,y+i*.046*scale,z+.304*scale,.67*scale,.012*scale,.015,0x2e5550,4)
  for(let i=0;i<3;i++)b.box(x-(.08+.04*i)*scale,y+i*.058*scale,z+.317*scale,.34*scale,.014*scale,.01,0x80c8b6,4)
  b.ball(x+.354*scale,y-.239*scale,z+.299*scale,.024,.024,.024,0xff461b,4)
}

export function furnish(b:Painter,map:GameMap,p:Prop){
  const {model,yaw}=p
  const w=Math.abs(Math.sin(yaw))>.5?p.d:p.w,d=Math.abs(Math.sin(yaw))>.5?p.w:p.d
  const front=d*.5
  const object=map.objects.find(o=>o.id===p.object)
  switch(model){
    case 'locker':case 'cupboard':{
      // Leave space behind the hinged doors for the private entry animation.
      b.box(0,1,-front+.022,w,2,.044,0x101619)
      for(const side of [-1,1])b.box(side*(w*.5-.021),1,0,.042,2,d,iron)
      b.box(0,.022,0,w,.044,d,iron)
      if(!object)cabinetFront(b,w,front,model==='locker',0)
      b.box(0,2,0,w+.04,.069,d+.076,steel)
      break
    }
    case 'bed':case 'stretcher':case 'gurney':case 'slab':
      bed(b,w,d,model);break
    case 'surgery':{
      b.cyl(0,.5,0,.58,1,.58,iron)
      b.cyl(0,.12,0,1.18,.18,1.18,steel)
      b.box(0,.98,0,w,.12,d,steel)
      for(const [y,z,l,a] of [[1.17,-.85,.78,.28],[1.09,0,.86,0],[1.04,.86,.7,.13]])b.box(0,y,z,w*.9,.13,l,blue,0,0,a)
      b.cyl(0,3.1,0,.095,.74,.095,steel)
      b.cyl(0,2.68,0,1.63,.22,1.63,pale)
      for(let i=0;i<7;i++){
        const x=Math.sin(i*1.047)*.54,z=Math.cos(i*1.047)*.54
        b.cyl(i===6?0:x,2.54,i===6?0:z,.36,.076,.36,0xc6e7e7,4)
      }
      break
    }
    case 'crate':
      b.box(0,.69,0,w,1.36,d,0x836849,1)
      for(const side of [-1,1]){
        b.box(w*.33*side,.7,0,.13,1.42,d+.08,0x463f32)
        b.box(0,.7,d*.51*side,w,.15,.044,0x524939)
      }
      b.box(0,.86,front+.042,.5,.36,.016,pale)
      cross(b,0,.86,front+.054,.29)
      break
    case 'shelf':case 'medicine':bookcase(b,w,2.1,d,model==='medicine');break
    case 'archive':
      if(p.z>-15){bookcase(b,w,2.1,d,false);break}
      b.box(0,1.31,0,w,2.62,d,iron)
      for(let i=0;i<3;i++)for(let j=-1;j<=1;j++){
        b.box(j*w*.33,.47+i*.84,front,w*.31,.775,.065,steel,1)
        b.box(j*w*.33,.48+i*.84,front+.09,.33,.064,.084,iron)
        b.box(j*w*.33,.67+i*.84,front+.04,.18,.084,.012,pale)
      }
      break
    case 'screen':
      for(const x of [-1,1])b.cyl(x*w/2,1,0,.046,2,.046,steel)
      for(let i=0;i<18;i++)b.box(((i+.5)/18-.5)*w,1.22,.03*(i%2),w/17,1.53,.04,i%2?0x668781:0x7b938d,1,i%2?-.31:.31)
      b.box(0,2.02,0,w+.05,.046,.046,steel)
      break
    case 'plant':
      b.cyl(0,.26,0,.52,.53,.52,0x744a34)
      for(let i=1;i<=12;i++)b.ball(0,.8,0,.077,.91,.16,0x596648,0,i*1.4,0,.27+i*.054)
      break
    case 'chair':case 'bench':{
      const draw=()=>{
        for(const s of [-1,1])for(const z of [-1,1])b.cyl(s*w*.38,.21,z*.29,.04,.42,.04,iron)
        b.box(0,.36,0,w,.064,.6,steel)
        const n=Math.round(w/.58)
        for(let i=0;i<n;i++){
          const x=w*((i+.5)/n-.5)
          b.box(x,.437,0,w/n-.037,.11,.62,blue)
          b.box(x,.72,-.317,w/n-.037,.61,.105,blue,0,0,-.12)
        }
        for(const x of [-1,1])b.box(x*(w*.5-.044),.663,-.015,.058,.056,.6,steel)
      }
      if(model==='chair')b.at(0,.34,0,0,draw,1.47,.2)
      else draw()
      break
    }
    case 'counter':case 'station':case 'desk':case 'sink':case 'monitor':{
      const desk=model==='desk'
      b.box(0,.88,0,w,.1,d,pale)
      for(const side of [-1,1])b.box(side*(w*.5-.075),.42,0,.125,.84,d*.96,iron)
      if(!desk){
        b.box(0,.42,0,w-.1,.85,d*.9,blue,1)
        if(model==='counter'&&w>4){
          b.box(0,1.11,.48,w,.5,.18,blue)
          b.box(0,1.39,.47,w+.1,.075,.56,pale)
          b.box(0,.8,.626,.75,.75,.036,pale)
          cross(b,0,.8,.66,.58)
        }else{
          const n=Math.ceil(w/.84)
          for(let i=0;i<n;i++){
            const x=w*((i+.5)/n-.5)
            for(const y of [.25,.63]){
              b.box(x,y,front,w/n-.03,.33,.045,0x788e83)
              b.box(x,y+.05,front+.044,.19,.035,.05,steel)
            }
          }
        }
      }
      if(model==='monitor'){
        for(let i=-1;i<=1;i++)for(let j=0;j<2;j++)crt(b,i*.96,1.27+j*.68,-.15,1.1)
      }else if(model==='station'||object?.kind==='task'||w>4){
        crt(b,-w*.27,1.22,-.088,.94)
        b.box(-w*.27,.975,.29,.56,.051,.17,0x5a625f)
      }else if(model==='sink'){
        b.box(0,.934,0,1,.026,.72,iron)
        b.cyl(0,1.095,-.3,.045,.35,.045,steel)
        b.box(0,1.25,-.2,.053,.046,.24,steel)
      }
      if(object?.kind==='task'){
        b.box(-.08,.962,front-.058,.47,.066,.17,black)
        b.box(-.08,1.003,front-.115,.42,.024,.027,steel)
      }else if(object?.kind==='key'){
        b.box(-.14,.963,front-.105,.32,.066,.21,iron)
        b.box(-.14,1,front-.105,.30,.011,.19,black)
      }else if(object?.kind==='clue'){
        const raised=model==='counter'&&w>4
        const y=raised?1.46:.96,z=front-(raised?.13:.18)
        b.box(.08,y,z,.47,.062,.31,brass,0,.05)
        b.box(.09,y+.04,z,.42,.012,.29,0xebe2c9,0,.09)
        for(let i=0;i<5;i++)b.box(.1,y+.051,z-.08+.04*i,.27,.006,.013,iron)
      }
      break
    }
    case 'cart':
      wheels(b,w,d,.8)
      for(const y of [.25,.57,.86])b.box(0,y,0,w,.068,d,steel)
      for(let i=0;i<6;i++)b.cyl(-.36+i*.14,1,0,.096,.24,.096,i%2?pale:brass)
      break
    case 'generator':
      b.box(0,.2,0,w,.4,d,iron)
      b.cyl(0,1,0,1.35,w-.29,1.35,0x6b847a,1,0,0,half)
      for(let i=0;i<10;i++)b.cyl(-w*.4+i*.28,1,0,1.49,.08,1.49,iron,0,0,0,half)
      for(const i of [-1,1])b.cyl(i*.8,2.1,0,.22,2.4,.22,steel)
      break
    case 'panel':
      b.box(0,1.17,0,w,2.34,d,iron)
      for(const x of [-.75,0,.75]){
        b.box(x,1.12,front,.68,1.99,.09,0x748984)
        for(let j=0;j<4;j++){
          b.box(x,.69+j*.28,front+.06,.54,.15,.044,black)
          if(object?.kind==='task'&&x===0&&j===2)continue
          b.box(x,.69+j*.28,front+.105,.14,.094,.13,0x972a18)
        }
        if(object?.kind!=='task')b.cyl(x,1.83,front+.1,.16,.066,.16,0xff4a19,4,0,half)
      }
      break
    case 'vent':case 'radiator':
      b.box(0,.73,0,w,1.4,d,model==='vent'?black:iron)
      for(let i=0;i<12;i++)b.box(0,.19+i*.098,front,w-.11,.059,.066,steel,0,0,.28)
      for(const side of [-1,1])b.box(side*w*.48,.73,front,.067,1.36,.07,steel)
      break
  }
}



// Key ownership is per player. Lift it from the edge into the collecting hand.
export function accessItem(b:Painter,front:number,badge:boolean,progress:number){
  const lift=pickupLift(progress)
  if(lift>=.72)return
  b.at(-.14+.09*lift,1.021+.23*lift,front-.055+.36*lift,.25*lift,()=>{
    if(badge){
      b.box(0,0,0,.17,.02,.11,0xe0ebdd,4)
      b.box(0,.012,.024,.17,.007,.03,0x398eb5)
    }else{
      b.cyl(-.055,0,0,.082,.028,.082,0xf1bb61,4)
      b.box(.02,0,0,.13,.025,.023,0xf1bb61,4)
      b.box(.069,0,.017,.024,.025,.05,0xf1bb61,4)
    }
  })
}

// Side hinges let the doors open around the player without changing collision.
export function cabinetFront(b:Painter,w:number,front:number,locker:boolean,open:number){
  for(const side of [-1,1]){
    b.at(side*.488*w,0,front,.96*side*open,()=>{
      const cx=-side*.241*w
      b.box(cx,1,0,w*.48,1.94,.042,locker?0x7c9187:0x9e9985,1)
      b.box(-side*(w*.488-.07),1,.047,.04,.21,.055,brass)
      for(let j=0;j<6;j++)b.box(cx,1.51+j*.046,.029,w*.29,.017,.016,0x1e302d)
      b.box(cx,1.31,.032,.18,.075,.012,pale)
      for(const y of [.19,1.81])b.box(0,y,.032,.03,.1,.025,iron)
    })
  }
}
export function taskLights(b:Painter,model:Prop['model'],front:number,progress:number){
  for(let i=0;i<3;i++){
    const color=progress>=taskPresses[i]?0x5afac4:0xff4a19
    const travel=.026*keyDepth(i,progress),x=keyPosition(i)
    if(model==='panel'){
      b.cyl((i-1)*.75,1.83,front+.1,.16,.066,.16,color,4,0,half)
      b.box(x,1.25,front+.11-travel,.098,.093,.07,steel)
      b.box(x,1.25,front+.15-travel,.065,.051,.012,color,4)
    }else{
      b.box(x,1.007-travel,front-.034,.102,.05,.087,iron)
      b.box(x,1.035-travel,front-.034,.064,.009,.048,color,4)
    }
  }
}


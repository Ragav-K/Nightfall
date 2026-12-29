import {BufferGeometry,Float32BufferAttribute} from 'three'
import type {Painter} from './paint'

type Tint=[number,number,number]
type Vertex=[number,number,number,Tint]
const skin=[0xbe896c,0xd3a084,0x895741,0xb78060,0xa26b4e,0xe2aa8a,0xd19773,0x8f5841,0x704432,0xbc815c,0x995a44,0xd3a782]
const hair=[0x2e211e,0x20191a,0x211d1b,0x291d1c,0x958675,0x813d27,0x9f7037,0x1a1413,0x272323,0x1d202a,0x321c13,0x683025]
const {sin,cos,PI,abs,exp,pow,max,min}=Math
const clamp=(x:number)=>max(0,min(1,x))
const blend=(a:number,b:number,f:number)=>a+(b-a)*f
function rgb(c:number,k=1):Tint{
  return [(c>>16)*k/255,(c>>8&255)*k/255,(c&255)*k/255]
}
function tint(a:Tint,c:number,weight:number):Tint{
  const b=rgb(c),f=clamp(weight)
  return [blend(a[0],b[0],f),blend(a[1],b[1],f),blend(a[2],b[2],f)]
}

// All dimensions in the generator are millimetres. A portrait is one indexed
// mesh with shared normals across each ring, including the seam at the back.
class Surface {
  xyz:number[]=[]
  colors:number[]=[]
  indices:number[]=[]
  grid(cols:number,rows:number,sample:(u:number,v:number)=>Vertex,loop=true,reverse=false){
    const start=this.xyz.length/3,n=loop?cols:cols+1
    for(let j=0;j<=rows;j++)for(let i=0;i<n;i++){
      const [x,y,z,color]=sample(i/cols,j/rows)
      this.xyz.push(x*.001,y*.001,z*.001)
      this.colors.push(...color)
      if(!j||i===cols)continue
      const a=start+(j-1)*n+i,b=a+(i+1===n?1-n:1)
      if(reverse)this.indices.push(a,b,a+n,b,b+n,a+n)
      else this.indices.push(a,a+n,b,b,a+n,b+n)
    }
  }
  build(){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(this.xyz,3))
    g.setAttribute('color',new Float32BufferAttribute(this.colors,3))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    return g
  }
}

// Chin to crown. Each landmark gives height, half-width and the two
// sagittal limits. Interpolating them independently keeps the jaw angular.
const profile=[
  [-111,1,-75,-74],[-108,21,-93,-51],[-101,35,-99,-27],[-90,48,-101,0],
  [-73,61,-100,33],[-54,67,-101,61],[-35,71,-99,84],[-16,77,-98,99],
  [0,78,-96,104],[15,78,-99,109],[38,79,-96,108],[59,79,-91,103],
  [75,75,-83,96],[94,62,-66,80],[107,45,-47,59],[117,24,-23,35],[120,1,3,5]
]
function section(y:number,col:number){
  let i=1
  while(i<profile.length-1&&profile[i][0]<y)i++
  const a=profile[i-1],b=profile[i]
  return blend(a[col],b[col],clamp((y-a[0])/(b[0]-a[0])))
}
const iris=[0x48342a,0x526446,0x3b2920,0x674629,0x4d5d60,0x476460,0x615033,0x442e23,0x352622,0x51321e,0x415957,0x49583a]
function portrait(id:number,compact:boolean){
  const mesh=new Surface(),slim=id%2===1
  const width=[1,.945,1.075,.965,1.064,.98,.963,.961,1.04,.94,1.08,1.002][id],face=skin[id],locks=hair[id]
  // Sample more densely around the eyes and mouth than the back of the skull.
  const jawScale=[.98,.91,1.08,.98,1.1,.94,.96,1.02,1.03,.92,1.09,.96][id]
  const bridge=[1,.88,1.18,.92,1.09,.93,1.04,.97,1.12,.9,1.16,.95][id]
  const expression=[1,2,0,-1,-2,2,0,1,-1,2,-2,1][id]
  mesh.grid(compact?52:108,compact?46:100,(u,v)=>{
    const a=(u-.5)*2*PI,theta=a-.54*sin(a),c=cos(theta)
    const y=v<.75?-111+v*200:39+(v-.75)*324
    const w=section(y,1)*width*blend(1,jawScale,clamp((-y-20)/70))
    const x=w*sin(theta),r=abs(x),front=section(y,2),back=section(y,3)
    let z=(back+front)*.5-(back-front)*.5*(c<0?c:pow(c,.64))
    let col=rgb(face,.97+.026*sin(7*x+11*y))
    if(c>0){
      const lobe=(cx:number,cy:number,w:number,h:number)=>exp(-(((r-cx)/w)**2+((y-cy)/h)**2))
      const orbit=lobe(32,1,17,10),cheek=lobe(43,-19,22,15)
      const brow=lobe(32,14,23,7),ridge=lobe(0,-15,9,24)
      const nose=lobe(0,-32,10*bridge,10),wing=lobe(13*bridge,-36,7,6)
      const nostril=lobe(10*bridge,-39,4.1,2.9)
      const mouth=y+60+.79*cos(.24*r)-expression*clamp(r/25)**2+.26*x/25
      const lip=exp(-((mouth/(slim?6.3:5.4))**2+(r/24)**4))
      const line=exp(-((mouth/1.28)**2+(r/25)**6))
      z+=8*orbit-4*cheek-(slim?3:5)*brow-10*bridge*ridge-(slim?14:17)*nose-10*wing+4*nostril
      z+=3*lobe(41,-46,14,14)-4*lobe(0,-59,26,15)-4*lip+2*line-6*lobe(0,-92,23,11)
      z+=2*lobe(0,-76,21,5)+lobe(0,-49,3,7)
      const underEye=lobe(31,-7,15,2.6)
      const lid=lobe(31,6.5,14,1.85)
      const fold=lobe(18+.34*(-y-37),-49,2.8,12)
      z-=1.05*underEye+1.65*lid+1.05*lobe(6,-50,3,6)+1.9*lobe(0,-65,16,3)
      z+=fold*(slim?.65:1.48)
      col=tint(col,0x552921,.11*fold+.16*lobe(0,-71,16,3))
      col=tint(col,0xd78066,.14*lobe(44,-24,18,10)+.13*lobe(0,-34,9,5))
      const freckles=sin(732*x+y)*sin(31*y-7*x)
      if(freckles>.79)col=tint(col,0x643622,.32*lobe(27,-17,39,12))
      col=tint(col,0x482623,.42*orbit+.19*underEye+.32*lid)
      col=tint(col,0x753e2e,.18*lobe(23,-43,4,11)+.22*lobe(24,-63,4,4)+.16*lobe(0,-77,17,4))
      col=tint(col,0xbf5842,.15*cheek+.12*nose)
      col=tint(col,0x2d1816,.72*nostril+.14*lobe(0,-42,19,5))
      col=tint(col,slim?0x8f4844:0x713d37,.85*lip)
      col=tint(col,0x331914,.95*line)
      if(!slim){
        const jaw=clamp((-y-77+r*.72)/17),moustache=lobe(15,-52,14,6)
        const fuzz=(id===2||id===4?.9:id===6?.16:.51)+.10*sin(59*x+3*y)
        const beard=id===10?moustache*2:max(jaw*(1-.95*lobe(0,-64,26,14)),moustache)
        col=tint(col,locks,fuzz*beard)
        z-=beard*(id===2?3.4:1.2)
      }
      // Eyebrows follow the orbital ridge, easing towards the temples.
      const arch=12+expression*.72+(slim?6:4)*sin(clamp((r-12)/42)*PI*.88)
      const browHair=clamp((r-8)/7)*clamp((58-r)/11)*exp(-(((y-arch)/(slim?2.3:3.7))**2))
      col=tint(col,locks,browHair*(1.38+.23*sin(5*x+y)))
      z-=1.4*browHair
      col=tint(col,0x271d1c,.32*clamp((y+20)/68))
      if(id===0)col=tint(col,0x2e211f,.57*clamp((r-45)/29))
    }
    return [x,y,z,col]
  })
  mesh.grid(24,6,(u,v)=>{
    const a=u*PI*2,w=(slim?48:54)+11*(1-v)**3
    const tendon=cos(4*a+v*.65)*2
    return [(w+tendon)*sin(a),-161+126*v,12-(w+5+tendon)*cos(a),rgb(face,.48+.15*cos(a)+.14*sin(v*PI)+.028*tendon)]
  })
  for(const s of [-1,1]){
    mesh.grid(12,9,(u,v)=>{
      const a=u*PI*2,k=sin(v*PI),fold=exp(-(((v-.52)/.26)**2))
      return [s*(75*width+(v-.4)*9)+k*sin(a)*(12-4*fold),-36+58*v,1-k*cos(a)*15+8*v,
        rgb(face,.84-.23*fold+.11*sin(PI*v*3))]
    })
  }
  // Scalp with a widow's peak, swept-back sections and sideburns.
  if(id!==10)mesh.grid(compact?56:128,compact?13:26,(u,v)=>{
    const a=u*2*PI,c=cos(a),front=clamp((c-.12)/.66)
    const hairline=-73+73*clamp(1+c)+front*((id===0?40:56)+7*sin(2*a+id)+4*cos(5*a+id))+3*sin(7*a)+2*cos(13*a)
    const y=blend(hairline,119,v),strand=a+(.24+.19*sin(id))*v+.13*sin(a*2)*v+.025*sin(10*v+id)
    const lock=sin(17*strand)+.5*sin(33*strand)
    const crown=min(1,(1-v)*16)*(.96+.04*clamp(v*9))
    const radius=(section(y,1)*width+(slim?11:5)+2*lock)*crown
    const d=section(y,3)-section(y,2),extra=slim?19:7
    return [sin(a)*radius,y+v*extra,section(y,2)+d*.5-c*(d*.5+extra+2*lock)*crown,
      rgb(locks,1+.23*lock+.16*cos(53*strand)+.19*sin(v*PI))]
  })
  // Tapered, swept locks share the portrait buffer and its draw call.
  if([0,1,5,6,11].includes(id)){
    const count=compact?8:15
    for(let i=0;i<count;i++)mesh.grid(compact?5:8,compact?6:11,(u,v)=>{
      const a=u*PI*2,k=i/(count-1),side=id%2?1:-1
      const angle=side*(-.94+1.88*k+.36*v)
      const h=(id===0?34:id===1?53:48)+7*sin(k*5+id)+2*sin(17*i)
      const y=blend(h,94,v),w=(7+3*sin(v*PI))*min(1,.32+v*6)
      const d=section(y,3)-section(y,2),extra=slim?19:8
      const radius=section(y,1)*width+(slim?11:6)
      return [sin(angle)*(radius+w*.52)+sin(a)*w,y+v*extra,
        section(y,2)+d*.5-cos(angle)*(d*.5+extra+1+w*.34)-cos(a)*w*.48,
        rgb(locks,.94+.21*cos(a)+.19*sin(i*17)+.1*sin(v*5+i))]
    })
  }
  if(id===2||id===3)hat(mesh,id===2)
  if(id===7){
    // Stitched felt brim with a shallow wave and a pinched crown.
    for(const back of [true,false])mesh.grid(48,5,(u,v)=>{
      const a=2*PI*u,r=83+71*v
      return [r*sin(a),43+v*(12*sin(a)**2-13*cos(a))-(back?6:0),-(r+27)*cos(a),rgb(0x90674a,(back?.46:1)*(v===1?.7:1))]
    },true,!back)
    mesh.grid(48,12,(u,v)=>{
      const a=u*2*PI,k=1-.16*v-clamp((v-.82)*5)*.84
      return [106*k*sin(a),43+134*v-26*clamp((v-.83)*6),-135*k*cos(a),rgb(v<.24?0x402c21:0x80583e)]
    })
  }
  if(id===8){
    mesh.grid(64,24,(u,v)=>{
      const a=2*PI*u,t=PI*.5*v,curl=sin(9*a+8*t)*cos(9*t)+.5*cos(17*a+4*t)
      const r=(110+9*curl)*cos(t)
      return [r*sin(a),10+158*sin(t)+(cos(a)*31+curl*8*v)*cos(t),13-(r+23*cos(t))*cos(a),rgb(locks,1+.28*curl)]
    })
  }
  return mesh.build()
}

function hat(mesh:Surface,knit:boolean){
  const fabric=knit?0x303437:0x414643
  mesh.grid(64,13,(u,v)=>{
    const a=u*PI*2,k=cos(v*PI*.5),r=knit?1.04:1
    const seam=abs(cos(3*a))>.98?.76:1
    const lift=knit?10*sin(4*a)*v*k:0
    return [101*k*sin(a)*r,40+sin(v*PI*.5)*(knit?112:107)+lift,7-132*k*cos(a),rgb(fabric,seam)]
  })
  mesh.grid(knit?96:48,6,(u,v)=>{
    const a=u*PI*2,r=sin(v*PI)*3+(knit?cos(48*a):0)
    const dye=knit?.89+.17*cos(48*a):1
    return [((knit?106:102)+r)*sin(a),22+v*(knit?44:28)+7*cos(a),8-(132+r)*cos(a),rgb(fabric,(.58+.5*sin(v*PI))*dye)]
  })
  if(!knit){
    // Both sides of the curved bill are visible during camera rotation.
    for(const underside of [true,false])mesh.grid(22,5,(u,v)=>{
      const x=u*2-1
      return [94*x,42-26*x*x-10*v-(underside?5:0),
        -40-26*(1-x*x)-v*(122-90*x*x),rgb(fabric,underside?.46:v===1?.70:1)]
    },false,!underside)
    mesh.grid(22,1,(u,v)=>{
      const x=u*2-1
      return [94*x,27+5*v-26*x*x,-188+116*x*x,rgb(fabric,.76)]
    },false)
  }
}

// An open, lined hood with a rolled lip, horizontal folds near the collar
// and a centre seam running from the forehead to the nape.
function hood(){
  const mesh=new Surface()
  function panel(u:number,v:number,lining:number):Vertex{
    const t=PI*(u*2-1),c=cos(t),s=sin(t)
    const arch=clamp((v-.55)/.45),gap=(.85-.14*v)*cos(arch*PI/2)
    const a=t*(1-gap/PI),k=cos(arch*PI*.5)
    const rim=exp(-(((abs(t)-PI)/.15)**2))
    const fold=sin(27*v+2*sin(a))*(1-v)**2*10
    const thickness=-8*lining
    const w=(139-25*v+fold+thickness+rim*4)*k
    const d=(158-16*v+fold+thickness)*k
    const light=blend(.87+.12*sin(27*v+2*sin(a))*(1-v)-.20*rim-.22*exp(-((t/.10)**2)),.26,lining)
    const rise=v<.55?v*312:171.6+140.4*sin(arch*PI*.5)
    return [w*sin(a),-148+rise+thickness*arch+17*c*(1-v),22+d*cos(a)-38*rim*k-48*arch,rgb(0xffffff,light)]
  }
  for(const layer of [0,1]){
    mesh.grid(48,22,(u,v)=>panel(u,v,layer),false,!layer)
    mesh.grid(3,22,(u,v)=>{
      const [x,y,z,col]=panel(layer,v,u)
      return [x,y,z-3*sin(PI*u),col]
    },false,layer===1)
  }
  return mesh.build()
}

function ponytail(){
  const mesh=new Surface()
  mesh.grid(32,18,(u,v)=>{
    const a=u*PI*2,wave=sin(a*7+v*5)+.55*cos(16*a-v*4)
    const w=(18+30*sin(v*PI*.88)+5*wave)*min(1,v*8)
    return [w*sin(a)+9*sin(v*6),-267+266*v+v*8*wave,43+15*sin(v*4)-w*cos(a),rgb(0xffffff,.88+.17*wave)]
  })
  return mesh.build()
}

/** Head pivot between the ears. Only eyelids, gaze and tied hair move separately. */
export function head(b:Painter,id:number,dye:number,sway:number,t:number){
  b.sculpt('portrait'+id,()=>portrait(id,b.compact),0,0,0,1,1,1,0xffffff,8)
  const blink=clamp((abs((t+id*1.13)%4.3-.17)-.018)/.068)
  const gaze=.00125*Math.tanh(4*sin(t*.97+id))
  for(const s of [-1,1]){
    if(!b.distant)b.at(s*.032,0,-.085,-s*.31,()=>{
      if(blink>.02){
        b.ball(0,0,0,.030,.0098*blink,.011,0xb8aa9f,8)
        b.ball(gaze-.0019*s,.0007,-.005,.0128,.0097*blink,.004,iris[id],8)
        b.ball(gaze-.0019*s,.0007,-.007,.006,.007*blink,.002,0x160f0d,8)
        b.ball(gaze-.0019*s-.0015,.002,-.008,.002,.002*blink,.001,0xffffff,4)
      }
      b.ball(0,blink*.005-.0006,-.005,.031,.0021,.004,hair[id],8,0,0,s*.07)
    })
    if(id===1||id===3){
      b.ball(s*.073,.007,-.055,.012,.128,.018,hair[id],6,0,-.12,s*.055)
      b.ball(s*.067,-.018,-.064,.005,.109,.005,hair[id],6,0,.07,s*.09)
    }
  }
  if(id===0){
    b.sculpt('hood',hood,0,0,0,1,1,1,dye)
  }
  if(id===1||id===3){
    const high=id===1
    b.ball(0,high?.043:-.037,.103,.082,.067,.062,0x242424)
    b.sculpt('ponytail',ponytail,0,high?.048:-.031,.098,high?1:1.33,high?1:.86,1,
      hair[id],6,0,-.045+.07*sin(2*t)*abs(sway),.17*sway)
  }
  if(id===4){
    // Knotted bandana, silver beard and moustache.
    b.cyl(0,.052,.005,.19,.049,.24,0x813427,6,0,-.055)
    b.cyl(0,.042,.005,.192,.006,.242,0xc69562,6,0,-.055)
    b.ball(-.048,.043,.111,.063,.061,.07,0x702f27)
    b.ball(0,-.099,-.079,.079,.059,.058,hair[id],6)
    for(const s of [-1,1]){
      b.pad(-.048,.001,.128,.028,.133,.016,0x813427,6,0,-.2,s*.36)
      b.ball(.017*s,-.055,-.105,.046,.018,.017,hair[id],6,0,0,-s*.32)
      b.ball(.022*s,-.087,-.068,.078,.077,.078,hair[id],6,0,.32,-s*.39)
    }
  }
  if(id===5||id===8||id===10){
    // Tinted aviators, thin brass spectacles or goggles parked on the brow.
    const high=id===10,round=id===8
    b.at(0,high?.057:0,high?-.109:-.105,0,()=>{
      const frame=round?0xba8e58:high?0x584431:0x48332a
      b.box(0,.005,0,.036,.005,.006,frame,7)
      for(const s of [-1,1]){
        b.box(.075*s,.008,.055,.005,.007,.12,frame,7,s*.08)
        b.at(s*.038,0,0,-s*.14,()=>{
          if(round){
            for(let i=0;i<14;i++){
              const a=i*PI/7
              b.box(.03*cos(a),.03*sin(a),0,.003,.015,.003,frame,7,0,0,a)
            }
          }else{
            b.cyl(0,0,0,.073,high?.038:.006,high?.072:.054,frame,7,0,PI/2)
            b.cyl(0,0,high?-.02:-.004,.063,.005,high?.06:.046,0x20323b,7,0,PI/2)
            b.box(-.006,.008,high?-.023:-.007,.023,.005,.002,0x708487,7,0,0,-.4)
          }
        })
      }
    })
    if(high)b.cyl(0,.058,.004,.187,.034,.22,0x382e28)
  }
  if(id===5){
    b.ball(0,.112,.087,.113,.114,.104,hair[id])
    b.ball(0,.149,.094,.126,.108,.119,0x713122)
    for(const s of [-1,1])b.ball(.082*s,-.031,0,.012,.033,.012,0xd6ae77,7)
  }
  if(id===6){
    b.cyl(0,.046,0,.19,.034,.232,0x26332d)
    b.pad(0,.049,-.113,.089,.048,.037,0x292c2c)
    b.cyl(0,.049,-.139,.045,.021,.045,0xb48643,7,0,PI/2)
    b.cyl(0,.049,-.151,.032,.005,.032,0x8794a1,7,0,PI/2)
  }
  if(id===7){
    b.at(0,.017,.116,0,()=>{
      for(let j=0;j<9;j++)b.ball(.012*sin(j*PI*.58),-.027*j,.014,.067-.004*j,.065,.052,hair[id])
      b.cyl(0,-.23,.014,.046,.018,.047,dye)
    },-.05,.12*sway)
  }
  if(id===9){
    b.ball(0,.085,.006,.226,.18,.272,0xd38a2b)
    b.cyl(0,.046,.006,.21,.021,.254,0x262a31)
    for(const s of [-1,1]){
      b.ball(.048*s,.161,.002,.026,.018,.089,0x262a31,6,0,0,-s*.37)
      b.ball(.094*s,.122,.004,.027,.019,.083,0x262a31,6,0,0,-s*.91)
      b.pad(.092*s,.007,.003,.038,.121,.096,0x343642)
      b.pad(.107*s,.005,.003,.017,.071,.067,0xd38a2b)
    }
    b.pad(0,.061,.135,.091,.018,.007,0xc7b697)
  }
  if(id===11){
    b.ball(0,-.055,.095,.19,.324,.103,hair[id])
    for(const s of [-1,1]){
      for(let i=0;i<4;i++)b.ball(s*(.074+.01*sin(i)), -.064,.074-.037*i,
        .053,.272+.022*i,.077,i%2?hair[id]:0x522322,6,0,.15*sin(i),s*.045+.038*sway)
    }
    b.cyl(0,.061,.003,.191,.024,.24,0x276565,6,0,.058)
  }
}

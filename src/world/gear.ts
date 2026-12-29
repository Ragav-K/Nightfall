import * as T from 'three'
import type {Painter} from './paint'

// All patterns are measured in millimetres from the ankle or centre of
// the fist. Bake the small details into the same mesh as their parent.
type Sample=[number,number,number,number,number?]
type Knot=[number,number,number,number]
class Pattern {
  positions:number[]=[]
  tint:number[]=[]
  indices:number[]=[]
  rows(n:number,count:number,sample:(row:number,i:number)=>Sample){
    const start=this.positions.length/3
    for(let row=0;row<count;row++)for(let i=0;i<n;i++){
      const [x,y,z,c,k=1]=sample(row,i)
      this.positions.push(x*.001,y*.001,z*.001)
      this.tint.push((c>>16)*k/255,((c>>8)&255)*k/255,(c&255)*k/255)
      const a=start+row*n+i,b=start+row*n+(i+1)%n
      if(row<count-1)this.indices.push(a,a+n,b,b,a+n,b+n)
    }
  }
  // Taper along the curve at bends, fingertips and the ends of the laces.
  cord(c:number,knots:Knot[],sides=6){
    const steps=(knots.length-1)*2
    const curve=new T.CatmullRomCurve3(knots.map(([x,y,z])=>new T.Vector3(x,y,z)))
    const frames=curve.computeFrenetFrames(steps,false)
    this.rows(sides,steps+1,(j,i)=>{
      const u=Math.min(knots.length-2,j>>1),f=j*.5-u
      const r=knots[u][3]*(1-f)+knots[u+1][3]*f
      const a=-i*Math.PI*2/sides
      const point=curve.getPoint(j/steps)
      point.addScaledVector(frames.normals[j],r*Math.cos(a))
      point.addScaledVector(frames.binormals[j],r*Math.sin(a))
      return [point.x,point.y,point.z,c,1+.12*Math.cos(a)]
    })
  }
  finish(side:number){
    if(side<0){
      for(let i=0;i<this.positions.length;i+=3)this.positions[i]*=-1
      this.indices.reverse()
    }
    const mesh=new T.BufferGeometry()
    mesh.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    mesh.setAttribute('color',new T.Float32BufferAttribute(this.tint,3))
    mesh.setIndex(this.indices)
    mesh.computeVertexNormals()
    return mesh
  }
}

const expo=(a:number,k:number)=>Math.sign(a)*Math.pow(Math.abs(a),k)
const tread=0x252527,tan=0x75543a,leather=0x564235,welt=0x9e7751

function hikingBoot(side:number){
  const p=new Pattern()
  // Sections through the outsole, leather upper, padded collar and lining.
  // Each section lists height, half-width, toe, heel, colour and roundness.
  const sections=[
    [-80,0,-36,-36,tread,1],[-80,55,-178,88,tread,.58],
    [-77,57,-180,90,0x423b31,.58],[-66,57,-180,90,tread,.58],
    [-62,56,-179,89,0x594d3e,.58],[-61,55,-178,88,welt,.58],
    [-58,55,-178,88,welt,.58],[-56,53,-176,86,tread,.58],
    [-46,53,-176,86,0x393632,.59],[-33,51,-173,84,0x4a4038,.6],
    [-30,51,-171,84,tread,.61],[-28,50,-169,82,leather,.61],
    [-19,48,-162,81,tan,.62],[-12,47,-151,80,0x846044,.64],
    [-8,47,-129,79,leather,.68],[-5,47,-112,78,0x47372c,.72],
    [4,49,-101,77,tan,.75],[17,50,-86,76,leather,.8],
    [34,51,-75,74,0x694b37,.83],[48,53,-69,74,0x49392d,.85],
    [54,51,-66,73,0x372d25,.86],[61,54,-66,74,leather,.87],
    [78,55,-64,72,tan,.9],[83,54,-64,71,0x463932,.91],
    [86,54,-65,73,tread,.93],[95,56,-66,75,0x51473e,.94],
    [109,56,-64,73,0x544b40,.96],[116,52,-62,70,0x39332e,1],
    [116,46,-55,64,tread,1],[108,43,-51,59,0x191817,1],
    [70,0,4,4,0x191817,1]
  ]
  p.rows(24,sections.length,(row,i)=>{
    const [h,w,toe,heel,c,k]=sections[row]
    const a=i*Math.PI/12
    const z=(heel+toe-(heel-toe)*expo(Math.cos(a),k))*.5
    const arch=Math.exp(-(((z+20)/46)**2))
    const foot=Math.max(0,Math.min(1,(33-h)/48))
    const x=expo(Math.sin(a),k)*w*(1-foot*(.095*arch+.064*(z>0?1:0)))-Math.max(0,-z-110)*.069
    const y=h+Math.max(0,-z-132)*.21+(h<-64?4*arch:0)
    const shade=(.92+.08*Math.sin(5*a+h*.06))*(z< -142&&h<-20?1.22:1)
    return [x,y,z,c,shade]
  })
  // Recessed arch between the forefoot and heel. Separate tread bars
  // maintain a flat contact patch when the boot settles on the ground.
  for(const [z,w] of [[-139,36],[-116,46],[-93,50],[-70,50],[-47,45],[27,43],[49,44],[70,36]]){
    p.rows(12,4,(j,i)=>{
      const a=i*Math.PI/6,r=j===0?0:j===1?.9:1
      return [r*w*expo(Math.sin(a),.45),[-86,-86,-83,-74][j],z-r*9*expo(Math.cos(a),.45),j<2?0x39312a:tread]
    })
  }
  const lace=[[1,-110],[15,-94],[32,-81],[50,-73],[68,-71],[85,-70]]
  for(const sign of [-1,1]){
    p.cord(welt,[[sign*44,-28,-121,1],[sign*49,-22,-87,1.2],[sign*43,-13,-38,1.3],[sign*48,42,-21,1.2],[sign*46,78,-31,1]])
    for(let i=0;i<lace.length;i++){
      const [y,z]=lace[i],x=sign*27
      p.cord(0xa68a61,[[x,y-6,z+16,3],[x,y,z+7,4],[x,y+4,z+15,3]])
      if(i===0)continue
      const [prevY,prevZ]=lace[i-1]
      p.cord(0xb3a181,[[-x,prevY,prevZ+9,2.5],[0,(prevY+y)*.5,(prevZ+z)*.5-1+sign*2,2.1],[x,y,z+9,2.5]])
    }
    p.cord(0x392e26,[[sign*44,-32,32,2.3],[sign*39,9,46,2.6],[sign*22,18,70,2.6],[0,21,79,2.4]])
  }
  p.cord(0x382d28,[[0,25,73,6],[0,81,75,7],[0,111,77,6],[0,104,65,5]])
  p.cord(0xa98258,[[0,49,82,1.5],[0,73,83,1.5],[0,90,83,1.5]])
  return p.finish(side)
}

function glove(side:number){
  const p=new Pattern()
  const shell=0x383b3a,palm=0x242629
  // The back of the hand fans out from the wrist into the knuckles.
  const rows=[
    [-30,25,0,0,palm],[-26,26,9,33,palm],[-14,26,15,43,shell],
    [1,25,17,45,shell],[17,21,18,43,0x494c48],[26,15,22,40,shell],
    [34,6,29,39,palm],[44,1,31,37,shell],[64,0,32,33,palm],[70,0,0,0,palm]
  ]
  p.rows(16,rows.length,(j,i)=>{
    const [y,x,w,d,c]=rows[j],a=i*Math.PI/8
    return [x+w*expo(Math.sin(a),.8),y,d*expo(-Math.cos(a),.82),c]
  })
  // The curled fingers meet under the handle. The little finger is
  // shorter and tucked in toward the wrist.
  for(let i=0;i<4;i++){
    const z=-32+21*i,r=11.8-i*.45,dy=i===3?6:0
    p.cord(i%2?shell:0x323435,[[29,-4,z,10],[28,-21+dy,z,r],[19,-31+dy,z,r],
      [1,-34+dy,z,r*.94],[-15,-26+dy,z,r*.85],[-22,-13+dy,z,8],[-21,-8+dy,z,0]],9)
    p.cord(palm,[[32,-23+dy,z,4],[38,-12+dy,z,7.5],[39,0,z,7],[35,6,z,3]])
  }
  p.cord(0x434441,[[7,34,1,14],[-14,28,-9,16],[-27,15,-20,14],
    [-33,-1,-23,12],[-29,-13,-18,10],[-25,-18,-14,0]],10)
  p.cord(0x71685b,[[34,18,-28,1.2],[39,12,-5,1.6],[37,11,19,1.6],[32,16,30,1]])
  return p.finish(side)
}

export function boot(b:Painter,s:number){
  b.sculpt('hiker'+s,()=>hikingBoot(s),0,0,0,1,1,1,0xffffff,6)
}

export function grip(b:Painter,s:number,lit:boolean){
  b.sculpt('glove'+s,()=>glove(s),0,0,0,1,1,1,0xffffff,6)
  if(!lit)return
  const axis=Math.PI*.5
  const ring=(z:number,d:number,h:number,c:number,m=7)=>b.cyl(0,0,z,d,h,d,c,m,0,axis)
  ring(0,.039,.156,0x25272a)
  ring(.07,.047,.021,0x17191a)
  ring(.076,.048,.004,0x62615b)
  ring(-.068,.052,.032,0x393e3f)
  ring(-.076,.056,.006,0x907146)
  ring(-.092,.074,.03,0x232729)
  ring(-.107,.075,.008,0x777d7e)
  ring(-.112,.064,.005,0xffefcf,4)
  ring(-.115,.043,.003,0xfffdf6,4)
}

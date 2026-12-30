import * as T from 'three'
import type {GameMap,MapObject,Sign} from '../../shared/maps'
import {furnish} from './furnish'
import {Painter,randomSource} from './paint'

const E=Math.PI/2,N=Math.PI,W=-E
const trim=0x263f40,enamel=0x71918a,plaster=0xc8ccb8,metal=0x6c7972
export function elevation(x:number,z:number){
  return Math.abs(x)<3?Math.min(0,Math.max(-2.4,(z+15)*.48)):z<-15?-2.4:0
}
export function signs(scene:T.Scene,b:Painter,signs:Sign[],floor=elevation){
  const canvas=document.createElement('canvas')
  canvas.width=1536;canvas.height=128*Math.ceil(signs.length/3)
  const ctx=canvas.getContext('2d')!
  const positions:number[]=[],uv:number[]=[],indices:number[]=[]
  for(const [index,sign] of signs.entries()){
    const x=(index%3)*512,y=Math.floor(index/3)*128
    const base=floor(sign.x,sign.z)
    const {yaw,heading,sub,red}=sign
    ctx.fillStyle=red?'#7e201c':'#124145'
    ctx.fillRect(x,y,512,128)
    ctx.strokeStyle=red?'#e98c78':'#97bcb2'
    ctx.lineWidth=3
    ctx.strokeRect(x+6,y+6,500,116)
    ctx.fillStyle=red?'#ffddbc':'#d8ece1'
    ctx.textAlign='center'
    ctx.font='bold 56px Arial'
    ctx.fillText(heading,x+256,y+68,468)
    ctx.font='bold 25px Arial'
    ctx.fillText(sub??'',x+256,y+105,460)
    const w=2.29,h=.57
    const Y=base+sign.y
    b.at(sign.x,Y,sign.z,yaw,()=>{
      b.box(0,0,0,w+.07,h+.064,.15,trim)
      for(const i of [-1,1]){
        b.box(i*.9,(3.48-sign.y)*.5,0,.03,3.48-sign.y,.03,metal)
        b.box(0,.31,.058,2.3,.031,.061,red?0xe76139:0xa6c5b8,4)
      }
    })
    const next=positions.length/3
    for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      positions.push(sign.x+Math.cos(yaw)*i*w*.5+Math.sin(yaw)*.081,Y+j*h*.5,sign.z-Math.sin(yaw)*i*w*.5+Math.cos(yaw)*.081)
      uv.push((x+(i===1?511:1))/1536,1-(y+(j===1?1:127))/canvas.height)
    }
    indices.push(next,next+1,next+2,next,next+2,next+3)
  }
  const atlas=new T.CanvasTexture(canvas)
  atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=4
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  const material=new T.MeshBasicMaterial({map:atlas,color:0xe3dad1})
  scene.add(new T.Mesh(geometry,material))
}

// Glows and motes are depth-tested. A wall between camera and light blocks both.
export function effects(scene:T.Scene,map:GameMap,floor=elevation){
  const random=randomSource()
  const points:number[]=[],color:number[]=[],radius:number[]=[]
  const point=(x:number,y:number,z:number,c:number,r:number)=>{
    points.push(x,y,z)
    const {r:red,g,b}=new T.Color().setHex(c,T.LinearSRGBColorSpace)
    color.push(red,g,b);radius.push(r)
  }
  for(const l of map.lighting.lamps){
    if(l.off)continue
    point(l.x,3.1+floor(l.x,l.z),l.z,l.red?0xff3f0c:0x8fabb4,l.red?3.7:2.7)
  }
  for(let i=0;i<2200;i++){
    const x=(random()-.5)*map.width,z=(random()-.5)*map.depth
    point(x,floor(x,z)+.35+random()*2.75,z,0x9b9e90,random()*.036+.015)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('tint',new T.Float32BufferAttribute(color,3))
  geometry.setAttribute('radius',new T.Float32BufferAttribute(radius,1))
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{time:{value:0},res:{value:600}},
    vertexShader:`
      attribute float radius; attribute vec3 tint;
      varying vec3 col; uniform float time,res;
      void main(){
        vec3 pos=position;
        if(radius<1.)pos+=.11*sin(time*.37+position.zxy*17.);
        vec4 mv=modelViewMatrix*vec4(pos,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(res*radius/max(1.,-mv.z),1.,460.);
        col=tint*(radius>1.?.43:.62)*smoothstep(0.,1.,-mv.z)*(1.-smoothstep(8.,24.,-mv.z));
      }
    `,
    fragmentShader:`
      varying vec3 col;
      void main(){
        float a=max(0.,1.-2.*length(gl_PointCoord-.5));
        gl_FragColor=vec4(col,a*a*a);
      }
    `
  })
  scene.add(new T.Points(geometry,mat))
  return mat.uniforms
}

function architecture(b:Painter,map:GameMap){
  // Ground floor, split-level service stair and basement
  b.box(0,-.1,11,42,.2,52,0x9da89f,2)
  b.box(0,3.53,11,42,.17,52,0x9aa5a0,3)
  b.box(0,-2.5,-26,42,.2,22,0x666960,2)
  b.box(0,1.13,-28.5,42,.17,17,0x757b75,3)
  for(const side of [-1,1])b.box(side*12,1.13,-17.5,18,.17,5,0x757b75,3)
  for(let i=0;i<16;i++){
    const z=-15-(i+.5)*5/16,y=-(i+1)*.15
    b.box(0,y-.1,z,6,.2,5/16,0x80857f,2)
    b.box(0,y-.018,z-.14,5.92,.043,.037,0xcc9443)
    b.box(0,y+3.58,z,6,.2,5/16,0x6a7368,3)
  }
  for(const r of map.walls){
    const vertical=r.w<r.d
    const w=vertical?r.d:r.w,d=vertical?r.w:r.d
    const y=r.z<-15?-2.4:0
    const tall=r.z===-15||(vertical&&r.d>40)||(Math.abs(r.x)===3&&r.z<-15)
    const full=tall?6:3.55,base=tall?-2.44:y
    b.at(r.x,base,r.z,vertical?E:0,()=>{
      b.box(0,full*.5,0,w,full,d,plaster,1)
      for(const floor of tall?[0,2.44]:[0]){
        b.box(0,floor+.685,0,w,1.37,d+.016,enamel,1)
        b.box(0,floor+.105,0,w,.21,d+.052,trim)
        b.box(0,floor+1.41,0,w,.081,d+.061,trim)
        b.box(0,floor+1.52,0,w,.027,d+.023,0x829786)
        b.box(0,floor+.92,0,w,.14,d+.124,0x536560)
        b.box(0,floor+.97,0,w,.036,d+.139,0x89958a)
      }
    })
  }
  // Scanner gantry and illuminated bore facing the gurney.
  b.at(-16,0,34.8,0,()=>{
    b.box(0,.35,0,3,.7,1.28,trim)
    for(let i=0;i<32;i++){
      const angle=i*Math.PI/16
      for(const [r,w,h,d,color,finish] of [[1.1,.29,.76,1.21,0xd2dbce,0],[.77,.17,.07,1.26,0x5fe4dd,4]]){
        b.box(-r*Math.sin(angle),1.5+r*Math.cos(angle),0,w,h,d,color,finish,0,0,angle)
      }
    }
    b.box(1.13,1.5,-.62,.4,.56,.05,trim)
    b.box(1.13,1.6,-.66,.29,.22,.03,0x62bec8,4)
  })
  for(const x of [12,16,19]){
    b.cyl(x,-.8,-34.5,2.32,3.2,2.32,0x87432f,1)
    for(const y of [-2.2,-1.45,-.35,.64])b.cyl(x,y,-34.5,2.48,.13,2.48,metal)
    b.cyl(x,-.84,-33.32,.43,.17,.43,0xe7dcb9,0,0,E)
    b.box(x,-.8,-33.21,.025,.21,.024,trim,0,0,0,-.6)
  }
  for(const side of [-1,1]){
    b.box(0,.007,32+side*1.1,26,.01,.1,0x318787)
    b.box(0,-2.393,-32+side*1.1,32,.01,.1,0xd99632)
    b.cyl(0,.71,-32+side*.65,.22,40,.22,0x994a30,1,0,0,E)
  }
  // Five-bay route markings on the floor.
  for(const s of [-1,1]){
    b.box(s*1.68,.004,1.2,.085,.006,31,0x557773)
    b.box(s*1.86,.004,1.2,.034,.006,31,0xbeb995)
    for(const side of [-1,1])b.box(s*11.3,.004,side*1.33,18,.006,.098,0x52736c)
    for(let i=0;i<3;i++)b.box(s*.31,.008,12.5+i*.46,.74,.009,.12,0x769b92,0,-s*.52)
    // Long water pipes and transverse utility beams.
    for(const x of [2.38,2.67])b.cyl(x*s,3.08,0,.132,30,.132,x<2.5?0x694330:0x727a74,0,0,E)
    for(const z of [-13,-7,0,6,13]){
      b.box(0,3.27,z,6,.3,.23,0x59615c)
      b.box(s*2.57,2.96,z,.65,.06,.088,metal)
      b.box(s*2.27,3.13,z,.047,.38,.073,metal)
    }
    for(const z of [-13,-5,4,13]){
      const x=2.81*s
      b.box(x,1.74,z,.16,3.46,.36,trim)
      b.box(x,1.66,z,.19,3.22,.27,0x687976)
    }
    b.cyl(s*2.4,-.12,-17.5,.074,5.55,.074,metal,0,0,1.12)
    for(const z of [-19.6,-18,-16.3,-15.4])b.cyl(s*2.4,elevation(0,z)+.48,z,.047,1.06,.047,metal)
    // Chained exterior doors
    b.box(s*.81,1.26,26.74,1.6,2.51,.103,trim)
    b.box(s*.81,1.74,26.64,1.25,.82,.15,0x102027)
    b.box(s*.81,1.1,26.56,1.44,.12,.088,metal)
    b.box(0,1.48,26.47+s*.045,3.22,.22,.084,0x816146,1,0,0,s*.38)
  }
  for(const o of map.objects)if(o.kind==='door'){
    b.at(o.x,elevation(o.x,o.z),o.z,o.bounds!.w<1?E:0,()=>{
      for(const i of [-1,1])b.box(i*1.38,1.26,0,.13,2.55,.36,trim)
      b.box(0,2.93,0,2.92,1.04,.3,0x586963)
    })
  }
  for(const l of map.lighting.lamps){
    b.at(l.x,elevation(l.x,l.z),l.z,l.yaw??0,()=>{
      b.box(0,3.31,0,1.78,.22,.57,0x545750)
      b.box(0,3.207,0,1.65,.047,.49,0x989a91)
      for(const i of [-1,1])b.cyl(0,3.15,i*.121,.074,1.51,.074,l.off?0x6c726c:l.red?0xff5324:0xd9fcff,l.off?0:l.flicker&&!l.red?5:4,0,0,E)
    })
  }
  // Inset windows with steel mullions and boarded-up frames.
  for(const side of [-1,1])for(const z of [-11,-6,0,5,10,18,23]){
    if((z===18&&side===1)||(z===10&&side<0))continue
    b.at(side*20.77,0,z,side===1?W:E,()=>{
      b.box(0,2.19,0,2.52,1.58,.088,trim)
      for(const i of [-1,1])for(const j of [-1,1])
        b.box(i*.596,2.19+j*.356,.049,1.115,.66,.034,0x182a33,4)
      b.box(0,1.4,.083,2.58,.08,.3,metal)
      if(z!==0)for(const i of [-1,1])b.box(0,2.19+i*.22,.13+i*.046,2.75,.23,.08,0x6b513e,1,0,0,i*.32)
    })
  }
  // Reception clock with stopped hands and the hospital cross
  b.cyl(5.43,2.05,15.24,1.19,.12,1.19,trim,0,0,E)
  b.cyl(5.43,2.05,15.31,1.06,.12,1.06,plaster,0,0,E)
  for(let i=0;i<12;i++)b.box(5.43+.45*Math.sin(i*N/6),2.05+.45*Math.cos(i*N/6),15.39,.032,.079,.025,trim,0,0,0,-i*N/6)
  b.box(5.59,2.09,15.402,.44,.03,.02,trim,0,0,0,.2)
  b.box(5.52,2.1,15.424,.27,.039,.02,trim,0,0,0,.57)
}

function traces(b:Painter){
  const random=randomSource()
  for(const [x,z] of [[-3.1,18.69],[2.4,11],[-2,5.1],[4,-.2],[13,-.3],[-17,7],[-7,1.75],[-8,-10],[-19,-10.6],[12,21.5]]){
    for(let k=0;k<15;k++){
      const X=x+(random()-.5)*3.2,Z=z+(random()-.5)*2.3,a=random()*N
      b.box(X,.014+k*.0004,Z,.226,.003,.31,k%4===0?0xa99475:0xd1cbaf,0,a)
      if(k%3===0)for(let line=0;line<3;line++){
        const d=.024*line
        b.box(X+Math.sin(a)*d,.016+k*.0004,Z+Math.cos(a)*d,.133,.001,.011,metal,0,a)
      }
    }
  }
  for(const [x,z] of [[1,8.7],[4,9],[7,10],[-3.4,-6.5],[8,-8],[-3.8,-23]]){
    for(let i=0;i<25;i++){
      const q=(random()+.25)*.14
      b.cyl(x+(random()-.5)*2.6,elevation(x,z)+.017+i*.0002,z+(random()-.5)*1.38,q,.004,q*random(),0x651812)
    }
    b.cyl(x,elevation(x,z)+.016,z,1.36,.01,.55,0x501a13,0,random()-.5)
  }
}

export function drawHospital(scene:T.Scene,b:Painter,map:GameMap){
  architecture(b,map)
  for(const p of map.props)b.at(p.x,elevation(p.x,p.z),p.z,p.yaw,()=>furnish(b,map,p))
  traces(b)
  signs(scene,b,map.signs)
  b.upload()
  return effects(scene,map)
}

export function drawDoor(b:Painter,o:MapObject,t:number,y=elevation(o.x,o.z)){
  b.at(o.x,y,o.z,o.bounds!.w<1?E:0,()=>{
    for(const side of [-1,1]){
      const x=side*(.66+1.33*t)
      b.box(x,1.23,0,1.316,2.46,.17,0x578180,1)
      b.box(x,1.68,0,.73,.65,.187,metal)
      b.box(x,1.68,0,.62,.54,.196,0x152526)
      b.box(x,.26,0,1.25,.44,.19,metal)
      b.box(x-side*.49,1.13,0,.053,.47,.262,0xbaa584)
    }
    b.box(0,2.417,0,.42,.058,.22,t>.01?0x52dba9:o.requires?0xe7381c:0xd5c380,4)
  })
}


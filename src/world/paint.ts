import {bakeLighting,density} from './lighting'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type {GameMap} from '../../shared/maps'

export function randomSource(){
  let seed=214987
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}

// Tiled, multiscale noise packed by frequency. No external texture requests.
function patina(){
  const n=256,out=new Uint8Array(n*n*4),random=randomSource()
  for(const [c,p] of [8,32,64,256].entries()){
    const grid=Float32Array.from({length:p*p},random)
    const at=(x:number,z:number)=>grid[(z%p)*p+(x%p)]
    for(let i=0;i<n*n;i++){
      const x=(i%n)*p/n,z=Math.floor(i/n)*p/n
      const ix=Math.floor(x),iz=Math.floor(z),u=x-ix,v=z-iz
      out[i*4+c]=255*((1-v)*((1-u)*at(ix,iz)+u*at(ix+1,iz))+v*((1-u)*at(ix,iz+1)+u*at(ix+1,iz+1)))
    }
  }
  const tex=new T.DataTexture(out,n,n)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipMapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true
  return tex
}

// Bake soft light pools and contact shadows once per loaded floor plan. Store
// the faulty circuit separately so its entire light pool can flicker at runtime.
function lightmap(map:GameMap){
  const tex=new T.DataTexture(bakeLighting(map),map.width*density,map.depth*density)
  tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true
  return tex
}

export function makeMaterial(map:GameMap,preview=false){
  return new T.ShaderMaterial({
    defines:{[map.id.toUpperCase()]:1},
    uniforms:{
      studio:{value:preview},
      clock:{value:0},day:{value:0},power:{value:0},
      weather:{value:patina()},bake:{value:preview?null:lightmap(map)},size:{value:new T.Vector2(map.width,map.depth)},
      beam:{value:new T.Vector3()},source:{value:new T.Vector3()},
      fogTone:{value:new T.Color(map.lighting.fog).convertLinearToSRGB()},
      ambient:{value:new T.Color(map.lighting.ambient).convertLinearToSRGB()}
    },
    vertexShader:`
      attribute float finish;
      attribute float coverage;
      attribute vec3 color;
      varying float vCoverage;
      varying vec3 vWorld,vNormal,vTint,vLocal;
      varying float vFinish;
      void main(){
        vec4 pos=modelMatrix*instanceMatrix*vec4(position,1.);
        vWorld=pos.xyz;
        // The instanced rig uses nonuniform scales. Transform normals with
        // inverse scale so a flattened sleeve still catches the light correctly.
        mat3 m=mat3(instanceMatrix);
        vec3 sq=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
        vNormal=normalize(mat3(modelMatrix)*m*(normal/max(sq,vec3(.0000001))));
        vLocal=position*sqrt(sq);
        vTint=instanceColor*color;
        vFinish=finish;
        vCoverage=coverage;
        gl_Position=projectionMatrix*viewMatrix*pos;
      }`,
    fragmentShader:`
      varying vec3 vWorld,vNormal,vTint,vLocal;
      uniform bool studio;
      varying float vCoverage;
      varying float vFinish;
      uniform vec2 size;
      uniform vec3 source,beam,fogTone,ambient;
      uniform sampler2D weather,bake;
      uniform float clock,day,power;
      void main(){
        if(vCoverage<.999){
          float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          if(grain>vCoverage)discard;
        }
        vec3 p=vWorld,N=normalize(vNormal);
        vec3 view=cameraPosition-p;
        float dist=length(view);
        vec3 V=view/max(.001,dist);
        vec3 rgb=vTint;
        vec2 uv=abs(N.y)>.5?p.xz:vec2(abs(N.x)>.5?p.z:p.x,p.y);
        vec4 noiseTex=texture2D(weather,uv*.32);
        float dirt=dot(noiseTex,vec4(.44,.26,.18,.12));
        float flash=1.-.83*step(.84,sin(clock*1.6))*step(.1,sin(clock*51.)+.45*sin(clock*114.));
        vec4 light=studio?vec4(0.,.36,0.,1.):texture2D(bake,p.xz/size+.5);
        float cold=light.g+light.b*mix(flash,1.,power),hot=light.r;
        #ifdef MANSION
          vec3 tint=vec3(1.,.76,.48);
        #elif defined(SCHOOL)
          vec3 tint=vec3(.93,.98,.79);
        #elif defined(PRISON)
          vec3 tint=vec3(1.,.78,.52);
        #elif defined(FACILITY)
          vec3 tint=vec3(.44,.83,1.14);
        #else
          vec3 tint=vec3(.66,.9,1.);
        #endif
        vec3 sky=tint*cold+vec3(1.27,.24,.105)*hot;
        float height=p.y;
        #ifdef HOSPITAL
          height+=2.4*step(p.z,-15.);
        #endif
        float shade=.76+.24*N.y;
        float occlusion=mix(1.,light.a,clamp(1.-height,0.,1.));
        vec3 illumination=ambient*(.53+.54*day+.22*power)+sky*(.75+.22*day);
        float sparkle=0.;
        // Direction of the nearest bright patch, derived from the baked light.
        if(vFinish<3.5 && !studio){
          #ifndef MOBILE
          vec2 st=p.xz/size+.5;
          vec3 deltaX=texture2D(bake,st+vec2(.55/size.x,0.)).rgb-light.rgb;
          vec3 deltaZ=texture2D(bake,st+vec2(0.,.55/size.y)).rgb-light.rgb;
          vec3 keyDir=normalize(vec3(dot(deltaX,vec3(5.)),1.,dot(deltaZ,vec3(5.))));
          #else
          vec3 keyDir=vec3(.35,.88,-.32);
          #endif
          illumination+=tint*.12*(1.-abs(N.y))+.07;
          illumination*=.83+.30*max(0.,dot(N,keyDir));
          sparkle=.07*noiseTex.b;
        }
        if(vFinish>.5&&vFinish<3.5){
          vec2 pattern=(uv+.003*noiseTex.aa)/.72;
          if(vFinish>1.5&&vFinish<2.5){
            #ifdef MANSION
              pattern=uv/vec2(.205,2.6);
              pattern.y+=fract(floor(pattern.x)*.618);
              float grain=texture2D(weather,uv*vec2(2.6,.09)+noiseTex.r*.13).g;
              rgb*=vec3(1.22,1.05,.88)*(.67+.65*grain);
            #elif defined(PRISON)
              pattern=uv/2.6;
              rgb*=.68+.57*texture2D(weather,uv*1.7).b;
            #elif defined(FACILITY)
              pattern=uv/1.24;
              vec2 rivet=abs(fract(pattern)-.5)-.43;
              rgb*=.58+.42*smoothstep(.009,.025,length(rivet));
            #elif defined(SCHOOL)
              pattern=uv/.48;
              rgb*=.8+.38*texture2D(weather,uv*1.6).a;
            #endif
          }
          vec2 tile=fract(pattern);
          vec2 edge=min(tile,1.-tile);
          float seam=min(edge.x,edge.y);
          if(vFinish<1.5){
            // Cracked plaster, water streaks, faded enamel.
            float drip=texture2D(weather,vec2(uv.x*1.65,uv.y*.09)).y;
            float wear=smoothstep(.15,.31,dirt*.75+drip*.25);
            rgb*=mix(vec3(.31,.27,.22),vec3(1.),wear)*(.72+.32*drip);
            rgb*=1.-.48*(1.-smoothstep(.0,.48,abs(height)));
            shade+=.12;
          }else{
            float aa=max(fwidth(pattern.x),fwidth(pattern.y));
            float seamShade=1.-smoothstep(.0,.014+aa*.55,seam);
            rgb*=1.-.46*seamShade*(1.-smoothstep(.03,.17,aa));
            if(vFinish<2.5){
              // Reflections of the ceiling pools on the wet linoleum.
              vec2 proj=p.xz-(3.35-height)*V.xz/max(.115,V.y)+(noiseTex.ba-.5)*.23;
              vec4 reflected=texture2D(bake,proj/size+.5);
              vec3 sheen=vec3(.52,.79,.93)*(reflected.g+reflected.b*flash)+vec3(1.,.16,.06)*reflected.r;
              float wet=smoothstep(.37,.68,dirt);
              #ifdef PRISON
                wet*=.24;
              #endif
              sparkle=wet*.74;
              sheen*=tint;
              if(any(greaterThan(abs(proj/size),vec2(.5))))sheen*=.12;
              illumination+=sheen*(.16+.73*wet)*pow(1.-max(0.,V.y),1.5);
              float checker=fract(dot(floor(pattern),vec2(.413,.723)));
              rgb*=.89+checker*.11;
            }else{
              occlusion=1.;
              shade+=.4;
            }
          }
          rgb*=.57+.68*dirt;
        }
        vec3 ray=p-source;
        float r=length(ray);
        vec3 L=ray/max(.001,r);
        float alignment=dot(L,beam);
        float cone=.45*smoothstep(.805,.956,alignment)+.64*smoothstep(.942,.999,alignment);
        float torch=cone*max(0.,dot(N,-L))/(.85+.045*r*r);
        illumination+=vec3(1.3,1.24,1.)*torch;
        vec3 finalColor=rgb*illumination*shade*occlusion*(.89+.2*noiseTex.a);
        if(vFinish>5.5){
          // Fabric, worn hardware and skin share one draw pass. Sample in
          // part-local space so the surface texture moves with the limb.
          bool metal=vFinish>6.5 && vFinish<7.5;
          bool skin=vFinish>7.5 && vFinish<8.5;
          // Jacket panels and piping follow local cloth coordinates at any pose.
          if(vFinish>8.5){
            float cut=mod(vFinish-9.,4.);
            float seam=vLocal.y-.456+abs(vLocal.x)*(.24-.14*cut);
            float width=max(.001,fwidth(seam));
            float panel=smoothstep(-width,width,seam);
            rgb=mix(rgb,rgb*.45+vec3(.05,.054,.059),panel*(cut==0.?.35:.88));
            float piping=1.-smoothstep(.002,.002+width,abs(seam));
            rgb+=piping*vec3(.22,.21,.18)*min(1.,.006/width);
          }
          vec2 clothUV=vec2(vLocal.x+.46*vLocal.z,vLocal.y-.78*vLocal.z);
          vec4 grain=texture2D(weather,clothUV*1.9);
          vec3 key=normalize(vec3(-.64,.76,.71));
          vec3 back=normalize(vec3(.76,.47,-.78));
          float nV=clamp(dot(V,N),0.,1.);
          float rim=pow(1.-nV,2.6);
          float diffuse=clamp(.32+.68*dot(N,key),0.,1.);
          vec3 indirect=vec3(.27,.29,.31)+.24*ambient+.15*day+.10*power;
          vec3 wrap=vec3(.94,.98,1.)*(.16+.39*diffuse)+max(0.,N.y)*.16;
          vec3 bounced=sky*(.37+.3*N.y);
          vec3 accent=vec3(.45,.78,.92)*max(0.,dot(key,N))+vec3(.98,.25,.12)*max(0.,dot(N,back));
          float spec=pow(max(0.,dot(N,normalize(V+key))),metal?32.:13.);
          float fib=dot(grain-.5,vec4(.21,.17,.14,.19));
          float twill=sin(1760.*clothUV.x+2090.*clothUV.y)*cos(1590.*clothUV.y-1230.*clothUV.x);
          fib+=twill*.115*(1.-smoothstep(.0008,.0023,fwidth(clothUV.y)));
          vec3 tonal=rgb*(1.+fib*(skin?.24:metal?.52:.73));
          vec3 lit=indirect+wrap+bounced+torch*vec3(.91,.81,.63);
          if(studio)lit=vec3(.256,.28,.32)+vec3(1.01,.925,.83)*diffuse+.18*max(0.,dot(N,back));
          finalColor=tonal*lit+accent*rim*(studio?.74:.51)+spec*(metal?.28:skin?.046:.025);
          if(skin){
            finalColor+=rgb*vec3(.105,.049,.033)*(1.-diffuse);
            finalColor+=vec3(.044,.029,.022)*pow(max(0.,dot(N,normalize(V+key))),26.);
          }
          if(!studio){
            finalColor=mix(finalColor,vec3(dot(finalColor,vec3(.3,.59,.11))),.12);
            finalColor*=mix(.57,.87,smoothstep(.0,.40,height));
          }
        }
        finalColor+=sparkle*pow(max(0.,dot(reflect(L,N),V)),25.)*torch;
        if(!studio)finalColor=finalColor/(1.+.22*max(vec3(0.),finalColor-.65));
        if(vFinish>3.5&&vFinish<5.5)finalColor=rgb*(vFinish<4.5?1.:flash);
        float haze=studio?0.:1.-exp(-.00185*dist*dist);
        finalColor=mix(finalColor,fogTone+.03*sky+.03*day,haze);
        gl_FragColor=vec4(finalColor,1.);
      }`
  })
}

class Bucket {
  count=0
  mesh:T.InstancedMesh
  finish:T.InstancedBufferAttribute
  coverage:T.InstancedBufferAttribute
  constructor(scene:T.Scene,mat:T.Material,geo:T.BufferGeometry,capacity:number){
    this.finish=new T.InstancedBufferAttribute(new Float32Array(capacity),1)
    geo.setAttribute('finish',this.finish)
    this.coverage=new T.InstancedBufferAttribute(new Float32Array(capacity),1)
    geo.setAttribute('coverage',this.coverage)
    this.mesh=new T.InstancedMesh(geo,mat,capacity)
    this.mesh.setColorAt(0,new T.Color('white'))
    this.mesh.frustumCulled=false
    scene.add(this.mesh)
  }
  upload(){
    const m=this.mesh
    if(this.count>m.instanceMatrix.count)throw new Error('Geometry budget exceeded')
    m.count=this.count
    if(!this.count)return
    for(const buffer of [m.instanceMatrix,m.instanceColor!,this.finish,this.coverage]){
      buffer.clearUpdateRanges()
      buffer.addUpdateRange(0,this.count*buffer.itemSize)
      buffer.needsUpdate=true
    }
  }
}

// Each shape family is one draw call, including all moving avatars.
export class Painter {
  private groups:Bucket[]
  private shapes=new Map<string,number>()
  private color=new T.Color()
  private position=new T.Vector3()
  private rotation=new T.Quaternion()
  private euler=new T.Euler()
  private scale=new T.Vector3()
  private transform=new T.Matrix4()
  private coords=Array.from({length:12},()=>new T.Matrix4())
  private level=0
  finish=0
  coverage=1
  distant=false
  constructor(private scene:T.Scene,private material:T.Material,dynamic=false,readonly compact=false){
    this.groups=[
      new Bucket(scene,material,new T.BoxGeometry(),dynamic?2600:5400),
      new Bucket(scene,material,new T.CylinderGeometry(.5,.5,1,compact?9:dynamic?14:10),dynamic?1250:1800),
      new Bucket(scene,material,new T.SphereGeometry(.5,compact?9:dynamic?14:10,compact?6:dynamic?10:7),dynamic?1650:500),
    ]
    if(dynamic)this.groups.push(new Bucket(scene,material,new RoundedBoxGeometry(1,1,1,1,.16),660))
  }
  reset(){for(const g of this.groups)g.count=0}
  upload(){for(const g of this.groups)g.upload()}
  private pose(x:number,y:number,z:number,w:number,h:number,d:number,yaw:number,pitch:number,roll:number){
    this.position.set(x,y,z)
    this.rotation.setFromEuler(this.euler.set(pitch,yaw,roll,'YXZ'))
    this.scale.set(w,h,d)
    this.transform.compose(this.position,this.rotation,this.scale)
  }
  at(x:number,y:number,z:number,yaw:number,draw:()=>void,pitch=0,roll=0){
    this.pose(x,y,z,1,1,1,yaw,pitch,roll)
    this.coords[this.level+1].multiplyMatrices(this.coords[this.level],this.transform)
    this.level++;draw();this.level--
  }
  private paint(bucket:number,x:number,y:number,z:number,w:number,h:number,d:number,color:number,finish:number,yaw:number,pitch:number,roll:number){
    const group=this.groups[bucket]
    this.pose(x,y,z,w,h,d,yaw,pitch,roll)
    this.transform.premultiply(this.coords[this.level])
    group.mesh.setMatrixAt(group.count,this.transform)
    group.mesh.setColorAt(group.count,this.color.setHex(color,T.LinearSRGBColorSpace))
    group.coverage.setX(group.count,this.coverage)
    group.finish.setX(group.count++,finish)
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,c:number,m=this.finish,yaw=0,pitch=0,roll=0){
    this.paint(0,x,y,z,w,h,d,c,m,yaw,pitch,roll)
  }
  cyl(x:number,y:number,z:number,w:number,h:number,d:number,c:number,m=this.finish,yaw=0,pitch=0,roll=0){
    this.paint(1,x,y,z,w,h,d,c,m,yaw,pitch,roll)
  }
  ball(x:number,y:number,z:number,w:number,h:number,d:number,c:number,m=this.finish,yaw=0,pitch=0,roll=0){
    this.paint(2,x,y,z,w,h,d,c,m,yaw,pitch,roll)
  }
  pad(x:number,y:number,z:number,w:number,h:number,d:number,c:number,m=this.finish,yaw=0,pitch=0,roll=0){
    this.paint(3,x,y,z,w,h,d,c,m,yaw,pitch,roll)
  }
  // A garment or head is built once, then instanced for the entire party.
  sculpt(key:string,geometry:()=>T.BufferGeometry,x:number,y:number,z:number,w:number,h:number,d:number,c:number,m=this.finish,yaw=0,pitch=0,roll=0){
    let index=this.shapes.get(key)
    if(index===undefined){
      index=this.groups.length
      this.groups.push(new Bucket(this.scene,this.material,geometry(),48))
      this.shapes.set(key,index)
    }
    this.paint(index,x,y,z,w,h,d,c,m,yaw,pitch,roll)
  }
}


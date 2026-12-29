import type {GameMap} from '../../shared/maps'

const cache=new WeakMap<GameMap,Uint8Array>()
export const density=6

// Project solid footprints from each lamp to the floor. Moving doors are
// deliberately left out of the bake. The alpha channel stores contact shade.
export function bakeLighting(map:GameMap){
  const old=cache.get(map)
  if(old)return old
  const w=map.width*density,h=map.depth*density
  const pixels=new Uint8Array(w*h*4)
  for(let i=3;i<pixels.length;i+=4)pixels[i]=255
  const solids=[...map.obstacles,...map.walls.map(r=>({...r,top:Infinity}))].map(r=>{
    const floor=map.id==='hospital'&&r.z<-15?-2.4:0
    return {left:r.x-r.w/2,right:r.x+r.w/2,near:r.z-r.d/2,far:r.z+r.d/2,
      start:Math.max(0,1-((r.top??Infinity)-floor)/3.12)}
  })
  const lo=(v:number,n:number)=>Math.max(0,Math.floor(v*density+n/2))
  const hi=(v:number,n:number)=>Math.min(n,Math.ceil(v*density+n/2))
  for(const r of solids){
    const endX=hi(r.right+1,w),endZ=hi(r.far+1,h)
    for(let j=lo(r.near-1,h);j<endZ;j++)for(let i=lo(r.left-1,w);i<endX;i++){
      const x=(i+.5-w/2)/density,z=(j+.5-h/2)/density
      const dx=Math.max(0,r.left-x,x-r.right),dz=Math.max(0,r.near-z,z-r.far)
      const k=(j*w+i)*4+3
      pixels[k]=Math.min(pixels[k],255-171/(1+14*(dx*dx+dz*dz)))
    }
  }
  for(const l of map.lighting.lamps){
    if(l.off)continue
    const channel=l.red?0:l.flicker?2:1
    const nearby=solids.filter(r=>r.left<l.x+6&&r.right>l.x-6&&r.near<l.z+6&&r.far>l.z-6&&
      !(l.x>=r.left&&l.x<=r.right&&l.z>=r.near&&l.z<=r.far))
    const endX=hi(l.x+6,w),endZ=hi(l.z+6,h)
    for(let j=lo(l.z-6,h);j<endZ;j++)for(let i=lo(l.x-6,w);i<endX;i++){
      const x=(i+.5-w/2)/density-l.x,z=(j+.5-h/2)/density-l.z
      const falloff=1-(x*x+z*z)/36
      if(falloff<=0)continue
      const ix=1/(x||1e-8),iz=1/(z||1e-8)
      let visibility=1
      for(const r of nearby){
        const a=(r.left-l.x)*ix,b=(r.right-l.x)*ix,c=(r.near-l.z)*iz,d=(r.far-l.z)*iz
        if(Math.max(r.start,Math.min(a,b),Math.min(c,d))<Math.min(1,Math.max(a,b),Math.max(c,d))){
          visibility=.14
          break
        }
      }
      const k=(j*w+i)*4+channel
      pixels[k]=Math.min(255,pixels[k]+240*visibility*falloff*falloff)
    }
  }
  // A separable filter softens the projected edges without blurring contacts.
  const tmp=pixels.slice()
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++)for(let c=0;c<3;c++){
    const i=(y*w+x)*4+c
    tmp[i]=(pixels[i-4]+2*pixels[i]+pixels[i+4])>>2
  }
  for(let i=4*w;i<pixels.length-4*w;i++)if(i%4!==3)pixels[i]=(tmp[i-4*w]+2*tmp[i]+tmp[i+4*w])>>2
  cache.set(map,pixels)
  return pixels
}

import {reach,type GameMap,type Point} from '../../shared/maps'
import {follow} from './motion'

const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(n,hi))

/** Keep the whole near plane clear, including when the camera is looking
 * down at a low trolley, under a hanging sign or up the basement stairs. */
export class ChaseCamera {
  boom=1
  private shoulder=.43
  private run=0
  private side=1
  swap(){this.side*=-1}
  place(map:GameMap,open:string[],floor:(x:number,z:number)=>number,
    player:Point,duck:number,yaw:number,pitch:number,run:number,dt:number){
    this.shoulder=follow(this.shoulder,this.side*.43,12,dt)
    this.run=follow(this.run,run,6,dt)
    const dx=Math.sin(yaw),dz=-Math.cos(yaw)
    const ground=floor(player.x,player.z)
    const eye=ground+1.62-.42*duck
    const length=2.84+.16*this.run
    const back=length*Math.cos(pitch)
    const end={x:player.x-back*dx-this.shoulder*dz,z:player.z-back*dz+this.shoulder*dx}
    const rise=.24+length*Math.sin(pitch)
    const height=clamp(eye+rise,floor(end.x,end.z)+.48,floor(end.x,end.z)+2.95)
    let limit=reach(map,player,end,open,true,eye,height)
    // Retract around lintels and hanging signs. The camera must remain on
    // the player's side of any overhead obstruction while crossing it.
    const cap=(x:number,z:number,vertical:boolean,span:number,ceiling:number)=>{
      const a=vertical?player.x-x:player.z-z,b=vertical?end.x-x:end.z-z
      if(Math.min(a,b)>.24||Math.max(a,b)<-.24)return
      const dt=b-a
      const near=Math.abs(dt)<.001?0:clamp((-Math.sign(dt)*.24-a)/dt,0,1)
      const far=Math.abs(dt)<.001?1:clamp((Math.sign(dt)*.24-a)/dt,0,1)
      const t=Math.max(near,(ceiling-eye)/Math.max(.001,height-eye))
      if(t>far||t>=limit||height<ceiling)return
      const cross=vertical?player.z-z+(end.z-player.z)*t:player.x-x+(end.x-player.x)*t
      if(Math.abs(cross)<span+.17)limit=Math.max(.01,t-.035)
    }
    for(const s of map.signs)cap(s.x,s.z,Math.abs(Math.sin(s.yaw))>.5,1.18,floor(s.x,s.z)+s.y-.47)
    for(const o of map.objects)if(o.kind==='door'&&o.bounds)cap(o.x,o.z,o.bounds.w<1,1.46,floor(o.x,o.z)+2.19)
    this.boom=Math.min(limit,follow(this.boom,limit,7.8,dt))
    const x=player.x+(end.x-player.x)*this.boom
    const z=player.z+(end.z-player.z)*this.boom
    const y=clamp(eye+(height-eye)*this.boom,floor(x,z)+.38,floor(x,z)+2.97)
    return {x,y,z,eye,fov:63+this.run*4,firstPerson:this.boom<.26}
  }
}


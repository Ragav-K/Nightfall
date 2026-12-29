import { clearance, distance, move, walkable, type GameMap, type Point } from '../../shared/maps'
import { advanceMotion, separatePlayer, speeds } from '../../shared/movement'
import type { Action, Player, Snapshot } from '../../shared/types'
import {strideLength,tau,type Pose} from './gait'

export type Control=Extract<Action,{type:'move'}>
export const follow=(a:number,b:number,rate:number,dt:number)=>a+(b-a)*(1-Math.exp(-rate*dt))
export const angleDelta=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))
export function idlePose():Pose{
  return {side:0,forward:1,run:0,turn:0,pitch:0,torch:0,clearance:2}
}

/** Keep only the unacknowledged portion of recent input. Never send positions. */
export class InputBuffer {
  private samples:{at:number;command:Control}[]=[]
  private sequence=0
  record(command:Control,at:number){
    const stamped={...command,seq:++this.sequence}
    this.samples.push({at,command:stamped})
    if(this.samples.length>20)this.samples.shift()
    return stamped
  }
  replay(map:GameMap,player:Player,s:Snapshot,ms:number){
    let point={x:player.x,z:player.z,velocity:{x:player.vx??0,z:player.vz??0}}
    if(s.lastMove==null||player.hidden)return point
    const ack=this.samples.findIndex(item=>item.command.seq===s.lastMove)
    if(ack<0)return point
    this.samples.splice(0,ack)
    // The sim uses the latest command every tick, so the ack also covers
    // the render-to-network frame. Limit look-ahead when a packet is late.
    const start=Math.max(ms-150,this.samples[0].at+16)
    for(let i=0;i<this.samples.length;i++){
      const input=this.samples[i]
      const dt=((this.samples[i+1]?.at??ms)-Math.max(input.at,start))*.001
      if(dt>0)point=advanceMotion(map,point,point.velocity,input.command,dt,s.openDoors,!player.alive)
    }
    return point
  }
}

/** Render-space motion. Both prediction and network corrections are swept
 * across the same surfaces as the server, even for remote avatars. */
export class Motion {
  x:number; z:number; yaw:number
  pose=idlePose()
  stride=0; effort=0; duck=0; hide=0
  footfall=false
  private velocity:Point={x:0,z:0}
  private correction:Point={x:0,z:0}
  private lastPacket=-1
  private packetAt=0
  private tired=false
  constructor(p:Player){
    this.x=p.x;this.z=p.z;this.yaw=p.yaw
    this.pose.torch=+p.flashlight
    this.duck=+p.crouch
  }
  update(map:GameMap,s:Snapshot,p:Player,ms:number,dt:number,local?:{input:Control;history:InputBuffer;pitch:number}){
    this.footfall=false
    const doors=s.openDoors
    const changed=this.lastPacket!==s.now
    if(changed){this.lastPacket=s.now;this.packetAt=ms}
    const jump=distance(this,p)>2.15
    if(!walkable(map,p,doors))return
    if(jump||p.hidden||s.phase!=='night'){
      this.x=p.x;this.z=p.z
      this.velocity={x:0,z:0};this.correction={x:0,z:0}
    }
    const start={x:this.x,z:this.z}
    let next:Point=start
    if(!p.hidden&&s.phase==='night'&&!jump){
      if(local){
        if(s.stamina<=0)this.tired=true
        if(s.stamina>20)this.tired=false
        const input=this.tired?{...local.input,sprint:false}:local.input
        if(changed){
          const anchor=local.history.replay(map,p,s,ms)
          this.correction={x:anchor.x-this.x,z:anchor.z-this.z}
        }
        const stale=ms-this.packetAt>240
        const predicted=advanceMotion(map,this,this.velocity,stale?{...input,x:0,z:0}:input,dt,doors,!p.alive)
        this.velocity=predicted.velocity
        const others=s.players.filter(q=>p.id!==q.id&&q.online&&q.alive&&!q.hidden)
        const steered=p.alive?separatePlayer(map,predicted,others,dt,doors,start):predicted
        const stationary=Math.hypot(this.velocity.x,this.velocity.z)<.05
        const adjust=1-Math.exp(-(stationary?21:8)*dt)
        next=move(map,steered,this.correction.x*adjust,this.correction.z*adjust,doors)
        this.correction.x*=1-adjust;this.correction.z*=1-adjust
      }else{
        const horizon=Math.min(.085,(ms-this.packetAt)*.001)
        const goal=move(map,p,(p.vx??0)*horizon,(p.vz??0)*horizon,doors)
        const a=1-Math.exp(-16*dt)
        next=move(map,this,(goal.x-this.x)*a,(goal.z-this.z)*a,doors)
      }
    }
    if(walkable(map,next,doors)){this.x=next.x;this.z=next.z}
    const da=angleDelta(this.yaw,local?.input.yaw??p.yaw)
    this.yaw+=da*(1-Math.exp(-(local?27:17)*dt))
    const pose=this.pose
    pose.turn=follow(pose.turn,Math.tanh(da*3),9,dt)
    pose.clearance=clearance(map,this,doors)
    pose.pitch=follow(pose.pitch,local?.pitch??.11,19,dt)
    pose.torch=follow(pose.torch,Number(p.flashlight&&!p.hidden),12,dt)
    const dx=this.x-start.x,dz=this.z-start.z
    const length=Math.hypot(dx,dz)
    const speed=length/Math.max(.001,dt)
    this.hide=follow(this.hide,Number(!!p.hidden),17,dt)
    this.duck=follow(this.duck,Number(p.crouch||!!p.hidden),14,dt)
    const walking=p.crouch?speeds.crouch:speeds.walk
    const moving=speed>.13
    const target=Math.min(1,speed/(walking*.84))
    this.effort=follow(this.effort,moving?target:0,moving?18:13,dt)
    const running=Math.min(1,Math.max(0,(speed-speeds.walk)/(speeds.sprint-speeds.walk)))
    pose.run=follow(pose.run,p.sprint?running:0,14,dt)
    if(moving){
      const sin=Math.sin(this.yaw),cos=Math.cos(this.yaw)
      pose.forward=follow(pose.forward,(dx*sin-dz*cos)/length,22,dt)
      pose.side=follow(pose.side,(dx*cos+dz*sin)/length,22,dt)
      const span=strideLength(pose.run,this.duck)
      const travel=Math.min(length,dt*speeds.sprint)
      const nextPhase=this.stride+tau*travel/span
      this.footfall=this.effort>.25&&Math.floor(this.stride/Math.PI)!==Math.floor(nextPhase/Math.PI)
      this.stride=nextPhase%tau
    }else if(this.effort<.025){
      // Start the next stride with a passing foot, not two spread legs.
      this.stride=this.stride<Math.PI?Math.PI*.53:Math.PI*1.53
    }
  }
}


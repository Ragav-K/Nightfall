import {bodyReach,clearance,type GameMap,type Point,type Rect} from '../../shared/maps'
import type {ActionCue,Snapshot} from '../../shared/types'
import {actionDuration,type ActionFrame} from './actions'
import {angleDelta,type Motion} from './motion'
import {clamp} from './gait'

export const impact=280
const contact={door:.59,task:.62,hide:.56,exit:.56,kill:.8,fall:0,search:.6,pickup:.56,read:.58}
function ease(a:number,b:number,t:number){
  const f=clamp((t-a)/(b-a))
  return f*f*(3-2*f)
}

// Only bodies crossing this opening can push the panels ahead of the latch
// animation. Another doorway may share either axis, even across a wall.
export function doorTravel(bounds:Rect,players:Iterable<Point>,opening:number){
  const vertical=bounds.w<bounds.d
  for(const player of players){
    const x=Math.abs(player.x-bounds.x),z=Math.abs(player.z-bounds.z)
    const across=vertical?z:x
    if((vertical?x:z)<.59&&across<Math.max(bounds.w,bounds.d)/2){
      opening=Math.max(opening,Math.min(1,(across+.47)/1.33))
    }
  }
  return opening
}
export interface Clip extends ActionFrame {
  cue:ActionCue
  start:number
  alpha:number
  turn:number
  travel:number
  origin?:Point
}

// Anchor each confirmation to a monotonic clock once. A fresh snapshot of
// the same event, packet jitter or a dropped frame cannot restart the pose.
export class Playback {
  actors=new Map<string,Clip>()
  fixtures=new Map<string,Clip>()
  private finished=new Map<string,number>()
  update(s:Snapshot,ms:number){
    this.fixtures.clear()
    for(const [actor,clip] of this.actors){
      if(!s.cues?.some(c=>c.actor===actor&&c.at===clip.cue.at&&c.kind===clip.kind)){
        this.finished.set(actor,clip.cue.at)
        this.actors.delete(actor)
      }
    }
    for(const cue of s.cues??[]){
      const {kind,actor}=cue
      if(this.finished.get(actor)===cue.at)continue
      const delay=kind==='fall'?impact:0
      let clip=this.actors.get(actor)
      if(!clip){
        if(s.now-cue.at>=actionDuration[kind]+delay)continue
        clip={cue,kind,progress:0,start:ms-(s.now-cue.at)+delay,alpha:1,turn:0,travel:0,
          distance:cue.distance,low:cue.low}
        this.actors.set(actor,clip)
      }
      const t=clamp((ms-clip.start)/actionDuration[kind])
      clip.progress=t
      if(t===1){this.actors.delete(actor);this.finished.set(actor,cue.at);continue}
      if(cue.fixture)this.fixtures.set(cue.fixture,clip)
      if(kind==='fall'){
        clip.alpha=1-ease(.84,1,t)
      }else if(kind==='hide'||kind==='exit'){
        const approach=kind==='hide'?t:1-t
        clip.alpha=1-ease(.60,.95,approach)
        clip.turn=ease(0,.23,approach)
        clip.travel=ease(0,.37,approach)
      }else{
        const end=kind==='kill'?.37:kind==='door'?.32:.29
        clip.turn=ease(0,end*.78,t)*ease(1,.71,t)
        clip.travel=ease(0,end,t)*ease(1,kind==='kill'?.48:.73,t)
      }
    }
  }
}

// Sweep the short step into reach from the current rendered position. This
// also covers a server correction partway through the movement.
export function actionTransform(clip:Clip,m:Motion,map:GameMap,doors:string[]){
  const {cue,kind}=clip
  if(cue.fixture&&kind!=='hide'&&kind!=='exit'){
    // Let go once the player moves away. Stopping or turning back must not
    // restart the reach, even while the actual panel is still opening.
    const origin=clip.origin??={x:m.x,z:m.z}
    const moved=Math.hypot(m.x-origin.x,m.z-origin.z)
    clip.engagement=Math.min(clip.engagement??1,1-ease(.09,.46,moved))
    if(!clip.engagement)return {x:m.x,z:m.z,yaw:m.yaw,clearance:m.pose.clearance,advance:0}
  }
  const turn=clip.turn*(clip.engagement??1),travel=clip.travel*(clip.engagement??1)
  // Approach the control face, not the centre of the solid cabinet. On
  // oblique approaches the body steps sideways while the hands align.
  if(cue.fixture){
    const prop=map.props.find(o=>o.object===cue.fixture)
    clip.surface=prop?.model==='counter'&&Math.max(prop.w,prop.d)>4?'raised':undefined
    const door=kind==='door'?map.objects.find(o=>o.id===cue.fixture)?.bounds:undefined
    const fixture=prop??door
    if(fixture){
      const start=clip.origin??m
      const normal=prop?prop.yaw:fixture.w<fixture.d?
        (start.x<fixture.x?-Math.PI/2:Math.PI/2):(start.z<fixture.z?Math.PI:0)
      const nx=Math.sin(normal),nz=Math.cos(normal)
      const front=(Math.abs(nx)>.5?fixture.w:fixture.d)*.5
      const gap=(m.x-fixture.x)*nx+(m.z-fixture.z)*nz-front
      if(gap>.18){
        const tx=fixture.x+nx*(front+contact[kind]),tz=fixture.z+nz*(front+contact[kind])
        const portion=travel*(1-m.effort)*Math.min(1,1.35/Math.max(.01,Math.hypot(tx-m.x,tz-m.z)))
        const t=Math.min(portion,bodyReach(map,m,{x:tx,z:tz},doors))
        let x=m.x+(tx-m.x)*t,z=m.z+(tz-m.z)*t
        const advance=Math.hypot(x-m.x,z-m.z)
        const room=clearance(map,{x,z},doors)
        clip.distance=gap+(contact[kind]-gap)*t
        // Permit fingers above the tray only when aligned with the worktop.
        // A wall or the side of the desk must still constrain the arm.
        if(kind==='pickup'&&prop&&Math.hypot(x-tx,z-tz)<.06)clip.surface='worktop'
        // Only the local survivor can enter a hollow locker. Stop short of
        // the back panel and never cross a wall or modify gameplay coordinates.
        if((kind==='hide'||kind==='exit')&&prop&&(prop.model==='locker'||prop.model==='cupboard')&&
          Math.hypot(x-tx,z-tz)<.06){
          const progress=kind==='hide'?clip.progress:1-clip.progress
          const inside=ease(.35,.84,progress)*(front+contact[kind]-.12)
          x-=nx*inside
          z-=nz*inside
        }
        return {x,z,yaw:m.yaw+angleDelta(m.yaw,-normal)*turn,clearance:room,advance}
      }
    }
  }
  const heading=m.yaw+angleDelta(m.yaw,cue.yaw)*turn
  const dx=Math.sin(cue.yaw),dz=-Math.cos(cue.yaw)
  const reach=cue.distance??0
  const desired=Math.min(kind==='kill'?1.72:1.35,Math.max(0,reach-contact[kind]))*travel*(1-m.effort)
  const advance=desired?desired*bodyReach(map,m,{x:m.x+dx*desired,z:m.z+dz*desired},doors):0
  clip.distance=reach-advance
  const x=m.x+advance*dx,z=m.z+advance*dz
  return {x,z,yaw:heading,clearance:advance?clearance(map,{x,z},doors):m.pose.clearance,advance}
}

import {bodyReach,clearance,type GameMap} from '../../shared/maps'
import type {ActionCue,Snapshot} from '../../shared/types'
import {actionDuration,type ActionFrame} from './actions'
import {angleDelta,type Motion} from './motion'
import {clamp} from './gait'

export const impact=280
const contact={door:.59,task:.62,hide:.56,exit:.56,kill:.8,fall:0}
function ease(a:number,b:number,t:number){
  const f=clamp((t-a)/(b-a))
  return f*f*(3-2*f)
}
export interface Clip extends ActionFrame {
  cue:ActionCue
  start:number
  alpha:number
  turn:number
  travel:number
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
      if(!s.cues?.some(c=>c.actor===actor&&c.at===clip.cue.at&&c.kind===clip.kind))this.actors.delete(actor)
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
  const {cue,turn,travel,kind}=clip
  const heading=m.yaw+angleDelta(m.yaw,cue.yaw)*turn
  const dx=Math.sin(cue.yaw),dz=-Math.cos(cue.yaw)
  const reach=cue.distance??0
  const desired=Math.min(kind==='kill'?1.72:1.35,Math.max(0,reach-contact[kind]))*travel*(1-m.effort)
  const advance=desired?desired*bodyReach(map,m,{x:m.x+dx*desired,z:m.z+dz*desired},doors):0
  clip.distance=reach-advance
  const x=m.x+advance*dx,z=m.z+advance*dz
  return {x,z,yaw:heading,clearance:advance?clearance(map,{x,z},doors):m.pose.clearance,advance}
}

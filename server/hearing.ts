import {canSee,canSeePlayer} from '../shared/maps'
import type {Room} from './room'
import type {Member} from './rules'

// Close encounters are visible in the third-person view. Farther away the
// bot must face the other player, including when recording an eyewitness.
export function inView(v:Member['view'],q:Member['view']){
  const dx=q.x-v.x,dz=q.z-v.z
  return dx*dx+dz*dz<=2.4**2||dx*Math.sin(v.yaw)-dz*Math.cos(v.yaw)>=0
}

// A noise is only a rough bearing. Never keep the runner or their position.
const glances=new WeakMap<Member['stats'],{at:number;round:number;yaw:number;turn:number}>()

export function listenForSteps(room:Room,p:Member,now:number){
  const v=p.view,last=glances.get(p.stats)
  if(!v.alive||v.hidden||last&&last.round===room.round&&now-last.at<2500)return
  let nearest=6*6,turn=0
  for(const {view:q} of room.members.values()){
    if(q===v||!q.online||!q.alive||q.hidden||!q.moving||!q.sprint||q.crouch)continue
    const dx=q.x-v.x,dz=q.z-v.z,d2=dx*dx+dz*dz
    if(!d2||d2>nearest||!canSee(room.map,v,q,room.openDoors))continue
    // Furniture obscures a runner but doesn't stop the sound of their steps.
    if(inView(v,q)&&canSeePlayer(room.map,v,q,room.openDoors))continue
    const angle=Math.atan2(dx,-dz)-v.yaw
    const sector=Math.round(Math.atan2(Math.sin(angle),Math.cos(angle))*8/Math.PI)
    if(!sector)continue
    nearest=d2
    turn=Math.max(-5,Math.min(5,sector))*Math.PI/8
  }
  if(turn)glances.set(p.stats,{at:now,round:room.round,yaw:v.yaw,turn})
}

export function glanceYaw(p:Member,now:number,normalYaw:number){
  const glance=glances.get(p.stats)
  if(!glance)return normalYaw
  const t=now-glance.at
  if(t<0||t>900)return normalYaw
  // Ease into the look, hold for a beat, then return to the original heading.
  const f=Math.min(Math.max(0,t-80)/350,1,(900-t)/350)
  return glance.yaw+glance.turn*f*f*(3-2*f)
}

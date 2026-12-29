import {speeds} from '../../shared/movement'

export type Joint={x:number;y:number;z:number}
export interface Pose {
  forward:number; side:number; run:number; torch:number; pitch:number; clearance:number; turn:number
  footHeight?:(x:number,z:number)=>number
  footprint?:(x:number,z:number,height:number,yaw:number)=>void
}
export const tau=2*Math.PI
export const mix=(a:number,b:number,f:number)=>a+(b-a)*f
export const clamp=(n:number)=>Math.max(0,Math.min(1,n))
export const strideLength=(run:number,duck:number)=>mix(mix(1.70,3.14,run),1.18,duck)
export const pace=(run:number,duck:number)=>mix(mix(speeds.walk,speeds.sprint,run),speeds.crouch,duck)
// Blend distances before deriving the stance time. Interpolating durations
// directly would overextend the support leg halfway into a sprint.
export const stance=(run:number,duck:number)=>
  mix(mix(1.70*.552,3.14*.276,run),1.18*.607,duck)/strideLength(run,duck)
export function limitRadius(p:Joint,r:number){
  const d=Math.hypot(p.x,p.z)
  if(d>r){p.x*=r/d;p.z*=r/d}
}
function smooth(x:number){
  x=clamp(x)
  return x*x*(3-2*x)
}
function cubic(a:number,b:number,da:number,db:number,t:number){
  return mix(a,b,t*t*(3-2*t))+t*(1-t)*(da*(1-t)-db*t)
}

// Phase starts at heel strike. Keeping the stance slope equal to minus the
// actual stride length plants the boot as the root advances. Hermite tangents
// match this speed on both sides of the airborne part of the stride.
export function footCycle(phase:number,run:number,duck:number){
  const duty=stance(run,duck),span=strideLength(run,duck)
  const reach=mix(mix(.426,.352,run),.326,duck)
  const t=clamp((phase-duty)/(1-duty))
  const heel=mix(.245,.10,run)*(1-.53*duck)
  const toe=mix(.68,.84,run)*(1-.48*duck)
  let advance=reach-phase*span
  let pitch=heel*(1-smooth(phase/(duty*.24)))-toe*smooth((phase/duty-.68)/.32)
  let lift=0
  if(phase>duty){
    const recovery=mix(.41,.52,run)
    const v=-span*(1-duty)
    const push=reach-span*duty
    const middle=mix(-.176,-.225,run)*(1-.31*duck)
    const speed=(reach-push)*1.98
    advance=t<recovery
      ?cubic(push,middle,v*recovery,speed*recovery,t/recovery)
      :cubic(middle,reach,speed*(1-recovery),v*(1-recovery),(t-recovery)/(1-recovery))
    // A runner folds the heel up soon after push-off, then drives the knee
    // through. Walking has a much lower and later clearance peak.
    const peak=.39-.095*run
    const rise=t<peak ? smooth(t/peak) : 1-smooth((t-peak)/(1-peak))
    lift=rise*mix(.074,.333,run)*(1-.45*duck)+.026*Math.sin(t*Math.PI)**2
    pitch=-toe-.37*run*smooth(t/.23)+(toe+heel+.37*run)*smooth((t-.22)/.70)
  }
  return {advance,lift,pitch}
}

export function footTarget(s:number,phase:number,pose:Pose,effort:number,duck:number,free:number){
  const {forward,side,run}=pose
  const cycle=footCycle(phase,run,duck)
  const advance=cycle.advance*effort
  const pitch=cycle.pitch*effort*forward
  // Rotate about whichever end of the sole is in contact. With a fixed
  // ankle pivot the toe would pass through the floor on push-off.
  const pivot=pitch>0?.08:-.154
  const cos=Math.cos(pitch),sin=Math.sin(pitch)
  const roll=.086*sin+pivot*(1-cos)
  const yaw=-s*(.085-.047*effort)-side*.58*effort
  const lift=cycle.lift*effort*(1-.42*run*(1-Math.max(0,forward)))
  const ankle={
    x:s*(.108+.035*duck-.033*effort+.022*Math.abs(side))+side*advance+Math.sin(yaw)*roll,
    y:.086*cos+pivot*sin+lift,
    z:.018+.038*s*(1-effort)+side*s*.132*effort-forward*advance+Math.cos(yaw)*roll
  }
  limitRadius(ankle,.237+.423*free)
  if(pose.footHeight)ankle.y+=pose.footHeight(ankle.x,ankle.z)
  return {ankle,pitch,yaw,lift}
}

// Weight transfers onto the supporting leg. Walking rises above a straight
// support knee. Running compresses at midstance and rises during flight.
export function bodyCycle(stride:number,effort:number,duck:number,pose:Pose){
  const run=pose.run*effort
  const beat=stride*2
  const sway=-Math.sin(stride+.12+.46*run)*effort
  const rotation=Math.cos(stride-.12)*effort
  const shoulders=Math.cos(stride-.36-.09*run)*effort
  const bounce=mix(-.024*Math.cos(beat-.49),-.042*Math.cos(beat-1.52),pose.run)+.004*Math.sin(2*beat-.5)
  const strength=clamp((pose.clearance-.45)/.42)
  const weight=.36+.64*strength
  return {
    height:.923-.245*duck+effort*(bounce-.024-.048*pose.run),
    x:sway*(.031-.016*run)*(1-.56*Math.abs(pose.side)),
    z:duck*(.024+.052*strength),
    tilt:-.042*sway+.012*rotation,
    pelvis:-.121*rotation*pose.forward,
    lean:.031+(.051*effort+.195*run+.34*duck+.013*effort*Math.sin(beat-1.3))*weight,
    twist:(.11+.088*run)*shoulders*pose.forward-.052*pose.turn,
    roll:(-.035*sway+.014*shoulders-.054*pose.turn-.055*pose.side*effort)*weight,
    sway,free:strength
  }
}

import {clamp,mix,type Joint} from './gait'

export const actionDuration={task:1450,door:800,hide:850,exit:740,kill:820,fall:1300,
  search:1180,pickup:880,read:1240} as const
export type ActionKind=keyof typeof actionDuration
export interface ActionFrame {
  kind:ActionKind
  progress:number
  /** Distance to the near face of the target, in metres. */
  distance?:number
  low?:boolean
  surface?:'worktop'|'raised'
  engagement?:number
}

type Hand=Joint & {pitch:number}
export interface ActionPose {
  weight:number
  hip:Joint
  lean:number
  twist:number
  roll:number
  gaze:number
  left:Hand
  right:Hand
  step:number
  lift:number
  fall:number
}
function ease(from:number,to:number,t:number){
  const x=clamp((t-from)/(to-from))
  return x*x*(3-2*x)
}

// One track drives the fingertips, contact sounds, physical buttons and lamps.
export const taskPresses=[.31,.48,.71] as const
export const pickupLift=(t:number)=>ease(.37,.69,t)
export const panelSwing=(t:number)=>ease(.12,.36,t)*ease(1,.72,t)
export const keyPosition=(i:number)=>-.21+i*.13
export function keyDepth(index:number,t:number){
  const center=taskPresses[index]
  return 1-ease(0,.08,Math.abs(t-center))
}

/** Time is supplied by the presentation layer. There is no motion state to
 * advance here, so a slow frame or a late packet lands on the same pose. */
export function actionPose(frame:ActionFrame,clearance:number,duck:number):ActionPose|undefined{
  const t=clamp(frame.progress)
  const entering=frame.kind==='hide'||frame.kind==='exit'
  const p=frame.kind==='exit'?1-t:t
  const falling=frame.kind==='fall'
  const blend=entering?ease(0,.29,p):falling?ease(0,.11,p):
    frame.kind==='task'?ease(0,.23,p)*ease(1,.79,p):
    frame.kind==='door'?ease(0,.32,p)*ease(1,.63,p):
    frame.kind==='kill'?ease(0,.19,p)*ease(1,.68,p):ease(0,.27,p)*ease(1,.74,p)
  const weight=blend*(frame.engagement??1)
  if(!weight)return
  const room=clamp((clearance-.45)/.52)
  const reach=Math.max(.32,Math.min(.76,(frame.distance??.7)-.058,clearance-.047))
  const low=!!frame.low
  const hip={x:0,y:.89-.22*duck,z:0}
  const left={x:-.17,y:1.19,z:-reach,pitch:.34}
  const right={x:.2,y:1.21,z:-reach+.06,pitch:.04}
  let lean=.13,twist=0,roll=0,gaze=-.21,step=0,lift=0,fall=0
  if(frame.kind==='task'){
    // A palm steadies the operator while the free hand makes three presses.
    const taps=keyDepth(0,p)+keyDepth(1,p)+keyDepth(2,p)
    const sweep=ease(taskPresses[0],taskPresses[1],p)+ease(taskPresses[1],taskPresses[2],p)
    hip.y-=low?.071:.015
    hip.x=-.03+.028*sweep
    lean=(low?.34:.17)+.035*taps
    twist=-.14+.06*sweep
    roll=.045-.06*sweep
    gaze=low?-.46:-.22
    left.x=keyPosition(sweep)
    left.y=low?1.14-.084*taps:1.25+.023*(1-taps)
    left.z+=(low?.11:.073)*(1-taps)
    left.pitch=(low?-.24:.25)+.18*taps
    right.y=(low?1.09:1.16)-.1*duck
  }else if(frame.kind==='search'){
    // Pull the handles apart, shift weight to look inside and close again.
    // For beds and desks, brace against the edge and crouch to look underneath.
    const pull=panelSwing(p),peek=ease(.26,.47,p)*ease(.88,.65,p)
    const scan=2*ease(.43,.69,p)-1
    hip.y=mix(hip.y,low?.49:.76,peek)
    hip.x=.067*scan*peek
    hip.z=.07*peek
    lean=.18+(low?.61:.29)*peek*(.64+.36*room)
    twist=.27*scan*peek
    roll=-.087*scan*peek
    gaze=(low?-.46:-.16)+.16*scan*peek
    left.x=-.075-.26*pull
    right.x=.075+.26*pull
    left.y=low?.96-.17*peek:1.04
    right.y=low?.96-.45*peek:1.01
    left.z+=pull*(low?.04:.32)
    right.z=left.z
    left.pitch=right.pitch=.08-.31*pull
  }else if(frame.kind==='pickup'){
    const take=pickupLift(p)
    hip.y-=.08*(1-take)
    hip.x=-.045+.07*take
    lean=.35-.26*take
    twist=-.19+.34*take
    gaze=-.46+.24*take
    left.x=-.14+.09*take
    left.y=1.045+.23*take
    // Fingers can reach over the drawer handles at worktop height.
    const grip=frame.surface==='worktop'?ease(.28,.37,p)*ease(.68,.46,p):0
    left.z=-mix(reach,Math.min(.6,clearance+.09),grip)+.3*take
    left.pitch=-.27+.94*take
    right.y=1.06
    right.z=-.32
  }else if(frame.kind==='read'){
    // Trace the lines of a document, or look up across the bank of monitors.
    const scan=ease(.24,.66,p)-.55*ease(.67,.81,p)
    const raised=frame.surface==='raised'
    hip.y-=low&&!raised?.07:.022
    hip.x=.05*scan
    twist=.14-.28*scan
    lean=low&&!raised?.34:.15
    gaze=raised?-.22:low?-.51+.06*scan:.02+.16*scan
    roll=.045-.08*scan
    left.x=low?-.052+.24*scan:-.19
    left.y=(raised?1.54:1.055)+.02*Math.sin(p*19)
    left.pitch=-.21
    right.y=raised?1.49:1.065
    right.x=.28
  }else if(frame.kind==='door'){
    // Reach for the latch, follow the sliding panel, then draw the elbow in.
    const slide=ease(.32,.68,p)
    hip.x=-.047*slide
    hip.y-=.035*Math.sin(Math.PI*p)
    twist=-.19+.41*slide
    lean=.19-.1*slide
    roll=.07*slide
    left.x=-.095-.36*slide
    left.y=1.14+.047*slide
    left.z+=.13*slide
    left.pitch=.15-.44*slide
    right.z=-.32
    right.y=.99-.14*duck
  }else if(entering){
    const turn=ease(.22,.68,p),sink=ease(.24,.81,p)
    hip.x=-.065*turn
    hip.y=mix(.86,low?.47:.61,sink)
    hip.z=.06*sink
    twist=-.21+.85*turn
    roll=.17*turn
    lean=.19+sink*(low?.64:.31)*(.56+.44*room)
    gaze=low?-.44:-.14
    left.x=-.13-.2*turn
    left.y=mix(low?.94:1.2,low?.52:.88,sink)
    left.z+=.22*turn
    right.x=.26-.17*turn
    right.y=hip.y+.24
    right.z=-reach+.12
    step=.12*turn
    lift=.038*Math.sin(Math.PI*turn)
  }else if(frame.kind==='kill'){
    // Wind up with the lead shoulder back, pivot over the forward foot,
    // extend the glove, and recover the guard before returning to locomotion.
    const drive=ease(.19,.38,p),strike=drive*ease(.65,.43,p)
    const plant=ease(.09,.34,p)*ease(.91,.64,p)
    hip.x=-.054*strike
    hip.y-=.078-.048*strike
    hip.z=(.042-.101*strike)*room
    step=.19*plant
    lift=.045*Math.sin(Math.PI*plant)
    twist=.39-.79*drive*ease(.81,.48,p)
    lean=.065+(.12+.08*room)*strike
    roll=-.081+.17*strike
    gaze=-.04
    left.x=-.33+.33*strike
    left.y=1.26+.073*strike-.17*duck
    left.z=-.19-(Math.min(reach+.15*room,.89)-.19)*strike
    left.pitch=.88-.54*strike
    right.y=1.29-.17*duck
    right.z=-.35+.1*strike
  }else{
    const recoil=ease(0,.12,p)*ease(.33,.12,p)
    fall=ease(.12,.58,p)
    const settle=ease(.34,.76,p)
    // In open space the pack cushions the shoulders. Beside a wall the
    // survivor slides down into a seated slump, keeping limbs in the room.
    hip.x=.05*fall
    hip.y=mix(.9-.22*duck,.24+.083*room,fall)-.032*recoil
    hip.z=.04*recoil+.075*fall*room
    twist=.22*recoil-.095*fall
    lean=-.23*recoil+.17*fall-settle*(.31+1.27*room)
    roll=.075*recoil+.17*fall
    gaze=.14*recoil-.5*fall
    left.x=-.28-.077*settle*room
    left.y=mix(1.14,.12,settle)
    left.z=-.25+.39*settle
    right.x=.285+.12*settle*room
    right.y=mix(1.25,.135,ease(.29,.72,p))
    right.z=-.33+.48*settle
  }
  return {weight,hip,lean,twist,roll,gaze,left,right,step,lift,fall}
}

// Invert the torso's YXZ rotation. The arm solver works in shoulder space,
// while the hands should stay against a fixed point during a torso turn.
export function localHand(hand:Joint,hip:Joint,twist:number,lean:number,roll:number){
  const x=hand.x-hip.x,y=hand.y-hip.y,z=hand.z-hip.z
  const a=x*Math.cos(twist)-z*Math.sin(twist)
  const b=x*Math.sin(twist)+z*Math.cos(twist)
  const c=y*Math.cos(lean)-b*Math.sin(lean)
  return {x:a*Math.cos(roll)+c*Math.sin(roll),y:c*Math.cos(roll)-a*Math.sin(roll),z:y*Math.sin(lean)+b*Math.cos(lean)}
}

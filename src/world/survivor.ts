import type {Player} from '../../shared/types'
import type {Painter} from './paint'
import {brass,canvas,denim,hide,pack,rubber,shade,steel,webbing} from './wardrobe'
import {head} from './faces'
import {boot,grip} from './gear'
import {jacket,seat,thigh,shin,sleeve,forearm,stormCollar} from './clothing'
import {bodyCycle,footTarget,limitRadius,mix,tau,type Joint,type Pose} from './gait'
import {actionPose,localHand,type ActionFrame,type ActionPose} from './actions'
export type {Pose} from './gait'

const sides=[-1,1]
const accents=[0x55484c,0xb79c75,0x424d51,0xbeada1,0x967343,0x904e3a,0x677658,0x9c7253,0xb58648,0xf0be62,0x83898c,0x477772]
// Solve the common two-link triangle in the plane of the target and a preferred bend direction.
// Knees bend toward the toes. Elbows bend outward and back to clear the body.
function hinge(root:Joint,end:Joint,length:number,x:number,y:number,z:number):Joint{
  const a=end.x-root.x,b=end.y-root.y,c=end.z-root.z
  const d2=Math.max(.000001,a*a+b*b+c*c)
  const projection=(x*a+y*b+z*c)/d2
  x-=a*projection;y-=b*projection;z-=c*projection
  const k=Math.sqrt(Math.max(0,length*length-d2*.25)/Math.max(.000001,x*x+y*y+z*z))
  return {x:root.x+a*.5+k*x,y:root.y+b*.5+k*y,z:root.z+c*.5+k*z}
}

// Orient the local downward axis from one joint to the next.
function limb(b:Painter,from:Joint,to:Joint,draw:(length:number)=>void){
  const x=to.x-from.x,y=to.y-from.y,z=to.z-from.z
  const yz=Math.hypot(y,z)
  b.at(from.x,from.y,from.z,0,()=>draw(Math.hypot(x,yz)),Math.atan2(-z,-y),Math.atan2(x,yz))
}

function leg(b:Painter,s:number,phase:number,root:Joint,pose:Pose,effort:number,duck:number,free:number,slim:boolean,action?:ActionPose){
  const {ankle,yaw,pitch,lift}=footTarget(s,phase,pose,effort,duck,free)
  const fall=action?.fall??0
  let rise=0
  if(action&&(action.step||fall)){
    const oldGround=pose.footHeight?.(ankle.x,ankle.z)??0
    if(s<0){
      rise=action.lift*action.weight
      ankle.z-=action.step*action.weight
    }
    ankle.z=mix(ankle.z,-.14-(.31+.06*s)*free,fall)
    ankle.x+=s*.064*fall
    limitRadius(ankle,.24+.42*free)
    ankle.y+=rise+(pose.footHeight?.(ankle.x,ankle.z)??0)-oldGround
  }
  const bend=s*(.094+.18*duck)+pose.side*.51*effort
  const knee=hinge(root,ankle,.434,bend+s*.29*fall,fall,-1+.58*fall)
  limitRadius(knee,.31+.34*free)
  const scale=slim?.91:1
  limb(b,root,knee,n=>{
    b.sculpt('trousers',thigh,0,0,0,scale,n,scale,denim)
    b.pad(s*.086*scale,-n*.481,0,.024,.153,.133,canvas)
    b.pad(s*.091*scale,-n*.361,.002,.033,.052,.142,shade(canvas,.79))
    b.box(s*.109*scale,-n*.38,0,.005,.012,.019,hide,7)
  })
  // Blend the knee with the cloth above and below it through deep flexion.
  b.ball(knee.x,knee.y,knee.z,.145*scale,.151,.149*scale,denim)
  limb(b,knee,ankle,n=>{
    b.sculpt('gaiter',shin,0,0,0,scale,n,scale,denim)
    b.pad(0,-n*.045,-.067*scale,.103*scale,.129,.031,shade(denim,.84))
  })
  b.at(ankle.x,ankle.y,ankle.z,yaw,()=>boot(b,s),pitch)
  pose.footprint?.(ankle.x,ankle.z,lift+rise,yaw)
}

function arm(b:Painter,s:number,shoulder:number,dye:number,phase:number,effort:number,lean:number,pose:Pose,duck:number,free:number,slim:boolean,action?:ActionPose){
  const {run,pitch,side,forward}=pose
  const aim=s===1?pose.torch:0
  const drive=s*effort*forward*Math.sin(phase-.34)
  const shoulderPos={x:s*shoulder,y:.481+drive*(.006+.008*run),z:0}
  // Opposite arm leads the striking foot. The forearm follows a little
  // later and folds much more tightly on the forward drive of a run.
  const arc=effort*(.42+.365*run-.13*duck)*(.72+.28*free)
  const swing=(forward*Math.cos(phase-.17)+side*.45*Math.sin(phase-.17))*s
  const upper=lean-.143-.126*run+swing*arc+.043*drive*swing*swing
  const bend=.33+.102*duck+.20*effort+.82*run+effort*(.126+.16*run)*s*(forward*Math.cos(phase-.52)+side*.4*Math.sin(phase-.52))
  const wrist=upper+bend-.072*drive-.045*effort*Math.sin(2*phase-.62)
  const elbow={
    x:s*(shoulder+.043+.036*run+.02*duck),y:shoulderPos.y-.29*Math.cos(upper),z:-.29*Math.sin(upper)
  }
  const hand={
    x:s*mix(shoulder+.036-.073*run*Math.max(0,swing),.163+.026*free,aim),
    y:mix(elbow.y-.294*Math.cos(wrist),.347-pitch*.218*free+.009*Math.cos(2*phase)*effort,aim),
    z:mix(elbow.z-.294*Math.sin(wrist),-.209-.313*free,aim)
  }
  // Ease into the flashlight reach or a constrained pose near a wall.
  limitRadius(hand,.292+.336*free)
  const folded=hinge(shoulderPos,hand,.295,s*.27,-1,.72)
  const reach=Math.max(aim,1-free)
  elbow.x=mix(elbow.x,folded.x,reach)
  elbow.y=mix(elbow.y,folded.y,reach)
  elbow.z=mix(elbow.z,folded.z,reach)
  limitRadius(elbow,.32+.207*free)
  let gripAngle=mix(wrist*.78,lean-pitch,aim)
  if(action){
    const target=s<0?action.left:action.right
    const goal=localHand(target,action.hip,action.twist,action.lean,action.roll)
    // Limit extension before solving a two-link elbow. An interaction can
    // be accepted from farther away than the survivor's actual arm span.
    const dx=goal.x-shoulderPos.x,dy=goal.y-shoulderPos.y
    const f=Math.min(1,.582/Math.hypot(dx,dy,goal.z))
    goal.x=shoulderPos.x+dx*f
    goal.y=shoulderPos.y+dy*f
    goal.z*=f
    const w=action.weight
    hand.x=mix(hand.x,goal.x,w)
    hand.y=mix(hand.y,goal.y,w)
    hand.z=mix(hand.z,goal.z,w)
    // Blend the pole direction before the solve so the arm does not
    // shorten partway through a reach or snap when releasing the latch.
    const joint=hinge(shoulderPos,hand,.295,
      mix(elbow.x-shoulderPos.x,s*.18,w),mix(elbow.y-shoulderPos.y,-.25,w),mix(elbow.z,.11,w))
    elbow.x=joint.x
    elbow.y=joint.y
    elbow.z=joint.z
    gripAngle=mix(gripAngle,target.pitch+lean,w)
  }
  const dark=shade(dye,.63),scale=slim?.91:1
  limb(b,shoulderPos,elbow,n=>{
    b.sculpt('sleeve',sleeve,0,0,0,scale,n,scale,dye)
    b.pad(.072*s*scale,-n*.394,0,.021,.096,.097,dark)
    b.box(.084*s*scale,-n*.378,.002,.008,.038,.072,webbing)
    b.box(.09*s*scale,-n*.378,0,.004,.007,.058,brass,7)
  })
  b.ball(elbow.x,elbow.y,elbow.z,.13*scale,.14,.132*scale,shade(dye,.81))
  limb(b,elbow,hand,n=>{
    b.sculpt('forearm',forearm,0,0,0,scale,n,scale,dye)
    b.cyl(0,-n*.869,0,.097*scale,.063,.105*scale,webbing)
    b.cyl(0,-n*.816,0,.108*scale,.021,.115*scale,hide,7)
    if(s===-1){
      b.cyl(-.053*scale,-n*.806,0,.045,.013,.045,steel,7,0,0,Math.PI/2)
      b.cyl(-.06*scale,-n*.806,0,.039,.005,.039,rubber,7,0,0,Math.PI/2)
    }
  })
  b.at(hand.x,hand.y,hand.z,0,()=>grip(b,s,aim>.09),gripAngle)
}

/** All cosmetic gear is independent of the secret role. Front is local -Z. */
export function survivor(b:Painter,p:Player,stride:number,effort:number,duck:number,time:number,pose:Pose,frame?:ActionFrame){
  const id=p.avatar,dye=parseInt(p.color.slice(1),16),trim=shade(dye,.62)
  const binding=id===0?trim:id===1||id===3||id===6||id===10?webbing:accents[id]
  const slim=id%2===1
  const scale=[1,.9,1.036,.926,1.025,.947,.959,.971,1.01,.908,1.036,.935][id],shoulder=.204*scale
  const action=frame&&actionPose(frame,pose.clearance,duck)
  if(action&&frame?.kind==='fall')effort*=1-action.weight
  const breath=Math.sin(time*(2.04+id%4*.064)+id*2.57)
  const body=bodyCycle(stride,effort,duck,pose)
  const {free,sway,tilt}=body
  let {twist,roll,pelvis,z}=body
  let hip=body.height+.0025*breath
  const settle=(1-effort)*Math.sin(time*1.25+id)*.009
  let x=body.x+settle
  let lean=body.lean+.0055*breath
  if(action){
    const w=action.weight
    x=action.hip.x=mix(x,action.hip.x,w)
    hip=action.hip.y=mix(hip,action.hip.y,w)
    z=action.hip.z=mix(z,action.hip.z,w)
    lean=action.lean=mix(lean,action.lean,w)
    pelvis=mix(pelvis,action.twist*.43,w)
    twist=action.twist=mix(twist,action.twist,w)
    roll=action.roll=mix(roll,action.roll,w)
  }
  const old=b.finish
  b.finish=6
  b.sculpt('seat',seat,x,hip,z,slim?.955:1,1,scale,denim,6,pelvis,0,tilt)
  for(const s of sides){
    const phase=(stride/tau+(s===1?.5:0))%1
    const root={x:x+s*.092,y:hip+s*.093*tilt,z:z-s*Math.sin(pelvis)*.092}
    leg(b,s,phase<0?phase+1:phase,root,pose,effort,duck,free,slim,action)
  }
  b.at(x,hip,z,twist,()=>{
    b.sculpt('shell',jacket,0,0,0,scale,1,1+.009*breath,dye,9+id)
    b.cyl(0,.049,0,.389*scale,.053,.307,webbing)
    b.pad(0,.047,-.154,.088,.051,.019,hide,7)
    b.box(0,.048,-.166,.066,.039,.012,steel,7)
    b.box(0,.048,-.174,.041,.022,.004,webbing)
    // The zipper follows the chest and collar instead of spanning the waist.
    b.box(0,.171,-.144,.016,.196,.013,trim,6,0,.07)
    b.box(0,.331,-.151,.014,.137,.012,trim,6,0,-.154)
    b.box(0,.44,-.16,.013,.099,.012,trim)
    b.box(0,.515,-.138,.013,.092,.014,trim,6,0,.53)
    b.box(.006,.47,-.17,.011,.036,.007,steel,7,0,0,-.24)
    b.ball(0,.582,-.019,.163,.093,.171,webbing)
    b.sculpt('collar',stormCollar,0,0,-.011,scale,1,1,binding)
    b.ball(0,.566,.068,.324*scale,.116,.234,binding)
    b.ball(0,.587,.086,.31*scale,.096,.224,shade(binding,.78))
    for(const s of sides){
      b.pad(s*.155*scale,.045,-.066,.071,.098,.116,hide,7)
      b.box(s*.155*scale,.067,-.122,.063,.033,.011,webbing)
      b.pad(s*.079*scale,.365,-.138,.108*scale,.123,.021,id%3===1?binding:shade(dye,.81),6,-s*.25)
      b.box(s*.079*scale,.411,-.151,.105*scale,.019,.012,trim,6,-s*.25)
      b.ball(s*.142*scale,.438,.018,.054,.282,.312,webbing)
      b.pad(s*.134*scale,.345,-.14,.045,.389,.027,webbing,6,0,.012,-s*.13)
      b.box(s*.139*scale,.371,-.156,.05,.038,.015,steel,7)
      b.box(s*.139*scale,.371,-.165,.037,.021,.004,webbing)
      b.ball(s*.147*scale,.53,0,.057,.095,.274,webbing)
      b.ball(s*.069,.543,-.125,.056,.055,.019,trim,6,-s*.46,0,-s*.46)
      b.cyl(s*.066,.552,-.137,.015,.007,.015,steel,7,0,1.57)
      b.cyl(s*.066,.506,-.148,.005,.099,.005,webbing,6,0,.216,-s*.066)
      b.cyl(s*.063,.459,-.159,.008,.024,.008,hide,7,0,.164,-s*.066)
      if(!b.distant){
        const piping=accents[id]
        b.box(s*.079*scale,.399,-.157,.098*scale,.004,.005,piping,6,-s*.25)
        b.cyl(s*.079*scale,.41,-.161,.011,.006,.011,steel,7,0,1.57)
        b.box(s*.126*scale,.297,-.158,.003,.152,.006,shade(webbing,1.45),6,0,.012,-s*.13)
        if(id===9||id===6||id===10)b.box(s*.085*scale,.247,-.128,.124,.022,.012,piping,7,-s*.34)
      }
      const sleeves=id===4||id===7||id===10?webbing:id===6||id===9?trim:id===3||id===5?binding:dye
      arm(b,s,shoulder,sleeves,stride,effort,lean,pose,duck,free,slim,action)
    }
    if(id===8||id===11){
      const scarf=id===8?0xb6753d:0x276565
      b.ball(0,.584,0,.308,.112,.302,scarf,6,0,-.12,.12)
      b.ball(0,.623,0,.286,.097,.283,shade(scarf,.82),6,0,.19,-.08)
      b.pad(.073,.455,-.16,.081,.235,.028,scarf,6,0,0,.086)
    }
    const lag=.004*breath+(.005+.009*pose.run)*effort*Math.sin(stride*2-1)
    b.at(0,lag,-.01,-twist*.13,()=>pack(b,id,dye),.022*sway,-.02*sway)
    // Stabilise gaze while the chest bobs, twists and leans into a step.
    let pitch=lean-pose.pitch*.57+.009*breath-.012*Math.sin(stride*2)*effort
    if(action)pitch=mix(pitch,Math.max(-.53,Math.min(.52,lean+action.gaze)),action.weight)
    b.at(0,.727+.012*effort*Math.cos(2*stride-.49-pose.run),-.038,-twist-.19*pose.turn+.017*breath+settle*2,
      ()=>head(b,id,dye,sway,time),pitch,-roll*.78)
  },-lean,roll)
  b.finish=old
}

import {bodyReach,canSee,canSeePlayer,distance,type MapObject,type Point} from '../shared/maps'
import {navigate} from './navigation'
import type {Room} from './room'
import type {Member} from './rules'
import {rememberSighting} from './social'
import {glanceYaw,inView,listenForSteps} from './hearing'

// A bot remembers positions, never references to players it has lost sight of.
type Trail=Point & {id:string;until:number}
interface Night {
  started:number; round:number; scan:number; last:number; ready:number
  pace:number; caution:number; quiet:number; rest:number; hideUntil:number
  chase?:Trail; danger?:Trail; goal?:MapObject
  cooldown:Map<string,number>
  lastProgress:number; anchor:Point
}
const minds=new WeakMap<Member,Night>()
const between=(lo:number,hi:number)=>lo+Math.random()*(hi-lo)
const position=(p:Point)=>({x:p.x,z:p.z})

function begin(room:Room,p:Member,now:number){
  const pace=between(.68,1),caution=Math.random()
  const state:Night={
    started:room.started,round:room.round,scan:now+between(150,850),last:now,pace,caution,
    ready:now+between(4500,Math.min(10000,room.config.night*400)),
    quiet:0,rest:0,hideUntil:0,cooldown:new Map(),anchor:position(p.view),lastProgress:now,
  }
  minds.set(p,state)
  return state
}

function pause(p:Member,n:Night,now:number,ms:number){
  p.command=undefined
  n.rest=now+ms
  n.lastProgress=n.rest
}

function release(p:Member,n:Night){
  p.path=[]
  n.goal=undefined
  p.nextPlan=0
}

function face(p:Member,point:Point,step:number){
  const delta=Math.atan2(point.x-p.view.x,p.view.z-point.z)-p.view.yaw
  const angle=Math.atan2(Math.sin(delta),Math.cos(delta))
  return p.view.yaw+Math.min(step,Math.max(-step,angle))
}

// Shared actions go through the same cooldowns, range and visibility checks
// as a human player's. Give the animation time to play before walking away.
function use(room:Room,p:Member,n:Night,o:MapObject,now:number){
  if(now-p.lastObject<250)return
  const type=o.kind==='hide'?(p.role==='Mafia'?'inspect':'hide'):'interact'
  p.view.yaw=face(p,o,Math.PI)
  room.act(p,{type,id:o.id},now)
  n.cooldown.set(o.id,now+between(15000,30000))
  if(p.view.hidden)n.hideUntil=now+between(2300,5100)
  if(o.kind==='passage')for(const other of room.map.objects){
    if(other.kind==='passage')n.cooldown.set(other.id,now+14000)
  }
  // Keep the rest of the route through the gate.
  if(o.kind!=='door'||o===n.goal)release(p,n)
  const reading=o.kind==='clue'||o.kind==='cctv'||type==='inspect'
  pause(p,n,now,o.kind==='task'?between(1450,1800):o.kind==='door'?810:
    reading?between(1250,1600):between(890,1200))
}

function available(room:Room,p:Member,o:MapObject){
  if(o.requires&&!p.keys.has(o.requires)&&!room.completed.includes(o.requires))return false
  switch(o.kind){
    case 'task':return !room.completed.includes(o.id)
    case 'clue':return !p.evidence.includes(o.description)
    case 'key':return !p.keys.has(o.id)
    case 'door':return !room.openDoors.includes(o.id)
    default:return true
  }
}

function plan(room:Room,p:Member,n:Night,now:number,visible:Member[]){
  const map=room.map,v=p.view
  const passable=map.objects.filter(o=>o.kind==='door'&&(room.openDoors.includes(o.id)||available(room,p,o))).map(o=>o.id)
  let destination:Point|undefined
  if(n.chase){
    destination=n.chase
    // In open corridors pursue directly instead of pathfinding each scan.
    if(bodyReach(map,v,destination,room.openDoors)===1){
      p.path=[destination]
      p.nextPlan=now+300
      return
    }
  }else{
    let best=-Infinity
    n.goal=undefined
    for(const o of map.objects){
      if(!available(room,p,o)||(n.cooldown.get(o.id)??0)>now)continue
      const d=distance(v,o)
      let score=0
      switch(o.kind){
        case 'task':score=17+8*n.pace;break
        case 'clue':score=15+6*n.caution;break
        case 'key':score=20;break
        case 'door':score=o.requires?19:4;break
        case 'passage':score=10;break
        case 'cctv':score=now>room.endsAt-room.config.night*1000+8000?14:0;break
        case 'hide':
          if(d>9||now<room.endsAt-room.config.night*1000+8500)continue
          // A cautious or winded survivor may stop in cover between errands.
          // Avoid giving away a hiding spot in front of another player.
          if(!n.danger&&p.role!=='Mafia'&&visible.some(q=>distance(q.view,o)<4))continue
          if(!n.danger&&Math.random()>.05+.09*n.caution)continue
          score=n.danger?35:12+7*n.caution+(p.stamina<42?6:0)
      }
      // Spread out if someone in sight is already working at this spot.
      if((o.kind==='task'||o.kind==='clue'||o.kind==='cctv')&&visible.some(q=>
        !q.view.moving&&distance(q.view,o)<1.7&&canSee(map,q.view,o,room.openDoors)))score-=16
      if(n.danger)score+=Math.min(14,distance(o,n.danger)-distance(v,n.danger))*1.7
      score+=between(-10,10)-d*(n.danger?1.9:.43)
      if(score>best){n.goal=o;best=score}
    }
    destination=n.goal??map.rooms[Math.floor(Math.random()*map.rooms.length)]
  }
  p.path=navigate(map,v,destination,passable)
  p.nextPlan=now+(n.chase?900:between(11000,15500))
  n.anchor=position(v)
  n.lastProgress=now
  const end=p.path.at(-1)
  if(!end||(n.goal&&(distance(end,n.goal)>2.2||!canSee(map,end,n.goal,passable)))){
    if(n.goal)n.cooldown.set(n.goal.id,now+9000)
    release(p,n)
    pause(p,n,now,300)
  }
}

function observe(room:Room,p:Member,n:Night,now:number){
  const v=p.view,remaining=room.endsAt-now,elapsed=room.config.night*1000-remaining
  const hunting=p.role==='Mafia'&&!p.used&&elapsed>Math.min(15000,room.config.night*450)
  const visible=room.living.filter(q=>q!==p&&!q.view.hidden&&distance(v,q.view)<10&&inView(v,q.view)&&
    canSeePlayer(room.map,v,q.view,room.openDoors)).sort((a,b)=>distance(v,a.view)-distance(v,b.view))
  for(const q of visible)rememberSighting(room,p,q,now)
  // Only Mafia know their own allies. Other bots must rely on their own notes.
  const candidates=hunting?visible.filter(q=>q.role!=='Mafia'):visible
  const target=candidates.find(q=>q.id===n.chase?.id)??candidates[0]
  const suspect=visible.find(q=>q.id===p.suspect)
  if(suspect&&p.role!=='Mafia'&&(!n.danger||now>=n.danger.until)){
    n.danger={...position(suspect.view),id:suspect.id,until:now+4500}
    n.quiet=now+4500
    release(p,n)
  }
  if(n.danger&&now>=n.danger.until)n.danger=undefined
  if(n.chase&&now>=n.chase.until){
    n.chase=undefined
    release(p,n)
  }
  if(now<n.rest)return
  if(!p.used&&now>=n.ready){
    if(hunting&&target){
      const isolated=candidates.length===1
      if(isolated||remaining<7000){
        n.chase={...position(target.view),id:target.id,until:now+2100}
        n.goal=undefined
        // Close to a convincing striking distance unless time is running out.
        if(distance(v,target.view)<(remaining<4000?2.65:1.6)){
          v.yaw=face(p,target.view,Math.PI)
          room.act(p,{type:'ability',target:target.id},now)
          if(p.used){
            n.danger=n.chase
            n.chase=undefined
            n.quiet=now+4600
            release(p,n)
            pause(p,n,now,900)
            return
          }
        }
        if(p.nextPlan>now+900)p.nextPlan=0
      }else if(n.chase){
        n.chase=undefined
        release(p,n)
      }
    }else if(p.role==='Hacker'&&elapsed>=8000){
      room.act(p,{type:'ability',target:p.id},now)
    }else if(p.role==='Doctor'||p.role==='Bodyguard'){
      const protect=visible.find(q=>q.id!==p.suspect)
      if(protect)room.act(p,{type:'ability',target:protect.id},now)
      else if(p.role==='Doctor'&&room.config.selfProtect&&remaining<9000)room.act(p,{type:'ability',target:p.id},now)
    }else if(target&&(p.role==='Detective'||p.role==='Journalist')&&distance(v,target.view)<2.9){
      room.act(p,{type:'ability',target:target.id},now)
      if(p.used&&p.role==='Detective'&&p.notes.at(-1)===target.view.name+' is Mafia.')p.suspect=target.id
    }
  }
  const lit=now>=n.quiet&&(!n.chase||distance(v,n.chase)>5)&&p.battery>0
  if(v.flashlight!==lit)room.act(p,{type:'flashlight'},now)
  if(n.goal&&!available(room,p,n.goal))release(p,n)
  const reach=!p.path.length?2.2:n.goal?.kind==='door'?1.15:1.38
  if(n.goal&&distance(v,n.goal)<=reach&&canSee(room.map,v,n.goal,room.openDoors)){
    use(room,p,n,n.goal,now)
    return
  }
  if(p.path.length&&distance(v,n.anchor)>.6){
    n.anchor=position(v)
    n.lastProgress=now
  }
  if(p.path.length&&now-n.lastProgress>1400&&n.goal){
    n.cooldown.set(n.goal.id,now+between(3000,6000))
    release(p,n)
  }
  if(!p.path.length||now>=p.nextPlan||now-n.lastProgress>1400)plan(room,p,n,now,visible)
  const next=p.path[0]
  if(!next)return
  const door=room.map.objects.find(o=>o.kind==='door'&&available(room,p,o)&&distance(v,o)<1.15&&
    canSee(room.map,v,o,room.openDoors)&&!canSee(room.map,v,next,room.openDoors))
  if(door){use(room,p,n,door,now);return}
  if(!n.chase&&!n.danger)listenForSteps(room,p,now)
  if(!n.chase&&visible.length){
    const detour=passingPoint(room,v,next,visible)
    if(detour)p.path.unshift(detour)
  }
}

// Two approaching players each keep right. Check both legs of the short
// detour against the same walls and furniture that constrain actual movement.
export function passingPoint(room:Room,v:Point,next:Point,visible:Member[]){
  const length=distance(v,next)
  if(length<1.6)return
  const x=(next.x-v.x)/length,z=(next.z-v.z)/length
  for(const {view:q} of visible){
    const dx=q.x-v.x,dz=q.z-v.z
    const along=x*dx+z*dz,across=x*dz-z*dx
    if(along<.25||along>2.2||Math.abs(across)>.72)continue
    if((q.vx??0)*x+(q.vz??0)*z>1.2)continue
    const offset=across>.14?-1:1
    const side=offset*(q.moving?.62:.96)
    const forward=Math.min(along,1.15)
    const point={x:v.x+forward*x-side*z,z:v.z+forward*z+side*x}
    if(bodyReach(room.map,v,point,room.openDoors,.49)===1&&
      bodyReach(room.map,point,next,room.openDoors,.49)===1)return point
  }
}

export function playNight(room:Room,p:Member,now:number){
  let n=minds.get(p)
  if(!n||n.started!==room.started||n.round!==room.round)n=begin(room,p,now)
  const v=p.view,dt=Math.min(.1,(now-n.last)/1000)
  n.last=now
  if(v.hidden){
    if(now>=n.hideUntil){
      room.act(p,{type:'hide',id:v.hidden},now)
      pause(p,n,now,1050)
    }
    return
  }
  if(now>=n.scan){
    n.scan=now+between(220,340)
    observe(room,p,n,now)
  }
  if(room.phase!=='night'||now<n.rest)return
  while(p.path.length&&distance(v,p.path[0])<.27)p.path.shift()
  const goal=p.path[0]
  if(!goal){
    p.command=undefined
    if(!n.chase&&!n.danger)v.yaw=glanceYaw(p,now,v.yaw)
    return
  }
  const d=distance(v,goal)
  const sprint=d>(n.chase?2.25:3.2)&&p.stamina>(v.sprint?17:49)&&(!!n.chase||!!n.danger||d>8/n.pace||room.endsAt-now<7000)
  const crouch=!sprint&&d<4&&(n.goal?.kind==='hide'||now<n.quiet)
  const speed=sprint?1:Math.min(.75+.25*n.pace,d*1.8)
  const heading=face(p,goal,dt*5.8)
  const yaw=n.chase||n.danger?heading:glanceYaw(p,now,heading)
  room.act(p,{type:'move',x:(goal.x-v.x)*speed/d,z:(goal.z-v.z)*speed/d,yaw,sprint,crouch},now)
}

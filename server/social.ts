import {randomInt} from 'node:crypto'
import {roomAt} from '../shared/maps'
import type {Player} from '../shared/types'
import type {Room} from './room'
import {choice, evil, type Member} from './rules'

type Sighting={place:string; at:number}
interface Memory {
  round:number
  seen:Map<string,Sighting>
  attack?:{id:string; place:string; round:number}
  accusation?:string
  reply?:string
  checked?:string
  response?:{id:string;text:string;directed:boolean}
  answered?:boolean
}
// A member's stats object is replaced on rematch. Reset last night's
// locations on a new round, but retain direct witnesses until the rematch.
const memories=new WeakMap<Member['stats'],Memory>()
function memory(p:Member,round:number){
  let m=memories.get(p.stats)
  if(!m||m.round!==round){
    m={round,seen:new Map(),attack:m?.attack}
    memories.set(p.stats,m)
  }
  return m
}

// Called only for nearby, visible players by the night perception loop.
export function rememberSighting(room:Room,p:Member,other:Member,now:number){
  if(now<room.endsAt-room.config.night*1000+4000)return // ignore the starting crowd
  memory(p,room.round).seen.set(other.id,{place:roomAt(room.map,other.view),at:now})
}

export function rememberAttack(room:Room,p:Member,attacker:Member,now:number){
  if(evil(p.role)||p===attacker)return
  const place=roomAt(room.map,attacker.view)
  const m=memory(p,room.round)
  m.seen.set(attacker.id,{place,at:now})
  m.attack={id:attacker.id,place,round:room.round}
  p.suspect=attacker.id
}

// Only explicit accusations count. A sighting, an alibi or repeated messages
// from one speaker must not turn into a room-wide consensus.
function pressure(lines:Member['messages'],name:string){
  const voters=new Set<string>()
  const target=name.toLowerCase()
  for(const {text,from} of lines){
    const line=text.toLowerCase().replace(/[.!]+$/,'')
    if(line==='vote '+target||line==='vote for '+target||line==='i suspect '+target||
      line===target+' is mafia'||line===target+' is sus'||line==='i think '+target+' is mafia'||
      line.startsWith('i saw '+target+' attack in ')||line==='i checked '+target+' and got mafia')
      voters.add(from)
  }
  return voters.size
}

// Use only this bot's own observations. Never answer a question about where
// someone is by looking up that player's current (possibly hidden) position.
function answer(room:Room,p:Member,m:Memory){
  for(let i=p.messages.length-1;i>=0;i--){
    const line=p.messages[i]
    if(line.round!==room.round||line.channel!=='meeting')continue
    const author=room.members.get(line.from)
    if(!author||author.view.bot)continue
    const question=line.text.toLowerCase().trim().replace(/[?!.]+$/,'')
    const name=p.view.name.toLowerCase()
    const directed=question.startsWith(name+', ')||question.startsWith(name+' ')
    const body=directed?question.slice(name.length).replace(/^,?\s+/,''):question
    const target=body.match(/^(?:did (?:anyone|you) see|anyone see|who saw|where was) (.+)$/)?.[1]
    const latest=directed&&body==='who did you see'
    if(!target&&!latest)continue
    const seen=[...m.seen].filter(([id])=>latest||room.members.get(id)?.view.name.toLowerCase()===target)
      .sort((a,b)=>b[1].at-a[1].at)[0]
    if(!seen)return
    const person=room.members.get(seen[0])!.view
    const text='I saw '+person.name+' in '+seen[1].place+'.'
    if(!directed&&p.messages.slice(i+1).some(msg=>msg.text.startsWith('I saw '+person.name+' in ')))return
    return {id:line.id,text,directed}
  }
}

function decision(room:Room,p:Member){
  const m=memory(p,room.round)
  const lines=p.messages.filter(line=>line.channel==='meeting'&&line.round===room.round&&line.from!==p.id)
  const allies=new Set(evil(p.role)?room.snapshot(p,room.endsAt).allies:[])
  const candidates=room.living.map(q=>q.view).filter(v=>v.id!==p.id&&!allies.has(v.id))
  const sure=candidates.find(v=>v.id===m.attack?.id)??candidates.find(v=>v.id===p.suspect)
  if(sure){
    const text=sure.id===m.attack?.id?`I saw ${sure.name} attack in ${m.attack.place}${m.attack.round!==room.round?' on night '+m.attack.round:''}.`:
      `I checked ${sure.name} and got Mafia.`
    return {vote:sure.id,text}
  }
  const cleared=(v:Player)=>p.role==='Detective'&&p.notes.includes(v.name+' is not Mafia.')
  const ranked=candidates.filter(v=>!cleared(v)).map(v=>{
    const seen=m.seen.get(v.id)
    const overlap=seen&&room.deaths.find(dead=>{
      const d=m.seen.get(dead.id)
      return d&&d.place===seen.place&&Math.abs(d.at-seen.at)<4500
    })
    const claims=pressure(lines,v.name)
    return {v,seen,overlap,claims,score:claims+(overlap?1:0)+(m.accusation===v.id?1:0)+Math.random()}
  }).sort((a,b)=>b.score-a.score)
  const top=ranked[0]
  const underPressure=pressure(lines,p.view.name)>0
  if(room.phase==='voting'){
    if(!top)return {vote:'skip'}
    // Different risk tolerances. A lone accusation is much less persuasive
    // than two independent reports or one corroborated by a sighting.
    const threshold=1.23+(p.view.avatar%4)*.13
    if(evil(p.role)||top.score>=threshold||underPressure&&top.claims)return {vote:top.v.id}
    return {vote:'skip'}
  }
  const latest=[...m.seen].sort((a,b)=>b[1].at-a[1].at)[0]
  const witness=latest&&room.members.get(latest[0])?.view
  if(underPressure&&witness)return {text:`I was near ${witness.name} in ${latest[1].place}. Who else was there?`}
  const checked=candidates.find(cleared)
  if(checked)return {text:`My check on ${checked.name} came back clear.`}
  if(top&&evil(p.role)){
    m.accusation=top.v.id
    return {text:'I suspect '+top.v.name+'.'}
  }
  if(top?.overlap&&top.seen)return {text:`I saw ${top.v.name} and ${top.overlap.view.name} in ${top.seen.place} a few seconds apart.`}
  if(top?.claims)return {text:`Who else saw ${top.v.name} last night?`}
  const lost=room.deaths.find(dead=>m.seen.has(dead.id))
  if(lost)return {text:`Last time I saw ${lost.view.name} they were in ${m.seen.get(lost.id)!.place}.`}
  if(witness)return {text:choice([
    `I passed ${witness.name} in ${latest[1].place}.`,
    `${witness.name}, did you see anyone after ${latest[1].place}?`,
  ])}
  const clue=choice(p.evidence)
  return {text:clue??choice(['Any camera sightings?', 'Anyone have a solid lead?', 'I need more before I vote.'])}
}

export function socialTurn(room:Room,p:Member,now:number){
  const voting=room.phase==='voting'
  if(!(voting||room.phase==='discussion')||p.vote)return
  const m=memory(p,room.round)
  const last=p.messages.at(-1)?.id
  if(!voting&&!m.answered&&last!==m.checked){
    m.checked=last
    m.response=answer(room,p,m)
  }
  const response=!m.answered&&!p.suspect?m.response:undefined
  if(!voting&&response&&response.id!==m.reply&&(response.directed||p.nextAction!==Infinity)){
    m.reply=response.id
    p.nextAction=now+randomInt(1100,2400)
  }
  if(!p.nextAction){
    const window=voting?room.config.voting:room.config.discussion
    const opener=!voting&&room.living.find(q=>q.view.bot)===p
    const latest=voting?Math.min(9500,window*850):p.suspect?3100:opener?6000:Math.min(24500,window*730)
    p.nextAction=now+randomInt(1200,latest)
  }
  if(now<p.nextAction)return
  if(voting){
    room.act(p,{type:'vote',target:decision(room,p).vote??'skip'},now)
    return
  }
  const others=room.living.filter(q=>q.view.bot&&q!==p)
  if(others.some(q=>now-q.lastChat<1350)){
    p.nextAction=now+randomInt(700,1800)
    return
  }
  p.nextAction=Infinity
  const recent=p.messages.filter(m=>m.channel==='meeting'&&m.round===room.round)
  if(recent.filter(line=>room.members.get(line.from)?.view.bot).length>=5&&!p.suspect)return
  const reply=response&&m.reply===response.id?response:undefined
  const {text}=reply??decision(room,p)
  if(reply)m.answered=true
  if(text&&!recent.some(m=>m.text===text))room.act(p,{type:'chat',channel:'meeting',text},now)
}

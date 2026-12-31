import { randomInt, randomUUID } from 'node:crypto'
import { canSee, canSeePlayer, distance, MapManager, roomAt, type GameMap, type MapObject, type Point } from '../shared/maps'
import { advanceMotion, separatePlayer } from '../shared/movement'
import { characterNames } from '../shared/characters'
import type { Action, ActionCue, Message, Phase, Settings, Snapshot } from '../shared/types'
import { choice, clean, deal, defaults, evil, Member, profile, settings } from './rules'
import { playNight } from './bots'
import { inView } from './hearing'
import { rememberAttack, socialTurn } from './social'

const botNames = ['Elena','Henry','Milo','Isla','Theo','Lena','Ravi','Jude','Eli','Sora','Ivy','Cass']
const colors = ['#be4957','#4cafab','#d5a642','#8c99bd','#ec7e45','#7c9860']
const near = (a: Point, b: Point, range: number) => distance(a, b) <= range

export class Room {
  readonly members = new Map<string, Member>()
  config: Settings = { ...defaults }
  phase: Phase = 'lobby'
  map: GameMap = MapManager.get(defaults.map)!
  round = 0
  started = 0
  finished = 0
  endsAt = 0
  winner?: Snapshot['winner']
  host: string
  openDoors: string[] = []
  completed: string[] = []
  announcements: string[] = []
  deaths: Member[] = []
  records: string[] = []
  nextRecord = 0
  onFinish?: (room: Room) => void

  private cues = new Map<string,{cue:ActionCue, audience:Set<string>}>()

  // Decide visibility at the instant of the interaction. Walking into a room
  // later must not reveal who was there or where someone is hiding.
  private animate(p: Member, cue: Omit<ActionCue,'actor'>, audience = new Set([p.id])) {
    this.cues.set(p.id,{cue:{...cue,actor:p.id},audience})
  }

  private gesture(p: Member, o: MapObject, kind:Exclude<ActionCue['kind'],'kill'|'fall'>, now:number) {
    const dx=o.x-p.view.x, dz=o.z-p.view.z
    const model=this.map.props.find(prop=>prop.object===o.id)?.model
    const reach=Math.hypot(Math.max(0,Math.abs(dx)-(o.bounds?.w??0)/2),
      Math.max(0,Math.abs(dz)-(o.bounds?.d??0)/2))
    const audience=new Set([p.id])
    // Hiding, leaving cover and searching it are private, even for an empty locker.
    if(kind==='door'||kind==='task'||kind==='pickup'||kind==='read'){
      for(const q of this.living)if(near(q.view,p.view,12)&&canSeePlayer(this.map,q.view,p.view,this.openDoors))
        audience.add(q.id)
    }
    this.animate(p,{kind,at:now,yaw:Math.atan2(dx,-dz),distance:reach,
      low:model==='bed'||model==='desk'||model==='station'||model==='counter'||model==='cart',
      fixture:o.id},audience)
  }

  private strike(p: Member, target: Member, victim: Member, now:number) {
    const audience=new Set([p.id,target.id])
    for(const q of this.living){
      if(q===p||q===target||q.view.hidden||!near(q.view,p.view,10))continue
      if(q.view.bot&&(!inView(q.view,p.view)||!inView(q.view,target.view)))continue
      if(!canSeePlayer(this.map,q.view,p.view,this.openDoors)||!canSeePlayer(this.map,q.view,target.view,this.openDoors))continue
      audience.add(q.id)
      if(q.view.bot)rememberAttack(this,q,p,now)
    }
    this.animate(p,{kind:'kill',at:now,yaw:Math.atan2(target.view.x-p.view.x,p.view.z-target.view.z),
      distance:Math.max(0,distance(p.view,target.view)-.2)},audience)
    // A remote bodyguard can intercept without revealing their hiding place.
    this.animate(victim,{kind:'fall',at:now,yaw:victim.view.yaw},victim===target?audience:new Set([victim.id]))
  }

  constructor(readonly code: string, owner: Member) {
    this.host = owner.id
    this.members.set(owner.id, owner)
  }

  get players() { return Array.from(this.members.values()) }
  get living() { return this.players.filter(p => p.view.alive) }

  add(p: Member) {
    if (this.phase !== 'lobby') return 'That match has already started.'
    if (this.members.size >= this.config.maxPlayers) return 'Room is full.'
    if (this.duplicate(p.view.name)) return 'Name already taken in this room.'
    this.members.set(p.id, p)
    this.dressBots()
  }

  // Friends can pick the same survivor. Bots yield their look when someone
  // joins or changes character, including in a full practice room.
  private dressBots() {
    const used = new Set(this.players.filter(m => !m.view.bot).map(m => m.view.avatar))
    const ids = characterNames.map((_,i) => i)
    for(const {view} of this.players) {
      if(!view.bot) continue
      if(used.has(view.avatar)) view.avatar = choice(ids.filter(i => !used.has(i))) ?? view.avatar
      used.add(view.avatar)
    }
  }

  private duplicate(name: string, exclude?: Member) {
    return this.players.some(p => p !== exclude && p.view.name.toLowerCase() === name.toLowerCase())
  }

  private transfer() {
    const current = this.members.get(this.host)
    if (current?.view.online) return
    const next = this.players.find(p => p.view.online && !p.view.bot)
    if (next) this.host = next.id
  }

  disconnect(p: Member, now: number, leave = false) {
    p.view.online = false
    p.disconnected = now
    p.stopMoving()
    if (leave) {
      p.abandoned = true
      if (this.phase === 'lobby') this.members.delete(p.id)
      else if (this.phase !== 'results' && p.view.alive) {
        this.kill(p)
        this.announcements.push(p.view.name + ' left the match.')
        this.checkVictory(now)
      }
    }
    this.transfer()
  }

  reconnect(p: Member) {
    p.view.online = true
    p.disconnected = undefined
    this.transfer()
  }

  // Only produce a recipient-specific projection. Member objects never leave the server.
  snapshot(self: Member, now: number): Snapshot {
    const results = this.phase === 'results'
    const players = this.players.map(p => {
      const visible = { ...p.view }
      const pending = this.phase === 'night' && p !== self && this.deaths.includes(p)
      if (pending) visible.alive = true
      if (p !== self && this.phase === 'night' && (pending || visible.hidden ||
        !visible.alive || !canSeePlayer(this.map, self.view, visible, this.openDoors))) {
        Object.assign(visible, { x:0, z:0, vx:0, vz:0, yaw:0, flashlight:false, hidden:'concealed',
          moving:false, sprint:false, crouch:false })
      }
      if (results || (!visible.alive && this.config.revealRoles)) visible.role = p.role
      return visible
    })
    const cues:ActionCue[]=[]
    if(this.phase==='night'||results)for(const {cue,audience} of this.cues.values()){
      if(now-cue.at>1750||!audience.has(self.id))continue
      if(results&&cue.kind!=='kill'&&cue.kind!=='fall')continue
      // A witness can finish seeing a collapse even though the server has
      // removed the victim. Drop other gestures when the actor leaves sight.
      if(!results&&cue.actor!==self.id&&cue.kind!=='fall'&&players.find(v=>v.id===cue.actor)?.hidden)continue
      cues.push(cue)
    }
    return {
      cues:cues.length?cues:undefined,
      code:this.code, host:this.host, me:self.id, players, settings:this.config,
      phase:this.phase, round:this.round, endsAt:this.endsAt, now, role:self.role, lastMove:self.lastMove,
      allies: evil(self.role) ? this.players.filter(p => p !== self && p.role === 'Mafia').map(p => p.id) : [],
      stamina:Math.round(self.stamina), battery:Math.ceil(self.battery),
      cooldown:self.used ? Math.max(0, Math.ceil((this.endsAt-now)/1000)) : 0,
      keys:[...self.keys], completed:this.completed, openDoors:this.openDoors,
      evidence:self.evidence, notes:self.notes, messages:self.messages,
      announcements:this.announcements.slice(-14), vote:self.vote, winner:this.winner,
      stats:results ? Object.fromEntries(this.players.map(p => [p.id,p.stats])) : undefined,
      duration:this.started ? Math.floor(((this.finished || now)-this.started)/1000) : 0,
    }
  }

  act(p: Member, a: Action, now: number): string | undefined {
    if (!p.view.online || this.members.get(p.id) !== p || !a || typeof a !== 'object') return
    const host = this.host === p.id
    if (this.phase === 'lobby') {
      if (a.type === 'ready' && typeof a.ready === 'boolean') {
        p.view.ready = a.ready
        return
      }
      if (a.type === 'profile') {
        const details = profile(a.profile)
        if (!details || this.duplicate(details.name, p)) return 'Choose a different name.'
        Object.assign(p.view, details)
        this.dressBots()
        return
      }
      if (!host) return 'Only the host can do that.'
      if (a.type === 'settings') {
        const next = settings(this.config, a.settings, this.members.size)
        if (!next) return 'Map or match settings unavailable.'
        this.config = next
        this.map = MapManager.get(next.map)!
      }
      if (a.type === 'bot') {
        const name = botNames.find(n => !this.duplicate(n))!
        return this.add(new Member({ name, color:choice(colors)!, avatar:randomInt(characterNames.length) }))
      }
      if (a.type === 'kick' && a.id !== this.host) this.members.delete(a.id)
      if (a.type === 'start') {
        if (this.players.some(q => q !== p && !q.view.ready)) return 'Wait for everyone to ready up.'
        return this.start(now)
      }
      return
    }
    if (this.phase === 'results') {
      if (!host) return 'Only the host can do that.'
      if (a.type === 'lobby') this.reset()
      if (a.type === 'rematch') return this.start(now)
      return
    }
    if (this.phase === 'night' && a.type === 'move') {
      if (p.view.hidden || !Number.isFinite(a.x) || !Number.isFinite(a.z) || !Number.isFinite(a.yaw)
        || (a.seq !== undefined && (!Number.isSafeInteger(a.seq) || a.seq < 0))
        || Math.abs(a.x) > 1.01 || Math.abs(a.z) > 1.01
        || typeof a.crouch !== 'boolean' || typeof a.sprint !== 'boolean') return
      p.lastInput = now
      p.command = a
      p.view.yaw = a.yaw % (Math.PI*2)
      return
    }
    if (!p.view.alive) return 'Ghosts can only spectate.'
    if (a.type === 'chat') return this.chat(p,a,now)
    if (this.phase === 'voting' && a.type === 'vote') {
      if (p.vote) return 'Your ballot is already sealed.'
      if (a.target !== 'skip' && (a.target === p.id || !this.members.get(a.target)?.view.alive)) {
        return 'Invalid ballot.'
      }
      p.vote = a.target
      p.view.voted = true
      return
    }
    if (this.phase !== 'night') return
    if (a.type === 'hide' && p.view.hidden) {
      const fixture=this.map.objects.find(o=>o.id===p.view.hidden)
      if(fixture)this.gesture(p,fixture,'exit',now)
      p.view.hidden = undefined
      return
    }
    if (p.view.hidden) return 'Leave your hiding place first.'
    if (a.type === 'flashlight') {
      if (p.battery <= 0) return 'Battery depleted.'
      p.view.flashlight = !p.view.flashlight
    }
    if (a.type === 'ability') return this.ability(p,a.target,now)
    if (a.type === 'interact' || a.type === 'inspect' || a.type === 'hide') {
      if (now - p.lastObject < 250) return
      p.lastObject = now
      return this.interact(p,a,now)
    }
  }

  private reset() {
    this.cues.clear()
    for (const p of this.players) {
      if (p.abandoned) this.members.delete(p.id)
      else p.reset()
    }
    this.phase = 'lobby'
    this.started = this.finished = this.endsAt = this.round = 0
    this.winner = undefined
    this.openDoors = []
    this.completed = []
    this.announcements = []
    this.records = []
    this.deaths = []
  }

  private start(now: number) {
    const playing = this.players.filter(p => !p.abandoned)
    if (playing.length < 4) return 'At least four players required. Add bots to fill open seats.'
    if (playing.some(p => !p.view.online)) return 'A player is reconnecting.'
    if (playing.length <= 2*this.config.mafia) return 'Reduce Mafia count or add more players.'
    const map = MapManager.get(this.config.map)
    if (!map?.available || map.spawns.length < playing.length) return 'Map unavailable.'
    this.reset()
    this.map = map
    this.started = now
    this.round = 1
    this.phase = 'reveal'
    this.endsAt = now + 7000
    const roles = deal(playing.length,this.config)
    playing.forEach((p,i) => {
      p.role = roles[i]
      Object.assign(p.view, map.spawns[i], {yaw:0})
    })
  }

  private checkVictory(now: number) {
    const alive = this.living
    if (!alive.some(p => p.role === 'Mafia')) this.winner = 'Survivors'
    else if (2 * alive.filter(p => evil(p.role)).length >= alive.length) this.winner = 'Mafia'
    if (!this.winner) return false
    this.phase = 'results'
    this.endsAt = 0
    this.finished = now
    for (const p of this.players) p.rest()
    this.onFinish?.(this)
    return true
  }

  private kill(p: Member) {
    p.view.alive = false
    p.rest()
    if (this.phase === 'night') this.deaths.push(p)
  }

  private advance(now: number) {
    switch (this.phase) {
      case 'reveal':
      case 'voting': {
        if (this.phase === 'voting') {
          this.tally()
          if (this.checkVictory(now)) return
          this.round++
        }
        this.cues.clear()
        this.phase = 'night'
        this.endsAt = now + this.config.night*1000
        this.nextRecord = now + 3500
        this.deaths = []
        this.players.forEach((p,i) => {
          p.rest()
          p.stamina = 100
          p.battery = 100
          Object.assign(p.view, this.map.spawns[i], {yaw:0, flashlight:p.view.alive})
        })
        break
      }
      case 'night': {
        this.phase = 'morning'
        this.endsAt = now + 6000
        this.announcements.push('Night ' + this.round + ' • ' +
          (this.deaths.map(p => this.obituary(p, 'was found dead')).join(' ') || 'Everyone survived.'))
        for (const p of this.players) {
          p.rest()
          Object.assign(p.view, this.map.meeting)
        }
        break
      }
      case 'morning':
        this.phase = 'discussion'
        this.endsAt = now + this.config.discussion*1000
        break
      case 'discussion':
        for (const p of this.players) p.nextAction = 0
        this.phase = 'voting'
        this.endsAt = now + this.config.voting*1000
        break
    }
  }

  private obituary(p: Member, how: string) {
    return p.view.name + ' ' + how + (this.config.revealRoles ? ' (' + p.role + ')' : '') + '.'
  }

  private tally() {
    const votes = new Map<string, number>()
    for (const p of this.living) {
      if (p.vote && (p.vote === 'skip' || this.members.get(p.vote)?.view.alive)) {
        votes.set(p.vote, (votes.get(p.vote) ?? 0) + 1)
      }
    }
    const sorted = [...votes].sort((a,b) => b[1]-a[1])
    if (!sorted.length || sorted[0][0] === 'skip' || sorted[0][1] === sorted[1]?.[1]) {
      this.announcements.push('No majority on the floor. No one was exiled.')
      return
    }
    const exiled = this.members.get(sorted[0][0])!
    this.kill(exiled)
    this.announcements.push(this.obituary(exiled,'was exiled'))
  }

  private chat(p: Member, a: Extract<Action,{type:'chat'}>, now: number) {
    const text = clean(a.text,180)
    if (!text || now - p.lastChat < 500) return 'Wait a moment before sending again.'
    const meeting = this.phase === 'discussion' || this.phase === 'voting' || this.phase === 'morning'
    if (!(a.channel === 'meeting' && meeting ||
      this.phase === 'night' && (a.channel === 'nearby' || a.channel === 'mafia' && p.role === 'Mafia'))) {
      return 'Channel unavailable.'
    }
    const message: Message = { id:randomUUID(), from:p.id, name:p.view.name, text, channel:a.channel, round:this.round }
    p.lastChat = now
    for (const q of this.living) {
      if (a.channel === 'mafia' && q.role !== 'Mafia') continue
      if (a.channel === 'nearby' && !near(p.view,q.view,8)) continue
      q.messages.push(message)
      if (q.messages.length > 30) q.messages.shift()
    }
  }

  private interact(p: Member, a: Extract<Action,{type:'interact'|'inspect'|'hide'}>, now:number) {
    const v = p.view
    const o = this.map.objects.find(o => o.id === a.id)
    if (!o || !near(v,o,2.2) || !canSee(this.map,v,o,this.openDoors)) return 'Move closer.'
    if (o.kind === 'hide') {
      const occupant = this.living.find(q => q.view.hidden === o.id)
      if (a.type === 'hide') {
        if (occupant) return 'No space here.'
        p.stopMoving()
        this.gesture(p,o,'hide',now)
        Object.assign(v, {hidden:o.id, flashlight:false})
        return
      }
      if (p.role !== 'Mafia') return 'Only Mafia can search hiding places.'
      this.gesture(p,o,'search',now)
      if (!occupant) return 'Empty.'
      this.gesture(occupant,o,'exit',now)
      occupant.view.hidden = undefined
      occupant.note('Your hiding place was searched.')
      return 'Found ' + occupant.view.name + '.'
    }
    if (a.type !== 'interact') return 'Invalid interaction.'
    if (o.requires && !p.keys.has(o.requires) && !this.completed.includes(o.requires)) {
      return 'Requires ' + (this.map.objects.find(t => t.id === o.requires)?.name || 'access') + '.'
    }
    switch (o.kind) {
      case 'door':
        if (this.openDoors.includes(o.id)) return 'Already open.'
        this.gesture(p,o,'door',now)
        this.openDoors.push(o.id)
        return 'Unlocked ' + o.name + '.'
      case 'key':
        if (p.keys.has(o.id)) return 'Already taken.'
        this.gesture(p,o,'pickup',now)
        p.keys.add(o.id)
        return 'Taken • ' + o.name
      case 'clue':
        this.gesture(p,o,'read',now)
        if (!p.evidence.includes(o.description)) p.evidence.push(o.description)
        return o.description
      case 'passage':
        if (o.target) {
          p.stopMoving()
          this.cues.delete(p.id)
          Object.assign(v, o.target)
        }
        return o.description
      case 'task':
        if (this.completed.includes(o.id)) return 'Already completed.'
        this.gesture(p,o,'task',now)
        this.completed.push(o.id)
        p.stats.tasks++
        this.announcements.push(o.name + ' completed.')
        if (this.map.objects.every(t => t.kind !== 'task' || this.completed.includes(t.id))) {
          for (const q of this.living) q.battery = 100
          this.announcements.push('All objectives complete. Flashlights recharged.')
        }
        return o.description
      case 'cctv':
        this.gesture(p,o,'read',now)
        return this.cctv(p)
    }
  }

  private cctv(p: Member) {
    const report = this.records.slice(-3).join(' • ') || 'No recent sightings.'
    p.note('CCTV • ' + report)
    return report
  }

  private ability(p: Member, id: string, now: number) {
    if (p.used) return 'Ability already used tonight.'
    if (p.role === 'Hacker') {
      p.used = true
      return this.cctv(p)
    }
    const t = this.members.get(id)
    if (!t?.view.alive) return 'Choose a living player.'
    if (p === t && (p.role !== 'Doctor' || !this.config.selfProtect)) return 'Choose another player.'
    if (p.role === 'Doctor' || p.role === 'Bodyguard') {
      p.target = id
      p.used = true
      p.note('Protecting ' + t.view.name + ' tonight.')
      return p.notes.at(-1)
    }
    if (!near(t.view,p.view,3) || t.view.hidden || !canSeePlayer(this.map,p.view,t.view,this.openDoors)) {
      return 'Get within three metres of a visible player.'
    }
    if (p.role === 'Mafia') {
      if (t.role === 'Mafia') return 'Cannot attack an ally.'
      p.used = true
      const protectors = this.living.filter(q => q.target === id)
      const doctor = protectors.find(q => q.role === 'Doctor')
      const guard = protectors.find(q => q.role === 'Bodyguard')
      if (doctor) {
        doctor.stats.protections++
        doctor.note('Prevented an attack on ' + t.view.name + '.')
        t.note('A doctor saved you.')
        return 'Attack blocked.'
      }
      if (guard) {
        guard.stats.protections++
        t.note('Your bodyguard intercepted a strike.')
      }
      p.stats.kills++
      this.strike(p,t,guard ?? t,now)
      this.kill(guard ?? t)
      this.checkVictory(now)
      return guard ? 'A bodyguard intercepted your strike.' : 'Target eliminated.'
    }
    if (p.role === 'Detective') {
      p.note(t.view.name + (t.role === 'Mafia' ? ' is Mafia.' : ' is not Mafia.'))
    } else if (p.role === 'Journalist') {
      const fact = t.view.name + ' was seen in ' + roomAt(this.map,t.view) + ' on night ' + this.round + '.'
      this.announcements.push('Verified • ' + fact)
      p.note(fact)
    } else return 'No active ability.'
    p.used = true
    p.stats.investigations++
    return p.notes.at(-1)
  }

  tick(now: number, dt: number) {
    for (const p of this.players) {
      if (!p.abandoned && p.disconnected !== undefined && now - p.disconnected >= 60000) {
        this.disconnect(p,now,true)
      }
    }
    if (this.endsAt && (now >= this.endsAt || (this.phase === 'voting' && this.living.every(p => p.vote)))) {
      this.advance(now)
    }
    if (this.phase === 'night' && now >= this.nextRecord) {
      const person = choice(this.living.filter(p => !p.view.hidden && !p.view.crouch))
      if (person) {
        this.records.push('N' + this.round + ' • ' + person.view.name + ' in ' + roomAt(this.map,person.view))
        if (this.records.length > 8) this.records.shift()
      }
      this.nextRecord = now + 4000
    }
    for (const p of this.players) {
      if (p.view.bot && p.view.alive) this.think(p,now)
      if (this.phase === 'night') this.movePlayer(p, now, Math.min(.1,dt))
    }
  }

  private movePlayer(p: Member, now: number, dt: number) {
    const v = p.view
    if (v.hidden) return
    const input = now - p.lastInput < 400 ? p.command : undefined
    const x = input?.x ?? 0, z = input?.z ?? 0
    const length = Math.hypot(x,z)
    v.crouch = !!input?.crouch
    v.sprint = !!input?.sprint && !v.crouch && !p.exhausted && length > .01
    const motion = advanceMotion(this.map,v,{x:v.vx ?? 0,z:v.vz ?? 0},
      {x,z,sprint:v.sprint,crouch:v.crouch},dt,this.openDoors,!v.alive)
    let next:Point = motion
    if (v.alive && distance(motion,v)>.001) {
      const peers:Point[] = []
      for (const q of this.members.values()) {
        const other=q.view
        if (p!==q && other.alive && !other.hidden && other.online && near(v,other,1.4)
          && canSee(this.map,v,other,this.openDoors)) peers.push(other)
      }
      if (peers.length) next = separatePlayer(this.map,motion,peers,dt,this.openDoors,v)
    }
    v.moving = distance(next,v)>.001
    v.x=next.x
    v.z=next.z
    v.vx=motion.velocity.x
    v.vz=motion.velocity.z
    if (input?.seq !== undefined) p.lastMove=input.seq
    p.stamina = Math.min(100,Math.max(0,p.stamina + (v.sprint && v.moving ? -14 : 9)*dt))
    if (p.stamina === 0) p.exhausted = true
    if (p.stamina > 20) p.exhausted = false
    if (v.flashlight) {
      p.battery = Math.max(0,p.battery - dt * 1.5)
      if (p.battery === 0) v.flashlight = false
    }
  }

  private think(p: Member, now: number) {
    if(this.phase==='night')playNight(this,p,now)
    else if(this.phase==='discussion'||this.phase==='voting')socialTurn(this,p,now)
  }
}


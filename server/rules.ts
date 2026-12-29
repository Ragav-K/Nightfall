import { randomInt, randomUUID } from 'node:crypto'
import { characterNames } from '../shared/characters'
import { MapManager, type Point } from '../shared/maps'
import type { Action, Message, Player, Profile, Role, Settings } from '../shared/types'

export const defaults: Settings = {
  map: 'hospital', maxPlayers: 10, mafia: 1, night: 90, discussion: 45, voting: 25,
  selfProtect: true, revealRoles: true, roles: ['Detective', 'Doctor', 'Bodyguard'],
}

export const clean = (x: unknown, length: number) => typeof x === 'string'
  ? x.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .trim().slice(0, length)
  : ''

export function profile(input: Profile): Profile | undefined {
  const name = clean(input?.name, 18)
  if (!name || typeof input.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(input.color)
      || !Number.isInteger(input.avatar) || input.avatar < 0 || input.avatar >= characterNames.length) return
  return { name, color: input.color, avatar: input.avatar }
}

function integer(n: number, low: number, high: number) {
  return Number.isInteger(n) && n >= low && n <= high
}

const optional: Role[] = ['Detective', 'Doctor', 'Bodyguard', 'Hacker', 'Journalist', 'Traitor']

export function settings(old: Settings, change: Partial<Settings>, count: number): Settings | undefined {
  if (!change || typeof change !== 'object') return
  const { map, maxPlayers, mafia, night, discussion, voting, selfProtect, revealRoles, roles } =
    { ...old, ...change }
  if (typeof map !== 'string' || !MapManager.get(map)
    || !integer(maxPlayers, Math.max(4, count), 12)
    || !integer(mafia, 1, Math.floor((maxPlayers - 1) / 2))
    || !integer(night, 20, 300) || !integer(discussion, 10, 180) || !integer(voting, 10, 90)
    || typeof selfProtect !== 'boolean' || typeof revealRoles !== 'boolean'
    || !Array.isArray(roles) || roles.length > optional.length || new Set(roles).size !== roles.length
    || !roles.every(r => optional.includes(r))) return
  return { map, maxPlayers, mafia, night, discussion, voting, selfProtect, revealRoles, roles }
}

export function choice<T>(items: T[]) {
  return items.length ? items[randomInt(items.length)] : undefined
}

export function deal(count: number, config: Settings) {
  const pack: Role[] = Array(config.mafia).fill('Mafia')
  for (const role of config.roles) {
    if (pack.length === count) break
    if (role !== 'Traitor' || (config.mafia + 1) * 2 < count) pack.push(role)
  }
  while (pack.length < count) pack.push('Civilian')
  for (let i = count - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[pack[i], pack[j]] = [pack[j], pack[i]]
  }
  return pack
}

export const evil = (r?: Role) => r === 'Mafia' || r === 'Traitor'

export function blankStats() {
  return { kills: 0, protections: 0, investigations: 0, tasks: 0 }
}

export class Member {
  readonly view: Player
  readonly messages: Message[] = []
  readonly notes: string[] = []
  readonly evidence: string[] = []
  readonly keys = new Set<string>()
  readonly id = randomUUID()
  role?: Role
  suspect?: string
  target?: string
  vote?: string
  used = false
  stamina = 100
  battery = 100
  exhausted = false
  stats = blankStats()
  disconnected?: number
  abandoned = false
  command?: Extract<Action, {type:'move'}>
  lastMove?: number
  lastInput = 0
  lastChat = 0
  lastObject = 0
  path: Point[] = []
  nextPlan = 0
  nextAction = 0

  constructor(details: Profile, readonly guest?: string) {
    this.view = {
      ...details, id: this.id, ready: !guest, bot: !guest, online: true, alive: true,
      x: 0, z: 0, vx: 0, vz: 0, yaw: 0, moving: false, sprint: false, crouch: false, flashlight: false, voted: false,
    }
  }

  reset() {
    this.notes.length = this.messages.length = this.evidence.length = 0
    this.keys.clear()
    this.stats = blankStats()
    this.suspect = undefined
    this.role = undefined
    this.stamina = this.battery = 100
    this.exhausted = false
    Object.assign(this.view, {alive: true, ready: this.view.bot})
    this.rest()
  }

  rest() {
    this.used = false
    this.vote = this.target = undefined
    this.stopMoving()
    this.nextAction = 0
    Object.assign(this.view, {voted:false, hidden:undefined, flashlight:false})
  }

  stopMoving() {
    this.command = this.lastMove = undefined
    this.lastInput = this.nextPlan = 0
    this.path = []
    Object.assign(this.view, {vx:0, vz:0, moving:false, sprint:false, crouch:false})
  }

  note(text: string) {
    this.notes.push(text)
    if (this.notes.length > 20) this.notes.shift()
  }
}


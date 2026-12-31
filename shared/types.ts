export type Role = 'Civilian'|'Mafia'|'Detective'|'Doctor'|'Bodyguard'|'Hacker'|'Journalist'|'Traitor'
export type Phase = 'lobby'|'reveal'|'night'|'morning'|'discussion'|'voting'|'results'
export type Channel = 'nearby'|'mafia'|'meeting'
export interface Profile {name:string; color:string; avatar:number}
export interface Settings {
  map:string; maxPlayers:number; mafia:number; night:number; discussion:number; voting:number
  selfProtect:boolean; revealRoles:boolean; roles:Role[]
}
export interface Player extends Profile {
  id:string; ready:boolean; online:boolean; bot:boolean; alive:boolean
  x:number; z:number; yaw:number; moving:boolean; sprint:boolean; crouch:boolean; flashlight:boolean
  vx?:number; vz?:number
  hidden?:string; role?:Role; voted:boolean
}
export interface Message {id:string; from:string; name:string; text:string; channel:Channel; round?:number}
// Visual cues describe an accepted action. They never include a player's
// coordinates, a victim ID on the attack, or a hidden player's destination.
export interface ActionCue {
  actor:string
  at:number
  kind:'task'|'door'|'hide'|'exit'|'kill'|'fall'|'search'|'pickup'|'read'
  yaw:number
  distance?:number
  low?:boolean
  fixture?:string
}
export interface Stats {kills:number; investigations:number; protections:number; tasks:number}
export interface Snapshot {
  code:string; host:string; me:string; players:Player[]; settings:Settings
  phase:Phase; round:number; endsAt:number; now:number
  lastMove?:number
  cues?:ActionCue[]
  role?:Role; allies:string[]; stamina:number; battery:number; cooldown:number
  keys:string[]; completed:string[]; openDoors:string[]; evidence:string[]; notes:string[]
  messages:Message[]; announcements:string[]; vote?:string
  winner?:'Mafia'|'Survivors'; stats?:Record<string,Stats>; duration:number
}
export type Action =
 | {type:'create';profile:Profile;practice?:boolean}
 | {type:'join';profile:Profile;code:string}
 | {type:'profile';profile:Profile}
 | {type:'settings';settings:Partial<Settings>}
 | {type:'ready';ready:boolean}
 | {type:'kick';id:string}
 | {type:'bot'|'start'|'leave'|'rematch'|'lobby'|'flashlight'}
 | {type:'move';x:number;z:number;yaw:number;sprint:boolean;crouch:boolean;seq?:number}
 | {type:'interact'|'hide'|'inspect';id:string}
 | {type:'ability'|'vote';target:string}
 | {type:'chat';channel:Channel;text:string}
export type Send = (action:Action)=>void

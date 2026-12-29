import {
  Cross, Eye, Fingerprint, HeartPulse, Axe, MonitorDot, Newspaper, Shield,
  Moon, Sun, MessagesSquare, Vote, X, type LucideIcon,
} from 'lucide-react'
import type { Role, Snapshot } from '../../shared/types'

export const jobs: Record<Role, { Icon: LucideIcon, order: string, action?: string, remote?: boolean }> = {
  Mafia: { Icon: Axe, order: 'Close in on a lone player to strike. Inspect hiding spots and coordinate in private.', action: 'Strike' },
  Civilian: { Icon: HeartPulse, order: 'Gather evidence, finish objectives and vote out the Mafia. Stay close to people you trust.' },
  Detective: { Icon: Fingerprint, order: 'Investigate one nearby player each night. Only you can see the result.', action: 'Investigate' },
  Doctor: { Icon: Cross, order: 'Choose one player to protect against a Mafia attack each night.', action: 'Protect', remote: true },
  Bodyguard: { Icon: Shield, order: 'Guard one other player each night. You take the hit if the Mafia strike them.', action: 'Guard', remote: true },
  Hacker: { Icon: MonitorDot, order: 'Tap into the camera network once each night. Check your notes for sightings.', action: 'Access CCTV', remote: true },
  Journalist: { Icon: Newspaper, order: 'Verify a nearby player and share information with the group.', action: 'Verify' },
  Traitor: { Icon: Eye, order: 'Secretly help the Mafia. Mislead investigators and split the vote.' },
}

export function mafiaSide(role?: Role) {
  return role === 'Mafia' || role === 'Traitor'
}

export function clock(seconds: number) {
  const n = Math.max(0, Math.ceil(seconds))
  return Math.floor(n / 60).toString().padStart(2, '0') + ':' + (n % 60).toString().padStart(2, '0')
}

export function PhaseClock({ state }: {state: Snapshot}) {
  const seconds = (state.endsAt - state.now) / 1000
  const Icon = state.phase === 'voting' ? Vote : state.phase === 'discussion' ? MessagesSquare : state.phase === 'morning' ? Sun : Moon
  const label = state.phase === 'reveal' ? 'Night in' : state.phase === 'night' ? 'Night ' + state.round.toString().padStart(2,'0') : state.phase
  return <div className={'nf-clock' + (seconds <= 10 ? ' urgent' : '')} role="timer">
    <Icon size={16}/><span className="nf-mono">{label}</span>
    <strong>{clock(seconds)}</strong>
  </div>
}

export function Dismiss({close}:{close:()=>void}) {
  return <button type="button" className="nf-icon" onClick={close} title="Close (Esc)" aria-label="Close"><X size={18}/></button>
}

export function Assignment({state}:{state:Snapshot}) {
  const role = state.role!
  const { Icon, order } = jobs[role]
  const allies = state.players.filter(p => p.id !== state.me && state.allies.includes(p.id))
  return <section className={'nf-assign' + (mafiaSide(role) ? ' nf-enemy' : '')}>
    <div className="nf-emblem"><Icon size={65} strokeWidth={1.1}/></div>
    <div className="nf-kicker">Secret assignment</div>
    <h1>{role}</h1>
    <p>{order}</p>
    {allies.length > 0 && <div className="nf-kicker">Allies • {allies.map(a => a.name).join(', ')}</div>}
    <PhaseClock state={state} />
  </section>
}


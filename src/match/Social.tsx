import { useEffect, useRef, useState } from 'react'
import {
  Check, CheckCircle2, ClipboardList, EyeOff, LockKeyhole, LogOut, MessageCircle,
  Radio, RotateCcw, SendHorizontal, Skull, Volume2, VolumeX, Vote,
} from 'lucide-react'
import type { Channel, Player, Send, Snapshot } from '../../shared/types'
import { Avatar } from '../Avatar'
import { clock, Dismiss, jobs, mafiaSide, PhaseClock } from './common'

export interface SocialProps {
  state: Snapshot
  me: Player
  send: Send
  muted: string[]
  mute: (id: string) => void
}

export function Chat({ state, me, send, muted, close }: SocialProps & { close?: () => void }) {
  const [privateChat, setPrivateChat] = useState(false)
  const [draft, setDraft] = useState('')
  const canSwitch = state.phase === 'night' && state.role === 'Mafia'
  const channel: Channel = state.phase !== 'night' ? 'meeting' : canSwitch && privateChat ? 'mafia' : 'nearby'
  const input = useRef<HTMLInputElement>(null)
  const thread = useRef<HTMLDivElement>(null)
  const messages = state.messages.filter(m => !muted.includes(m.from) && m.channel === channel)
  const last = messages.at(-1)?.id
  useEffect(() => {
    const el = thread.current
    if (el) el.scrollTop = el.scrollHeight
  }, [last])
  const publish = (text: string) => {
    if (!me.alive || !text.trim()) return
    send({ type: 'chat', channel, text: text.trim() })
    setDraft('')
    input.current?.focus()
  }
  const quick = channel === 'meeting' ? ['Where were you?', 'I have proof', 'Skip vote'] : ['Follow me', 'Help!', 'Stay together']
  return <section className={'nf-chat' + (close ? ' nf-comms' : '')} aria-label="Chat">
    <header className="nf-line">
      <h3><Radio size={16}/>{channel === 'meeting' ? 'Meeting chat' : channel === 'nearby' ? 'Nearby · 8 m' : 'Mafia'}</h3>
      {canSwitch && <button className="nf-switch" onClick={() => { setPrivateChat(!privateChat); setDraft(''); input.current?.focus() }}>
        {privateChat ? <Radio size={13}/> : <LockKeyhole size={13}/>} {privateChat ? 'Nearby' : 'Mafia'}
      </button>}
      {close && <Dismiss close={close}/>}
    </header>
    <div className="nf-thread nf-scroll" ref={thread} role="log">
      {messages.length === 0 && <div className="nf-empty"><MessageCircle size={18}/> {channel === 'mafia' ? 'Only your Mafia teammates can read this.' : 'No messages yet.'}</div>}
      {messages.map(msg => <div className="nf-msg" key={msg.id}>
        <b style={{ color: state.players.find(p => p.id === msg.from)?.color }}>{msg.name}</b> {msg.text}
      </div>)}
    </div>
    {me.alive ? <>
      <div className="nf-quick">
        {quick.map(text => <button key={text} onClick={() => publish(text)}>{text}</button>)}
      </div>
      <form onSubmit={e => {e.preventDefault(); publish(draft)}}>
        <input ref={input} autoFocus={!!close} autoComplete="off" maxLength={180} aria-label="Chat message"
          placeholder={channel === 'mafia' ? 'Message Mafia privately' : 'Send a message…'}
          value={draft} onChange={e => setDraft(e.target.value)}/>
        <button type="submit" disabled={!draft.trim()} aria-label="Send"><SendHorizontal size={17}/></button>
      </form>
    </> : <p className="nf-sub"><EyeOff size={15}/> Spectators cannot send messages.</p>}
  </section>
}

export function Roster({ state, me, muted, mute, pick, selected, excludeSelf = true }: SocialProps & {
  pick?: (id: string) => void, selected?: string, excludeSelf?: boolean
}) {
  return <div className="nf-roster nf-scroll">
    {[...state.players].sort((a, b) => +b.alive - +a.alive).map(p => {
      const self = p.id === me.id
      const canPick = !!pick && p.alive && (!self || !excludeSelf)
      const silent = muted.includes(p.id)
      const ally = state.allies.includes(p.id)
      const { Icon } = jobs[p.role || 'Civilian']
      return <div key={p.id} className={'nf-row' + (!p.alive ? ' dead' : '') + (selected === p.id ? ' chosen' : '')}>
        <button type="button" className="nf-person" onClick={() => pick?.(p.id)} disabled={!canPick}>
          <Avatar profile={p} size={32}/>
          <span className="nf-tag">
            <b>{p.name}{self && <small> You</small>}</b>
            <small>{!p.alive ? 'Eliminated' : !p.online ? 'Disconnected' : ally ? 'Ally' : p.bot ? 'Bot' : 'Alive'}</small>
          </span>
          {!p.alive ? <Skull size={16}/> : selected === p.id ? <CheckCircle2 size={16}/> : p.voted && state.phase === 'voting' ? <Check size={15}/> : null}
          {p.role && <span className="nf-tiny"><Icon size={13}/>{p.role}</span>}
        </button>
        {!self && !p.bot && <button className="nf-icon" title={(silent ? 'Unmute ' : 'Mute ') + p.name}
          onClick={() => mute(p.id)}>{silent ? <VolumeX size={15}/> : <Volume2 size={15}/>}</button>}
      </div>
    })}
  </div>
}

export function Notes({state, share}: {state: Snapshot, share?: (text: string) => void}) {
  const sections = [
    { title: 'Announcements', entries: state.announcements },
    { title: 'Evidence', entries: state.evidence },
    { title: 'Private notes', entries: state.notes },
  ]
  return <div className="nf-notes nf-scroll">
    {sections.map(({title, entries}, index) => <section key={title}>
      <h4>{title}</h4>
      {!entries.length && <p className="nf-faint">No entries</p>}
      {[...entries].reverse().map((text,i) => <p key={i}>
        {text}
        {!!share && index !== 0 && <button className="nf-share" onClick={() => share(text.slice(0,180))}>Share</button>}
      </p>)}
    </section>)}
  </div>
}

export function Meeting(props: SocialProps & { location: string }) {
  const { state, me, send } = props
  const [target, setTarget] = useState('')
  const voting = state.phase === 'voting'
  const canChoose = me.alive && !state.vote
  const suspect = state.players.find(p => p.id === target && p.alive)
  const share = (text: string) => send({type: 'chat', channel: 'meeting', text})
  return <section className="nf-tableau">
    <div className="nf-session">
      <header className="nf-line">
        <div>
          <div className="nf-kicker">{props.location} · Day {state.round}</div>
          <h2>{voting ? 'Cast your vote' : 'Open discussion'}</h2>
        </div>
        <PhaseClock state={state}/>
      </header>
      <div className="nf-grid">
        <section className="nf-slab nf-players">
          <h3><Vote size={16}/>{state.players.filter(p => p.alive).length} alive</h3>
          <Roster {...props} pick={canChoose ? setTarget : undefined} selected={state.vote || target}/>
          {!me.alive ? <p className="nf-sub">Spectating · You cannot vote</p> : voting ?
            state.vote ? <p className="nf-sub"><LockKeyhole size={15}/>Vote locked · {state.vote === 'skip' ? 'Skip' : state.players.find(p=>p.id===state.vote)?.name}</p> :
              <div className="nf-vote">
                <button className="nf-action" onClick={() => send({type:'vote',target:'skip'})}>Skip</button>
                <button className="nf-action red" disabled={!suspect} onClick={() => send({type:'vote',target})}>
                  {suspect ? 'Vote · ' + suspect.name : 'Choose a player'}
                </button>
              </div> :
            <button className="nf-action" disabled={!suspect} onClick={() => share('I suspect ' + suspect?.name + '. What did you see?')}>
              {suspect ? 'Accuse ' + suspect.name : 'Select a player to accuse'}
            </button>}
        </section>
        <section className="nf-slab nf-record">
          <h3><ClipboardList size={16}/>Case file</h3>
          <Notes state={state} share={me.alive ? share : undefined}/>
        </section>
        <Chat {...props}/>
      </div>
    </div>
  </section>
}

export function Results({state,send,onLeave}: {state: Snapshot, send: Send, onLeave: () => void}) {
  const host = state.me === state.host
  const won = mafiaSide(state.role) === (state.winner === 'Mafia')
  return <section className="nf-tableau">
    <div className="nf-session nf-results">
      <header className="nf-line">
        <div>
          <div className="nf-kicker">{won ? 'Victory' : 'Defeat'} · {clock(state.duration)} · Night {state.round}</div>
          <h2>{state.winner === 'Mafia' ? 'Mafia wins' : 'Survivors win'}</h2>
        </div>
        <span className="nf-mono">Room {state.code}</span>
      </header>
      <div className="nf-scroll">
        <table>
          <thead><tr><th>Player</th><th>Role</th><th>Kills</th><th>Investigations</th><th>Protections</th><th>Tasks</th></tr></thead>
          <tbody>
            {state.players.map(p => {
              const stats = state.stats?.[p.id]
              return <tr key={p.id}>
                <td><div><Avatar profile={p} size={29}/>{p.name}{!p.alive && <Skull size={13}/>}</div></td>
                <td className={mafiaSide(p.role) ? 'nf-red' : ''}>{p.role}</td>
                <td>{stats?.kills ?? 0}</td>
                <td>{stats?.investigations ?? 0}</td>
                <td>{stats?.protections ?? 0}</td>
                <td>{stats?.tasks ?? 0}</td>
              </tr>
            })}
          </tbody>
        </table>
      </div>
      <footer className="nf-line">
        <button className="nf-action" onClick={onLeave}><LogOut size={15}/>Leave</button>
        {host ? <>
          <button className="nf-action" onClick={() => send({type:'lobby'})}>Return to lobby</button>
          <button className="nf-action red" onClick={() => send({type:'rematch'})}><RotateCcw size={15}/>Rematch</button>
        </> : <span className="nf-sub">Waiting for the host…</span>}
      </footer>
    </div>
  </section>
}

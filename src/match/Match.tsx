import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Activity, Check, Diamond, Flashlight, Ghost, KeyRound, MapPin, MessageSquare, Settings, Sun, Users,
} from 'lucide-react'
import { canSee, canSeePlayer, distance, MapManager, roomAt, type GameMap, type Point } from '../../shared/maps'
import type { Send, Snapshot } from '../../shared/types'
import { Assignment, Dismiss, jobs, mafiaSide, PhaseClock } from './common'
import { Chat, Meeting, Notes, Results, Roster, type SocialProps } from './Social'
import { FloorPlan } from './FloorPlan'
import './match.css'

interface MatchProps {
  state: Snapshot
  send: Send
  onSettings: () => void
  onLeave: () => void
  paused: boolean
  onBlocked: (blocked: boolean) => void
}

type Panel = 'map' | 'players' | 'ability' | 'chat'

function FieldGuide({ state, me, map, close }: SocialProps & { map: GameMap, close: () => void }) {
  const role = state.role!
  return <div className="nf-tableau">
    <section className="nf-session">
      <header className="nf-line">
        <div><div className="nf-kicker">Field guide</div><h2>{map.name}</h2></div>
        <PhaseClock state={state}/><Dismiss close={close}/>
      </header>
      <div className="nf-grid nf-guide">
        <div className="nf-slab nf-scroll">
          <h3>{role}</h3>
          <p>{jobs[role].order}</p>
          <h4>Objectives</h4>
          <p>Finish all tasks to recharge everyone's flashlight.</p>
          {map.objects.filter(o=>o.kind==='task').map(o => <p key={o.id} className="nf-quest">
            {state.completed.includes(o.id) ? <Check size={15}/> : <Diamond size={13}/>}
            <span>{o.name}<small>{roomAt(map,o)}</small></span>
          </p>)}
          {state.keys.length>0 && <h4>Inventory</h4>}
          {state.keys.map(id => {
            const key = map.objects.find(o=>o.id===id)
            return <p key={id} className="nf-quest"><KeyRound size={15}/><span>{key?.name}<small>{key?.description}</small></span></p>
          })}
          <h4>Controls</h4>
          <p className="nf-touch-help">Left stick to move, push to the edge to run. Right stick to look. Tap the controls above each stick to crouch or change shoulders.</p>
          <div className="nf-keys">
            {['WASD Move','Shift Sprint','Ctrl Crouch','Z Toggle crouch','V Swap shoulder','E Interact','C Hide','F Flashlight','Q Ability','Enter Chat','Tab Players','Esc Settings'].map(line => {
              const [key,...words] = line.split(' '),label=words.join(' ')
              return <span key={key}><kbd>{key}</kbd> {label}</span>
            })}
          </div>
        </div>
        <div className="nf-blueprint">
          <FloorPlan map={map} player={me} done={state.completed} full/>
          <div className="nf-mono"><MapPin size={14}/>{roomAt(map,me)}</div>
        </div>
        <div className="nf-slab nf-record">
          <h3>Case file</h3>
          <Notes state={state}/>
        </div>
      </div>
    </section>
  </div>
}

function Meter({amount}:{amount:number}) {
  return <div className={'nf-meter' + (amount<20?' low':'')}><i style={{width:amount+'%'}}/></div>
}

function Night(props: SocialProps & Omit<MatchProps,'onLeave'> & { map: GameMap }) {
  const { state, send, me, muted, paused, onSettings, onBlocked, map } = props
  const [panel, setPanel] = useState<Panel|null>(null)
  const close = () => setPanel(null)
  const toggle = (view: Panel) => setPanel(panel === view ? null : view)
  const role = state.role!
  const { Icon, action, remote } = jobs[role]
  const able = me.alive && !me.hidden
  const ready = able && action && state.cooldown<=0
  const tasks = map.objects.filter(o => o.kind==='task')
  const remaining = tasks.filter(o=>!state.completed.includes(o.id))
  const near = <T extends Point,>(items:T[],range:number,visible=canSee) => items
    .filter(p=>distance(p,me)<=range && visible(map,me,p,state.openDoors))
    .sort((a,b)=>distance(a,me)-distance(b,me))
  const nearby = near(map.objects,2.2)
  const hide = nearby.find(o=>o.kind==='hide')
  const object = nearby.find(o=>(o.kind!=='hide' || role==='Mafia') &&
    !state.keys.includes(o.id) && !state.completed.includes(o.id) && !state.openDoors.includes(o.id))
  const inspect = object?.kind==='hide' && object
  const interact = !inspect && object
  const closest = near(state.players.filter(p=>p.id!==me.id && p.alive && !p.hidden && !state.allies.includes(p.id)),3,canSeePlayer)[0]
  const target = ready && !remote && closest
  const choose = (id: string) => {
    send({type:'ability',target:id})
    close()
  }
  const useAbility = () => {
    if (!ready) return
    if (role==='Doctor'||role==='Bodyguard') toggle('ability')
    else if (role==='Hacker') choose(me.id)
    else if (target) choose(target.id)
  }
  const useObject = () => {
    if (!able) return
    if (interact) send({type:'interact',id:interact.id})
    else if (inspect) send({type:'inspect',id:inspect.id})
  }
  const conceal = () => {
    if (me.alive && (me.hidden||hide)) send({type:'hide',id:me.hidden || hide!.id})
  }
  const flashlight = () => { if (able) send({type:'flashlight'}) }
  const firstMessage = useRef(state.messages.at(-1)?.id)
  const lastMessage = state.messages.filter(m=>m.channel!=='meeting' && !muted.includes(m.from) && m.from!==me.id).at(-1)
  const [preview, setPreview] = useState(false)
  useEffect(() => {
    if (!lastMessage || lastMessage.id===firstMessage.current) return
    setPreview(true)
    const timeout = window.setTimeout(()=>setPreview(false), 5500)
    return () => window.clearTimeout(timeout)
  },[lastMessage?.id])
  const [verdict] = useState(()=>state.round>1 ? state.announcements.at(-1) : null)
  const [showIntro, setShowIntro] = useState(true)
  useEffect(() => {
    const timer = window.setTimeout(()=>setShowIntro(false), 6500)
    return () => window.clearTimeout(timer)
  },[])
  useLayoutEffect(()=>{
    if (!panel) return
    onBlocked(true)
    if (document.pointerLockElement) document.exitPointerLock()
    return () => onBlocked(false)
  }, [panel, onBlocked])
  useEffect(()=>{ if (!me.alive) setPanel(null) },[me.alive])
  useEffect(()=>{
    function keydown(e: KeyboardEvent) {
      if (paused || e.repeat || e.altKey || e.metaKey || e.isComposing) return
      if (e.code==='Escape' && panel) { e.preventDefault(); e.stopImmediatePropagation(); close(); return }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.code==='Tab') { e.preventDefault(); toggle('players'); return }
      if (e.code==='KeyM') { toggle('map'); return }
      if (panel) {
        if (panel==='ability' && e.code==='KeyQ') close()
        return
      }
      if (e.code==='Enter' && me.alive) { e.preventDefault(); toggle('chat') }
      if (e.code==='KeyQ') useAbility()
      if (e.code==='KeyF') flashlight()
      if (e.code==='KeyC') conceal()
      if (e.code==='KeyE') useObject()
    }
    window.addEventListener('keydown',keydown,true)
    return () => window.removeEventListener('keydown',keydown,true)
  })
  const selectable = panel==='ability'
  return <>
    <div className="nf-night">
      {showIntro && <div className="nf-intro">
        {verdict || <><kbd>WASD</kbd>Move <kbd>Shift</kbd>Sprint <kbd>Ctrl</kbd>Crouch</>}
      </div>}
      <div className="nf-north">
        <button onClick={()=>toggle('map')} className="nf-location">
          <span className="nf-mono"><MapPin size={13}/>{map.name}</span>
          <strong>{roomAt(map,me)}</strong>
        </button>
        {me.alive && <div className="nf-objectives">
          <span className="nf-mono">Objectives · {tasks.length - remaining.length}/{tasks.length}</span>
          <p><Diamond size={11}/>{remaining.length ? remaining.sort((a,b)=>distance(a,me)-distance(b,me))[0].name : 'All objectives complete'}</p>
        </div>}
      </div>
      <PhaseClock state={state}/>
      <button className="nf-radar" onClick={()=>toggle('map')} title="Open map and notes (M)">
        <FloorPlan map={map} player={me} done={state.completed}/>
        <span className="nf-mono"><kbd>M</kbd> Map &amp; notes</span>
      </button>
      <div className="nf-vitals">
        <h3 className={mafiaSide(role) ? 'nf-red' : ''}>
          {me.alive ? <><Icon size={20}/>{role}</> : <><Ghost size={20}/>Spectating</>}
          <small className="nf-mono">{!me.alive ? 'Eliminated' : me.hidden ? 'Hidden' : me.crouch ? 'Crouched' : 'Alive'}</small>
        </h3>
        {me.alive && <>
          <div className="nf-gauge" title="Stamina"><Activity size={17}/><Meter amount={state.stamina}/><span>{Math.round(state.stamina)}%</span></div>
          <button className={'nf-gauge' + (me.flashlight?' lit':'')} disabled={!able} onClick={flashlight} title="Flashlight (F)">
            <Flashlight size={17}/><Meter amount={state.battery}/><span>{Math.round(state.battery)}%</span><kbd>F</kbd>
          </button>
        </>}
      </div>
      <div className="nf-commands">
        {preview && lastMessage && panel!=='chat' && <button className="nf-preview" onClick={()=>toggle('chat')}>
          {lastMessage.channel==='mafia' && <b>Mafia · </b>}<b>{lastMessage.name}</b> {lastMessage.text}
        </button>}
        {me.alive && action && <button onClick={useAbility} className="nf-job" disabled={!ready || (!remote && !target)}>
          <Icon size={17}/>{action} {state.cooldown>0 ? '· Used' : !remote && !target ? '· 3 m' : ''} <kbd>Q</kbd>
        </button>}
        <div>
          {me.alive && <button aria-label="Chat" onClick={()=>toggle('chat')}><MessageSquare size={16}/><span>Chat</span> <kbd>Enter</kbd></button>}
          <button aria-label="Players" onClick={()=>toggle('players')}><Users size={16}/><span>Players</span> <kbd>Tab</kbd></button>
          <button onClick={onSettings} title="Settings (Esc)" aria-label="Settings"><Settings size={17}/></button>
        </div>
      </div>
      {!panel && <div className="nf-prompts">
        {me.hidden && <button onClick={conceal}><kbd>C</kbd>Leave hiding place</button>}
        {able && interact && <button onClick={useObject}><kbd>E</kbd>{interact.name}</button>}
        {able && !interact && inspect && <button onClick={useObject}><kbd>E</kbd>Inspect {inspect.name}</button>}
        {able && hide && <button onClick={conceal}><kbd>C</kbd>Hide · {hide.name}</button>}
        {target && <button className="nf-aim" onClick={useAbility}><kbd>Q</kbd>{action} · {target.name}</button>}
      </div>}
    </div>
    {panel==='chat' && <Chat {...props} close={close}/>}
    {panel==='map' && <FieldGuide {...props} close={close}/>}
    {(panel==='players'||selectable) && <div className="nf-tableau">
      <section className="nf-list nf-slab">
        <header className="nf-line">
          <h3>{selectable ? action + ' a player' : 'Players · ' + state.players.length}</h3>
          <Dismiss close={close}/>
        </header>
        {selectable && <p className="nf-sub">{jobs[role].order}</p>}
        <Roster {...props} pick={selectable ? choose : undefined} excludeSelf={role!=='Doctor'||!state.settings.selfProtect}/>
      </section>
    </div>}
  </>
}

export function Match({state,send,onLeave,...controls}: MatchProps) {
  const [muted,setMuted] = useState<string[]>([])
  const mute = (id:string) => setMuted(old=>old.includes(id) ? old.filter(s=>s!==id) : [...old,id])
  const me = state.players.find(p=>p.id===state.me)
  const map = MapManager.get(state.settings.map)
  if (!me || !map || !state.role) return null
  const shared = { state, send, me, muted, mute }
  return <div className="nf-match">
    {state.phase==='night' && <Night {...shared} {...controls} map={map}/>}
    {state.phase==='reveal' && <Assignment state={state}/>}
    {state.phase==='morning' && <section className="nf-assign nf-dawn">
      <Sun size={42} strokeWidth={1.4}/>
      <div className="nf-kicker">Morning · Day {state.round}</div>
      <h1>Daybreak</h1>
      <p>{state.announcements.at(-1)}</p>
      <PhaseClock state={state}/>
    </section>}
    {(state.phase==='discussion'||state.phase==='voting') && <Meeting key={state.phase} {...shared} location={roomAt(map,map.meeting)}/>}
    {state.phase==='results' && <Results state={state} send={send} onLeave={onLeave}/>}
  </div>
}

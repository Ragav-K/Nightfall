import {useState} from 'react'
import {Check, ChevronRight, Copy, Crown, Lock, LogOut, MapPin, Minus, Pencil, Play, Plus, Settings, SlidersHorizontal, UserMinus, Users} from 'lucide-react'
import {MapManager} from '../shared/maps'
import type {Role, Settings as GameSettings, Snapshot,Send} from '../shared/types'
import {Avatar} from './Avatar'
import {invitation, type Panel} from './client'
import './lobby.css'

interface RoomProps {state:Snapshot;send:Send}
type Overlay=RoomProps & {dismiss:()=>void}
export function Lobby({state,send,show,leave,tell}:RoomProps&{show:(p:Panel)=>void;leave:()=>void;tell:(s:string)=>void}){
  const {host,me,players,settings,code}=state
  const admin=host===me
  const player=players.find(p=>p.id===me)!
  const map=MapManager.get(settings.map)!
  const waiting=players.some(p=>!p.online||(!p.ready&&p.id!==host))
  const required=Math.max(4,settings.mafia*2+1)
  const reason=players.length<required?'At least '+required+' players required':waiting?'Waiting for players to ready up':''
  const [manual,copyManually]=useState(false)
  async function copy(){
    try{await navigator.clipboard.writeText(invitation(code));tell('Invitation link copied')}
    catch{copyManually(true)}
  }
  const bots=players.filter(p=>p.bot).length
  return <main className="nf-room">
    <div className="nf-lobby">
      <header>
        <div><span className="nf-label">Nightfall &nbsp; / &nbsp; Private room</span><h1>Lobby</h1></div>
        <button className="nf-icon" title="Settings" onClick={()=>show('settings')}><Settings/></button>
        <button className="nf-btn" onClick={leave}><LogOut/> Leave room</button>
      </header>
      <div className="nf-room-cols">
        <section className="nf-lobby-left">
          <div className="nf-invite">
            <div><span className="nf-label">Room code</span><strong data-testid="room-code">{code}</strong></div>
            <button className="nf-btn" onClick={copy}><Copy/> Copy invite</button>
          </div>
          {manual&&<input className="nf-link" aria-label="Invitation link" readOnly autoFocus onFocus={e=>e.target.select()} value={invitation(code)}/>}
          <div className="nf-roster-heading">
            <span className="nf-label">Players &nbsp; {players.length} / {settings.maxPlayers}</span>
            {admin&&<button className="nf-textbtn" disabled={players.length>=settings.maxPlayers} onClick={()=>send({type:'bot'})}><Plus size={15}/>Add bot</button>}
          </div>
          <div className="nf-seats">
            {players.map(p=><div key={p.id} className="nf-seat">
              <Avatar profile={p} size={39}/>
              <div><span>{p.name}</span> {p.bot?<small>Bot</small>:p.id===me?<small>You</small>:null}
              {p.id===me&&<button title="Edit character" className="nf-icon" onClick={()=>show('character')}><Pencil/></button>}</div>
              {!p.online?<small>Offline</small>:p.id===host?<small className="nf-crown"><Crown/> Host</small>:
                p.ready?<small className="nf-ready"><Check/> Ready</small>:<small>Waiting</small>}
              {admin&&p.id!==me&&<button title={'Remove '+p.name} className="nf-icon" onClick={()=>send({type:'kick',id:p.id})}><UserMinus/></button>}
            </div>)}
          </div>
          {players.length===1&&<p className="nf-hint">Share the code with friends or add bots to fill the room.</p>}
          {bots>0&&<p className="nf-hint">Practice with bots. They explore, use abilities and vote.</p>}
        </section>
        <section className="nf-lobby-right">
          <button className="nf-preview" onClick={()=>show('maps')} style={{backgroundImage:'url('+map.thumbnail+')'}}>
            <span className="nf-label"><MapPin/> {admin?'Select location':'View location'} <ChevronRight/></span>
            <strong>{map.name}</strong>
          </button>
          <button className="nf-options" onClick={()=>show('rules')}><SlidersHorizontal/> Match rules <ChevronRight/></button>
          <div className="nf-info"><span>{settings.mafia} Mafia</span> <span>{settings.night}s night</span> <span>{settings.discussion}s discussion</span> <span>{settings.voting}s vote</span></div>
          <p className="nf-hint">{admin?reason||'Everyone is ready.':player.ready?'Waiting for the host to start.':'Ready up to let the host start.'}</p>
          {admin?<button className="nf-btn nf-primary" disabled={!!reason} onClick={()=>send({type:'start'})}><Play fill="currentColor"/>Start match</button>:
            <button className={'nf-btn '+(player.ready?'':'nf-primary')} onClick={()=>send({type:'ready',ready:!player.ready})}><Check/>{player.ready?'Unready':'Ready up'}</button>}
        </section>
      </div>
    </div>
  </main>
}

export function MapSelect({state,send,dismiss}:Overlay){
  const maps=MapManager.list()
  const [id,select]=useState(state.settings.map)
  const current=maps.find(m=>m.id===id)!
  const host=state.me===state.host
  return <div className="nf-maps">
    <div className="nf-map-list">
      {maps.map((m,i)=><button key={m.id} aria-pressed={m.id===id} onClick={()=>select(m.id)}>
        <img src={m.thumbnail} alt=""/><span><small>0{i+1} &nbsp; {m.available?'Available':'Coming soon'}</small>{m.name}</span>
      </button>)}
    </div>
    <div className="nf-map-show" style={{backgroundImage:'url('+current.thumbnail+')'}}>
      <h3>{current.name}</h3>
      <div className="nf-label"><Users size={15}/>{current.recommended} players &nbsp; / &nbsp; {current.difficulty}</div>
      <p>{current.description}</p><small>{current.locations.join('  ·  ')}</small>
      <button className="nf-btn nf-primary" disabled={!current.available||!host}
        onClick={()=>{send({type:'settings',settings:{map:id}});dismiss()}}>
        {!current.available?<><Lock/> Coming soon</>:host?<><Check/> Select map</>:'Host selects map'}
      </button>
    </div>
  </div>
}

function Counter({name,value,min,max,step=1,unit='',onChange}:{
  name:string;value:number;min:number;max:number;step?:number;unit?:string;onChange:(n:number)=>void
}){
  return <div className="nf-counter">{name}
    <button type="button" className="nf-icon" title={'Decrease '+name} onClick={()=>onChange(Math.max(min,value-step))} disabled={value<=min}><Minus/></button>
    <output>{value}{unit}</output>
    <button type="button" className="nf-icon" title={'Increase '+name} onClick={()=>onChange(Math.min(max,value+step))} disabled={value>=max}><Plus/></button>
  </div>
}

const specials:Role[]=['Detective','Doctor','Bodyguard','Hacker','Journalist','Traitor']
export function RoomOptions({state,send,dismiss}:Overlay){
  const host=state.host===state.me
  const [s,set]=useState<GameSettings>(state.settings)
  const change=(patch:Partial<GameSettings>)=>set({...s,...patch})
  const maxMafia=(n:number)=>Math.floor((n-1)/2)
  return <>
    <fieldset className="nf-rules" disabled={!host}>
      <Counter name="Player limit" min={Math.max(4,state.players.length)} max={12} value={s.maxPlayers}
        onChange={maxPlayers=>change({maxPlayers,mafia:Math.min(s.mafia,maxMafia(maxPlayers))})}/>
      <Counter name="Mafia" min={1} max={maxMafia(s.maxPlayers)} value={s.mafia} onChange={mafia=>change({mafia})}/>
      <Counter name="Night" min={20} max={300} step={10} value={s.night} unit="s" onChange={night=>change({night})}/>
      <Counter name="Discussion" min={10} max={180} step={5} value={s.discussion} unit="s" onChange={discussion=>change({discussion})}/>
      <Counter name="Voting" min={10} max={90} step={5} value={s.voting} unit="s" onChange={voting=>change({voting})}/>
      <div className="nf-label">Special roles</div>
      <div className="nf-roles">{specials.map(r=><label className="nf-check" key={r}>
        <input type="checkbox" checked={s.roles.includes(r)} onChange={e=>change({roles:e.target.checked?[...s.roles,r]:s.roles.filter(role=>role!==r)})}/>{r}
      </label>)}</div>
      <p className="nf-hint">Roles are assigned in selection order until seats run out. Remaining players become Civilians. A Traitor joins only if Survivors start with a majority.</p>
      <label className="nf-check"><input type="checkbox" checked={s.revealRoles} onChange={e=>change({revealRoles:e.target.checked})}/>Reveal roles after elimination</label>
      <label className="nf-check"><input type="checkbox" checked={s.selfProtect} onChange={e=>change({selfProtect:e.target.checked})}/>Allow Doctor self-protection</label>
    </fieldset>
    <button className="nf-btn nf-primary" disabled={s.maxPlayers<state.players.length} onClick={()=>{
      if(host)send({type:'settings',settings:s})
      dismiss()
    }}>{host?'Apply rules':'Done'}<Check/></button>
  </>
}


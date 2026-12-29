import {lazy,Suspense,useState,useEffect,useRef, type Dispatch,type SetStateAction} from 'react'
import {motion} from 'framer-motion'
import {
  Play, Users, LogIn, UserRound, BookOpen, Settings, Film, ChevronRight, Pencil, Headphones,
  Volume2, VolumeX, Maximize, Minimize, X, Check, ChevronDown
} from 'lucide-react'
import {Avatar} from './Avatar'
import {characterNames} from '../shared/characters'
import {colors,fullscreen,type Preferences,type RecordStats,type Panel} from './client'
import type {Profile,Send,Snapshot} from '../shared/types'
import {MapSelect,RoomOptions} from './Lobby'

type Open=(panel:Panel)=>void
const Preview=lazy(()=>import('./world/Preview'))

export function Backdrop({reduced}:{reduced:boolean}){
  const dust=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    if(reduced)return
    const canvas=dust.current!
    const context=canvas.getContext('2d')
    if(!context)return
    function resize(){ canvas.width=innerWidth; canvas.height=innerHeight }
    resize()
    const motes=Array.from({length:105},()=>({
      x:Math.random(),y:Math.random(),speed:Math.random()*.00026,r:Math.random()**3*1.9+.35,alpha:Math.random()*.55
    }))
    const id=setInterval(()=>{
      if(document.hidden)return
      context.clearRect(0,0,canvas.width,canvas.height)
      for(const m of motes){
        m.y=(m.y+1-m.speed)%1
        m.x=(m.x+.00006+m.speed*.5)%1
        context.fillStyle=m.x<.49?'#da4931':'#d2dee1'
        context.globalAlpha=m.alpha*(.58+.42*Math.sin(m.y*40))
        context.beginPath()
        context.arc(m.x*canvas.width,m.y*canvas.height,m.r,0,6.29)
        context.fill()
      }
    },40)
    window.addEventListener('resize',resize)
    return ()=>{clearInterval(id);window.removeEventListener('resize',resize)}
  },[reduced])
  return <div className="nf-scene" aria-hidden="true">
    <div className="nf-hall"><div/></div>
    {!reduced&&<canvas ref={dust}/>}
  </div>
}

function Fullscreen(){
  const [full,set]=useState(!!document.fullscreenElement)
  useEffect(()=>{
    const changed=()=>set(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange',changed)
    return ()=>document.removeEventListener('fullscreenchange',changed)
  },[])
  return document.fullscreenEnabled?
    <button className="nf-icon" title={full?'Exit fullscreen':'Enter fullscreen'} onClick={fullscreen}>
      {full?<Minimize/>:<Maximize/>}
    </button>:null
}

interface MenuProps {
  profile:Profile;show:Open;connected:boolean;pending:boolean;silent:boolean;muted:()=>void;create:(practice:boolean)=>void
}
export function Menu({profile,show,connected,pending,silent,muted,create}:MenuProps){
  const options=[
    [Play,'Play',()=>create(true)],
    [Users,'Create Room',()=>create(false)],
    [LogIn,'Join Room',()=>show('join')],
    [UserRound,'Character',()=>show('character')],
    [BookOpen,'How to Play',()=>show('guide')],
    [Settings,'Settings',()=>show('settings')],
    [Film,'Credits',()=>show('credits')]
  ] as const
  return <main className="nf-home">
    <button className="nf-identity" onClick={()=>show('character')} title="Edit character">
      <Avatar profile={profile} size={48}/>
      <span>{profile.name}<small><i className={connected?'nf-online':''}/>{connected?'Online':'Reconnecting'}</small></span>
      <Pencil size={15}/>
    </button>
    <div className="nf-main">
      <header className="nf-brand">
        <h1>Nightfall</h1>
        <p>The Hidden Truth</p>
      </header>
      <nav aria-label="Main menu">
        {options.map(([Icon,label,action],i)=><button key={label}
          disabled={i<3&&pending} title={!i?'Practice with bots':undefined}
          onClick={action}>
          <Icon fill={!i?'currentColor':'none'}/><span>{label}</span>{!i&&<ChevronRight className="nf-next"/>}
        </button>)}
      </nav>
    </div>
    <footer>
      <span><Headphones size={17}/>Headphones recommended</span>
      <div><small>v0.1.0</small><button className="nf-icon" title={silent?'Enable sound':'Mute sound'} onClick={muted}>
        {silent?<VolumeX/>:<Volume2/>}</button><Fullscreen/></div>
    </footer>
  </main>
}

const titles={
  join:'Join room',settings:'Settings',character:'Character',credits:'Credits',guide:'How to play',
  maps:'Select location',rules:'Match rules',leave:'Leave room?'
}
interface PanelProps {
  notice:string
  panel:NonNullable<Panel>;show:Open;state:Snapshot|null;profile:Profile;save:(p:Profile)=>void
  prefs:Preferences;settings:Dispatch<SetStateAction<Preferences>>;roomCode:string;record:RecordStats;pending:boolean;send:Send
}
export function Panels({panel,show,state,profile,save,prefs,settings,roomCode,record,pending,send,notice}:PanelProps){
  const [p,edit]=useState(profile)
  const [code,setCode]=useState(roomCode)
  const dismiss=()=>show(null)
  const change=(fields:Partial<Preferences>)=>settings(old=>({...old,...fields}))
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const d=ref.current!
    d.showModal()
    return ()=>d.close()
  },[])
  return <motion.dialog className={'nf-dialog nf-d-'+panel} ref={ref}
    aria-labelledby="nf-panel-title" onCancel={e=>{e.preventDefault();dismiss()}}
    onClick={e=>{if(e.target===e.currentTarget)dismiss()}}
    initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} exit={{opacity:0,y:6}} transition={{duration:.16}}>
    <div className="nf-sheet">
      <header><h2 id="nf-panel-title">{titles[panel]}</h2>
        <button title="Close" className="nf-icon" onClick={dismiss}><X/></button>
      </header>
      {notice&&<p className="nf-status" role="status">{notice}</p>}
      {panel==='join'&&<form onSubmit={e=>{
        e.preventDefault()
        const player={...p,name:p.name.trim()}
        save(player)
        show('join')
        send({type:'join',code,profile:player})
      }}>
        <label className="nf-field">Room code<input autoFocus placeholder="6 characters" autoComplete="off" className="nf-codeinput" value={code}
          onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6))}/></label>
        <label className="nf-field">Display name<input maxLength={18} value={p.name} onChange={e=>edit({...p,name:e.target.value})}/></label>
        <button className="nf-btn nf-primary" disabled={pending||code.length!==6||!p.name.trim()}>{pending?'Joining…':'Join Room'}<LogIn/></button>
      </form>}
      {panel==='character'&&<div className="nf-customize">
        <Suspense fallback={<div className="nf-tryon"/>}><Preview profile={p} reduced={prefs.reduced}/></Suspense>
        <form onSubmit={e=>{e.preventDefault();save({...p,name:p.name.trim()})}}>
        <div className="nf-portraits">{characterNames.map((title,i)=>
          <button type="button" title={title} aria-pressed={p.avatar===i} key={title} onClick={()=>edit({...p,avatar:i})}>
            <img src={'/cast/'+i+'.webp'} alt={title}/>{p.avatar===i&&<Check size={18}/>}
          </button>)}</div>
        <label className="nf-field">Display name<input maxLength={18} value={p.name} onChange={e=>edit({...p,name:e.target.value})}/></label>
        <div className="nf-field">Jacket color<div className="nf-swatches">{colors.map((color,i)=>
          <button key={color} title={['Crimson','Teal','Ochre','Slate','Rust','Olive','Mauve','Ash'][i]} type="button"
            style={{background:color}} aria-pressed={p.color===color} onClick={()=>edit({...p,color})}>{p.color===color&&<Check/>}</button>)}</div></div>
        <div className="nf-record"><span>{record.games} matches</span><span>{record.wins} wins</span><span>{record.kills} kills</span></div>
        <button className="nf-btn nf-primary" disabled={!p.name.trim()}>Save character<Check/></button>
      </form></div>}
      {panel==='settings'&&<>
        <label className="nf-range">Sound volume <output>{prefs.muted?'Muted':prefs.volume+'%'}</output>
          <input type="range" value={prefs.muted?0:prefs.volume} onChange={e=>change({volume:+e.target.value,muted:false})}/></label>
        <label className="nf-range">Camera sensitivity <output>{prefs.sensitivity.toFixed(2)}</output>
          <input type="range" min=".25" max="2" step=".05" value={prefs.sensitivity}
            onChange={e=>change({sensitivity:+e.target.value})}/></label>
        <div className="nf-field">Graphics quality<div className="nf-segment">{(['low','medium','high'] as const).map(quality=>
          <button key={quality} aria-pressed={prefs.quality===quality} onClick={()=>change({quality})}>{quality}</button>)}</div></div>
        <label className="nf-check"><input type="checkbox" checked={prefs.reduced} onChange={e=>change({reduced:e.target.checked})}/>Reduce menu motion and sprint zoom</label>
        <div className="nf-actions">{state&&<button className="nf-btn" onClick={()=>show('leave')}>Leave room</button>}
          <button className="nf-btn nf-primary" onClick={dismiss}>{state&&state.phase!=='lobby'?'Resume':'Done'}<Check/></button></div>
      </>}
      {panel==='guide'&&<Guide/>}
      {panel==='credits'&&<div className="nf-copy"><h3>Nightfall — The Hidden Truth</h3>
        <p>Version 0.1.0 · Abandoned Hospital</p>
        <p>Design and development with OpenAI Codex. Original environment art and character portraits created with OpenAI image generation.</p>
        <p>Built with Three.js, React, Vite, Express and Socket.IO. Icons by Lucide. Type set in Anton, Barlow Condensed, IBM Plex Mono and Inter.</p>
      </div>}
      {panel==='leave'&&<><p className="nf-note">{state?.phase==='lobby'?'You can rejoin with the room code before the match starts.':'Leaving ends your participation in this match.'}</p>
        <div className="nf-actions"><button className="nf-btn" onClick={dismiss}>Cancel</button>
          <button className="nf-btn nf-primary" onClick={()=>{send({type:'leave'});dismiss()}}>Leave room</button></div></>}
      {panel==='maps'&&state&&<MapSelect {...{state,send,dismiss}}/>}
      {panel==='rules'&&state&&<RoomOptions {...{state,send,dismiss}}/>}
    </div>
  </motion.dialog>
}

function Guide(){
  return <div className="nf-copy">
    <h3>Get inside</h3>
    <p>Choose <b>Play</b> to practice with bots. To play with friends, create a private room and share its code. Start with 4–12 players.</p>
    <h3>Survive the night</h3>
    <p className="nf-touch-help">Drag the left stick to move and push to its edge to sprint. Drag the right stick to look. Tap the prompts to interact, or the location to open your map.</p>
    <p>Keep your role secret. Find records, complete hospital tasks and remember who you see. Lockers offer cover, but Mafia can inspect them. Use your ability once each night.</p>
    <h3>Make your case</h3>
    <p>At dawn, compare sightings and cast a secret ballot. A tie spares everyone. Survivors win by removing all Mafia. Mafia win at equal numbers, counting any living Traitor on their side.</p>
    <details><summary>Role guide <ChevronDown size={16}/></summary>
      <p><b>Mafia</b> can strike a nearby target. The <b>Detective</b> can check someone nearby. A <b>Doctor</b> prevents attacks and a <b>Bodyguard</b> can die in someone’s place.</p>
      <p><b>Civilians</b> gather evidence. A <b>Hacker</b> accesses CCTV remotely, a <b>Journalist</b> verifies a sighting and a <b>Traitor</b> secretly supports the Mafia. Ghosts can only observe.</p>
    </details>
    <div className="nf-keys">{Object.entries({'WASD':'Move',Mouse:'Look / drag',Shift:'Sprint',Ctrl:'Hold crouch',Z:'Toggle crouch',V:'Swap shoulder',E:'Interact',F:'Flashlight',C:'Hide / exit',Q:'Use ability',Tab:'Players',M:'Map & notes',Enter:'Chat',Esc:'Settings'}).map(([key,name])=>
      <span key={key}><kbd>{key}</kbd>{name}</span>)}</div>
  </div>
}


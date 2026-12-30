import { lazy, Suspense, useEffect, useState, useCallback, useRef } from 'react'
import {createRoot} from 'react-dom/client'
import { AnimatePresence, motion } from 'framer-motion'
import {TriangleAlert, WifiOff} from 'lucide-react'
import '@fontsource/anton/latin-400.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import type {Send, Snapshot, Profile} from '../shared/types'
import {socket, initialPreferences,initialProfile,openWorld, type Panel,type RecordStats} from './client'
import {Menu, Backdrop, Panels} from './Menu'
import {Lobby} from './Lobby'
import {useAudio} from './audio'
import './style.css'

const World=lazy(()=>openWorld().then(module=>({default:module.World})))
const Match=lazy(()=>import('./match/Match').then(module=>({default:module.Match})))
const roomCode=new URL(location.href).searchParams.get('room')?.toUpperCase().slice(0,8)??''
const inMatch=(s:Snapshot|null)=>s && s.phase!=='lobby'

function App(){
  const [state,update]=useState<Snapshot|null>(null)
  const [finale,hold]=useState<Snapshot|null>(null)
  const [profile,setProfile]=useState(initialProfile)
  const [record,setRecord]=useState<RecordStats>({games:0,wins:0,kills:0})
  const [prefs,settings]=useState(initialPreferences)
  const [panel,show]=useState<Panel>(roomCode?'join':null)
  const [blocked,block]=useState(false)
  const [connected,online]=useState(socket.connected)
  const [notice,notify]=useState('')
  const [fault,fail]=useState('')
  const [pending,pendingSet]=useState(false)
  const timer=useRef<number>(0)
  const timeout=useRef<number>(0)
  const tell=useCallback((msg:string)=>{
    notify(msg)
    clearTimeout(timer.current)
    timer.current=window.setTimeout(()=>notify(''),3500)
  },[])
  const send=useCallback<Send>(action=>{
    if(!socket.connected){
      if(action.type!=='move')tell('Waiting for the server. Reconnecting…')
      return
    }
    if(action.type==='create'||action.type==='join'){
      pendingSet(true)
      clearTimeout(timeout.current)
      timeout.current=window.setTimeout(()=>pendingSet(false),6000)
    }
    if(action.type==='move')socket.volatile.emit('action',action)
    else socket.emit('action',action)
  },[tell])
  useAudio(state,prefs)
  useEffect(()=>{
    let previous:Snapshot|null=null
    let finishTimer=0
    socket.on('connect',()=>online(true))
    socket.on('disconnect',()=>{online(false);pendingSet(false)})
    socket.on('connect_error',()=>online(false))
    socket.on('notice',(msg:string)=>{pendingSet(false);tell(msg)})
    socket.on('record',setRecord)
    socket.on('state',(s:Snapshot|null)=>{
      if(s?.phase!=='results'){
        if(finishTimer){clearTimeout(finishTimer);finishTimer=0;hold(null)}
      }else if(previous?.phase==='night'&&previous.code===s.code){
        // Leave the last visible night scene in place for the finishing blow.
        // Results contain unredacted roles and positions, so never render them.
        const hit=s.cues?.find(c=>c.kind==='fall'||c.kind==='kill')
        if(hit&&s.now-hit.at<1450){
          hold({...previous,cues:s.cues,now:s.now})
          finishTimer=window.setTimeout(()=>hold(null),1580-(s.now-hit.at))
        }
      }
      if(s?.code!==previous?.code||inMatch(s)!==inMatch(previous)){
        if(s||previous)show(null)
        if(s&&roomCode)history.replaceState({},'',location.pathname)
        block(false);fail('');pendingSet(false)
      }
      if(s?.phase!==previous?.phase && s?.phase!=='night' && document.pointerLockElement)document.exitPointerLock()
      if(s?.phase==='lobby' && previous?.phase!=='lobby')void openWorld().catch(()=>{})
      previous=s
      update(s)
    })
    socket.connect()
    return ()=>{ socket.off();socket.disconnect();clearTimeout(timer.current);clearTimeout(timeout.current);clearTimeout(finishTimer) }
  },[tell])
  useEffect(()=>{
    localStorage.setItem('nightfall.prefs',JSON.stringify(prefs))
    document.documentElement.classList.toggle('nf-reduced',prefs.reduced)
  },[prefs])
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(e.key!=='Escape'||e.repeat||e.defaultPrevented)return
      // Keep the same keypress from triggering the native dialog's cancel event.
      e.preventDefault()
      if(panel)show(null)
      else if(!blocked) show('settings')
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[panel,blocked])
  useEffect(()=>{
    if((panel||blocked)&&document.pointerLockElement)document.exitPointerLock()
  },[panel,blocked])
  const save=(p:Profile)=>{
    localStorage.setItem('nightfall.character',JSON.stringify(p))
    setProfile(p)
    if(state?.phase==='lobby')send({type:'profile',profile:p})
    show(null)
  }
  const paused=!!panel||!connected
  const muted=()=>settings(p=>({...p,muted:!p.muted}))
  const leave=()=>show('leave')
  const active=state && state.phase!=='lobby'
  return <>
    {!active&&<Backdrop reduced={prefs.reduced}/>}
    {!state?<Menu {...{profile,show,connected,pending,muted}} silent={prefs.muted||!prefs.volume}
        create={practice=>send({type:'create',profile,practice})}/>:
      state.phase==='lobby'?<Lobby {...{state,send,show,tell,leave}}/>:
      <Suspense fallback={<div className="nf-loading">Entering the map…</div>}>
        {!fault&&(state.phase!=='results'||finale)&&<World state={finale??state} send={send} paused={paused||blocked||!!finale}
          quality={prefs.quality} reduced={prefs.reduced} sensitivity={prefs.sensitivity} onError={fail}/>}
        {fault&&<div className="nf-loading"><TriangleAlert/>{fault}<button className="nf-btn" onClick={leave}>Leave match</button></div>}
        {!fault&&!finale&&<Match state={state} send={send} paused={paused} onSettings={()=>show('settings')}
          onBlocked={block} onLeave={leave}/>}
      </Suspense>}
    <AnimatePresence mode="wait">
      {panel&&<Panels key={panel} {...{panel,show,state,profile,save,prefs,settings,roomCode,record,pending,send,notice}} />}
    </AnimatePresence>
    {!connected&&state&&<div className="nf-network"><WifiOff size={16}/>Connection lost. Reconnecting…</div>}
    <AnimatePresence>
      {notice&&!panel&&<motion.div key={notice} role="status" className="nf-toast" initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}} exit={{opacity:0}}>{notice}</motion.div>}
    </AnimatePresence>
  </>
}
// A lobby may stay open across deployments. Recover a removed lazy chunk
// once, preserving the tab's session and avoiding a reload loop offline.
window.addEventListener('vite:preloadError',event=>{
  const key='nightfall.lastChunkRetry'
  const now=Date.now()
  if(!navigator.onLine||now-Number(sessionStorage.getItem(key))<60000)return
  event.preventDefault()
  sessionStorage.setItem(key,String(now))
  location.reload()
})
createRoot(document.getElementById('root')!).render(<App/>)


import {useEffect,useRef} from 'react'
import {actionDuration,taskPresses} from './world/actions'
import {MapManager,distance,type Point} from '../shared/maps'
import type {Snapshot,Player} from '../shared/types'
import type {Preferences} from './client'

// The render loop owns stride phase, so the sound is triggered on the
// frame the foot lands, even when network updates arrive unevenly.
let active:Ambience|null=null
export function footfall(p:Player,me:Player){
  if(!active||!me||p.hidden||!p.alive)return
  const d=distance(me,p)
  if(d>10)return
  const side=(p.x-me.x)*Math.cos(me.yaw)+(p.z-me.z)*Math.sin(me.yaw)
  active.step(p,{gain:1/(1+.16*d*d),pan:Math.max(-1,Math.min(1,side/Math.max(1,d)))})
}

// Start only after a gesture. One noise buffer feeds all of the filtered sound effects.
class Ambience {
  context=new AudioContext()
  output=this.context.createGain()
  noise=this.context.createBuffer(1,this.context.sampleRate*3,this.context.sampleRate)
  nextBeat=0
  nextRoom=0
  last:Snapshot|null=null
  constructor(){
    const samples=this.noise.getChannelData(0)
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
    this.output.connect(this.context.destination)
    const hiss=this.context.createBufferSource()
    hiss.buffer=this.noise;hiss.loop=true
    const vent=this.context.createBiquadFilter()
    vent.type='lowpass';vent.frequency.value=185;vent.Q.value=2
    const level=this.context.createGain()
    level.gain.value=.17
    hiss.connect(vent).connect(level).connect(this.output);hiss.start()
  }
  emit(hz:number,length:number,gain:number,pan=0,offset=0,tone=false){
    const c=this.context,start=c.currentTime+offset
    const volume=c.createGain(),space=c.createStereoPanner()
    space.pan.value=pan
    volume.gain.setValueAtTime(.00001,start)
    volume.gain.linearRampToValueAtTime(Math.max(.0001,gain),start+Math.min(.025,length*.15))
    volume.gain.exponentialRampToValueAtTime(.00001,start+length)
    volume.connect(space).connect(this.output)
    if(tone){
      const osc=c.createOscillator()
      osc.frequency.setValueAtTime(hz,start)
      osc.frequency.exponentialRampToValueAtTime(hz*.62,start+length)
      osc.connect(volume);osc.start(start);osc.stop(start+length)
    }else{
      const source=c.createBufferSource(),filter=c.createBiquadFilter()
      source.buffer=this.noise;source.loop=true
      filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=.75
      source.connect(filter).connect(volume);source.start(start,Math.random());source.stop(start+length)
    }
  }
  click(){this.emit(830,.095,.11);this.emit(113,.125,.062,0,0,true)}
  update(state:Snapshot|null,prefs:Preferences){
    const time=this.context.currentTime
    this.output.gain.setTargetAtTime(prefs.muted?0:prefs.volume/100,time,.028)
    const before=this.last
    this.last=state
    if(!state||prefs.muted||!prefs.volume)return
    const me=state.players.find(p=>p.id===state.me)!
    const prior=before?.players.find(p=>p.id===state.me)
    if(state.phase!==before?.phase){
      this.emit(154,1.6,.39)
      if(state.winner){
        const win=(state.role==='Mafia'||state.role==='Traitor')===(state.winner==='Mafia')
        this.emit(win?980:76,2.6,.27,0,.2)
        this.emit(win?2400:128,1.8,.16,0,.43)
      }
    }
    for(const cue of state.cues??[]){
      if(state.now-cue.at>260||before?.cues?.some(c=>c.actor===cue.actor&&c.at===cue.at&&c.kind===cue.kind))continue
      if(cue.kind==='kill'){
        this.emit(920,.19,.14,0,.12)
        this.emit(99,.24,.31,0,.28,true)
      }
      if(cue.actor!==me.id)continue
      if(cue.kind==='task'){
        for(const tap of taskPresses)this.emit(1700,.063,.16,0,tap*actionDuration.task/1000)
        this.emit(740,.17,.085,0,1.12,true)
      }else if(cue.kind==='pickup'){
        this.emit(2900,.12,.12,0,.32)
        this.emit(1550,.09,.07,0,.39)
      }else if(cue.kind==='search'){
        this.emit(540,.36,.24,0,.16)
        this.emit(cue.low?780:140,.21,.16,0,1)
      }else if(cue.kind==='read'){
        this.emit(cue.low?1900:850,cue.low?.32:.1,.096,0,.3)
      }
    }
    if(state.phase!=='night')return
    const map=MapManager.get(state.settings.map)!
    const locate=(source:Point)=>{
      const d=distance(me,source)
      const horizontal=(source.x-me.x)*Math.cos(me.yaw)+(source.z-me.z)*Math.sin(me.yaw)
      return {gain:1/(1+.16*d*d),pan:Math.max(-1,Math.min(1,horizontal/Math.max(d,1)))}
    }
    if(prior?.hidden!==me.hidden){this.emit(480,.46,.45);this.emit(105,.5,.25,0,.13,true)}
    if(prior?.flashlight!==me.flashlight)this.emit(1800,.093,.24)
    for(const door of state.openDoors){
      if(before?.openDoors.includes(door))continue
      const {pan,gain}=locate(map.objects.find(o=>o.id===door)!)
      this.emit(630,.71,.65*gain,pan,.22)
      this.emit(132,.32,.51*gain,pan,.66)
    }
    if(me.alive&&time>this.nextBeat&&(me.hidden||state.stamina<44)){
      this.emit(68,.27,.23,0,0,true)
      this.emit(61,.21,.15,0,.19,true)
      this.nextBeat=time+(me.hidden?.95:.58)
    }
    if(time>=this.nextRoom){
      this.nextRoom=time+4+Math.random()*6
      const side=Math.random()*2-1
      this.emit(170,.86,.11,side)
      this.emit(214,1.1,.071,side,.37)
      for(const src of map.audio.sources){
        const {gain,pan}=locate(src)
        if(src.sound==='drip')this.emit(1130,.49,.24*gain,pan,.8,true)
        if(src.sound==='electrical')for(let j=0;j<4;j++)this.emit(3100,.13,.28*gain,pan,1+j*.11)
        if(src.sound==='ventilator')this.emit(620,2.9,.69*gain,pan,1.6)
      }
    }
  }
  step(p:Player,{gain,pan}:{gain:number;pan:number}){
    const v=(p.crouch?.1:p.sprint?.36:.27)*gain
    this.emit(148+Math.random()*45,.25,v,pan)
    this.emit(980,.23,v*.33,pan,.043)
    this.emit(82,.16,v*.22,pan,0,true)
  }
}

export function useAudio(state:Snapshot|null,prefs:Preferences){
  const engine=useRef<Ambience|null>(null)
  const latest=useRef({state,prefs})
  latest.current={state,prefs}
  useEffect(()=>{
    const start=(event:Event)=>{
      if(!window.AudioContext)return
      if(!engine.current){
        engine.current=new Ambience()
        active=engine.current
        engine.current.update(latest.current.state,latest.current.prefs)
      }
      if(engine.current.context.state==='suspended')void engine.current.context.resume()
      if(event.type==='pointerdown'&&(event.target as HTMLElement)?.closest?.('button'))engine.current.click()
    }
    window.addEventListener('pointerdown',start)
    window.addEventListener('keydown',start)
    return ()=>{
      window.removeEventListener('pointerdown',start)
      window.removeEventListener('keydown',start)
      if(active===engine.current)active=null
      void engine.current?.context.close()
      engine.current=null
    }
  },[])
  useEffect(()=>{engine.current?.update(state,prefs)},[state,prefs])
}


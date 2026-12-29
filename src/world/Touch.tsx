import {useLayoutEffect, type PointerEvent} from 'react'
import {ChevronsUp,ArrowDownFromLine,SwitchCamera} from 'lucide-react'

// Independent captures let one thumb turn while the other keeps walking.
// The render loop samples these axes without a React render per pointer event.
class Stick {
  x=0; y=0; sprint=false
  private grab?:{id:number; el:HTMLDivElement; x:number; y:number; radius:number}
  constructor(private move:boolean){}
  start=(e:PointerEvent<HTMLDivElement>)=>{
    if(this.grab||e.button!==0)return
    const el=e.currentTarget,r=el.getBoundingClientRect()
    el.setPointerCapture(e.pointerId)
    this.grab={id:e.pointerId,el,x:r.x+r.width/2,y:r.y+r.height/2,radius:r.width*.5}
    this.update(e)
  }
  update=(e:PointerEvent<HTMLDivElement>)=>{
    const g=this.grab
    if(!g||g.id!==e.pointerId)return
    const dx=e.clientX-g.x,dy=e.clientY-g.y
    const distance=Math.hypot(dx,dy),reach=distance/g.radius
    const value=Math.max(0,Math.min(1,(reach-.115)/(this.move?.54:.76)))
    const strength=(this.move?value:value*value)/Math.max(distance,1)
    this.x=dx*strength;this.y=dy*strength
    this.sprint=this.move&&reach>(this.sprint?.74:.91)
    g.el.classList.toggle('is-sprinting',this.sprint)
    const travel=Math.min(1,g.radius*.68/Math.max(distance,1))
    g.el.style.setProperty('--thumb',`translate(${dx*travel}px,${dy*travel}px)`)
  }
  end=(e:PointerEvent<HTMLDivElement>)=>{
    if(e.pointerId===this.grab?.id)this.reset()
  }
  reset(){
    if(!this.grab)return
    const {el,id}=this.grab
    this.grab=undefined
    this.x=this.y=0;this.sprint=false
    el.style.removeProperty('--thumb')
    el.classList.remove('is-sprinting')
    if(el.hasPointerCapture(id))el.releasePointerCapture(id)
  }
}

export class TouchInput {
  move=new Stick(true)
  look=new Stick(false)
  crouch?:()=>void
  shoulder?:()=>void
  reset=()=>{this.move.reset();this.look.reset()}
}

export function Touch({input,crouched}:{input:TouchInput;crouched:boolean}){
  useLayoutEffect(()=>{
    const mq=matchMedia('(pointer:coarse), (max-width: 760px)')
    mq.addEventListener('change',input.reset)
    return ()=>{mq.removeEventListener('change',input.reset);input.reset()}
  },[input])
  return <div className="nf-touch">
    {(['move','look'] as const).map(name=>{
      const stick=input[name],move=name==='move'
      return <div key={name} className={'nf-pad nf-pad-'+name}>
        {move?<button type="button" aria-label="Toggle crouch" aria-pressed={crouched}
            onClick={()=>input.crouch?.()}><ArrowDownFromLine size={19}/></button>
          :<button type="button" aria-label="Swap shoulder" onClick={()=>input.shoulder?.()}><SwitchCamera size={19}/></button>}
        <div className={'nf-stick nf-stick-'+name} role="group"
          aria-label={move?'Move. Push to the edge to sprint.':'Look around'}
          onPointerDown={stick.start} onPointerMove={stick.update} onPointerUp={stick.end}
          onLostPointerCapture={stick.end} onPointerCancel={stick.end}>
          {move&&<ChevronsUp size={16}/>}
          <span/>
        </div>
      </div>
    })}
  </div>
}

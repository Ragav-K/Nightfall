import {drawInterior} from './interior'
import {useEffect,useRef} from 'react'
import * as T from 'three'
import {MapManager,canSee,distance,type GameMap} from '../../shared/maps'
import type {Send,Snapshot} from '../../shared/types'
import {makeMaterial,Painter} from './paint'
import {drawHospital,elevation,drawDoor} from './hospital'
import {Playback,actionTransform} from './playback'
import {cabinetFront,taskLights} from './furnish'
import {survivor} from './survivor'
import {InputBuffer,Motion,follow,type Control} from './motion'
import {ChaseCamera} from './camera'
import {footfall} from '../audio'
import {GroundShadows} from './shadows'
import {Touch,TouchInput} from './Touch'
import './world.css'

interface Props {
  state:Snapshot;send:Send;paused:boolean;sensitivity:number
  quality:'low'|'medium'|'high';reduced:boolean;onError:(msg:string)=>void
}
// Environment-specific geometry, terrain and animated fixtures. No room layout lives in the controller.
const environments:Record<string,{draw:typeof drawHospital;floor:typeof elevation;door:typeof drawDoor}>={
  interior:{draw:drawInterior,floor:()=>0,door:(b,o,t)=>drawDoor(b,o,t,0)},
  hospital:{draw:drawHospital,floor:elevation,door:drawDoor}
}

function mount(root:HTMLDivElement,map:GameMap,read:()=>Props,touch:TouchInput){
  const env=environments[map.environment]
  const scene=new T.Scene()
  scene.background=new T.Color(map.lighting.fog)
  const mobile=matchMedia('(pointer: coarse)').matches||navigator.maxTouchPoints>0
  const renderer=new T.WebGLRenderer({antialias:!mobile&&read().quality==='high',powerPreference:'high-performance'})
  const canvas=renderer.domElement
  canvas.setAttribute('aria-label','Third-person view of '+map.name)
  canvas.tabIndex=-1
  root.append(canvas)
  const camera=new T.PerspectiveCamera(64,1,.042,85)
  const material=makeMaterial(map)
  if(mobile)material.defines.MOBILE=1
  const uniforms=material.uniforms
  const frustum=new T.Frustum(),viewMatrix=new T.Matrix4(),bounds=new T.Sphere()
  let scale=1,samples=0,elapsed=0,fastWindows=0
  const effects=env.draw(scene,new Painter(scene,material),map)
  const actors=new Painter(scene,material,true,mobile||read().quality==='low')
  const contact=new GroundShadows(scene)
  const playback=new Playback()
  const fixtures=map.props.flatMap(p=>{
    const kind=map.objects.find(o=>o.id===p.object)?.kind
    if(kind!=='task'&&!(kind==='hide'&&(p.model==='locker'||p.model==='cupboard')))return []
    const sideways=Math.abs(Math.sin(p.yaw))>.5
    return [{p,kind,w:sideways?p.d:p.w,front:(sideways?p.w:p.d)*.5}]
  })
  const motions=new Map<string,Motion>()
  const doors=map.objects.filter(o=>o.kind==='door').map(o=>({o,t:0}))
  const tags=new Map<string,HTMLSpanElement>()
  const point=new T.Vector3()
  let width=0,height=0,portrait=false
  function resize(){
    width=root.clientWidth||1;height=root.clientHeight||1
    if(portrait!==(height>width))touch.reset()
    portrait=height>width
    const limit={low:.66,medium:1,high:1.6}[read().quality]
    const ratio=mobile?Math.min(limit,Math.sqrt(640000/(width*height)))*scale:limit
    renderer.setDrawingBufferSize(width,height,Math.min(devicePixelRatio,ratio))
    canvas.style.width=width+'px'
    canvas.style.height=height+'px'
    effects.res.value=canvas.height
    camera.aspect=width/height
    camera.updateProjectionMatrix()
  }
  resize()
  const observer=new ResizeObserver(resize)
  observer.observe(root)
  let yaw=read().state.players.find(p=>p.id===read().state.me)?.yaw||0
  let pitch=.125,drag=false,travel=0,crouchLock=false
  const chase=new ChaseCamera()
  const history=new InputBuffer()
  let round=0
  const keys=new Set<string>()
  const allowed=new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','ControlLeft','ControlRight','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'])
  function active(){return read().state.phase==='night'&&!read().paused}
  touch.crouch=()=>{if(active()){crouchLock=!crouchLock;input()}}
  touch.shoulder=()=>{if(active())chase.swap()}
  function key(e:KeyboardEvent){
    if(!active()||e.target instanceof HTMLInputElement||e.metaKey||e.altKey)return
    if(e.repeat){if(allowed.has(e.code))e.preventDefault();return}
    if(e.code==='KeyV'){chase.swap();return}
    if(e.code==='KeyZ'){crouchLock=!crouchLock;input();return}
    if(!allowed.has(e.code))return
    e.preventDefault()
    keys.add(e.code);input()
  }
  function up(e:KeyboardEvent){if(keys.delete(e.code))input()}
  function blur(){keys.clear();drag=false;crouchLock=false;touch.reset()}
  function cancelMovement(){blur();input()}
  function down(e:PointerEvent){
    if(e.pointerType!=='mouse'||e.button!==0||!active())return
    canvas.focus({preventScroll:true})
    drag=true;travel=0
  }
  function rotate(e:MouseEvent){
    if(!active()||(!drag&&document.pointerLockElement!==canvas))return
    travel+=Math.abs(e.movementX)+Math.abs(e.movementY)
    const speed=read().sensitivity*.0029
    yaw+=e.movementX*speed
    pitch=T.MathUtils.clamp(pitch+e.movementY*speed,-.45,.78)
  }
  function release(e:PointerEvent){
    if(e.pointerType!=='mouse')return
    if(drag&&travel<4&&active()&&!document.pointerLockElement){
      canvas.requestPointerLock?.()?.catch(()=>{})
    }
    drag=false
  }
  window.addEventListener('keydown',key)
  window.addEventListener('keyup',up)
  window.addEventListener('blur',cancelMovement)
  document.addEventListener('visibilitychange',cancelMovement)
  canvas.addEventListener('pointerdown',down)
  document.addEventListener('pointerup',release)
  document.addEventListener('mousemove',rotate)
  const axis=(pos:string,neg:string)=>Number(keys.has(pos))-Number(keys.has(neg))
  function controls():Control{
    const front=axis('KeyW','KeyS')-touch.move.y,side=axis('KeyD','KeyA')+touch.move.x
    const scale=Math.max(1,Math.hypot(front,side))
    const x=(Math.sin(yaw)*front+Math.cos(yaw)*side)/scale
    const z=(Math.sin(yaw)*side-Math.cos(yaw)*front)/scale
    return {type:'move',x,z,yaw,sprint:touch.move.sprint||keys.has('ShiftLeft')||keys.has('ShiftRight'),
      crouch:crouchLock||keys.has('ControlLeft')||keys.has('ControlRight')}
  }
  let lastInput=0,previous:Control|undefined
  function input(){
    if(!active())blur()
    if(read().state.phase!=='night')return
    const now=performance.now(),c=controls()
    if(previous&&now-lastInput<165&&!c.x&&!c.z&&!previous.x&&!previous.z&&
      previous.yaw===yaw&&previous.crouch===c.crouch)return
    previous=c;lastInput=now
    read().send(history.record(c,now))
  }
  const interval=window.setInterval(input,33)
  // Project simple nameplates and interaction hints only after visibility checks.
  function label(id:string,text:string,x:number,y:number,z:number,kind:string){
    point.set(x,y,z).project(camera)
    if(point.z>=1||point.z<0||Math.abs(point.x)>.95||Math.abs(point.y)>.94)return
    let tag=tags.get(id)
    if(!tag){
      tag=document.createElement('span')
      tag.className='nf-tag '+kind
      root.append(tag);tags.set(id,tag)
    }
    tag.hidden=false
    if(tag.textContent!==text)tag.textContent=text
    tag.style.transform='translate(-50%,-100%) translate('+((point.x+1)*width/2)+'px,'+((1-point.y)*height/2)+'px)'
  }
  let last=performance.now(),frame=0
  function tick(ms:number){
    const props=read(),s=props.state
    const night=s.phase==='night'
    const me=s.players.find(p=>p.id===s.me)!
    const dt=Math.max(0,Math.min(.095,(ms-last)*.001)),time=ms*.001
    if(mobile&&night&&!document.hidden&&ms>last&&ms-last<300){
      elapsed+=ms-last
      samples++
      if(elapsed>=1600){
        const average=elapsed/samples
        fastWindows=average<24?fastWindows+1:0
        const next=average>37?Math.max(.68,scale-.12):fastWindows>=3?Math.min(1,scale+.08):scale
        if(next!==scale){scale=next;fastWindows=0;resize()}
        samples=elapsed=0
      }
    }
    last=ms
    if(night&&round!==s.round){round=s.round;yaw=me.yaw;pitch=.125;motions.clear()}
    if(active()){
      yaw+=(axis('ArrowRight','ArrowLeft')*2+touch.look.x*props.sensitivity*3.1)*dt
      pitch=T.MathUtils.clamp(pitch+(axis('ArrowDown','ArrowUp')+touch.look.y*props.sensitivity*1.55)*dt,-.45,.78)
    }
    if(!active())blur()
    for(const tag of tags.values())tag.hidden=true
    playback.update(s,ms)
    const own=playback.actors.get(me.id)
    root.classList.toggle('nf-hiding',!!me.hidden&&(!own||own.progress>.57))
    const floor=env.floor
    for(const p of s.players){
      const local=p.id===me.id
      // A victim is redacted immediately. Hold only their last visible pose,
      // never an updated ghost position or the concealed (0,0) placeholder.
      if(playback.actors.get(p.id)?.kind==='fall'&&motions.has(p.id))continue
      if(!local&&(p.hidden||!p.alive)){
        // Redacted coordinates are not a waypoint on the way to a hiding spot.
        motions.delete(p.id)
        continue
      }
      let m=motions.get(p.id)
      if(!m){m=new Motion(p);motions.set(p.id,m)}
      m.update(map,s,p,ms,dt,local?{input:controls(),history,pitch}:undefined)
      if(night&&m.footfall)footfall(p,me)
    }
    const m=motions.get(me.id)!
    const dx=Math.sin(yaw),dz=-Math.cos(yaw)
    const view=chase.place(map,s.openDoors,floor,m,m.duck,yaw,pitch,props.reduced?0:m.pose.run*m.effort,dt)
    const {x:cx,y:cy,z:cz,eye:focus}=view
    camera.position.set(cx,cy,cz)
    // Widen the vertical field in portrait so the player and the route ahead fit.
    const fov=view.fov+T.MathUtils.clamp(1-camera.aspect,0,.55)*43
    if(Math.abs(camera.fov-fov)>.01){camera.fov=fov;camera.updateProjectionMatrix()}
    camera.rotation.set(-pitch-.058,-yaw,0,'YXZ')
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(viewMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    uniforms.source.value.set(m.x,focus-.25,m.z)
    if(me.flashlight&&me.alive&&!me.hidden)uniforms.beam.value.set(dx*Math.cos(pitch),-Math.sin(pitch),dz*Math.cos(pitch))
    else uniforms.beam.value.set(0,0,0)
    uniforms.clock.value=effects.time.value=time
    uniforms.day.value=night?0:1
    uniforms.power.value=Number(s.completed.includes('breaker'))
    actors.reset()
    contact.reset()
    for(const {p,kind,w,front} of fixtures){
      if(Math.abs(p.x-cx)>32||Math.abs(p.z-cz)>32)continue
      const clip=playback.fixtures.get(p.object!)
      actors.at(p.x,floor(p.x,p.z),p.z,p.yaw,()=>{
        if(kind==='task'){
          taskLights(actors,p.model,front,clip?.progress??Number(s.completed.includes(p.object!)))
        }else{
          const t=clip?.progress??0
          const open=T.MathUtils.smoothstep(t,.06,.34)*(1-T.MathUtils.smoothstep(t,.7,1))
          cabinetFront(actors,w,front,p.model==='locker',open)
        }
      })
    }
    for(const door of doors){
      const open=s.openDoors.includes(door.o.id)
      const clip=playback.fixtures.get(door.o.id)
      door.t=!open?0:clip?Math.max(door.t,T.MathUtils.smoothstep(clip.progress,.31,.87)):follow(door.t,1,11,dt)
      if(open&&door.t<.999){
        // A player can enter as soon as the door opens on the server.
        // Move both panels out of the way before the avatar crosses them.
        for(const a of motions.values()){
          const x=Math.abs(a.x-door.o.x),z=Math.abs(a.z-door.o.z)
          const vertical=door.o.bounds!.w<1
          if((vertical?x:z)<.59)door.t=Math.max(door.t,Math.min(1,((vertical?z:x)+.47)/1.33))
        }
      }
      env.door(actors,door.o,door.t)
    }
    for(const p of s.players){
      const local=p.id===me.id
      const clip=playback.actors.get(p.id)
      const falling=clip?.kind==='fall'
      const a=motions.get(p.id)
      if(!a||(!falling&&(!p.alive||(!local&&p.hidden))))continue
      if(local&&(view.firstPerson||(!clip&&a.hide>.91)))continue
      const place=clip?actionTransform(clip,a,map,s.openDoors):undefined
      const {x,z,yaw:facing}=place??a
      const base=floor(x,z)
      bounds.center.set(x,base+1,z)
      bounds.radius=1.75
      if(!local&&!frustum.intersectsSphere(bounds))continue
      // Fade people between the camera and the local avatar in a crowded
      // corridor. The projected segment ends at the avatar, never beyond it.
      const ax=x-cx,az=z-cz
      const bx=m.x-cx,bz=m.z-cz
      const fraction=(ax*bx+az*bz)/Math.max(.001,bx*bx+bz*bz)
      const offset=Math.hypot(ax-fraction*bx,az-fraction*bz)
      const opacity=(clip?.alpha??1)*(local
        ?T.MathUtils.smoothstep(chase.boom,.26,.50)*(clip?1:1-a.hide)
        :fraction<.97&&fraction>0
          ?T.MathUtils.smoothstep(offset,.27,.68)*T.MathUtils.smoothstep(Math.hypot(ax,az),.45,.86)
          :T.MathUtils.smoothstep(Math.hypot(ax,az),.45,.86))
      if(opacity<.03)continue
      actors.distant=ax*ax+az*az>(actors.compact?25:81)
      actors.coverage=opacity
      contact.body(x,base,z,opacity)
      const sn=Math.sin(facing),cs=Math.cos(facing)
      const pose=place?{...a.pose,clearance:place.clearance}:a.pose
      pose.footHeight=(u,v)=>floor(x+u*cs-v*sn,z+u*sn+v*cs)-base
      pose.footprint=(u,v,lift,theta)=>{
        const wx=x+u*cs-v*sn,wz=z+u*sn+v*cs
        contact.boot(wx,floor(wx,wz),wz,theta-facing,lift,opacity)
      }
      actors.at(x,base,z,-facing,()=>{
        const step=place?Math.sin(Math.PI*clip!.travel)*Math.min(1,place.advance*2):0
        const duck=clip?.kind==='hide'||clip?.kind==='exit'?0:a.duck
        survivor(actors,p,a.stride+(place?.advance??0)*3.7,Math.max(a.effort,step),duck,time,pose,clip)
      })
      if(!local&&!falling&&night&&opacity>.67&&distance(a,m)<10)label(p.id,p.name,x,base+1.96-a.duck*.33,z,'nf-nameplate')
    }
    actors.coverage=1
    if(night&&me.alive&&!me.hidden)for(const o of map.objects){
      if(s.completed.includes(o.id)||s.openDoors.includes(o.id)||s.keys.includes(o.id))continue
      const d=distance(m,o)
      if(d>7||d<=2.2||!canSee(map,m,o,s.openDoors))continue
      const task=o.kind==='task'||o.kind==='key'
      const y=floor(o.x,o.z)+(o.kind==='door'?1.86:o.kind==='hide'&&o.name==='Locker'?2.19:1.42)
      label(o.id,d<=3.25?o.name:task?'◆':'◇',o.x,y,o.z,task?'nf-essential':'nf-object')
    }
    contact.upload()
    actors.upload()
    renderer.render(scene,camera)
  }
  function render(ms:number){
    try {
      if(!document.hidden)tick(ms)
      frame=requestAnimationFrame(render)
    } catch(error){
      console.error(error)
      read().onError('The 3D scene could not be drawn. Try a lower graphics setting.')
    }
  }
  frame=requestAnimationFrame(render)
  return ()=>{
    clearInterval(interval);cancelAnimationFrame(frame)
    observer.disconnect()
    touch.reset()
    touch.crouch=touch.shoulder=undefined
    window.removeEventListener('keydown',key)
    window.removeEventListener('keyup',up)
    window.removeEventListener('blur',cancelMovement)
    document.removeEventListener('visibilitychange',cancelMovement)
    canvas.removeEventListener('pointerdown',down)
    document.removeEventListener('pointerup',release)
    document.removeEventListener('mousemove',rotate)
    if(document.pointerLockElement===canvas)document.exitPointerLock()
    scene.traverse(item=>{
      if(item instanceof T.Mesh||item instanceof T.Points){
        item.geometry.dispose()
        if(item.material.map)item.material.map.dispose()
        item.material.dispose()
        if(item instanceof T.InstancedMesh)item.dispose()
      }
    })
    uniforms.weather.value.dispose();uniforms.bake.value.dispose()
    renderer.dispose()
    root.replaceChildren()
  }
}

export function World(props:Props){
  const latest=useRef(props)
  latest.current=props
  const root=useRef<HTMLDivElement>(null)
  const controller=useRef<TouchInput|null>(null)
  const touch=controller.current??(controller.current=new TouchInput())
  const id=props.state.settings.map
  useEffect(()=>{
    try{return mount(root.current!,MapManager.get(id)!,()=>latest.current,touch)}
    catch(error){
      console.error(error)
      latest.current.onError('Unable to load this location. Enable WebGL 2 and hardware acceleration, then reload.')
    }
  },[id,props.quality])
  const me=props.state.players.find(p=>p.id===props.state.me)
  return <>
    <div className="nf-world" ref={root}/>
    {props.state.phase==='night'&&!props.paused&&me&&!me.hidden&&<Touch input={touch} crouched={me.crouch}/>}
  </>
}


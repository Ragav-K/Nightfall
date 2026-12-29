import {useEffect,useRef,useState} from 'react'
import {Flashlight,RotateCcw,Footprints,ZoomIn,ZoomOut} from 'lucide-react'
import * as T from 'three'
import {MapManager} from '../../shared/maps'
import type {Player,Profile} from '../../shared/types'
import {Painter,makeMaterial} from './paint'
import {survivor} from './survivor'
import {follow,idlePose} from './motion'
import {pace,strideLength,tau} from './gait'
import {GroundShadows} from './shadows'

const modes=['Idle','Walk','Run','Crouch']
const front=Math.PI+.43

/** Preview the exact outfit, light and rig used during a match. */
export default function Preview({profile,reduced}:{profile:Profile;reduced:boolean}){
  const canvas=useRef<HTMLCanvasElement>(null)
  const [mode,show]=useState(0)
  const [lit,light]=useState(false)
  const [close,zoom]=useState(false)
  const [failure,fail]=useState(false)
  const current=useRef({profile,mode,lit,reduced,close})
  current.current={profile,mode,lit,reduced,close}
  const angle=useRef(front)
  const drag=useRef<number|null>(null)
  useEffect(()=>{
    const el=canvas.current!
    let renderer:T.WebGLRenderer
    try{renderer=new T.WebGLRenderer({canvas:el,antialias:true,alpha:true})}
    catch{fail(true);return}
    const scene=new T.Scene()
    const camera=new T.PerspectiveCamera(29,1,.1,20)
    camera.position.set(0,1.03,4.82)
    camera.lookAt(0,.91,0)
    const mat=makeMaterial(MapManager.get('hospital')!,true)
    const brush=new Painter(scene,mat,true)
    const shadows=new GroundShadows(scene)
    const pose=idlePose()
    const resize=new ResizeObserver(()=>{
      renderer.setPixelRatio(Math.min(devicePixelRatio,1.8))
      renderer.setSize(el.clientWidth,el.clientHeight,false)
      camera.aspect=el.clientWidth/Math.max(1,el.clientHeight)
      camera.updateProjectionMatrix()
    })
    resize.observe(el)
    let frame=0,last=performance.now(),stride=0,duck=0,effort=0,rotation=front,detail=0
    function draw(ms:number){
      const {profile,mode,lit,reduced,close}=current.current
      const p:Player={...profile,id:'preview',alive:true,online:true,bot:false,voted:false,ready:false,
        flashlight:lit,crouch:mode===3,moving:mode!==0,sprint:mode===2,x:0,z:0,yaw:0}
      const dt=Math.min(.08,(ms-last)*.001)
      last=ms
      rotation=follow(rotation,angle.current,22,dt)
      pose.torch=follow(pose.torch,+lit,12,dt)
      pose.run=follow(pose.run,+p.sprint,9,dt)
      duck=follow(duck,+p.crouch,12,dt)
      effort=follow(effort,+p.moving,11,dt)
      detail=reduced?+close:follow(detail,+close,12,dt)
      const focus=.909+detail*(.655-.235*duck-.116*pose.run)
      camera.position.set(0,focus+.066,4.82-3.52*detail)
      camera.lookAt(0,focus,0)
      stride=(stride+dt*effort*tau*pace(pose.run,duck)/strideLength(pose.run,duck))%tau
      brush.reset()
      shadows.reset()
      shadows.body(0,0,0)
      const sn=Math.sin(rotation),cs=Math.cos(rotation)
      pose.footprint=(x,z,lift,yaw)=>shadows.boot(x*cs+z*sn,0,z*cs-x*sn,yaw+rotation,lift)
      brush.at(0,0,0,rotation,()=>survivor(brush,p,stride,effort,duck,reduced?0:ms*.001,pose))
      shadows.upload()
      brush.upload()
      renderer.render(scene,camera)
      frame=requestAnimationFrame(draw)
    }
    frame=requestAnimationFrame(draw)
    return ()=>{
      resize.disconnect()
      cancelAnimationFrame(frame)
      shadows.dispose()
      scene.traverse(o=>{
        if(o instanceof T.InstancedMesh){o.geometry.dispose();o.dispose()}
      })
      mat.uniforms.weather.value.dispose()
      mat.dispose()
      renderer.dispose()
    }
  },[])
  return <div className="nf-tryon">
    {failure?<img src={'/cast/'+profile.avatar+'.webp'} alt="Character portrait"/>:<>
      <canvas ref={canvas} aria-label="Character preview. Drag or press arrow keys to rotate." tabIndex={0}
        onPointerDown={e=>{drag.current=e.clientX;e.currentTarget.setPointerCapture(e.pointerId)}}
        onPointerMove={e=>{
          if(drag.current==null)return
          angle.current+=(e.clientX-drag.current)*.015
          drag.current=e.clientX
        }}
        onLostPointerCapture={()=>{drag.current=null}}
        onKeyDown={e=>{
          if(e.key==='ArrowRight')angle.current+=.2
          if(e.key==='ArrowLeft')angle.current-=.2
        }}/>
      <span className="nf-spin-label">Drag to rotate</span>
      <div className="nf-outfit-controls">
        <button type="button" onClick={()=>{angle.current=front;zoom(false)}} title="Reset view"><RotateCcw/></button>
        <button type="button" onClick={()=>show((mode+1)%4)} title="Cycle movement"><Footprints/>{modes[mode]}</button>
        <button type="button" aria-pressed={lit} title="Toggle flashlight" onClick={()=>light(!lit)}><Flashlight/></button>
        <button type="button" aria-pressed={close} title={close?'Full body':'Close-up'} onClick={()=>zoom(!close)}>{close?<ZoomOut/>:<ZoomIn/>}</button>
      </div>
    </>}
  </div>
}


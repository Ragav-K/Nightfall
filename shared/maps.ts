import {buildLocation} from './locations'
import { hospital } from './hospital'

/** World units are metres. Rectangles use centre coordinates, with north at -Z. */
export interface Point { x:number; z:number }
export interface Rect extends Point { w:number; d:number }
/** Absolute top elevation for camera obstruction and player sight lines. */
export interface Solid extends Rect { top?:number }
export interface MapObject extends Point {
  id:string
  kind:'hide'|'door'|'clue'|'key'|'task'|'cctv'|'passage'
  name:string
  description:string
  requires?:string
  target?:Point
  bounds?:Rect
}
export type Model = 'locker'|'bed'|'desk'|'cupboard'|'bench'|'shelf'|'monitor'|'counter'|
  'gurney'|'crate'|'station'|'archive'|'sink'|'generator'|'slab'|'vent'|'stretcher'|'chair'|
  'screen'|'medicine'|'surgery'|'radiator'|'cart'|'panel'|'plant'
export interface Prop extends Rect { model:Model; yaw:number; object?:string }
export interface Lamp extends Point { red?:boolean; flicker?:boolean; yaw?:number; off?:boolean }
export interface Sign extends Point { heading:string; sub?:string; yaw:number; y:number; red?:boolean }
export interface MapInfo {
  id:string; name:string; description:string; thumbnail:string
  difficulty:string; recommended:string; locations:string[]; available:boolean
}
export interface GameMap extends MapInfo {
  width:number; depth:number
  spawns:Point[]; meeting:Point
  rooms:(Rect & {name:string})[]
  objects:MapObject[]
  walls:Rect[]; obstacles:Solid[]
  wallTrim?:number
  props:Prop[]; signs:Sign[]
  lighting:{ lamps:Lamp[]; fog:string; ambient:string }
  audio:{ ambience:string; sources:(Point & {sound:string})[] }
  restricted:string[]
  environment:string
}

const expansions:MapInfo[] = [
  {id:'school', name:'Demolished School', description:'A fractured campus. Follow vanished students through collapsed classrooms and forgotten service corridors.',
    difficulty:'Moderate',recommended:'6–10',locations:['Auditorium','Library','Science lab']},
  {id:'mansion', name:'Haunted Mansion', description:'The house keeps its own records. Search the estate for hidden passages and locked family archives.',
    difficulty:'Hard',recommended:'4–8',locations:['Grand entrance','Attic','Tunnels']},
  {id:'facility', name:'Underground Research Facility', description:'Follow the trail of a failed experiment beneath a sealed complex, where a stolen badge can open containment.',
    difficulty:'Expert',recommended:'8–12',locations:['Control room','Testing chambers','Server room']},
  {id:'prison', name:'Abandoned Prison', description:'Search the cell blocks and exercise yard for guard keys and a way into the old escape tunnels.',
    difficulty:'Hard',recommended:'6–12',locations:['Cell blocks','Yard','Guard room']},
].map(info=>({...info,available:true,thumbnail:'/'+info.id+'.webp'}))

/** Only registered playable definitions are loadable by the server. */
export class MapManager {
  private static readonly maps=new Map<string,GameMap>([hospital,...expansions.map(buildLocation)].map(m=>[m.id,m]))
  static get(id:string):GameMap|undefined { return this.maps.get(id) }
  static list():MapInfo[] {
    return [...this.maps.values()].map(({id,name,description,thumbnail,difficulty,recommended,locations,available})=>
      ({id,name,description,thumbnail,difficulty,recommended,locations,available}))
  }
}
export function distance(a:Point,b:Point){ return Math.hypot(b.x-a.x,b.z-a.z) }
export function hospitalElevation(x:number,z:number){
  return Math.abs(x)<3?Math.min(0,Math.max(-2.4,(z+15)*.48)):z<-15?-2.4:0
}
function inside(p:Point,r:Rect,pad=0){
  return Math.abs(p.x-r.x)<=r.w*.5+pad && Math.abs(p.z-r.z)<=r.d*.5+pad
}
export function roomAt(map:GameMap,p:Point){
  return map.rooms.find(room=>inside(p,room))?.name ?? 'Main corridor'
}

export const PLAYER_RADIUS=.45
const EPS=1e-6

function distanceSquared(p:Point,r:Rect,trim=0){
  const x=Math.max(0,Math.abs(p.x-r.x)-r.w/2-trim)
  const z=Math.max(0,Math.abs(p.z-r.z)-r.d/2-trim)
  return x*x+z*z
}

/** Free space around the player's centre, including the trim on each wall. */
export function clearance(map:GameMap,p:Point,openDoors:string[]){
  const edge=Math.min(map.width/2-Math.abs(p.x),map.depth/2-Math.abs(p.z))
  if(!Number.isFinite(edge)||edge<=0)return 0
  let nearest=edge*edge
  for(const r of map.walls)nearest=Math.min(nearest,distanceSquared(p,r,map.wallTrim))
  for(const r of map.obstacles)nearest=Math.min(nearest,distanceSquared(p,r))
  for(const o of map.objects)if(o.kind==='door'&&o.bounds&&!openDoors.includes(o.id))
    nearest=Math.min(nearest,distanceSquared(p,o.bounds))
  return Math.sqrt(nearest)
}

export function walkable(map:GameMap,p:Point,openDoors:string[]){
  return clearance(map,p,openDoors)>=PLAYER_RADIUS-1e-9
}

interface Contact { t:number; nx:number; nz:number }

/** Sweep a disc against the four faces and rounded corners of each box.
 * The earliest contact is independent of tick duration or axis order. */
function sweep(map:GameMap,p:Point,dx:number,dz:number,openDoors:string[],radius:number){
  const hit:Contact={t:1,nx:0,nz:0}
  const length2=dx*dx+dz*dz
  if(length2<EPS*EPS)return hit
  const xMin=Math.min(p.x,p.x+dx)-radius,xMax=Math.max(p.x,p.x+dx)+radius
  const zMin=Math.min(p.z,p.z+dz)-radius,zMax=Math.max(p.z,p.z+dz)+radius
  function record(t:number,nx:number,nz:number){
    if(t>=-EPS&&t<hit.t&&dx*nx+dz*nz<0){
      hit.t=Math.max(t,0)
      hit.nx=nx;hit.nz=nz
    }
  }
  function corner(x:number,z:number){
    const dot=x*dx+z*dz
    if(dot>=0)return
    const disc=dot*dot-length2*(x*x+z*z-radius*radius)
    if(disc<=0)return
    const t=(-dot-Math.sqrt(disc))/length2
    if(t>=-EPS&&t<hit.t)record(t,(x+dx*t)/radius,(z+dz*t)/radius)
  }
  function box(r:Rect,trim=0){
    const w=r.w*.5+trim,d=r.d*.5+trim
    if(r.x+w<xMin||r.x-w>xMax||r.z+d<zMin||r.z-d>zMax)return
    const x=p.x-r.x,z=p.z-r.z
    if(dx!==0){
      const side=-Math.sign(dx)
      const t=(side*(w+radius)-x)/dx
      if(Math.abs(z+dz*t)<=d)record(t,side,0)
    }
    if(dz!==0){
      const side=-Math.sign(dz)
      const t=(side*(d+radius)-z)/dz
      if(Math.abs(x+dx*t)<=w)record(t,0,side)
    }
    if(radius>0){
      corner(x-w,z-d);corner(x+w,z-d)
      corner(x-w,z+d);corner(x+w,z+d)
    }
  }
  if(dx!==0)record((Math.sign(dx)*(map.width/2-radius)-p.x)/dx,-Math.sign(dx),0)
  if(dz!==0)record((Math.sign(dz)*(map.depth/2-radius)-p.z)/dz,0,-Math.sign(dz))
  for(const r of map.walls)box(r,map.wallTrim)
  for(const r of map.obstacles)box(r)
  for(const o of map.objects)if(o.kind==='door'&&o.bounds&&!openDoors.includes(o.id))box(o.bounds)
  return hit
}

/** Fraction of a straight movement that is clear without any wall sliding. */
export function bodyReach(map:GameMap,from:Point,to:Point,openDoors:string[],pad=PLAYER_RADIUS){
  return sweep(map,from,to.x-from.x,to.z-from.z,openDoors,pad).t
}

/** Retain the tangent part of the remaining movement after each impact. */
export function move(map:GameMap,from:Point,dx:number,dz:number,openDoors:string[]):Point{
  const p={x:from.x,z:from.z}
  if(!Number.isFinite(dx)||!Number.isFinite(dz))return p
  for(let contact=0;contact<6;contact++){
    const length=Math.hypot(dx,dz)
    if(length<EPS)break
    const {t,nx,nz}=sweep(map,p,dx,dz,openDoors,PLAYER_RADIUS)
    const step=t===1?1:Math.max(0,t-EPS/length)
    p.x+=dx*step;p.z+=dz*step
    if(t===1)break
    const normal=dx*nx+dz*nz
    dx=(dx-normal*nx)*(1-t)
    dz=(dz-normal*nz)*(1-t)
  }
  return p
}

// Slab test. Returning a segment fraction also gives the camera's maximum boom length.
function hit(from:Point,to:Point,r:Rect,pad:number,near=0,far=1){
  const dx=to.x-from.x,dz=to.z-from.z
  const x=r.x-from.x,z=r.z-from.z,w=r.w/2+pad,d=r.d/2+pad
  if(Math.abs(dx)<1e-7){ if(Math.abs(x)>w)return 1 }
  else { near=Math.max(near,(x-Math.sign(dx)*w)/dx);far=Math.min(far,(x+Math.sign(dx)*w)/dx) }
  if(Math.abs(dz)<1e-7){ if(Math.abs(z)>d)return 1 }
  else { near=Math.max(near,(z-Math.sign(dz)*d)/dz);far=Math.min(far,(z+Math.sign(dz)*d)/dz) }
  return far<near?1:near
}
export function reach(map:GameMap,from:Point,to:Point,openDoors:string[],camera=false,fromY?:number,toY?:number){
  let t=1
  const pad=camera?.18:0
  for(const r of map.walls)t=Math.min(t,hit(from,to,r,pad+(camera?map.wallTrim??0:0)))
  for(const obj of map.objects)if(obj.kind==='door'&&obj.bounds&&!openDoors.includes(obj.id)){
    if(!camera&&obj.x===to.x&&obj.z===to.z)continue
    t=Math.min(t,hit(from,to,obj.bounds,pad))
  }
  if(camera||(fromY!==undefined&&toY!==undefined))for(const p of map.obstacles){
    // Clip the camera boom or sight line to the solid's vertical span before testing X/Z.
    let near=0,far=1
    if(p.top!==undefined&&fromY!==undefined&&toY!==undefined){
      const height=p.top+pad
      if(fromY>height&&toY>height)continue
      if(fromY>height)near=(height-fromY)/(toY-fromY)
      else if(toY>height)far=(height-fromY)/(toY-fromY)
    }
    t=Math.min(t,hit(from,to,p,pad,near,far))
  }
  return t
}
export function canSee(map:GameMap,from:Point,to:Point,openDoors:string[]){
  return reach(map,from,to,openDoors)>=1
}

type Observer = Point & {crouch?:boolean}
function eyeHeight(map:GameMap,p:Observer){
  return (map.id==='hospital'?hospitalElevation(p.x,p.z):0)+(p.crouch?1.2:1.62)
}
/** Eye-to-eye visibility. Interactable fixtures keep using canSee to reach their own centres. */
export function canSeePlayer(map:GameMap,from:Observer,to:Observer,openDoors:string[]){
  const a=eyeHeight(map,from),b=eyeHeight(map,to)
  if(map.id==='hospital'){
    // The upper landing's floor and the basement ceiling frame the stair opening.
    const north=Math.min(from.z,to.z),south=Math.max(from.z,to.z)
    if(north<-15&&south>-15&&a+(b-a)*(-15-from.z)/(to.z-from.z)<=0)return false
    if(north<-20&&south>-20&&a+(b-a)*(-20-from.z)/(to.z-from.z)>=1.045)return false
  }
  return reach(map,from,to,openDoors,false,a,b)>=1
}

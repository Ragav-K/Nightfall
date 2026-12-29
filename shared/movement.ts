import { distance, move, type GameMap, type Point } from './maps'

export type Velocity = Point
type Direction = Point & {sprint:boolean; crouch:boolean}
// Metres per second. The corresponding full strides give about 144 steps
// per minute at a brisk walk, 195 running and 120 when crouched.
export const speeds = { crouch:1.18, walk:2.04, sprint:5.1, ghost:7 } as const
const acceleration = 23
const braking = 31

/**
 * Use the same simulation for authoritative movement and local prediction.
 * Input is a direction, never a client-supplied speed or destination.
 * Integrate a linear ramp up to the target velocity, then coast for the
 * remainder of the step. A short substep also resolves mid-turn collisions.
 */
export function advanceMotion(map:GameMap, from:Point, velocity:Velocity, input:Direction,
  dt:number, openDoors:string[], ghost=false) {
  let p = {x:from.x, z:from.z}
  let vx = velocity.x, vz = velocity.z
  const speed = ghost ? speeds.ghost : input.crouch ? speeds.crouch : input.sprint ? speeds.sprint : speeds.walk
  const scale = speed / Math.max(1,Math.hypot(input.x,input.z))
  const tx = input.x * scale, tz = input.z * scale
  const elapsed = Number.isFinite(dt) ? Math.min(.1, Math.max(0,dt)) : 0
  const count = Math.max(1,Math.ceil(elapsed * 60))
  const h = elapsed / count
  for (let i=0;i<count;i++) {
    const dvx = tx-vx, dvz = tz-vz
    const decelerating = tx*tx+tz*tz < vx*vx+vz*vz-1e-6
    const duration = Math.hypot(dvx,dvz)/(decelerating ? braking : acceleration)
    const fraction = duration>h ? h/duration : 1
    vx += dvx*fraction
    vz += dvz*fraction
    const ramp = .5 * fraction * Math.min(duration,h)
    const dx = vx*h - dvx*ramp, dz = vz*h - dvz*ramp
    if (Math.abs(dx)+Math.abs(dz)<1e-9) continue
    const next = move(map,p,dx,dz,openDoors)

    // Remove velocity into the surface. Retaining the parallel component
    // prevents jitter on a long wall and a burst of speed past its end.
    const nx = p.x+dx-next.x, nz = p.z+dz-next.z
    const lengthSq = nx*nx+nz*nz
    const into = vx*nx+vz*nz
    if (lengthSq>1e-14 && into>0) {
      vx -= into*nx/lengthSq
      vz -= into*nz/lengthSq
    }
    p = next
  }
  return { x:p.x, z:p.z, velocity:{x:vx,z:vz} }
}

/**
 * Leave room for other visible characters. Steer the mover to the clearer
 * side, never push a stationary peer or create a solid human roadblock.
 * Only the caller knows which peers are visible to this player.
 */
export function separatePlayer(map:GameMap, p:Point, others:readonly Point[], dt:number,
  openDoors:string[], from?:Point):Point {
  const radius = .68
  if (!from) {
    // A prediction client with only an end position can resolve small overlaps
    // radially, while keeping the displacement bounded by elapsed time.
    let x=0,z=0
    for (const q of others) {
      const d = distance(p,q)
      if (d>=radius || d<1e-6) continue
      x += (p.x-q.x)*(radius-d)/d
      z += (p.z-q.z)*(radius-d)/d
    }
    const k = Math.min(1,Math.max(0,dt)*1.8/Math.max(1e-6,Math.hypot(x,z)))
    return move(map,p,x*k,z*k,openDoors)
  }
  const travel = distance(from,p)
  if (travel<1e-6) return p
  const dx = (p.x-from.x)/travel, dz = (p.z-from.z)/travel
  let steer = 0
  for (const q of others) {
    const x=q.x-from.x, z=q.z-from.z
    const along=x*dx+z*dz, across=z*dx-x*dz
    if (along<=0 || along>travel+radius || Math.abs(across)>=radius) continue
    const overlap = radius-Math.hypot(Math.max(0,along-travel),across)
    if (overlap<=0) continue
    // In a head-on encounter both walkers bear to their own right.
    steer += Math.sign(across>.001 ? -1 : 1)*Math.min(1,overlap/(travel+.035))
  }
  if (Math.abs(steer)<.001) return p
  const turn = Math.max(-1,Math.min(1,steer))*1.27
  const forward = travel*Math.cos(turn), side = travel*Math.sin(turn)
  const diverted = move(map,from,dx*forward-dz*side,dz*forward+dx*side,openDoors)
  return distance(diverted,from)>.4*travel ? diverted : p
}

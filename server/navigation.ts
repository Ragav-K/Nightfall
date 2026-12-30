import { bodyReach, clearance, distance, PLAYER_RADIUS, type GameMap, type Point } from '../shared/maps'

// Cache static floor geometry only. Keep a little turning room for acceleration
// and for bots that approach the same corner from opposite directions.
const STEP = .5
const TURN_RADIUS = PLAYER_RADIUS + .12
const grids = new WeakMap<GameMap, Grid>()

class Grid {
  readonly points: (Point | undefined)[] = []
  readonly neighbors: number[][] = []
  readonly gates = new Map<string, number[]>()
  readonly width: number
  readonly height: number

  constructor(readonly map: GameMap) {
    this.width = Math.ceil(map.width / STEP) + 1
    this.height = Math.ceil(map.depth / STEP) + 1
    const doors = map.objects.filter(o => o.kind === 'door' && o.bounds)
    const allOpen = doors.map(o => o.id)
    for (const id of allOpen) this.gates.set(id, [])
    // Only geometry near this six-metre tile can affect a grid point or its
    // edge to the cell above/left. Keep a full step + turning room as a halo.
    // Build these short lists once, then discard them with the grid builder.
    const tiles = new Map<number,GameMap>()
    const span = 12 * STEP
    const margin = TURN_RADIUS + STEP + (map.wallTrim ?? 0)
    for (let i = 0; i < this.width * this.height; i++) {
      const p = {
        x: (i % this.width - (this.width - 1) / 2) * STEP,
        z: (Math.floor(i / this.width) - (this.height - 1) / 2) * STEP,
      }
      const left = Math.floor(p.x / span) * span, top = Math.floor(p.z / span) * span
      const tile = left + top*this.width
      let local = tiles.get(tile)
      if (!local) {
        const nearby = (r:GameMap['walls'][number]) =>
          r.x+r.w/2>=left-margin && r.x-r.w/2<=left+span+margin &&
          r.z+r.d/2>=top-margin && r.z-r.d/2<=top+span+margin
        local={...map,walls:map.walls.filter(nearby),obstacles:map.obstacles.filter(nearby),objects:[]}
        tiles.set(tile,local)
      }
      if (clearance(local, p, allOpen) < TURN_RADIUS) continue
      for (const door of doors) {
        const b = door.bounds!
        if (Math.abs(p.x-b.x) < b.w/2 + TURN_RADIUS && Math.abs(p.z-b.z) < b.d/2 + TURN_RADIUS)
          this.gates.get(door.id)!.push(i)
      }
      this.points[i] = p
      this.neighbors[i] = []
      for (const j of [i - 1, i - this.width]) {
        const q = this.points[j]
        if (q && distance(p, q) < STEP * 1.1 && bodyReach(local,p,q,allOpen,TURN_RADIUS)===1) {
          this.neighbors[i].push(j)
          this.neighbors[j].push(i)
        }
      }
    }
  }

  path(start: Point, goal: Point, openDoors:string[]): Point[] {
    const parent = new Int32Array(this.points.length).fill(-1)
    for (const [id, cells] of this.gates) {
      if (!openDoors.includes(id)) for (const i of cells) parent[i] = -2
    }
    let src = -1, best = Infinity
    const col = Math.round(start.x / STEP + (this.width - 1) / 2)
    const row = Math.round(start.z / STEP + (this.height - 1) / 2)
    for (let x = col - 2; x <= col + 2; x++) {
      for (let z = row - 2; z <= row + 2; z++) {
        const i = z * this.width + x
        const point = this.points[i]
        if (point && parent[i]===-1 && distance(start, point) < best &&
            bodyReach(this.map,start,point,openDoors)===1) {
          src = i
          best = distance(start, point)
        }
      }
    }
    if (src === -1) return []
    const queue = [src]
    parent[src] = src
    let end = src
    best = Infinity
    for (let i = 0; i < queue.length; i++) {
      const at = queue[i]
      const d = distance(this.points[at]!, goal)
      if (d < best) {
        best = d
        end = at
        if (best <= STEP) break
      }
      for (const next of this.neighbors[at]) {
        if (parent[next] !== -1) continue
        queue.push(next)
        parent[next] = at
      }
    }
    // The grid finds a route around rooms. Walk straight to the furthest safe
    // waypoint so a diagonal corridor crossing doesn't alternate left/right.
    const reversed: Point[] = []
    for (let i=end; ; i=parent[i]) {
      reversed.push(this.points[i]!)
      if(i===src)break
    }
    // A shelf centre can be just outside interaction range of the nearest
    // grid point. Approach the front of it without crossing the actual box.
    const stop=reversed[0], range=distance(stop,goal)
    if(range>1.4&&range<2.5){
      const t=Math.min(1-1.4/range,bodyReach(this.map,stop,goal,openDoors)-.02/range)
      if(t>0)reversed.unshift({x:stop.x+(goal.x-stop.x)*t,z:stop.z+(goal.z-stop.z)*t})
    }
    const path: Point[] = []
    let from=start
    for(let limit=reversed.length; limit>0;){
      const pad=Math.min(TURN_RADIUS,clearance(this.map,from,openDoors))
      let i=0
      while(i<limit-1 && bodyReach(this.map,from,reversed[i],openDoors,pad)<1)i++
      from=reversed[i]
      path.push(from)
      limit=i
    }
    return path
  }
}

export function navigate(map: GameMap, start: Point, goal: Point, openDoors:string[] = []) {
  let grid = grids.get(map)
  if (!grid) {
    grid = new Grid(map)
    grids.set(map, grid)
  }
  return grid.path(start, goal, openDoors)
}

import { memo } from 'react'
import type { GameMap, Point, Rect } from '../../shared/maps'

function footprint(rect: Rect) {
  return { x: rect.x - rect.w / 2, y: rect.z - rect.d / 2, width: rect.w, height: rect.d }
}

const Structure = memo(function Structure({ map, full }: { map: GameMap, full: boolean }) {
  return <>
    {map.rooms.map((room, index) => <rect key={index} {...footprint(room)} fill="#283035" />)}
    {map.walls.map((wall, index) => <rect key={index} {...footprint(wall)} fill="#919797" stroke="#919797" strokeWidth={full ? .05 : .16} />)}
    {full && map.rooms.map((room, index) => {
      const lines = room.name.toUpperCase().split(' ')
      const size = Math.min(.96, (room.w - .6) / (Math.max(...lines.map(line => line.length)) * .51))
      return <text key={index} textAnchor="middle" fontFamily="Barlow Condensed, sans-serif" fontWeight="600"
        fontSize={size} fill="#dfdfd9" stroke="#182127" strokeWidth={.22} paintOrder="stroke">
        {lines.map((line, n) => <tspan key={n} x={room.x} y={room.z + (n + .8 - lines.length / 2) * size}>{line}</tspan>)}
      </text>
    })}
  </>
})

interface PlanProps {
  map: GameMap
  player: Point & { yaw: number }
  done: string[]
  full?: boolean
}

/** The floor plan shows only your own position and public objectives. */
export function FloorPlan({ map, player, done, full = false }: PlanProps) {
  const { width, depth } = map
  const scale = full ? .68 : 1.25
  return <svg className="nf-plan" role="img" aria-label={map.name + ' floor plan'} viewBox={[-width/2-2, -depth/2-2, width+4, depth+4].join(' ')}>
    <Structure map={map} full={full} />
    {map.objects.filter(o => o.kind === 'task' && !done.includes(o.id)).map(o =>
      <g key={o.id} transform={`translate(${o.x},${o.z}) scale(${scale})`}>
        <title>{o.name}</title>
        <path d="M0 -1.2L1.2 0L0 1.2L-1.2 0Z" fill="#eabe76" stroke="#171106" strokeWidth=".3" />
      </g>
    )}
    <g transform={`translate(${player.x},${player.z}) rotate(${player.yaw * 180 / Math.PI}) scale(${scale})`}>
      <circle r="2.1" fill="#ec3039" strokeWidth=".3" stroke="#210f12" />
      <path d="M0 -2.1L1.34 1.22L0 .64L-1.34 1.22Z" fill="white" />
    </g>
  </svg>
}

import { randomInt } from 'node:crypto'
import type { Server as HttpServer } from 'node:http'
import { Server, type Socket } from 'socket.io'
import type { Action } from '../shared/types'
import { History } from './history'
import { Room } from './room'
import { Member, profile } from './rules'

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const valid = (x: unknown): x is string =>
  typeof x === 'string' && /^[a-zA-Z0-9_-]{24,80}$/.test(x)
const code = () => Array.from({length:6},() => alphabet[randomInt(alphabet.length)]).join('')

interface Session {
  socket?: Socket
  guest: string
  seat?: { room: Room; member: Member }
  requests: number
  since: number
  lastSent: number
}

export function attach(http: HttpServer, history = new History()) {
  const io = new Server(http, { maxHttpBufferSize:16*1024, serveClient:false,
    allowRequest(req, done) {
      const origin = req.headers.origin
      try { done(null,!origin || new URL(origin).host === req.headers.host) }
      catch { done('Invalid origin',false) }
    },
  })
  const rooms = new Map<string, Room>()
  const sessions = new Map<string, Session>()
  function persist(save: () => void) {
    try { save() }
    catch (error) { console.error('Guest history unavailable',error) }
  }
  function refresh(s: Session) {
    persist(() => s.socket?.emit('record',history.record(s.guest)))
  }
  function push(s: Session, now: number, force = false) {
    if (!s.seat) return
    const {room,member} = s.seat
    if (!room.members.has(member.id) || member.abandoned) {
      s.seat = undefined
      s.socket?.emit('state', null)
      return
    }
    if (!s.socket) return
    const interval = room.phase === 'night' ? 0 : 230
    if (!force && now - s.lastSent < interval) return
    s.lastSent = now
    const snapshot = room.snapshot(member,now)
    if (force || room.phase !== 'night') s.socket.emit('state',snapshot)
    else s.socket.volatile.emit('state',snapshot)
  }

  function handle(s: Session, a: Action, now: number) {
    if (!a || typeof a !== 'object') return
    if (now - s.since >= 1000) { s.requests = 0; s.since = now }
    if (++s.requests > 100) return
    if (a.type === 'create' || a.type === 'join') {
      if (s.seat) return 'Leave your current room first.'
      const details = profile(a.profile)
      if (!details) return 'Choose a valid name and character.'
      const member = new Member(details,s.guest)
      if (a.type === 'create') {
        let id = code()
        while (rooms.has(id)) id = code()
        const room = new Room(id,member)
        room.onFinish = match => {
          persist(() => history.finish(match))
          for (const q of sessions.values()) if (q.seat?.room === match) refresh(q)
        }
        rooms.set(id,room)
        s.seat = {room,member}
        if (a.practice === true) {
          for (let i = 0; i < 5; i++) room.act(member,{type:'bot'},now)
        }
      } else {
        const room = typeof a.code === 'string' && rooms.get(a.code.trim().toUpperCase())
        if (!room) return 'Room not found. Check the code.'
        const error = room.add(member)
        if (error) return error
        s.seat = {room,member}
      }
      persist(() => history.profile(member))
      push(s,now,true)
      return
    }
    if (!s.seat) return
    const {room,member} = s.seat
    if (a.type === 'leave') {
      room.disconnect(member,now,true)
      push(s,now,true)
      return
    }
    const outcome = room.act(member,a,now)
    if (!outcome && a.type === 'profile' && room.phase === 'lobby') persist(() => history.profile(member))
    if (a.type !== 'move') push(s,now,true)
    return outcome
  }

  io.use((socket,next) => {
    const {token,profile} = socket.handshake.auth
    const previous = sessions.get(token)
    if (!valid(token) || !valid(profile) || previous && previous.guest !== profile) {
      return next(new Error('Invalid guest session'))
    }
    next()
  })
  io.on('connection', socket => {
    const {token,profile} = socket.handshake.auth
    const s: Session = sessions.get(token) ?? {
      guest:profile,requests:0,since:Date.now(),lastSent:0,
    }
    sessions.set(token,s)
    const old = s.socket
    s.socket = socket
    old?.disconnect(true)
    refresh(s)
    if (s.seat) {
      s.seat.room.reconnect(s.seat.member)
      push(s,Date.now(),true)
    } else socket.emit('state',null)
    socket.on('action',(a: Action) => {
      if (socket !== s.socket) return
      const notice = handle(s,a,Date.now())
      if (notice) socket.emit('notice',notice)
    })
    socket.on('disconnect',() => {
      if (s.socket !== socket) return
      s.socket = undefined
      if (s.seat) s.seat.room.disconnect(s.seat.member,Date.now())
      else sessions.delete(token)
    })
  })

  let last = Date.now()
  const loop = setInterval(() => {
    const now = Date.now()
    const dt = Math.max(0,(now-last)/1000)
    last = now
    for (const [id,room] of rooms) {
      room.tick(now,dt)
      if (!room.players.some(p => !p.view.bot && !p.abandoned)) rooms.delete(id)
    }
    for (const [token,s] of sessions) {
      push(s,now)
      if (!s.socket && !s.seat) sessions.delete(token)
    }
  },1000/15)
  http.once('close',() => { clearInterval(loop); history.close() })
  return io
}

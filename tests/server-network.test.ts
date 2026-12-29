import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { io, type Socket } from 'socket.io-client'
import assert from 'node:assert/strict'
import test from 'node:test'
import { History } from '../server/history'
import { attach } from '../server/transport'
import type { Action, Snapshot } from '../shared/types'

function awaitEvent<T>(s: Socket, event: string, accept: (item: T) => boolean) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      s.off(event,listener)
      reject(new Error('Timeout waiting for socket ' + event))
    },5000)
    function listener(value: T) {
      if (!accept(value)) return
      clearTimeout(timer)
      s.off(event,listener)
      resolve(value)
    }
    s.on(event,listener)
  })
}

function state(s: Socket, predicate: (snapshot: Snapshot) => boolean = () => true) {
  return awaitEvent<Snapshot>(s,'state',value => !!value && predicate(value))
}

test('independent live clients create, join, synchronize, resume private roles and leave',async () => {
  const server = createServer()
  const ioServer = attach(server,new History(true))
  const sockets: Socket[] = []
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  try {
    const address = server.address()
    assert.ok(address && typeof address === 'object')
    const url = 'http://127.0.0.1:' + address.port
    async function client(token = randomUUID(), profile = randomUUID(), valid = true) {
      const s = io(url,{autoConnect:false,forceNew:true,transports:['websocket'],
        auth:{token,profile},reconnection:false})
      sockets.push(s)
      const initialized = valid ? awaitEvent(s,'record',() => true) : awaitEvent(s,'connect_error',() => true)
      s.connect()
      const result = await initialized
      if (valid) assert.deepEqual(result,{games:0,wins:0,kills:0})
      else assert.equal(s.connected,false)
      return s
    }
    const token = randomUUID(),guest = randomUUID()
    const a = await client()
    const b = await client(token,guest)
    const c = await client()
    const d = await client()
    const outside = await client()
    const profile = (name: string) => ({ name,color:'#b12c5a',avatar:1 })
    function action(s: Socket,a: Action) { s.emit('action',a) }
    action(a,{type:'create',profile:profile('A')})
    const {code} = await state(a)
    action(b,{type:'join',code:code.toLowerCase(),profile:profile('B')})
    const seat = await state(b)
    assert.equal(seat.players.length,2)
    assert.equal(seat.code,code)
    action(b,{type:'settings',settings:{night:66}})
    assert.match(await awaitEvent<string>(b,'notice',() => true),/host/)
    action(a,{type:'settings',settings:{map:'unknown'}})
    assert.match(await awaitEvent<string>(a,'notice',() => true),/unavailable/)
    action(a,{type:'settings',settings:{night:27}})
    for (const [name,s] of [['C',c],['D',d]] as const) {
      action(s,{type:'join',code,profile:profile(name)})
      assert.equal((await state(s)).settings.map,'hospital')
    }
    action(outside,{type:'create',profile:profile('Outside'),practice:true})
    const otherRoom = await state(outside)
    assert.notEqual(otherRoom.code,code)
    assert.equal(otherRoom.players.filter(p => p.bot).length,5)
    for (const s of [b,c,d]) action(s,{type:'ready',ready:true})
    const lobby = await state(a,v => v.players.length === 4 && v.players.filter(p => p.ready).length === 3)
    assert.equal(lobby.settings.night,27)
    action(a,{type:'start'})
    const initial = await Promise.all([a,b,c,d].map(s => state(s,v => v.phase === 'reveal')))
    assert.equal(new Set(initial.map(i => i.role)).size,4)
    assert.equal(new Set(initial.map(i => i.endsAt)).size,1)
    for (const snap of initial) {
      assert.ok(snap.players.every(p => !p.role))
      assert.equal(JSON.stringify(snap).includes(token),false)
    }
    const other = await state(outside)
    assert.equal(other.phase,'lobby')
    assert.ok(other.players.every(p => p.id !== lobby.host))
    b.disconnect()
    await state(a,v => v.players.some(p => p.id === seat.me && !p.online))
    await client(token,randomUUID(),false)
    const back = await client(token,guest)
    const resumed = await state(back)
    assert.equal(resumed.me,seat.me)
    assert.equal(resumed.role,initial[1].role)
    assert.equal(resumed.endsAt,initial[1].endsAt)
    action(back,{type:'leave'})
    await awaitEvent(back,'state',v => v === null)
    await state(a,v => v.players.some(p => p.id === seat.me && !p.online && !p.alive))
  } finally {
    sockets.forEach(s => s.disconnect())
    await ioServer.close()
  }
})

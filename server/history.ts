import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import type { Room } from './room'
import { evil, type Member } from './rules'

/** Guest identifiers remain private. Reconnection tokens are never persisted. */
export class History {
  private db: DatabaseSync
  constructor(memory = false) {
    if (!memory) mkdirSync('.nightfall',{recursive:true})
    this.db = new DatabaseSync(memory ? ':memory:' : '.nightfall/history.sqlite')
    this.db.exec(`
      PRAGMA busy_timeout = 2000;
      CREATE TABLE IF NOT EXISTS guests (
        id TEXT PRIMARY KEY, name TEXT, color TEXT, avatar INTEGER, settings TEXT
      );
      CREATE TABLE IF NOT EXISTS matches (
        id TEXT PRIMARY KEY, map TEXT, started INTEGER, ended INTEGER, team TEXT, settings TEXT
      );
      CREATE TABLE IF NOT EXISTS participation (
        match_id TEXT, seat TEXT, guest TEXT, role TEXT, won INTEGER, kills INTEGER,
        investigations INTEGER, protections INTEGER, tasks INTEGER,
        PRIMARY KEY (match_id,seat)
      );
      CREATE INDEX IF NOT EXISTS guest_history ON participation (guest);
    `)
  }

  profile(p: Member) {
    if (!p.guest) return
    const {name,color,avatar} = p.view
    this.db.prepare(`
      INSERT INTO guests(id,name,color,avatar) VALUES(?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name,color=excluded.color,avatar=excluded.avatar
    `).run(p.guest,name,color,avatar)
  }

  record(guest: string) {
    return this.db.prepare(`
      SELECT count(*) AS games, coalesce(sum(won),0) AS wins, coalesce(sum(kills),0) AS kills
      FROM participation WHERE guest=?
    `).get(guest)
  }

  finish(room: Room) {
    const id = randomUUID()
    this.db.exec('BEGIN')
    try {
      const config = JSON.stringify(room.config)
      this.db.prepare('INSERT INTO matches VALUES(?,?,?,?,?,?)')
        .run(id,room.map.id,room.started,room.finished,room.winner!,config)
      const host = room.members.get(room.host)
      if (host?.guest) this.db.prepare('UPDATE guests SET settings=? WHERE id=?').run(config,host.guest)
      const add = this.db.prepare('INSERT INTO participation VALUES(?,?,?,?,?,?,?,?,?)')
      for (const p of room.players) {
        const won = !p.abandoned && (room.winner === 'Mafia') === evil(p.role)
        const s = p.stats
        add.run(id,p.id,p.guest ?? null,p.role!,Number(won),s.kills,s.investigations,s.protections,s.tasks)
      }
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  close() { this.db.close() }
}

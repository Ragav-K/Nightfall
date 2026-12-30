import test from 'node:test'
import assert from 'node:assert/strict'
import {Room} from '../server/room'
import {Member} from '../server/rules'
import {rememberAttack,rememberSighting,socialTurn} from '../server/social'

function meeting(){
  const players=['Bell','Ray','Raymond','Lea','Van','Finn'].map((name,avatar)=>
    new Member({name,avatar,color:'#bc3131'}))
  const [bot,ray,raymond,lea]=players
  const room=new Room('SOCIAL',bot)
  for(const p of players.slice(1))room.add(p)
  room.phase='discussion'
  room.round=1
  room.endsAt=100000
  const speak=()=>{
    bot.nextAction=50000
    socialTurn(room,bot,50000)
    return bot.messages.at(-1)?.text
  }
  const vote=()=>{
    room.phase='voting'
    bot.nextAction=110000
    socialTurn(room,bot,110000)
    return bot.vote
  }
  const claim=(from:Member,text:string,round=1)=>bot.messages.push({
    from:from.id,name:from.view.name,id:String(bot.messages.length),text,channel:'meeting',round,
  })
  return {room,players,bot,ray,raymond,lea,speak,vote,claim}
}

test('an eyewitness recalls the location, prioritizes the attacker and forgets on rematch',()=>{
  const {room,bot,ray,raymond,lea,claim,speak,vote}=meeting()
  Object.assign(ray.view,{x:0,z:20})
  rememberAttack(room,bot,ray,44000)
  ray.view.z=-23
  claim(lea,'Vote Raymond')
  claim(raymond,'Raymond is Mafia.')
  assert.match(speak()!,/Ray attack in Reception/)
  assert.equal(vote(),ray.id)
  bot.reset()
  assert.equal(vote(),'skip')
})

test('direct questions get one delayed reply based on the last sighting, even after speaking',()=>{
  const {room,bot,ray,raymond,lea,claim}=meeting()
  lea.view.bot=false
  Object.assign(ray.view,{x:0,z:20})
  rememberSighting(room,bot,ray,44000)
  ray.view.z=-23
  bot.nextAction=Infinity
  claim(lea,'Bell, did you see Raymond?')
  socialTurn(room,bot,50000)
  assert.equal(bot.nextAction,Infinity)
  claim(lea,'Bell, did you see Ray?')
  socialTurn(room,bot,51000)
  assert.ok(bot.nextAction>51000&&bot.nextAction<54000)
  socialTurn(room,bot,54000)
  assert.equal(bot.messages.at(-1)?.text,'I saw Ray in Reception.')
  rememberSighting(room,bot,raymond,55000)
  claim(lea,'Bell, who did you see?')
  socialTurn(room,bot,56000)
  assert.equal(bot.nextAction,Infinity)
})

test('votes use current independent accusations and respect private detective checks',()=>{
  const {bot,ray,raymond,lea,claim,vote}=meeting()
  bot.role='Detective'
  bot.notes.push('Raymond is not Mafia.')
  claim(lea,'Vote Raymond')
  claim(ray,'I suspect Raymond.')
  assert.equal(vote(),'skip')
  bot.rest()
  claim(lea,'Vote Ray!',0)
  claim(raymond,'Ray is sus',0)
  assert.equal(vote(),'skip')
  bot.rest()
  claim(lea,'Vote Ray!')
  claim(raymond,'Ray is sus')
  assert.equal(vote(),ray.id)
})

test('only witnesses can identify an attacker directly, and allies never target known Mafia',()=>{
  const {bot,ray,raymond,lea,claim,vote}=meeting()
  ray.role='Mafia'
  bot.role='Civilian'
  assert.equal(vote(),'skip')
  bot.rest()
  bot.role='Traitor'
  claim(lea,'I suspect Ray.')
  claim(raymond,'Vote for Ray')
  assert.notEqual(vote(),ray.id)
})

test('a real strike informs only a nearby, visible bot witness',()=>{
  const {room,players}=meeting()
  const [witness,attacker,victim,hidden,behindDoor,distant]=players
  room.phase='night'
  attacker.role='Mafia'
  Object.assign(attacker.view,{x:7,z:20})
  Object.assign(victim.view,{x:6,z:20})
  Object.assign(witness.view,{x:5,z:20})
  Object.assign(hidden.view,{x:6,z:21,hidden:'locker'})
  Object.assign(behindDoor.view,{x:11,z:20})
  Object.assign(distant.view,{x:-7,z:20})
  room.act(attacker,{type:'ability',target:victim.id},45000)
  assert.equal(victim.view.alive,false)
  assert.equal(witness.suspect,attacker.id)
  for(const other of [hidden,behindDoor,distant])assert.equal(other.suspect,undefined)
})

test('meeting messages stagger, avoid repetition and stay bounded in a busy room',()=>{
  const {room,players,bot}=meeting()
  for(const p of players){
    for(const q of players)if(p!==q)rememberSighting(room,p,q,44000)
  }
  const sent:number[]=[]
  for(let now=50000;now<95000;now+=100){
    const count=bot.messages.length
    for(const p of players)socialTurn(room,p,now)
    if(bot.messages.length>count){
      assert.equal(bot.messages.length,count+1)
      if(sent.length)assert.ok(now-sent.at(-1)!>=1350)
      sent.push(now)
    }
  }
  assert.ok(sent.length>0&&sent.length<=5)
  assert.equal(new Set(bot.messages.map(m=>m.text)).size,sent.length)
  assert.equal(new Set(bot.messages.map(m=>m.from)).size,sent.length)
})

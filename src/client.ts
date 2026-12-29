import {io} from 'socket.io-client'
import type {Profile} from '../shared/types'

export const colors=['#be4957','#4cafab','#d5a642','#899acf','#ec7e45','#7c9860','#bc79af','#cad3d4']
const random=()=>crypto.getRandomValues(new Uint32Array(1))[0]
// randomUUID isn't available over plain HTTP on a LAN.
function identity(storage:Storage,key:string) {
  let id=storage.getItem(key)
  if(!id){
    id='xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c=>
      (c==='x'?random()%16:8+random()%4).toString(16))
    storage.setItem(key,id)
  }
  return id
}
const token=identity(sessionStorage,'nightfall.session')
const profile=identity(localStorage,'nightfall.guest')
export const socket=io({auth:{token,profile},autoConnect:false})
function load<T>(key:string,defaults:T):T{
  try{return {...defaults,...JSON.parse(localStorage.getItem(key) || '{}')}}
  catch{return defaults}
}
export const initialProfile=load<Profile>('nightfall.character',{
  name:'Guest'+(1000+random()%9000),color:colors[0],avatar:0
})
export interface Preferences {
  volume:number; muted:boolean; quality:'low'|'medium'|'high'; sensitivity:number; reduced:boolean
}
export const initialPreferences=load<Preferences>('nightfall.prefs',{
  volume:55,muted:false,quality:'medium',sensitivity:1,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches
})
export interface RecordStats {games:number; wins:number; kills:number}
export type Panel='character'|'join'|'settings'|'credits'|'guide'|'leave'|'maps'|'rules'|null
export const openWorld=()=>import('./world/World')
export const invitation=(code:string)=>location.origin+'/?room='+encodeURIComponent(code)
export function fullscreen(){
  const action=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()
  action?.catch(()=>{})
}


import type {Profile} from '../shared/types'
export function Avatar({profile,size=44}:{profile:Profile;size?:number}){
  return <img className="nf-avatar" style={{width:size,height:size,borderBottomColor:profile.color}} src={`/cast/${profile.avatar}.webp`} alt="" draggable="false" />
}

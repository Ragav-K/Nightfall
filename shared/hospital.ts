import type {GameMap,MapObject,Model,Rect} from './maps'

export const hospital:GameMap={
  id:'hospital', name:'Abandoned Hospital', description:'The wards went dark at 02:13. Restore the emergency systems and piece together what happened before the next blackout.',
  thumbnail:'/hospital.webp',difficulty:'Moderate',recommended:'4–12',available:true,
  locations:['Patient wards','Operating theatre','Morgue'],width:42,depth:74,
  spawns:[[-1.8,20],[1.8,20],[-.6,20],[.6,20],[-1.8,22],[1.8,22],[-.6,22],[.6,22],[-1.8,24],[1.8,24],[-.6,24],[.6,24]].map(([x,z])=>({x,z})),
  meeting:{x:0,z:22},
  rooms:[], walls:[], wallTrim:.07, obstacles:[], props:[], objects:[],signs:[],
  lighting:{ lamps:[], fog:'#071116',ambient:'#496269'},
  audio:{ambience:'hospital',sources:[{x:15,z:-22,sound:'electrical'},{x:6,z:-8,sound:'ventilator'},{x:-12,z:-18,sound:'drip'}]},
  restricted:['Morgue','Medical records'],environment:'hospital'
}
const map=hospital
const E=Math.PI/2,N=Math.PI,W=-E,S=0
function room(name:string,x1:number,z1:number,x2:number,z2:number){
  map.rooms.push({name,x:(x1+x2)/2,z:(z1+z2)/2,w:x2-x1,d:z2-z1})
}
function wall(x:number,z:number,w:number,d:number){map.walls.push({x,z,w,d})}
function solid(x:number,z:number,w:number,d:number,top:number){
  map.obstacles.push({x,z,w,d,top})
}
function sign(heading:string,sub:string,x:number,z:number,yaw:number,y=2.68,red=false){
  map.signs.push({heading,sub,x,z,yaw,y,red})
}
function door(id:string,name:string,x:number,z:number,vertical:boolean,requires?:string){
  // Steel jambs remain in place even after both panels have slid open.
  for(const side of [-1,1]){
    if(vertical)solid(x,z+side*1.38,.36,.13,z<-15?.15:2.55)
    else solid(x+side*1.38,z,.13,.36,2.55)
  }
  map.objects.push({id,name,kind:'door',x,z,description:requires?'Requires the brass key from Security.':'Slide the door open.',
    requires,bounds:{x,z,w:vertical?.27:2.8,d:vertical?2.8:.27}})
}
function horizontal(z:number,x1:number,x2:number,gaps:number[]){
  let x=x1
  for(const center of gaps.sort((a,b)=>a-b)){
    wall((x+center-1.4)/2,z,center-1.4-x,.24)
    x=center+1.4
  }
  wall((x+x2)/2,z,x2-x,.24)
}
function vertical(x:number,z1:number,z2:number,at:number){
  wall(x,(z1+at-1.4)/2,.24,at-1.4-z1)
  wall(x,(z2+at+1.4)/2,.24,z2-at-1.4)
}
wall(0,37,42,.3);wall(0,-37,42,.3)
horizontal(27,-21,21,[-14,16.5])
horizontal(-27,-21,21,[0,9])
room('Reception',-9,15,9,27)
room('Security',-21,15,-9,27)
room('Triage',9,15,21,27)
room('East gallery',3,-2.5,21,2.5)
room('West gallery',-21,-2.5,-3,2.5)
room('Basement stairs',-3,-20,3,-15)
room('Basement',-3,-27,3,-20)
room('Morgue',-21,-27,-3,-15)
room('Generator room',3,-27,21,-15)
for(const i of [-1,1]){
  const west=i<0,front=west?E:W
  wall(i*21,0,.3,74)
  horizontal(15,west?-21:3,west?-3:21,[i*16])
  horizontal(2.5,west?-21:3,west?-3:21,[i*16,i*7.5])
  horizontal(-2.5,west?-21:3,west?-3:21,west?[-7.5]:[7.5,16])
  horizontal(-15,west?-21:3,west?-3:21,[])
  vertical(i*9,15,27,20)
  vertical(i*3,2.5,15,10)
  vertical(i*3,-15,-2.5,-9)
  vertical(i*12,2.5,15,7)
  if(west)vertical(-12,-15,-2.5,-9)
  else vertical(12,-15,-2.5,-10)
  vertical(i*3,-27,-15,-23)
  room(west?'Ward A':'Emergency',west?-12:3,2.5,west?-3:12,15)
  room(west?'Pharmacy':'Storage',west?-21:12,2.5,west?-12:21,15)
  room(west?'Laboratory':'Operating theatre',west?-12:3,-15,west?-3:12,-2.5)
  room(west?'Medical records':'Ward B',west?-21:12,-15,west?-12:21,-2.5)
  sign(west?'SECURITY':'TRIAGE',west?'01   •   CCTV':'02   •   ADMISSIONS',i*9,20,front)
  sign(west?'WARD A':'EMERGENCY',west?'03   •   INPATIENT':'04   •   ER',i*3,10,front,2.68,!west)
  sign(west?'LABORATORY':'SURGERY',west?'05   •   PATHOLOGY':'06   •   THEATRE',i*3,-9,front)
  sign(west?'MORGUE':'POWER',west?'B1   •   RESTRICTED':'B2   •   AUXILIARY',i*3,-23,front,2.68,true)
  sign(west?'PHARMACY':'STORAGE','SUPPLIES',i*16,2.5,N)
  sign(west?'LABORATORY':'SURGERY','STERILE AREA',i*7.5,-2.5,S)
  sign(west?'WARD A':'EMERGENCY','ADMISSIONS',i*7.5,2.5,N)
}
sign('WARD B','07   •   ISOLATION',16,-2.5,S)
sign('RECORDS','AUTHORIZED STAFF',-12,-9,E,2.68,true)
sign('BASEMENT','↓    MORGUE     /     POWER',0,-14.95,S,2.82,true)
sign('NORTH WING','←   WARDS      +      ER   →',0,14.7,S,2.86)
sign('RECEPTION','INFORMATION',0,14.7,N,2.86)
sign('EXIT','SEALED',0,26.78,N,2.6,true)
door('morgue-door','Morgue door',-3,-23,true,'brass')
door('records-door','Records vault',-12,-9,true,'brass')
door('theatre-door','Theatre door',3,-9,true)
door('triage-door','Triage door',9,20,true)
door('store-door','Supply door',16,15,false)
door('pharmacy-door','Dispensary door',-16,2.5,false)

// Small details are part of the architecture mesh, independent of furniture.
// Give them collision footprints too, without duplicating walls on the minimap.
solid(0,26.64,3.28,.55,2.51) // barricaded reception exit
solid(5.43,15.3,1.2,.26,2.65) // wall clock
for(const side of [-1,1]){
  for(const z of [-13,-5,4,13])solid(2.81*side,z,.19,.36,3.46) // column faces
  for(const z of [-11,-6,0,5,10,18,23]){
    if((z===18&&side===1)||(z===10&&side<0))continue
    solid(20.75*side,z,.38,2.78,3) // boarded windows and sills
  }
  // Follow the stair pitch with separate camera heights along the railing.
  for(let i=0;i<5;i++)solid(2.4*side,-15.5-i,.12,1.04,1.13-i*.48)
}

const height:Record<Model,number>={
  bed:1.99,stretcher:1.06,gurney:1.1,slab:1.1,surgery:1.36,locker:2.04,cupboard:2.04,
  monitor:2.28,desk:1.03,station:1.52,sink:1.28,counter:1.07,crate:1.43,
  panel:2.34,screen:2.05,chair:.88,bench:1.04,generator:3.3,archive:2.62,medicine:2.13,
  shelf:2.13,cart:1.13,vent:1.44,radiator:1.44,plant:1.25,
}
type Interaction=[MapObject['kind'],string,string,string?,number?,number?]
function prop(model:Model,x:number,z:number,yaw:number,w:number,d:number,action?:Interaction){
  const side=yaw===E||yaw===W
  const bounds:Rect={x,z,w:side?d:w,d:side?w:d}
  map.props.push({...bounds,model,yaw,object:action?.[1]})
  const top=(z<-15?-2.4:0)+(action?.[0]==='task'||w>4&&model==='counter'?Math.max(height[model],1.52):height[model])
  if(model==='chair'){
    // The overturned chair's back extends beyond its former seat.
    solid(x+.46*Math.sin(yaw),z+.46*Math.cos(yaw),1.28,1.28,top)
  }else{
    // Include the projection of handles, hinges and trays beyond the main box.
    const lip=model==='panel'?.17:model==='archive'&&z<-15?.14:
      ['locker','cupboard','counter','crate','station','monitor','sink','vent'].includes(model)?.08:0
    solid(x+lip*.5*Math.sin(yaw),z+lip*.5*Math.cos(yaw),bounds.w+(side?lip:0),bounds.d+(side?0:lip),top)
  }
  if(!action)return
  const [kind,id,name,description='',tx,tz]=action
  map.objects.push({kind,id,name,description,x,z,bounds,target:tx!=null&&tz!=null?{x:tx,z:tz}:undefined})
}
function hide(model:'locker'|'bed'|'desk'|'cupboard',x:number,z:number,yaw:number){
  const [w,d]={locker:[1.1,.7],bed:[1.16,2.32],desk:[1.75,.9],cupboard:[1.6,.72]}[model]
  prop(model,x,z,yaw,w,d,['hide','hide-'+map.objects.length,model[0].toUpperCase()+model.slice(1),'Stay quiet. A search will expose you.'])
}
// Reception and intake. Central lane left clear for the whole party.
prop('counter',-5.45,17.2,S,5.5,1.34,['clue','log','Admission ledger','The night register lists two visitors under one signature. Neither surrendered a coat.'])
sign('RECEPTION','ST. MERCY  /  ADMISSIONS',-5.5,15.19,S,2.06)
prop('station',-7,15.7,S,2,.7)
prop('bench',6.4,16,S,3.6,1)
prop('plant',3.8,16,S,.69,.69)
prop('bench',7.9,23.7,W,3.5,1)
prop('chair',4.8,24,N,.9,.8)
prop('bench',-7.9,23.8,E,3.5,1)
hide('locker',-5.25,26.34,N)
prop('medicine',5.3,26.34,N,1.9,.78)
prop('monitor',-18.4,26.1,N,3.6,1.1,['cctv','security','Security feeds','Review motion records from the ward cameras.'])
prop('station',-20.25,20,E,3,1,['key','brass','Brass key','Opens the records vault and basement morgue.'])
prop('desk',-15.5,22,N,2.8,1.1,['task','uplink','Reset CCTV uplink','Reconnected the security room recorder.'])
hide('desk',-11,26.2,N)
prop('archive',-19,15.75,S,2.2,.8)
prop('archive',-11,15.75,S,2.2,.8)
for(const i of [12,15,18])prop('stretcher',i,24.5,N,1.1,2.3)
prop('screen',13.5,24.5,E,3,.2)
hide('cupboard',20.25,22,W)
prop('counter',19.4,17,W,2.8,1.25,['clue','chart','Triage slips','A patient was transferred from Ward B after the ward was sealed.'])
// Inpatient, emergency and supplies
for(const [x,z,yaw] of [[-10.45,4.25,E],[-10.45,10,E],[-10.45,13,E],[-4.7,5.2,W],[13.65,-5,E],[13.65,-13,E],[19.35,-11,W],[19.35,-7,W]])hide('bed',x,z,yaw)
prop('screen',-10.2,11.5,S,2.9,.16)
prop('screen',19,-9,S,2.9,.16)
hide('locker',-4.5,14.35,N)
prop('station',16.3,-14.3,S,2.8,.8,['task','oxygen','Reopen oxygen line','Ward B is receiving oxygen again.'])
prop('medicine',-20.3,7,E,6,.85)
prop('medicine',-12.65,11.6,W,4.2,.8)
prop('counter',-16.5,9,S,3,.95,['clue','vial','Discarded ampoule','Only the anaesthetic drawer was forced. A second pair of gloves is still sealed.'])
hide('cupboard',-19,14.34,N)
prop('cart',-13.25,4,W,1.1,.7)
prop('stretcher',5.8,6,E,1.2,2.32)
prop('gurney',8,11,N,1.22,2.4)
prop('cart',10.85,12,W,1,.65)
prop('sink',10,3.2,S,2,.9)
hide('locker',5,14.35,N)
prop('medicine',10,14.32,N,2,.75)
for(const x of [13.4,19.7])for(const z of [4.3,10.2,13.5])prop('crate',x,z,S,1.68,1.58)
prop('shelf',16.6,8,W,4.4,1)
hide('locker',20.25,7,W)
// The sterile wing and records
prop('surgery',7.5,-8,S,1.14,2.48)
prop('cart',5.7,-7.6,E,1,.6)
prop('sink',5.9,-14.2,S,4,1)
hide('cupboard',9.8,-14.34,S)
prop('station',10.4,-3.25,N,1.9,.94,['clue','tape','Theatre recording','The theatre mic caught the service hatch scraping open just before the alarm.'])
prop('counter',-7.5,-8,S,2.4,1.5,['task','blood','Analyse blood sample','The laboratory recovered the corrupted blood panel.'])
prop('sink',-11.2,-5.6,E,3,.9)
prop('medicine',-11.2,-12.6,E,2.6,.92)
hide('desk',-6.5,-14.15,S)
hide('locker',-3.7,-5,W)
for(const x of [-19.8,-16.5,-13.5])prop('archive',x,-5,E,3.5,.9)
prop('desk',-18,-13.9,S,2,.9,['clue','files','Sealed case file','The missing orderly had master keys for both the morgue and records.'])
hide('cupboard',-20.3,-10,E)
// Service bypass: two distinct ducts connect distant, otherwise separated wings.
prop('vent',-20.5,12,E,1.55,.44,['passage','duct-a','Loose air grille','Slip into the isolation ward.',18.2,-4.4])
prop('vent',18.2,-3,N,1.55,.44,['passage','duct-b','Loose air grille','Slip into Pharmacy.',-19.2,12])
prop('vent',20.5,19,W,1.55,.44,['passage','duct-c','Service hatch','Climb down to the generator room.',19,-21])
prop('vent',20.5,-21,W,1.55,.44,['passage','duct-d','Service hatch','Climb up to Triage.',19,19])
// Basement
for(const x of [-18,-14,-10,-6])prop('archive',x,-15.9,N,3.8,1.3)
for(const x of [-17,-12,-7])prop('slab',x,-21,S,1.45,2.8)
hide('locker',-5,-26.32,N)
prop('counter',-18,-26,N,3,1,['clue','tags','Toe tags','The body in drawer 04 has two tags. One belongs to a living patient.'])
for(const x of [7,12,17])prop('generator',x,-18,S,3.3,3)
prop('panel',14,-26.3,N,2.5,.9,['task','breaker','Restore backup power','The basement generator is running.'])
hide('locker',6,-26.35,N)
prop('crate',19,-24,N,2,2)
// Main thoroughfares
prop('chair',-2.1,6.9,E,.9,.75)
prop('gurney',2,-4,N,1,2.5)
prop('cart',-10.5,1.5,N,1,.7)
prop('bench',11,-1.7,S,3,.9)
prop('plant',-20,1.5,E,.7,.7)
prop('radiator',20.42,0,W,2,.45)
for(const [x,z] of [[-4,20],[4,21],[0,25],[0,15],[0,9],[0,3],[0,-4],[0,-10],[0,-16],[0,-23],
  ...[-17,-8,8,17].flatMap(x=>[-22,-11,-5,0,6,12,20,24].filter(z=>Math.abs(x)>10||z<20).map(z=>[x,z]))]){
  const i=map.lighting.lamps.length
  map.lighting.lamps.push({x,z,red:[2,5,8,9,13,17,20,23,25,29,32,35].includes(i),flicker:i%5===0||i===4,yaw:i%2?S:E,off:i%8===3&&i>5})
}

// Two cross-routes around the original wards, joined by a maintenance shaft.
for(const side of [-1,1]){
  vertical(side*7,27,37,32)
  vertical(side*7,-37,-27,-32)
}
room('Imaging',-21,27,-7,37)
room('Recovery',-7,27,7,37)
room('Dispatch',7,27,21,37)
room('Pump room',-21,-37,-7,-27)
room('Laundry',-7,-37,7,-27)
room('Boiler room',7,-37,21,-27)
sign('IMAGING','CT   /   RECOVERY',-14,27,N)
sign('DISPATCH','AMBULANCE BAY',16.5,27,N)
sign('SECURITY','CCTV',-14,27,S)
sign('TRIAGE','ADMISSIONS',16.5,27,S)
sign('RECOVERY','OBSERVATION',-7,32,W)
sign('RECOVERY','OBSERVATION',7,32,E)
sign('LAUNDRY','←   PUMPS   /   BOILERS   →',0,-27,S)
sign('STAIRS','MAIN WARDS',0,-27,N)
sign('BOILERS','HIGH PRESSURE',9,-27,S,2.68,true)
sign('PUMPS','DRAINAGE',-7,-32,E)
sign('POWER','GENERATOR ROOM',9,-27,N)
solid(-16,34.8,3.1,1.3,3)
prop('gurney',-16,32.8,N,1,2.5)
prop('station',-10,36.2,N,3,1,['task','scan','Recover CT scan','The last scan is back online.'])
hide('locker',-19,27.8,S)
for(const x of [-4,0,4]){
  hide('bed',x,35,N)
  prop('stretcher',x,29,S,1.1,2.5)
}
prop('desk',10,28,S,3,1.1,['clue','manifest','Dispatch log','02:11 — A stretcher left Imaging for Bay 3. No ambulance was called.'])
prop('crate',14,33,N,2,2)
prop('crate',16.2,33,N,2,2)
hide('cupboard',19,36.2,N)
prop('bench',10,36,N,3,.9)
prop('vent',20.5,30,W,1.55,.44,['passage','duct-e','Maintenance shaft','Descend to the pump room.',-19,-32])
prop('vent',-20.5,-32,E,1.55,.44,['passage','duct-f','Maintenance shaft','Climb up to Dispatch.',19,30])
prop('panel',-14,-36.3,S,2.5,.9,['task','pumps','Restart drainage pumps','The basement drains are clear.'])
for(const x of [-17,-12])prop('generator',x,-29.5,N,3.3,3)
hide('locker',-9,-36,S)
prop('sink',-4,-36.2,S,4,1)
prop('shelf',4,-35,N,4.4,1)
prop('cart',-3,-30,S,1,.7)
hide('cupboard',4,-28,N)
prop('cart',2,-32,N,1,.7,['clue','linen','Laundry tag','A sheet marked Bay 3 is caught in the wheels. The hem is soaked in boiler oil.'])
for(const x of [12,16,19])solid(x,-34.5,2.6,2.6,.95)
hide('desk',17,-28,S)
prop('crate',13,-30,N,2,2)
for(const z of [-32,32]){
  for(const x of [-17,-10,-4,4,10,17])
    map.lighting.lamps.push({x,z,red:z<0&&Math.abs(x)>12,flicker:x===10,yaw:E,off:false})
}
map.audio.sources.push({x:-14,z:-33,sound:'drip'},{x:-16,z:35,sound:'ventilator'})

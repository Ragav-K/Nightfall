import type {GameMap,MapInfo,MapObject,Model} from './maps'

interface Layout {
  columns:number
  rooms:string[]
  start:number
  blocked:number[][] // Pairs of neighbouring rooms separated by a solid wall.
  key:[number,string]
  camera:number
  tasks:[number,string][]
  clues:[number,string,string][]
  shaft:[number,number]
  fog:string
  ambient:string
}
const layouts:Record<string,Layout>={
  school:{
    columns:4,start:9,rooms:[
      'Principal’s office','Library','Science lab','Workshop',
      'Class 3A','Assembly hall','Class 3B','Auditorium',
      'Canteen','School gates','Staff room','Music room'],
    blocked:[[1,2],[5,6],[6,10]],key:[10,'Office key'],camera:9,
    tasks:[[3,'Reset workshop fuse'],[7,'Test stage lights'],[1,'Restore library index'],[4,'Ring dismissal bell']],
    clues:[[2,'Lab roster','The same student signed into both classes at noon.'],[0,'Transfer form','The principal transferred an entire class to a school that never opened.'],[11,'Cue sheet','The last bell was recorded on the auditorium stage.']],
    shaft:[8,3],fog:'#101716',ambient:'#65745f'
  },
  mansion:{
    columns:3,start:7,rooms:[
      'Family archives','Attic','Tunnels',
      'Library','Ballroom','Dining hall',
      'Conservatory','Grand entrance','Study'],
    blocked:[[3,4],[5,8]],key:[8,'Estate key'],camera:6,
    tasks:[[2,'Restore cellar power'],[3,'Decode the ledger'],[5,'Set the dinner clock'],[1,'Tune the attic radio']],
    clues:[[0,'Codicil','The missing heir was written back into the will yesterday.'],[4,'Dance card','Every dance is reserved for someone buried in the garden.'],[6,'Garden plan','The rose beds conceal an entrance to the tunnels.']],
    shaft:[6,2],fog:'#180e19',ambient:'#865b52'
  },
  facility:{
    columns:4,start:14,rooms:[
      'Containment','Testing chambers','Cold storage','Server room',
      'Airlock','Decontamination','Relay station','Cooling plant',
      'Waste disposal','Control room','Isolation','Machine shop',
      'Freight lift','Equipment','Intake','Checkpoint'],
    blocked:[[1,5],[2,3],[5,6],[6,10],[8,9],[10,11],[13,14]],key:[9,'Containment badge'],camera:15,
    tasks:[[7,'Reboot coolant grid'],[3,'Restore server backup'],[1,'Stop the test cycle'],[8,'Purge waste lines'],[10,'Seal isolation vents'],[12,'Release lift brakes']],
    clues:[[0,'Incident report','The specimen was already gone before the containment breach.'],[6,'Signal log','An intake badge sent shutdown commands from inside the relay.'],[4,'Pressure log','The inner door opened during the blackout.']],
    shaft:[12,3],fog:'#040d1d',ambient:'#466d88'
  },
  prison:{
    columns:3,start:13,rooms:[
      'Escape tunnels','Cell blocks','Watchtower',
      'Laundry','North yard','Infirmary',
      'Cell block B','Yard','Guard room',
      'Mess hall','Processing','Workshop',
      'Visitation','Intake','Transport'],
    blocked:[[1,4],[3,4],[5,8],[6,7],[10,11],[9,12]],key:[8,'Guard keys'],camera:10,
    tasks:[[11,'Start workshop generator'],[2,'Power the searchlight'],[3,'Drain laundry sump'],[6,'Reset cell locks'],[14,'Disable van alarm']],
    clues:[[0,'Tunnel tally','There are thirteen sets of initials beside twelve bunks.'],[9,'Meal count','An extra tray went to the guard room every night.'],[12,'Visitor pass','The van driver visited under a prisoner’s name.']],
    shaft:[1,14],fog:'#151310',ambient:'#796c55'
  }
}

export function buildLocation(info:MapInfo):GameMap{
  const plan=layouts[info.id],cols=plan.columns
  const width=cols*12,depth=plan.rooms.length/cols*12
  const rooms=plan.rooms.map((name,i)=>({name,x:6-width/2+i%cols*12,z:6-depth/2+Math.floor(i/cols)*12,w:12,d:12}))
  const {x:sx,z:sz}=rooms[plan.start]
  const m:GameMap={...info,width,depth,rooms,environment:'interior',meeting:{x:sx,z:sz},
    spawns:Array.from({length:12},(_,i)=>({x:sx+(i%4-1.5)*1.2,z:sz+(Math.floor(i/4)-1)*1.3})),
    walls:[],wallTrim:.07,objects:[],obstacles:[],props:[],signs:[],restricted:[rooms[0].name],
    lighting:{lamps:[],fog:plan.fog,ambient:plan.ambient},audio:{ambience:info.id,sources:[]}}
  const wall=(x:number,z:number,w:number,d:number)=>m.walls.push({x,z,w,d})
  for(const s of [-1,1]){
    wall(s*width/2,0,.3,depth)
    wall(0,s*depth/2,width,.3)
  }
  function divide(i:number,j:number,vertical:boolean){
    const x=(rooms[i].x+rooms[j].x)/2,z=(rooms[i].z+rooms[j].z)/2
    const segment=(offset:number,len:number)=>vertical?wall(x,z+offset,.26,len):wall(x+offset,z,len,.26)
    if((i===0&&vertical===false)||plan.blocked.some(([a,b])=>a===i&&b===j)){
      segment(0,12)
      return
    }
    for(const s of [-1,1]){
      segment(s*3.7,4.6)
      m.signs.push({x,z,y:2.87,yaw:vertical?s*Math.PI/2:s<0?Math.PI:0,
        heading:rooms[s>0?i:j].name.toUpperCase(),sub:info.name.toUpperCase(),red:i===0})
    }
    if(i===0||j===plan.start||i===plan.start&&vertical){
      m.objects.push({id:'gate-'+i+'-'+j,kind:'door',x,z,name:rooms[i].name+' gate',
        requires:i===0?'access':undefined,description:i===0?'Find '+plan.key[1]+' in '+rooms[plan.key[0]].name+'.':'Slide open.',
        bounds:{x,z,w:vertical?.28:2.8,d:vertical?2.8:.28}})
      for(const s of [-1,1])m.obstacles.push({x:x+(vertical?0:s*1.38),z:z+(vertical?s*1.38:0),w:vertical?.36:.13,d:vertical?.13:.36,top:2.55})
    }
  }
  function place(i:number,dx:number,dz:number,model:Model,w:number,d:number,top:number,
    action?:Pick<MapObject,'id'|'kind'|'name'|'description'|'target'>){
    const x=rooms[i].x+dx,z=rooms[i].z+dz
    const bounds={x,z,w,d}
    m.props.push({...bounds,model,yaw:dz>0?Math.PI:0,object:action?.id})
    m.obstacles.push({x,z,w:w+.18,d:d+.18,top})
    if(action)m.objects.push({...action,x,z,bounds})
  }
  rooms.forEach(({x,z,name},i)=>{
    if(i%cols!==cols-1)divide(i,i+1,true)
    if(i+cols<rooms.length)divide(i,i+cols,false)
    for(const s of [-1,1])m.lighting.lamps.push({x:x+s*2.8,z,red:i===0||i%5===3&&s===1,flicker:i%3===1&&s===-1})
    const cabinet=info.id==='mansion'?'cupboard':'locker'
    place(i,4.4,5,cabinet,1.45,.8,2.1,{id:'hide-'+i,kind:'hide',name:cabinet==='locker'?'Locker':'Cupboard',description:'Hide quietly inside.'})
    if(i===plan.key[0])place(i,-3.5,-5,'desk',3,1,1.15,{id:'access',kind:'key',name:plan.key[1],description:'Unlocks '+rooms[0].name+'.'})
    else if(i===plan.camera)place(i,-3.5,-5,'monitor',3,1,2.4,{id:'security',kind:'cctv',name:'CCTV',description:'Check recent sightings.'})
    else if(/Library|archives|Study|Server|Equipment/.test(name))place(i,-3.5,-5,'archive',3.4,1,2.7)
    else if(/Cell|Infirmary/.test(name))place(i,-3.5,-4,'bed',1.3,2.5,2)
    else if(/plant|Machine|Relay|Workshop/.test(name))place(i,-3.5,-4,'generator',3.3,3,3.3)
    else place(i,-3.5,-5,'bench',3,.9,1.1)
    if(i!==plan.start){
      const side=i%2?1:-1
      if(info.id==='school'||info.id==='mansion')place(i,side*2.65,-1.9,'desk',2,1,1.1)
      else place(i,side*2.8,-2,'crate',1.7,1.7,1.5)
      if(i%3!==1)place(i,-side*3,2.25,info.id==='mansion'?'plant':'bench',2,1,1.4)
    }
  })
  plan.tasks.forEach(([i,name],k)=>{
    place(i,3.5,-5,info.id==='mansion'?'station':'panel',2.5,.9,2.35,
      {id:k?'task-'+k:'breaker',kind:'task',name,description:name+' — complete.'})
    m.audio.sources.push({x:rooms[i].x+3.5,z:rooms[i].z-5,sound:k%2?'ventilator':'electrical'})
  })
  for(const [i,name,description] of plan.clues)place(i,-3.5,5,'desk',3,1.1,1.1,{id:'clue-'+i,kind:'clue',name,description})
  for(const i of plan.shaft){
    const dest=rooms[plan.shaft.find(j=>j!==i)!]
    place(i,2.45,5.35,'vent',1.55,.44,1.5,{id:'shaft-'+i,kind:'passage',name:'Passage to '+dest.name,
      description:'Cross to '+dest.name+'.',target:{x:dest.x+2.45,z:dest.z+4}})
  }
  return m
}

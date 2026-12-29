import type {Painter} from './paint'

export const canvas=0x354040,webbing=0x242a2b,rubber=0x191e20,brass=0xa88b5c,
  steel=0x89918d,hide=0x584839,denim=0x3b4147

export function shade(c:number,k:number){
  return ((c>>16)*k<<16)|((c>>8&255)*k<<8)|((c&255)*k|0)
}

/** The rear silhouette is the player's main view. Layer a canvas satchel, side kit, reflective tab and rolled blanket. */
export function pack(b:Painter,id:number,dye:number){
  const cloth=[0x4b5046,0x414e53,0x585048,0x454749,0x5c4431,0x594836,0x3c5352,0x495032,0x644a38,0x2b3d52,0x474043,0x4b353e][id]
  const trim=shade(cloth,.72)
  b.pad(0,.328,.164,.347,.444,.128,webbing)
  b.pad(0,.334,.204,.333,.424,.16,cloth)
  b.pad(0,.42,.255,.325,.147,.085,trim)
  b.pad(0,.425,.256,.338,.125,.094,cloth)
  b.box(0,.475,.301,.197,.014,.007,webbing)
  b.box(-.066,.469,.309,.018,.035,.009,steel,7,0,0,-.41)
  b.pad(0,.272,.278,.253,.183,.067,trim)
  b.pad(0,.279,.288,.239,.166,.065,cloth)
  b.box(0,.328,.32,.205,.014,.01,webbing)
  b.box(.067,.319,.328,.013,.038,.008,brass,7,0,0,.27)
  b.box(0,.269,.324,.122,.063,.009,webbing)
  b.box(0,.268,.33,.109,.05,.006,dye)
  if(id<4)for(const i of [-1,0,1])b.box(.023*i,.268,.335,.011,.034,.004,0xd3cbbc,6,0,0,.36)
  else for(const s of [-1,1]){
    const angle=(id-4)*Math.PI/8
    b.box(.019*s,.268,.335,.009,.031,.004,0xd3cbbc,6,0,0,s*angle)
    if(id===6||id===9)b.box(.117*s,.408,.316,.034,.019,.005,0xc8c09a,6)
  }
  b.box(0,.207,.321,.201,.016,.007,webbing)
  for(const s of [-1,1]){
    b.box(s*.118,.404,.302,.034,.178,.017,hide,7)
    b.box(s*.118,.375,.315,.041,.045,.012,webbing,7)
    b.box(s*.118,.376,.322,.031,.021,.006,steel,7)
    b.box(s*.118,.455,.313,.031,.013,.004,brass,7)
    b.box(s*.054,.553,.212,.019,.065,.026,webbing)
    for(const h of [.20,.26,.32])b.box(s*.149,h,.282,.026,.022,.014,trim)
  }
  b.box(0,.58,.213,.124,.017,.027,webbing)
  // The radio and bottle are cosmetic gear, shared across roles.
  b.pad(-.179,.329,.208,.081,.162,.101,rubber,7)
  b.cyl(-.192,.481,.203,.012,.195,.012,rubber,7,0,0,.063)
  b.cyl(-.162,.42,.23,.022,.036,.022,steel,7)
  for(let i=0;i<4;i++)b.box(-.179,.341+i*.012,.261,.052,.005,.006,canvas)
  b.box(-.188,.316,.26,.017,.009,.005,0xda8333,4)
  b.cyl(.176,.285,.196,.084,.182,.088,steel,7)
  b.cyl(.176,.386,.196,.057,.037,.059,webbing,7)
  b.cyl(.176,.259,.196,.092,.109,.096,trim)
  for(const s of [-1,1])b.box(s*.178,.284,.248,.086,.031,.027,webbing)
  b.at(0,.135,.248,0,()=>{
    b.cyl(0,0,0,.109,.363,.114,canvas,6,0,0,Math.PI*.5)
    for(const s of [-1,1]){
      b.cyl(.113*s,0,0,.114,.031,.12,hide,7,0,0,Math.PI*.5)
      b.cyl(.182*s,0,0,.061,.004,.064,trim,6,0,0,Math.PI*.5)
      b.box(.113*s,0,.061,.034,.016,.008,brass,7)
    }
  },0,-.028)
}

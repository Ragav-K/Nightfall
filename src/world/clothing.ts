import * as T from 'three'

// Successive cloth cross sections, in metres. The lengthwise coordinate
// on sleeves and trousers is a fraction of the live joint-to-joint span.
type Section=[height:number,width:number,depth:number,offset:number,value?:number]
function garment(profile:Section[],creases:number,tailored=false){
  const pos:number[]=[],color:number[]=[],index:number[]=[]
  const count=tailored?36:20
  for(const [j,[y,w,d,z,value=1]] of profile.entries()){
    for(let i=0;i<count;i++){
      const theta=i*Math.PI*2/count
      const a=Math.sin(theta),b=-Math.cos(theta)
      const edge=Math.sign(a)*Math.pow(Math.abs(a),tailored?.86:.96)
      const depth=Math.sign(b)*Math.pow(Math.abs(b),tailored?.88:.96)
      // Cloth gathers in alternating diagonal folds above the elastic hem,
      // cuffs and knee. Dye is shaded in the valleys, brightest on the ridge.
      const fold=Math.sin(theta*2+.2+y*17)*.45+Math.sin(theta*5+y*9)*.32+Math.sin(theta*3-9*y)*.23
      const amp=creases*Math.min(1,j/2,(profile.length-1-j)/2)
      const scale=1+amp*fold
      const h=y+amp*(tailored?.049:.17)*Math.sin(3*theta+Math.cos(y*14))
      pos.push(w*.5*edge*scale,h,z+d*.5*depth*scale)
      const seam=Math.abs(a)>.994?.76:1
      const weave=.965+.035*Math.cos(5*theta+y*22)
      const light=value*(1+fold*amp*1.24)*seam*weave
      color.push(light,light,light)
      const u=j*count+i,v=j*count+(i+1)%count
      if(j>0)index.push(u-count,u,v-count,v-count,u,v)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(color,3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

export const jacket=()=>garment([
  [.014,.02,.02,0,.4],[.022,.364,.271,0,.52],[.029,.373,.284,0,.62],[.061,.372,.287,0,.65],
  [.066,.372,.286,0,.48],[.075,.393,.297,.002,.91],[.096,.394,.302,.005,1],
  [.128,.374,.29,.009,.9],[.136,.363,.28,.007,.78],[.148,.376,.297,.004,1],
  [.178,.359,.287,.006,.97],[.204,.348,.273,.008,.87],[.223,.36,.28,.006,1],
  [.268,.362,.279,.004,1],[.315,.381,.285,0,.94],[.334,.397,.289,-.004,1],
  [.394,.417,.298,-.007,1],[.463,.433,.302,0,1],[.497,.462,.294,.008,.99],
  [.531,.442,.268,.012,.97],[.55,.373,.245,.009,.91],[.568,.292,.225,.003,.72],
  [.585,.206,.2,0,.54],[.603,.07,.07,0,.45]
],.046,true)

export const seat=()=>garment([
  [-.115,.11,.124,.018,.58],[-.091,.286,.205,.024,.73],[-.047,.361,.282,.025,.9],
  [.014,.371,.294,.016,.94],[.066,.356,.268,.008,.75],[.118,.308,.244,0,.53],[.127,.02,.02,0,.46]
],.038,true)

export function stormCollar(){
  const shape=garment([
    [.518,.19,.183,.01,.57],[.535,.258,.258,0,.69],
    [.553,.28,.26,.006,.98],[.577,.265,.257,.006,.86],
    [.601,.273,.262,.009,1],[.617,.278,.245,.011,.87],
    [.624,.263,.234,.009,.98],[.625,.235,.218,.011,.52],
    [.622,.219,.204,.007,.29],[.59,.158,.151,0,.21],[.55,.096,.098,0,.22]
  ],.076,true)
  const pos=shape.getAttribute('position')
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    // Raised at the nape, falling into a shallow V below the chin.
    const drop=Math.max(0,-z)*Math.exp(-((x/.052)**2))
    pos.setY(i,y+z*.207-.54*drop*Math.min(1,(y-.515)*13))
  }
  shape.computeVertexNormals()
  return shape
}

export const thigh=()=>garment([
  [-1.14,.056,.052,0,.57],[-1.075,.132,.138,.004,.7],[-1,.144,.158,.003,.84],
  [-.946,.146,.166,.002,1],[-.885,.149,.172,.003,.96],[-.868,.145,.163,.008,.73],
  [-.83,.161,.178,.005,1],[-.797,.155,.176,.002,.9],[-.742,.163,.186,.001,1],
  [-.682,.157,.18,.004,.93],[-.565,.168,.19,.002,1],[-.445,.18,.206,0,1],
  [-.275,.189,.235,.004,.98],[-.127,.191,.242,.005,.87],[.02,.184,.226,.007,.68],
  [.115,.154,.167,.006,.52],[.19,.031,.04,0,.45]
],.049)

export const shin=()=>garment([
  [-.89,.075,.08,0,.6],[-.81,.115,.13,.005,.66],[-.785,.128,.144,.005,.72],
  [-.75,.135,.15,.003,1],[-.722,.13,.142,.005,.86],[-.674,.129,.148,.004,.98],
  [-.64,.123,.139,.005,.81],[-.59,.131,.146,.007,.96],[-.497,.133,.154,.012,1],
  [-.382,.141,.165,.014,1],[-.304,.148,.169,.013,1],[-.237,.148,.164,.009,.94],
  [-.186,.143,.161,.007,.74],[-.148,.152,.162,.005,1],[-.107,.145,.149,0,.79],
  [-.068,.149,.16,0,.96],[.0,.15,.157,0,1],[.087,.124,.126,0,.9],[.154,.06,.06,0,.73]
],.058)

export const sleeve=()=>garment([
  [-1.135,.052,.051,0,.46],[-1.07,.123,.127,0,.73],[-.984,.133,.141,0,.8],
  [-.95,.139,.151,0,1],[-.896,.134,.147,.003,.89],[-.87,.129,.138,.007,.76],
  [-.803,.14,.155,.004,1],[-.756,.139,.147,.002,.86],[-.674,.142,.159,0,1],
  [-.531,.149,.16,0,1],[-.28,.154,.168,0,.98],[-.11,.163,.173,0,.98],
  [.002,.163,.169,0,1],[.103,.15,.156,.005,.97],[.179,.124,.122,.004,.95],
  [.222,.083,.086,0,.91],[.236,.012,.012,0,.84]
],.056)

export const forearm=()=>garment([
  [-.937,.052,.054,0,.46],[-.879,.092,.097,0,.61],[-.786,.103,.11,0,.64],
  [-.764,.126,.131,.001,.85],[-.723,.134,.136,.002,1],[-.682,.127,.131,.001,.84],
  [-.629,.12,.125,.002,.76],[-.581,.128,.137,.001,1],[-.532,.127,.129,.004,.85],
  [-.471,.131,.139,.003,1],[-.388,.134,.144,.004,.98],[-.281,.142,.148,.002,.98],
  [-.235,.14,.144,0,.86],[-.16,.143,.151,0,1],[-.085,.14,.14,0,.82],
  [.003,.14,.142,0,.86],[.11,.113,.117,0,.77],[.18,.061,.064,0,.54]
],.064)

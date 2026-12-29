import * as T from 'three'

// One broad shadow under the body, plus small contact shadows under the
// feet. The soft toe and heel impressions dissipate during swing.
export class GroundShadows {
  private matrix=new T.Matrix4()
  private position=new T.Vector3()
  private rotation=new T.Quaternion()
  private angles=new T.Euler()
  private scale=new T.Vector3()
  private color=new T.Color()
  private mesh=new T.InstancedMesh(new T.PlaneGeometry(),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 positionUV;
      varying float opacity;
      void main(){
        positionUV=uv;
        opacity=instanceColor.r;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 positionUV;
      varying float opacity;
      void main(){gl_FragColor=vec4(.008,.011,.013,opacity*(1.-smoothstep(.03,.5,length(positionUV-.5))));}
    `
  }),36)
  constructor(scene:T.Scene){
    this.mesh.frustumCulled=false
    this.mesh.setColorAt(0,this.color)
    scene.add(this.mesh)
  }
  reset(){this.mesh.count=0}
  private shadow(x:number,y:number,z:number,yaw:number,w:number,d:number,opacity:number){
    this.position.set(x,y,z)
    this.rotation.setFromEuler(this.angles.set(-Math.PI/2,yaw,0,'YXZ'))
    this.scale.set(w,d,1)
    this.matrix.compose(this.position,this.rotation,this.scale)
    this.mesh.setMatrixAt(this.mesh.count,this.matrix)
    this.mesh.setColorAt(this.mesh.count++,this.color.setScalar(opacity))
  }
  body(x:number,y:number,z:number,alpha=1){
    this.shadow(x,y+.018,z,0,1.32,1.08,.64*alpha)
  }
  boot(x:number,y:number,z:number,yaw:number,lift:number,alpha=1){
    const weight=Math.max(0,1-lift/.158)
    if(!weight)return
    this.shadow(x-.038*Math.sin(yaw),y+.022,z-.038*Math.cos(yaw),yaw,.27,.49,.79*weight*alpha)
  }
  upload(){
    this.mesh.instanceMatrix.needsUpdate=true
    this.mesh.instanceColor!.needsUpdate=true
  }
  dispose(){
    this.mesh.removeFromParent()
    this.mesh.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

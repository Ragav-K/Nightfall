import {launch} from './launch.mjs'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'
import sharp from 'sharp'
import {characterNames} from '../shared/characters.ts'

// Render the same rig as the character editor, at a fixed angle and light.
const {outputFiles}=await build({stdin:{resolveDir:process.cwd(),contents:`
  import * as T from 'three'
  import {MapManager} from './shared/maps'
  import {makeMaterial,Painter} from './src/world/paint'
  import {survivor} from './src/world/survivor'
  import {idlePose} from './src/world/motion'
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(25,1,.03,4)
  camera.position.set(0,1.64,.975)
  camera.lookAt(0,1.60,0)
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
  renderer.setSize(384,384)
  const brush=new Painter(scene,makeMaterial(MapManager.get('hospital'),true),true)
  window.portrait=avatar=>{
    const color=['#86504a','#3b7472','#7b7150','#53607b','#535e42','#895a3b'][avatar%6]
    renderer.setClearColor(0x202c30)
    brush.reset()
    brush.at(0,0,0,Math.PI+(avatar%2?-.32:.32),()=>survivor(brush,{avatar,color},0,0,0,1.8,idlePose()))
    brush.upload()
    renderer.render(scene,camera)
    return renderer.domElement.toDataURL().split(',')[1]
  }
`},bundle:true,write:false})
await mkdir('public/cast',{recursive:true})
const browser=await launch()
try{
  const page=await browser.newPage()
  await page.addScriptTag({content:outputFiles[0].text})
  for(const id of characterNames.keys()){
    const result=await page.evaluate(i=>window.portrait(i),id)
    await sharp(Buffer.from(result,'base64')).resize(192).webp({quality:92}).toFile('public/cast/'+id+'.webp')
  }
  console.log(characterNames.length,'portraits rendered')
}finally{await browser.close()}

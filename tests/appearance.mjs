import {characterNames} from '../shared/characters.ts'
import assert from 'node:assert/strict'
import {launch,button,output} from './launch.mjs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import express from 'express'
import {attach} from '../server/transport.ts'
import {History} from '../server/history.ts'
import sharp from 'sharp'

const http=createServer(express().use(express.static('dist')))
const io=attach(http,new History(true))
http.listen(0,'127.0.0.1')
await once(http,'listening')
let browser
const errors=[]
try{
  browser=await launch()
  const page=await browser.newPage({viewport:{width:1200,height:800},deviceScaleFactor:1.6})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto('http://127.0.0.1:'+http.address().port)
  await button(page,'Character').click()
  const canvas=page.locator('.nf-tryon canvas')
  await canvas.waitFor()
  const frame=async (name)=>{
    await page.waitForTimeout(420)
    const png=await canvas.screenshot({timeout:10000})
    const data=await sharp(png).stats()
    assert.ok(data.channels[0].stdev>12,'Preview should show a lit model')
    await sharp(png).jpeg({quality:94}).toFile(output+'/'+name+'.jpg')
  }
  await frame('standing')
  await canvas.press('ArrowLeft')
  await canvas.press('ArrowLeft')
  await page.getByTitle('Close-up').click()
  for(const name of characterNames){
    await page.getByTitle(name,{exact:true}).click()
    await frame('face-'+name)
  }
  await page.getByTitle('Reset view').click()
  for(let i=0;i<6;i++)await canvas.press('ArrowRight')
  for(const name of ['Walk','Run','Crouch']){
    await page.getByTitle('Cycle movement').click()
    await button(page,name).waitFor()
    await frame('side-'+name)
  }
  assert.deepEqual(errors,[])
  console.log('All twelve portraits, rotation, reset and three movement modes rendered.')
}finally{
  await browser?.close()
  await io.close()
}

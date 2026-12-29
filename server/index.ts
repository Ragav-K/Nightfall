import express from 'express'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { attach } from './transport'

const app = express()
const server = createServer(app)
attach(server)
app.get('/health',(_,res) => { res.json({ok:true}) })
if (process.argv.includes('--production')) {
  app.use(express.static('dist'))
  app.get('/{*path}',(_,res) => { res.sendFile(resolve('dist/index.html')) })
} else {
  const { createServer: createVite } = await import('vite')
  const vite = await createVite({
    server:{
      middlewareMode:true,
      hmr:{server},
      fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.nightfall/**','**/server/**']},
    },
  })
  app.use(vite.middlewares)
}

const port = Number(process.env.PORT || 5173)
const host = process.env.HOST || '127.0.0.1'
server.listen(port,host,() => console.log('Nightfall listening on http://' + host + ':' + port))

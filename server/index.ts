import express from 'express'
import { createServer } from 'node:http'
import { attach } from './transport'

const app = express()
const server = createServer(app)
attach(server)
app.get('/health',(_,res) => { res.json({ok:true}) })
if (process.argv.includes('--production')) {
  // Vite fingerprints bundled JS, CSS and fonts. Keep the HTML and unversioned
  // artwork revalidatable so a deploy never pins a player to an old build.
  app.use('/assets',express.static('dist/assets',{immutable:true,maxAge:'1y'}))
  app.use(express.static('dist'))
  // Invites use /?room=CODE. Missing scripts must return 404, not index.html.
  app.use((_,res)=>{res.status(404).type('text').send('Not found')})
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

import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { runLocal, readLocal } from './lib/rehearsal.mjs'
import { verifyEvidence } from './lib/evidence.mjs'
import { currentReport } from './lib/report.mjs'
import { verifyReplay } from './lib/replay-evidence.mjs'

const base=new URL('./',import.meta.url)
const assets=new Map([
  ['/', ['public/index.html','text/html']],
  ['/app.js',['public/app.js','text/javascript']],
  ['/style.css',['public/style.css','text/css']],
  ['/knit.css',['public/knit.css','text/css']],
  ['/wool.svg',['public/wool.svg','image/svg+xml']],
  ['/village.svg',['public/village.svg','image/svg+xml']],
  ['/workshop.js',['public/workshop.js','text/javascript']],
  ['/holiday.js',['public/holiday.js','text/javascript']],
  ['/patchmas.svg',['public/patchmas.svg','image/svg+xml']],
  ['/sweater.js',['public/sweater.js','text/javascript']],
  ['/replay.js',['public/replay.js','text/javascript']],
  ['/api/recording',['data/recorded.json','application/json']]
])

export function server(folder=fileURLToPath(new URL('.state',base))) {
  let running=false
  return http.createServer(async (req,res)=>{
    const send=(status,body,type='application/json')=>{
      res.writeHead(status,{
        'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
        'Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
        'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'
      })
      res.end(typeof body==='string'||Buffer.isBuffer(body)?body:JSON.stringify(body))
    }
    const host='127.0.0.1:'+req.socket.localPort
    if (req.headers.host!==host || (req.headers.origin && req.headers.origin!=='http://'+host)) {
      return send(403,{error:'Loopback requests only'})
    }
    try {
      if (req.url==='/api/replay') {
        if(req.method!=='GET') return send(405,{error:'Read-only sequential replay'})
        const data=await readFile(new URL('data/fly-replay.shared.json',base),'utf8')
        return send(200,verifyReplay(JSON.parse(data)))
      }
      if (req.url==='/api/report') {
        if(req.method!=='GET') return send(405,{error:'Read-only upgrade report'})
        return send(200,await currentReport())
      }
      if (req.url==='/api/restore') {
        if(req.method!=='GET') return send(405,{error:'Read-only Fly receipt'})
        try {
          const original=await readFile(new URL('data/fly-restore.json',base),'utf8')
          return send(200,verifyEvidence(JSON.parse(original)))
        } catch(error) {
          if(error.code!=='ENOENT')throw error
        }
        const receipt=await readFile(new URL('data/fly-restore.shared.json',base),'utf8')
        return send(200,verifyEvidence(JSON.parse(receipt),{shared:true}))
      }
      if (req.method==='GET' && assets.has(req.url)) {
        const [path,type]=assets.get(req.url)
        return send(200,await readFile(new URL(path,base)),type)
      }
      if (req.url!=='/api/demo') return send(404,{error:'No such route'})
      if (req.method==='GET') return send(200,await readLocal(folder))
      if (req.method!=='POST') return send(405,{error:'Unsupported request'})
      if (req.headers.origin!=='http://'+host || req.headers['x-lab-mode']!=='local' ||
          req.headers['transfer-encoding'] || Number(req.headers['content-length']||0)!==0) {
        return send(403,{error:'The local demo accepts no input'})
      }
      if (running) return send(409,{error:'A local run is already in progress'})
      running=true
      try { return send(201,await runLocal(folder)) } finally { running=false }
    } catch (e) {
      console.error(e.message)
      if(req.url==='/api/replay') return send(500,{error:'The saved sequential replay could not be verified.'})
      if(req.url==='/api/report') return send(500,{error:'Could not assess the saved version evidence.'})
      if(req.url==='/api/restore') return send(500,{error:'The saved Fly receipt could not be verified.'})
      send(500,{error:'The local state could not be verified. Start a new demo to create a clean copy.'})
    }
  })
}
if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const port=Number(process.env.PORT||4317)
  const app=server()
  app.listen(port,'127.0.0.1',()=>console.log('Patchmas · Agent Upgrade Lab · http://127.0.0.1:'+app.address().port))
}

// A private owner-side front end to flyctl's loopback TCP tunnel. A relay
// can wake the Sprite before its Node service is ready. Only retry GETs.
import http from 'node:http'
import { spawn } from 'node:child_process'
import { setTimeout as pause } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { launchMode, liveSession } from './live.mjs'
import { readProgress } from './progress.mjs'

const host='127.0.0.1:4318'
const port=14318

function sendToTunnel(path,method,headers) {
  return new Promise((resolve,reject)=>{
    const req=http.request({hostname:'127.0.0.1',port,path,method,headers,agent:false,
      signal:AbortSignal.timeout(18000)},res=>{
      const chunks=[]
      res.on('data',chunk=>chunks.push(chunk))
      res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}))
      res.on('error',reject)
    })
    req.on('error',reject)
    req.end()
  })
}

export function reviewServer(tunnel=sendToTunnel,delay=pause,live=null) {
  let deciding=false
  async function read(path,headers) {
    for(let i=0;;i++) {
      try { return await tunnel(path,'GET',headers) }
      catch(error) {
        if(i>=3 || !['ECONNRESET','ECONNREFUSED','EPIPE'].includes(error.code)) throw error
        await delay(400*(i+1))
      }
    }
  }
  return http.createServer(async(req,res)=>{
    const send=(code,body)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff'})
      res.end(JSON.stringify(body))}
    const reject=(code,text)=>send(code,{error:text})
    const h=req.headers
    const post=req.method==='POST'
    const launch=live && req.url==='/api/live/start'
    const decision=/^\/api\/rudy\/(approve|hold)$/.test(req.url)
    const asset=/^\/(?:[a-z-]+\.(?:js|css|svg)|api\/(?:context|report|recording|restore|replay|rudy))?$/.test(req.url)
    if(h.host!==host || (h.origin && h.origin!=='http://'+host) || h['transfer-encoding'] ||
      Number(h['content-length']??0)!==0) return reject(403,'Loopback only')
    if(live && req.method==='GET' && req.url==='/api/live')return send(200,live.snapshot())
    if(!(post&&(decision||launch)) && !(req.method==='GET'&&asset)) return reject(405,'Unavailable')
    if(post && (h.origin!=='http://'+host || h['x-lab-mode']!=='local' ||
        !/^[a-f0-9-]{36}$/.test(h['x-rudy-run']??''))) return reject(403,'Missing review context')
    try {
      let reply
      if(post) {
        if(deciding || live?.snapshot().status==='running')return reject(409,'A rehearsal or decision is already in progress.')
        if(launch && live.snapshot().planning && live.snapshot().status!=='idle'){
          return reject(409,'This OpenAI launch has already been used. Restart the owner relay to run again.')
        }
        const ready=await read('/api/context',{host})
        if(ready.status!==200 || JSON.parse(ready.body).fly!==true) return reject(503,'Rudy is not ready')
        if(deciding || live?.snapshot().status==='running')return reject(409,'A rehearsal or decision is already in progress.')
        if(launch) {
          const job=live.start(h['x-rudy-run'])
          return job?send(202,job):reject(409,'This launch is stale. Reload the latest run.')
        }
        const decisionHeaders={host,origin:h.origin,'x-lab-mode':'local','x-rudy-run':h['x-rudy-run']}
        if(h['x-patchmas-box']==='decision')decisionHeaders['x-patchmas-box']='decision'
        deciding=true
        try { reply=await tunnel(req.url,'POST',decisionHeaders) }
        finally { deciding=false }
      } else reply=await read(req.url,{host})
      if(live && req.url==='/api/context' && reply.status===200 && JSON.parse(reply.body).fly===true){
        return send(200,{fly:true,live:true})
      }
      if(live && req.url==='/api/rudy' && reply.status===200) {
        const run=JSON.parse(reply.body)
        const timeline=await readProgress(run)
        if(timeline)return send(200,{...run,timeline})
      }
      const headers={...reply.headers}
      for(const key of ['connection','keep-alive','transfer-encoding']) delete headers[key]
      res.writeHead(reply.status,headers)
      res.end(reply.body)
    } catch {
      reject(503,launch?'Launch status is uncertain. Reload to check progress.':
        post?'Check the latest receipt before making another decision.':'Rudy could not be reached. Reload to reconnect.')
    }
  })
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const [mode,controllerId,...flags]=process.argv.slice(2)
  const options=launchMode(mode===undefined?[]:[mode,...flags])
  const live=options.live?liveSession(controllerId,undefined,options.planning):null
  const relay=reviewServer(sendToTunnel,pause,live)
  const proxy=spawn('flyctl',['sprites','proxy','-o','personal','-s','patchmas-rudy',port+':4318'],{stdio:'inherit'})
  relay.on('error',e=>{console.error(e.message);proxy.kill()})
  proxy.on('exit',code=>{relay.close();process.exitCode=code??0})
  for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>{relay.close();proxy.kill()})
  relay.listen(4318,'127.0.0.1',()=>console.log('Private Fly review · http://'+host+'/#rudy'))
}

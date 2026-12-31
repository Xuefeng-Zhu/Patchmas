import http from 'node:http'
import {pathToFileURL} from 'node:url'
import {createJudge} from '../lib/judge-service.mjs'

// Internal TCP service reached through a single named Sprite grant. No public
// URL, owner routes, request forwarding or arbitrary inputs.
export function judgeServer(dispatch){
  return http.createServer({headersTimeout:5000,requestTimeout:10000,maxHeaderSize:4096},async(req,res)=>{
    function send(code,data){
      res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store','Connection':'close'})
      res.end(JSON.stringify(data))
    }
    if(req.method==='GET' && req.url==='/ready')return send(200,{ready:true})
    if(req.method!=='POST' || !['/reserve','/plan','/finish'].includes(req.url) ||
       req.headers['content-type']!=='application/json' || req.headers['transfer-encoding'] ||
       !(Number(req.headers['content-length'])<=200))return send(400,{error:'invalid'})
    try{
      let text=''
      for await(const chunk of req)text+=chunk
      const {status,body}=await dispatch(req.url,JSON.parse(text))
      send(status,body)
    }catch{
      console.warn('Judge operation stopped',req.url)
      send(503,{error:'unavailable'})
    }
  })
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const root='/home/sprite/patchmas-judge-state'
  judgeServer(createJudge({root})).listen(4319,'0.0.0.0')
}

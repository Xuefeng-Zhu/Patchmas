// An in-process HTTP stand-in. Only known fixture data is accepted. It never starts
// a child process, opens a socket or evaluates anything received as a command.
import { isDeepStrictEqual } from 'node:util'
import { FILE, API_VERSION } from './sprites.mjs'
import { loadJSON, saveJSON, assertFixture, names } from './state.mjs'

const json = (x,status=200) => Response.json(x,{status})
const stream = events => new Response(events.map(e=>JSON.stringify(e)).join('\n')+'\n',
  {headers:{'content-type':'application/x-ndjson'}})
const failed = (status=400) => json({error:'Unsupported local request'},status)
const org='local-simulation'

export class SimulatedSprites {
  constructor(folder,run) {
    this.folder=folder
    this.run=run
    this.allowed=names(run)
    this.organization=org
    this.trace=[]
  }
  async load() {
    try { return await loadJSON(this.folder,'disk') }
    catch (error) { if (error.code!=='ENOENT') throw error }
    return {sprites:{},checkpoints:{}}
  }
  fetch=async (input,init={}) => {
    const req=new Request(input,init)
    const url=new URL(req.url)
    if (url.origin!=='https://api.sprites.dev' || req.headers.get('Sprites-Api-Version')!==API_VERSION ||
        req.headers.has('Authorization')) return failed(403)
    const match=url.pathname.match(/^\/v1\/sprites(?:\/([a-z0-9-]+)(\/.*)?)?$/)
    if (!match) return failed()
    const [,name,route='']=match
    const db=await this.load()
    const method=req.method
    const save=()=>saveJSON(this.folder,'disk',db)
    const newSprite=(name,policy,state)=>({
      meta:{name,id:'local-'+name,organization:org,backend:'sprites_2',labels:[],services:{},
        status:'cold',url_settings:{auth:'sprite',private_access:'admins'},config:{ephemeral_disk:false}},
      policy,state
    })
    this.trace.push({method,path:url.pathname})
    if (!name && method==='POST') {
      const body=await req.json()
      if (body.name!==this.allowed[0] || body.start!==false || body.labels?.length ||
          body.url_settings?.auth!=='sprite' || db.sprites[body.name]) return failed(409)
      const sprite=db.sprites[body.name]=newSprite(body.name,{rules:[]},null)
      await save()
      return json(sprite.meta,201)
    }
    if (!this.allowed.includes(name) || !db.sprites[name]) return failed(404)
    const sprite=db.sprites[name]
    if (method==='GET') {
      if (!route) return json(sprite.meta)
      if (route==='/policy/network') return json(sprite.policy)
      if (route==='/automations') return json({data:[]})
      if (route==='/service-grants') return json({data:{source:[],target:[]}})
      if (route==='/services') return json({data:{}})
      if (route==='/checkpoints') return json(db.checkpoints[name] ? [db.checkpoints[name].meta] : [])
      if (route==='/checkpoints/v1' && db.checkpoints[name]) return json(db.checkpoints[name].meta)
      return failed(404)
    }
    if (method==='DELETE' && !route) {
      delete db.sprites[name]
      delete db.checkpoints[name]
      await save()
      return new Response(null,{status:204})
    }
    const denied={rules:[{domain:'*',action:'deny'}]}
    if (route==='/policy/network' && method==='POST') {
      if (!isDeepStrictEqual(await req.json(),denied)) return failed(403)
      sprite.policy=denied
      await save()
      return json(denied)
    }
    if (!isDeepStrictEqual(sprite.policy,denied)) return failed(403)
    if (route==='/checkpoints/v1' && method==='DELETE' && db.checkpoints[name]) {
      delete db.checkpoints[name]
      await save()
      return new Response(null,{status:204})
    }
    if (route==='/fs/write' && method==='PUT') {
      if (url.searchParams.get('path')!==FILE || url.searchParams.get('mode')!=='0644' ||
          req.headers.get('content-type')!=='application/octet-stream') return failed()
      const bytes=await req.text()
      const value=JSON.parse(bytes)
      assertFixture(value)
      sprite.state=value
      sprite.meta.status='running'
      await save()
      return json({path:FILE,mode:'0644',size:Buffer.byteLength(bytes)})
    }
    if (method!=='POST') return failed()
    const body=await req.json()
    if (route==='/stop' && body.cold===true) {
      sprite.meta.status='cold'
      await save()
      return stream([{type:'sprite_stopped',name,status:'stopped'}])
    }
    if (route==='/exec') {
      if (!isDeepStrictEqual(body.argv,['/bin/cat','--',FILE]) || body.command || body.stream!==false ||
          body.output_encoding!=='base64' || !sprite.state) return failed(403)
      const stdout=Buffer.from(JSON.stringify(sprite.state)).toString('base64')
      if (sprite.meta.status!=='running') {
        sprite.meta.status='running'
        await save()
      }
      return stream([{type:'exec',encoding:'base64',exit_status:0,stdout,stderr:''}])
    }
    if (name!==this.allowed[0] || body.id!=='v1') return failed()
    if (route==='/restore' && db.checkpoints[name]) {
      sprite.state=structuredClone(db.checkpoints[name].state)
      sprite.meta.status='running'
      await save()
      return stream([{type:'restore'}])
    }
    if (route==='/checkpoint' && sprite.state && !db.checkpoints[name]) {
      db.checkpoints[name]={meta:{id:'v1',create_time:new Date().toISOString()},state:structuredClone(sprite.state)}
      await save()
      return stream([{type:'info',data:'  ID: v1'}])
    }
    if (route==='/fork' && db.checkpoints[name]) {
      const child=body.new_sprite_name
      if (!this.allowed.slice(1).includes(child) || db.sprites[child]) return failed(409)
      const fork=db.sprites[child]=newSprite(child,sprite.policy,structuredClone(db.checkpoints[name].state))
      await save()
      return stream([{type:'fork',sprite_name:child,sprite:fork.meta}])
    }
    return failed()
  }
}

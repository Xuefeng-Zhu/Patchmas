import { execFileSync } from 'node:child_process'
import { isDeepStrictEqual } from 'node:util'

const paths = {
  openai: { POST: /^\/v1\/responses$/ },
  box: {
    GET: /^\/2\.0\/(?:folders\/[1-9]\d*\?fields=id,name|files\/[1-9]\d*\?fields=id,name,sha1,size,parent)$/,
    POST: /^\/(?:2\.0\/folders|upload\/files\/content)$/
  },
  pinecone: {
    GET: /^\/indexes$/,
    POST: /^\/indexes(?:\/patchmas-cases\/(?:vectors\/upsert|query))?$/
  }
}

// The controller may retain its existing three connectors. Planning requires
// exactly one additional OpenAI connection. Workers never use this allowlist.
export function checkGrants(providers, planning=false) {
  const names=[...providers].sort()
  if (!planning && isDeepStrictEqual(names,['box','github','pinecone'])) return
  if (!isDeepStrictEqual(names,['box','github','openai','pinecone'])) throw Error('Unexpected controller grants.')
}
function discover() {
  try {
    return JSON.parse(execFileSync('sprite-env', ['connectors','list'],
      { encoding:'utf8', timeout:10000, stdio:['ignore','pipe','ignore'] })).connections
  } catch { throw Error('Controller connector discovery failed.') }
}

// Only fixed provider routes can leave Rudy. No credentials, redirects or direct fallback.
export function gateway(provider, { list=discover, send=fetch }={}) {
  const links=list()
  if (!Object.hasOwn(paths,provider)) throw Error('Unexpected connector provider.')
  checkGrants(links.map(link=>link.provider),provider==='openai')
  const base=links.find(link=>link.provider===provider).gateway_base_url
  if (typeof base!=='string' || !new RegExp('^http://sprite[.]internal/v1/gateway/'+provider+'/[A-Za-z0-9_-]+/?$').test(base)) {
    throw Error('Unexpected connector gateway.')
  }
  return async(path,{method='GET',body,headers}={})=>{
    if (!Object.hasOwn(paths[provider],method) || !paths[provider][method].test(path) ||
        (provider==='openai' && !isDeepStrictEqual(headers,{'Content-Type':'application/json'})) ||
        Object.keys(headers??{}).some(k=>!['Content-Type','X-Pinecone-Api-Version'].includes(k))) {
      throw Error('Unexpected connector request.')
    }
    try {
      return await send(base.replace(/\/$/,'')+path,{method,body,headers,redirect:'error',
        signal:AbortSignal.timeout(provider==='openai'?45000:15000)})
    } catch { throw Error('Connector request failed.') }
  }
}

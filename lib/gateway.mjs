import { execFileSync } from 'node:child_process'
import { isDeepStrictEqual } from 'node:util'

const paths = {
  box: {
    GET: /^\/2\.0\/(?:folders\/[1-9]\d*\?fields=id,name|files\/[1-9]\d*\?fields=id,name,sha1,size,parent)$/,
    POST: /^\/(?:2\.0\/folders|upload\/files\/content)$/
  },
  pinecone: {
    GET: /^\/indexes$/,
    POST: /^\/indexes(?:\/patchmas-cases\/(?:vectors\/upsert|query))?$/
  }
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
  if (!Object.hasOwn(paths,provider) || !isDeepStrictEqual(
    links.map(link=>link.provider).sort(),['box','github','pinecone'])) throw Error('Unexpected controller grants.')
  const base=links.find(link=>link.provider===provider).gateway_base_url
  if (typeof base!=='string' || !new RegExp('^http://sprite[.]internal/v1/gateway/'+provider+'/[A-Za-z0-9_-]+/?$').test(base)) {
    throw Error('Unexpected connector gateway.')
  }
  return async(path,{method='GET',body,headers}={})=>{
    if (!Object.hasOwn(paths[provider],method) || !paths[provider][method].test(path) ||
        Object.keys(headers??{}).some(k=>!['Content-Type','X-Pinecone-Api-Version'].includes(k))) {
      throw Error('Unexpected connector request.')
    }
    try {
      return await send(base.replace(/\/$/,'')+path,{method,body,headers,redirect:'error',signal:AbortSignal.timeout(15000)})
    } catch { throw Error('Connector request failed.') }
  }
}

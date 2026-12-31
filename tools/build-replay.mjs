// Build a single document. Only render artwork and allowlisted facts at build time.
// Never copy the controller's public/ tree, data directory or service handlers.
import {createHash} from 'node:crypto'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {judgeEvidence} from '../lib/judge-evidence.mjs'
import {liveSweater} from '../public/live-sweater.js'
import {sky} from '../public/workshop.js'
import {globe, letter} from '../public/holiday.js'

const read=file=>readFile(new URL('../'+file,import.meta.url),'utf8')
const svg=async file=>'data:image/svg+xml;base64,'+Buffer.from(await read('public/'+file+'.svg')).toString('base64')
const hash=value=>createHash('sha256').update(value).digest('base64')

async function buildPage(live){
  const evidence=await judgeEvidence()
  const holes=evidence.versions.find(v=>v.role==='candidate').checks.filter(c=>c.status==='fail').map(c=>c.id)
  const stages=[{role:'waiting',checks:[]},...evidence.versions]
  const garments=stages.map(({role,checks})=>{
    const sweater=liveSweater(role,holes,checks.map(c=>c.status))
    return `<template id="knit-${role}">${sweater}</template>`
  }).join('\n')
  const styles=await read('public/live-sweater.css')+'\n'+(await read('judge/replay.css'))
    .replace('{{wool}}',await svg('wool')).replace('{{village}}',await svg('village'))
    +(live?'\n'+await read('judge/live.css'):'')
  const scenario={rule:evidence.rule,tags:evidence.versions.map(v=>v.tag)}
  const data=JSON.stringify(live?scenario:evidence).replaceAll('<','\\u003c')
  const script=[`'use strict'`,`const ${live?'scenario':'run'} = ${data}`,
    await read('judge/findings.js'),await read(live?'judge/live.js':'judge/replay.js')].join('\n').replaceAll('\r\n','\n')
  const policy=`default-src 'none'; base-uri 'none'; form-action 'none'; connect-src '${live?'self':'none'}'; img-src data:; style-src 'unsafe-inline'; script-src 'sha256-${hash(script)}'`
  const vars={policy,styles,script,garments,globe,letter,sky:sky(),logo:await svg('patchmas'),date:evidence.date}
  const html=(await read(live?'judge/live.html':'judge/template.html')).replace('{{panel}}',await read('judge/panel.html'))
  return html.replace(/\{\{(\w+)\}\}/g,(_,name)=>{
    if(!Object.hasOwn(vars,name)) throw Error('Unknown replay variable '+name)
    return vars[name]
  })
}

export const buildReplay=()=>buildPage(false)
export const buildLive=()=>buildPage(true)

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const html=await buildReplay()
  const dir=new URL('../work/replay/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await writeFile(new URL('index.html',dir),html)
  console.log('Open work/replay/index.html in a browser. Only this file is needed.')
}

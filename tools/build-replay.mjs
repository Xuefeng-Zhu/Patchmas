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

export async function buildReplay(){
  const evidence=await judgeEvidence()
  const holes=evidence.versions.find(v=>v.role==='candidate').checks.filter(c=>c.status==='fail').map(c=>c.id)
  const stages=[{role:'waiting',checks:[]},...evidence.versions]
  const garments=stages.map(({role,checks})=>{
    const sweater=liveSweater(role,holes,checks.map(c=>c.status))
    return `<template id="knit-${role}">${sweater}</template>`
  }).join('\n')
  const styles=await read('public/live-sweater.css')+'\n'+(await read('judge/replay.css'))
    .replace('{{wool}}',await svg('wool')).replace('{{village}}',await svg('village'))
  const data=JSON.stringify(evidence).replaceAll('<','\\u003c')
  const script=`'use strict'\nconst run = ${data}\n${await read('judge/replay.js')}`.replaceAll('\r\n','\n')
  const policy=`default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'sha256-${hash(script)}'`
  const vars={policy,styles,script,garments,globe,letter,sky:sky(),logo:await svg('patchmas'),date:evidence.date}
  return (await read('judge/template.html')).replace(/\{\{(\w+)\}\}/g,(_,name)=>{
    if(!Object.hasOwn(vars,name)) throw Error('Unknown replay variable '+name)
    return vars[name]
  })
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const html=await buildReplay()
  const dir=new URL('../work/replay/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await writeFile(new URL('index.html',dir),html)
  console.log('Open work/replay/index.html in a browser. Only this file is needed.')
}

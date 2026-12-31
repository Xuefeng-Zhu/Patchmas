import {mkdir,writeFile} from 'node:fs/promises'
import {buildLive,buildReplay} from './build-replay.mjs'

const dir=new URL('../work/public/',import.meta.url)
const [home,replay]=await Promise.all([buildLive(),buildReplay()])
await mkdir(dir,{recursive:true})
await writeFile(new URL('index.html',dir),home)
await writeFile(new URL('replay.html',dir),replay)
console.log('Built the live check and the separate read-only rehearsal in work/public/.')

import { fileURLToPath } from 'node:url'
import { runLocal, readLocal } from './lib/rehearsal.mjs'
const root=fileURLToPath(new URL('./.state/',import.meta.url))
const result=await (process.argv.includes('--verify')?readLocal(root):runLocal(root))
if (!result) throw new Error('No saved run. Use npm run demo first.')
console.log('Local Sprites simulation · no cloud resources')
console.log(JSON.stringify(result,null,2))

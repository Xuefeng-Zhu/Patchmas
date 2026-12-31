import { controller, installFiles, dispatch } from './owner.mjs'

const id=process.argv[2]
if(!id) throw Error('Supply the verified, private patchmas-rudy Sprite ID')
console.log('Controller bundle SHA-256',installFiles(controller,id))
const session=dispatch('begin')
console.log('Rudy verified public GitHub PR merge status',session.connector)
console.log('Next synthetic task',session.next)

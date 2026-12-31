import { controller, installFiles, dispatch } from './owner.mjs'

const id=process.argv[2]
if(!id) throw Error('Supply the verified, private patchmas-rudy Sprite ID')
const option=process.argv[3]
if (![undefined,'--create-starter-index','--install-only','--prepare-catalog'].includes(option)) {
  throw Error('Unknown deployment option')
}
console.log('Controller bundle SHA-256',installFiles(controller,id))
if (option==='--install-only') process.exit(0)
if (option==='--create-starter-index') {
  console.log('Owner-confirmed Starter index',dispatch('create-starter-index'))
  process.exit(0)
}
if (option==='--prepare-catalog') console.log('Pinecone case catalog',dispatch('catalog'))
const session=dispatch('begin')
console.log('Rudy verified public GitHub PR merge status',session.connector)
console.log('Next synthetic task',session.next)

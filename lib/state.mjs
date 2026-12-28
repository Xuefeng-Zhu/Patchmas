import { createHash, randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import project from '../data/project.json' with { type: 'json' }

export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
export const makeRunId = () => randomBytes(5).toString('hex')
export const names = id => {
  if (!/^[a-f0-9]{10}$/.test(id)) throw new Error('Invalid run')
  return ['seed','a','b'].map(part => 'acl-' + id + '-' + part)
}

export function variants() {
  const seed = structuredClone(project)
  const a = structuredClone(seed)
  const b = structuredClone(seed)
  a.tasks[0].done = true
  b.preferences.layout = 'board'
  return { seed, a, b }
}

export function assertFixture(value) {
  if (!Object.values(variants()).some(allowed => isDeepStrictEqual(value, allowed))) {
    throw new Error('Only the built-in Orchard fixture and its two fixed edits are supported')
  }
}

export async function saveJSON(folder, name, object) {
  await mkdir(folder, {recursive:true,mode:0o700})
  const temp = join(folder, '.' + makeRunId() + '.tmp')
  await writeFile(temp, JSON.stringify(object,null,2)+'\n', {flag:'wx', mode:0o600})
  await rename(temp, join(folder, name+'.json'))
}
export async function loadJSON(folder, name) {
  return JSON.parse(await readFile(join(folder,name+'.json'),'utf8'))
}

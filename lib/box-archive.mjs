import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { loadJSON, saveJSON } from './state.mjs'

const folderName = 'Patchmas Rehearsals'
const validId = id => typeof id === 'string' && /^[1-9]\d*$/.test(id)
const pending = new Map()

async function binding(root, key) {
  try {
    const value = await loadJSON(root, key)
    if (!validId(value?.id)) throw Error('Invalid Box binding')
    return value
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw Error('Could not verify the saved Box binding.')
  }
}

// No provider response body, connector URL or provider ID enters a public error.
async function read(request, path, init = { method:'GET' }) {
  let response
  try { response = await request(path, init) }
  catch { throw Error('Box connector unavailable.') }
  if (response.status !== (init.method === 'POST' ? 201 : 200)) {
    if (response.status === 409) throw Error('Box name conflict. Existing items were left untouched.')
    throw Error('Box request failed (HTTP ' + response.status + ').')
  }
  try { return await response.json() }
  catch { throw Error('Invalid Box response.') }
}

async function folderId(request, root, saved) {
  const folder = await binding(root, 'box-folder')
  if (saved && saved.folderId !== folder?.id) throw Error('Box folder binding changed.')
  const item = folder
    ? await read(request, '/2.0/folders/' + folder.id + '?fields=id,name')
    : await read(request, '/2.0/folders', { method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name:folderName, parent:{id:'0'}}) })
  if (!validId(item?.id) || ('type' in item && item.type !== 'folder') ||
      (folder && item.id !== folder.id) || item.name !== folderName ||
      ('parent' in item && item.parent?.id !== '0')) throw Error('Box folder verification failed.')
  if (!folder) await saveJSON(root, 'box-folder', {id:item.id})
  return item.id
}

async function archive(request, root, runId, kind, data) {
  const key = 'box-' + runId + '-' + kind
  const filename = 'patchmas-' + runId + '-' + kind + '.json'
  const bytes = data.length
  const sha256 = createHash('sha256').update(data).digest('hex')
  const sha1 = createHash('sha1').update(data).digest('hex')
  let saved = await binding(root, key)
  if (saved && (saved.sha256 !== sha256 || saved.filename !== filename || !validId(saved.folderId))) {
    throw Error('The archived document cannot be changed.')
  }
  const parent = await folderId(request, root, saved)
  if (!saved) {
    const body = new FormData()
    body.append('attributes', JSON.stringify({name:filename, parent:{id:parent}}))
    body.append('file', new Blob([data], {type:'application/json'}), filename)
    const uploaded = await read(request, '/upload/files/content', {method:'POST',body})
    const entries = uploaded?.entries
    const item = entries?.[0]
    if (!Array.isArray(entries) || entries.length !== 1 || !validId(item?.id) ||
        ('total_count' in uploaded && uploaded.total_count !== 1) || ('type' in item && item.type !== 'file') ||
        ('name' in item && item.name !== filename) || ('parent' in item && item.parent?.id !== parent) ||
        ('size' in item && item.size !== bytes) || ('sha1' in item && item.sha1 !== sha1)) {
      throw Error('Invalid Box upload receipt.')
    }
    // A failed metadata read can be retried by ID without creating a second file.
    saved = {id:item.id, folderId:parent, filename, sha256}
    await saveJSON(root, key, saved)
  }
  const file = await read(request, '/2.0/files/' + saved.id + '?fields=id,name,sha1,size,parent')
  if (file?.id !== saved.id || ('type' in file && file.type !== 'file') ||
      file.name !== filename || file.parent?.id !== parent ||
      file.sha1 !== sha1 || file.size !== bytes) throw Error('Box file verification failed.')
  return {provider:'box',kind,filename,sha256,bytes,verified:true,checkedAt:new Date().toISOString()}
}

// Serialize creation and reuse within one controller, including concurrent clicks.
export async function archiveBox(request, root, {runId, kind, document}) {
  if (typeof root !== 'string' || !root.trim() ||
      typeof runId !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(runId) ||
      !['report','decision'].includes(kind) || !document || Object.getPrototypeOf(document) !== Object.prototype) {
    throw Error('Invalid Box archive input.')
  }
  const data = Buffer.from(JSON.stringify(document,null,2) + '\n')
  const dir = resolve(root)
  const task = (pending.get(dir) ?? Promise.resolve()).then(() => archive(request, dir, runId, kind, data))
  const done = task.catch(()=>{})
  pending.set(dir, done)
  try { return await task }
  finally { if (pending.get(dir) === done) pending.delete(dir) }
}

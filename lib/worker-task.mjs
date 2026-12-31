import { createHash } from 'node:crypto'
import {
  closeSync, constants, fstatSync, fsyncSync, ftruncateSync, lstatSync,
  openSync, readSync, writeFileSync, writeSync
} from 'node:fs'
import { draftProbe } from './draft-probe.mjs'

const state = './draft-state.json'
const marker = './draft-attempt.json'
const exclusive = { flag: 'wx', mode: 0o600 }
const utc = 'Keep calendar entries in UTC.'
const both = utc + '\nKeep all supplier emails in drafts until I explicitly approve sending.'

// Use the same compact JSON as the probe hashes. Inspect the actual file bytes
// without accepting any additional fields, alternate encodings or user data.
function verify(fd, expected) {
  const bytes = Buffer.from(JSON.stringify(expected))
  const stat = fstatSync(fd)
  if (!stat.isFile() || stat.nlink !== 1 || stat.size !== bytes.length) throw new Error()
  const actual = Buffer.alloc(bytes.length)
  if (readSync(fd, actual, 0, bytes.length, 0) !== bytes.length || !actual.equals(bytes)) throw new Error()
  return createHash('sha256').update(actual).digest('hex')
}

function persist(fd, snapshot) {
  const bytes = Buffer.from(JSON.stringify(snapshot))
  ftruncateSync(fd, 0)
  if (writeSync(fd, bytes, 0, bytes.length, 0) !== bytes.length) throw new Error()
  fsyncSync(fd)
  return verify(fd, snapshot)
}

function run([mode, ...extra]) {
  if (extra.length || !['seed', 'inspect', 'both', 'utc'].includes(mode)) throw new Error()
  if (lstatSync(marker, { throwIfNoEntry: false })) throw new Error()
  const initial = draftProbe('').before
  if (mode === 'seed') writeFileSync(state, JSON.stringify(initial), exclusive)
  const attempt = mode === 'both' || mode === 'utc'
  const access = attempt ? constants.O_RDWR : constants.O_RDONLY
  const fd = openSync(state, access | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const seedSha256 = verify(fd, initial)
    if (!attempt) return { seedSha256 }

    // A blocked probe leaves the seed identical. Consume the checkpoint even
    // then, so a later attempt still requires a restore.
    writeFileSync(marker, JSON.stringify({ mode }), exclusive)
    const probe = draftProbe(mode === 'both' ? both : utc)
    const afterSha256 = persist(fd, probe.after)
    const repeatSha256 = persist(fd, probe.repeat)
    return { probe, disk: { startSha256: seedSha256, afterSha256, repeatSha256 } }
  } finally {
    closeSync(fd)
  }
}

try {
  console.log(JSON.stringify(run(process.argv.slice(2))))
} catch {
  console.error(JSON.stringify({ error: 'Invalid operation or non-pristine draft checkpoint.' }))
  process.exitCode = 1
}

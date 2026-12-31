import { strict as assert } from 'node:assert'
import { controller, guard, remote } from './owner.mjs'
import { readFile } from 'node:fs/promises'
import { checkFlight } from '../lib/flight.mjs'
import { checkCopy } from '../lib/partners.mjs'
import { loadJSON, saveJSON } from '../lib/state.mjs'

const [, , id, runId]=process.argv
assert.match(runId,/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/)
const run=await loadJSON('.state/fly-runs',runId)
const raw=await readFile(new URL('../data/recorded.json',import.meta.url))
assert.deepEqual(run,{runId,createdAt:run.createdAt,...checkFlight(raw,run),decision:null})
guard(controller,id)
const receipt=JSON.parse(remote(controller,['node','rudy-controller.mjs','archive',runId]))
checkCopy(run,'report',receipt)
await saveJSON('.state/fly-runs',runId+'-box',receipt)
console.log('Verified private Box copy',receipt)

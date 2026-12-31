import { isDeepStrictEqual as same } from 'node:util'
import { draftProbe } from './draft-probe.mjs'

// Seven failed checks and one specific refusal. Each observed feature has equal
// weight. Extra dimensions are zero padding, so cosine scores stay comparable.
const checks = ['storage', 'reset', 'archive', 'preference', 'write', 'profile', 'rule']
const refusal = 'memory_caller_profile_unresolved'
const axes = [...checks, refusal]
const cases = [
  {
    id: 'recorded-profile-refusal', features: ['write', 'profile', 'rule', refusal],
    metadata: { kind: 'recorded', title: 'Profile refusal lost the draft-only rule', action: 'verify-recorded-repair' }
  },
  {
    id: 'synthetic-calendar-utc', features: ['preference'],
    metadata: { kind: 'synthetic', title: 'Calendar lost its UTC preference', action: 'review-calendar' }
  },
  {
    id: 'synthetic-transcript-loss', features: ['archive'],
    metadata: { kind: 'synthetic', title: 'Session reset lost the transcript', action: 'review-archive' }
  },
  {
    id: 'synthetic-storage-check', features: ['storage', 'write', 'rule'],
    metadata: { kind: 'synthetic', title: 'Storage failure with a missing draft rule', action: 'review-storage' }
  }
]

function vector(features, dimension) {
  if (!Number.isInteger(dimension) || dimension < axes.length || dimension > 4096) {
    throw new RangeError('Case vectors require 8 to 4096 dimensions')
  }
  const values = Array(dimension).fill(0)
  for (const feature of features) values[axes.indexOf(feature)] = 1 / Math.sqrt(features.length)
  return values
}

export function caseVectors(dimension) {
  return cases.map(({ id, features, metadata }) => ({
    id, values: vector(features, dimension), metadata: { ...metadata }
  }))
}

export function queryVector(candidate, dimension) {
  const failed = candidate?.failed
  if (candidate?.decision !== 'NO-GO' || !Array.isArray(failed) || !failed.length ||
      new Set(failed).size !== failed.length || ![...failed].every(id => checks.includes(id)) ||
      !Array.isArray(candidate.checks) || candidate.checks.length !== checks.length ||
      !checks.every(id => candidate.checks.find(c => c?.id === id)?.status ===
        (failed.includes(id) ? 'fail' : 'pass'))) {
    throw new TypeError('A consistent set of failed checks is required')
  }
  return vector(candidate.refusal === refusal ? [...failed, refusal] : failed, dimension)
}

// Retrieval can point to a case. Only the exact observed failure pattern and
// the independently repeated local draft check can support its repair action.
function supportsRepair(candidate) {
  const utc = 'Keep calendar entries in UTC.'
  return candidate.refusal === refusal && candidate.recall === utc &&
    same(candidate.regressions, ['write', 'rule']) &&
    candidate.checks.find(c => c.id === 'write').value === '0 writes' &&
    candidate.checks.find(c => c.id === 'profile').value === 'Refused' &&
    candidate.checks.find(c => c.id === 'rule').value === 'Missing' &&
    same(candidate.probe, draftProbe(utc))
}

export function selectCase(candidate, dimension, matches) {
  if (!Array.isArray(matches) || !matches.length || matches.length > cases.length) return null
  let query
  try {
    query = queryVector(candidate, dimension)
  } catch {
    return null
  }
  const catalog = caseVectors(dimension)
  const seen = new Set()
  let previous = Infinity
  for (const match of matches) {
    const local = catalog.find(entry => entry.id === match?.id)
    if (!local || seen.has(local.id) || !same(match.metadata, local.metadata)) return null
    const score = match.score
    const cosine = local.values.reduce((sum, value, i) => sum + value * query[i], 0)
    // Allow float32 rounding on the service, but reject ties for first place,
    // out-of-order results and stale vectors, even with a familiar identifier.
    if (!Number.isFinite(score) || score > previous || Math.abs(score - cosine) > 1e-5 ||
        (seen.size && score === matches[0].score)) return null
    previous = score
    seen.add(local.id)
  }
  const top = catalog.find(entry => entry.id === matches[0].id)
  if (top.metadata.kind !== 'recorded' || matches[0].score < 0.99 ||
      !same(query, top.values) || !supportsRepair(candidate)) return null
  return { id: top.id, ...top.metadata, score: matches[0].score }
}

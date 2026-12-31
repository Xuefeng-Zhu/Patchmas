import { sweaterSvg } from './sweater.js'

// Anchor damage to the same piece of fabric in both observations. This order
// matches the seven checks on the sweater's hem. Never interpolate event text.
const sites={
  storage:[48,190,18], reset:[122,98,8], archive:[274,183,-8],
  preference:[343,178,-17], write:[70,128,16], profile:[324,109,-19], rule:[131,191,-9]
}
const stages={waiting:'Waiting',baseline:'Baseline',candidate:'Candidate',fixed:'Repair'}
const ink='#291332'
const fray='M-25-5l5-5-3-8 10 1 2-8 7 5 7-6 6 7 11-3-1 10 8 4-5 8 4 7-8 3 1 11-10-3-6 8-7-6-8 4-3-7-10 1 3-10-6-5Z'
const flare='M0-11Q1-1 8 0Q1 1 0 11Q-1 1-8 0Q-1-1 0-11Z'

function tear() {
  return `<g class="liveFray">
    <path d="${fray}" fill="#0c071e" stroke="${ink}" stroke-width="8"/>
    <path d="${fray}" fill="none" stroke="#ff355e" stroke-width="5.2"/>
    <path d="${fray}" fill="none" stroke="#ffbd97" stroke-width="2.3" stroke-dasharray="4 5"/>
    <path d="M-20 2q11 2 13 12l9 2 10-5 7 1-6 4-4-1-7 6-6-5-7 3-2-6-7-1Z" fill="#772456"/>
    <path d="M-18-13q6 3 8 11M-9-20q0 6 3 8M4-21l4 7 6-1-2 6M22 0l-6 4M-18 9l5-2" fill="none" stroke="#ff8564" stroke-width="2.7"/>
    <path d="M-16 14q2 7-2 11l-5 3m13-7-1 10 3 4M14 17l7 6-2 7" fill="none" stroke="#ff547d" stroke-width="3"/>
    <g class="liveTail" fill="none">
      <path d="M4 19C15 35-9 32-9 45S12 47 3 40Q-8 34-3 57" stroke="${ink}" stroke-width="7"/>
      <path d="M4 19C15 35-9 32-9 45S12 47 3 40Q-8 34-3 57" stroke="#ff3059" stroke-width="4.6"/>
      <path d="M4 19C15 35-9 32-9 45S12 47 3 40M-4 53l-4 6m4-5 3 7" stroke="#ffbc96" stroke-width="1.7"/>
    </g>
  </g>`
}

function goldPatch() {
  return `<g class="livePatch">
    <rect x="-27" y="-23" width="54" height="54" rx="10" fill="${ink}"/>
    <rect x="-27" y="-27" width="54" height="54" rx="10" fill="url(#pm-repair-gold)" stroke="${ink}" stroke-width="3"/>
    <rect x="-25" y="-25" width="50" height="50" rx="8" fill="url(#pm-repair-plaid)" stroke="#fff7be" stroke-width="2"/>
    <rect x="-21" y="-21" width="42" height="42" rx="5" fill="none" stroke="#a73a33" stroke-width="3.5" stroke-dasharray="3 5"/>
    <g class="liveSeam">
      <rect x="-21" y="-21" width="42" height="42" rx="5" fill="none" stroke="#fffef0" stroke-width="2.7" stroke-dasharray="4 4"/>
    </g>
    <path class="liveTick" d="M-12-1-3 10 13-10" fill="none" stroke="#063039" stroke-width="9" pathLength="1"/>
    <path class="liveTick" d="M-12-2-3 9 13-11" fill="none" stroke="#03a67b" stroke-width="5" pathLength="1"/>
  </g>
  <g class="liveNeedle" opacity="0">
    <path d="M-1 0Q6-15-7-26Q-10-30-3-32" fill="none" stroke="#fff6c5" stroke-width="3"/>
    <path d="M0 0l15-34Q21-42 25-36Q27-33 22-28Z" stroke="${ink}" stroke-width="2" fill="#d6fbff"/>
    <path d="M19-30q7-13 13 0T47-21" fill="none" stroke="#ffce35" stroke-width="3.4"/>
    <path d="M19-32 21-35" stroke="${ink}" stroke-width="2.2"/>
  </g>
  <g class="liveShine" fill="#fffdda">
    <path transform="translate(25 -23) scale(1.5)" d="${flare}"/>
    <path transform="translate(-28 16)" d="${flare}"/>
    <path transform="translate(36 -10) scale(.55)" d="${flare}"/>
  </g>`
}

function repairs() {
  return `<defs>
    <linearGradient id="pm-repair-gold" x2=".6" y2="1">
      <stop stop-color="#fffbc7"/><stop offset=".5" stop-color="#ffdb42"/><stop offset="1" stop-color="#ff9225"/>
    </linearGradient>
    <pattern id="pm-repair-plaid" width="12" height="12" patternUnits="userSpaceOnUse">
      <path d="M0 2H12M2 0V12" stroke="#cf5330" stroke-opacity=".26" stroke-width="4"/>
      <path d="M0 7H12M7 0V12" stroke="#fffbd9" stroke-opacity=".55" stroke-width="2"/>
    </pattern>
  </defs>`
}

export function liveSweater(stage,failed=[],checks=[]) {
  if (typeof stage!=='string'||!Object.hasOwn(stages,stage)) stage='waiting'
  const repaired=stage==='fixed'
  const visible=stage==='candidate'||repaired
  const damage=Object.keys(sites).filter(key=>visible && Array.isArray(failed) && failed.includes(key))
  const rows=stage==='waiting'?[]:checks
  const caption=damage.length?` · ${damage.length} ${repaired?'mended':'torn'} · ${damage.join(', ')}`:''
  return `<svg class="liveSweater" xmlns="http://www.w3.org/2000/svg" viewBox="-14 -35 428 372"
    role="img" aria-label="${stages[stage]} sweater${caption}" data-stage="${stage}" stroke-linejoin="round">
    ${repaired&&damage.length?repairs():''}
    <g aria-hidden="true" fill="none" stroke-linecap="round">
      <path d="M189-15a11 11 0 1 1 16 10Q200-3 200 5V18M145 28 200 7 255 28" stroke="${ink}" stroke-width="10"/>
      <path d="M189-15a11 11 0 1 1 16 10Q200-3 200 5V18M145 28 200 7 255 28" stroke="#ffbc37" stroke-width="6"/>
      <path d="M189-17Q192-30 204-25M200 2v8M147 26 200 6 253 26" stroke="#fffbcb" stroke-width="2"/>
    </g>
    ${sweaterSvg(rows,repaired?'REPLAY':'LIVE'+stage)}
    <g class="liveSites" aria-hidden="true" stroke-linecap="round">
      ${damage.map(key=>{
        const [x,y,angle]=sites[key]
        return `<g transform="translate(${x} ${y}) rotate(${angle})" data-${repaired?'patch':'hole'}="${key}">
          ${tear()}${repaired?goldPatch():''}
        </g>`
      }).join('')}
    </g>
  </svg>`
}

// Decorative marks for the holiday report. All labels and decisions remain HTML.
const badge=(name,art)=>`<svg class="trim ${name}" viewBox="0 0 80 80" aria-hidden="true" focusable="false"
  stroke="#401e32" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${art}</svg>`

const sparkle='<path fill="#ffd55d" d="M0-11Q1-2 9 0Q1 2 0 11Q-1 2-9 0Q-1-2 0-11Z"/>'
const bellTree=`<path fill="#0c6654" d="M40 16 26 34h6L20 48h7L15 59h50L53 48h7L48 34h6Z"/>
  <path d="M31 29q8 6 18 0M26 42q15 8 28 0" stroke="#fffdea" stroke-width="4" fill="none"/>
  <path fill="#ffce3d" d="m40 5 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z"/>
  <g stroke="none"><circle cx="40" cy="36" r="3" fill="#ff5463"/><circle cx="31" cy="49" r="3" fill="#ffc846"/>
  <circle cx="49" cy="50" r="3" fill="#ff7582"/></g>`

export const globe=badge('globe',`
  <circle cx="40" cy="36" r="32" fill="#5ad0dd"/>
  <circle cx="39" cy="33" r="28" fill="#99edf3" stroke="none"/>
  <path d="M14 51q22-10 50-2L54 62H29Z" fill="#fffbe8" stroke="none"/>
  ${bellTree}
  <path d="M13 32q1-10 10-16M16 40v1" stroke="white" stroke-width="4" fill="none"/>
  <path fill="#c31f45" d="M20 59h40l6 11q1 4-4 4H18q-5 0-4-4Z"/>
  <rect x="17" y="56" width="46" height="7" rx="3" fill="#ffc846"/>
  <path d="M23 68h34" stroke="#ffe888" stroke-width="2" stroke-dasharray="2 5"/>
  <g transform="translate(65 18)">${sparkle}</g>
  <g transform="translate(9 52) scale(.68)">${sparkle}</g>`)

export const letter=badge('letter',`
  <g transform="rotate(-9 40 40)">
    <path fill="#ffefc6" d="M5 29 36 7q4-3 8 0l31 22v40H5Z"/>
    <rect x="16" y="11" width="49" height="49" rx="3" fill="#fffdf3"/>
    <path stroke="#bf8053" d="M24 21h31M24 29h20"/>
    <path fill="#f83452" d="M5 29 40 50 75 29v38q0 4-4 4H9q-4 0-4-4Z"/>
    <path d="m7 69 32-23 34 23" fill="#d91147"/>
    <path d="M10 37 40 55 70 37" stroke="#fff1c5" stroke-dasharray="4 5" fill="none"/>
    <circle cx="40" cy="50" r="11" fill="#f7ac39"/>
    <path fill="#fff5b6" stroke-width="1.5" d="m40 42 2 5 6 1-4 4 1 5-5-3-5 3 1-5-4-4 6-1Z"/>
  </g>`)

export const santa=badge('santa',`
  <path fill="#fff7d4" d="M13 37C-1 43 6 58 14 58Q14 70 27 69Q40 84 53 69Q66 70 66 58C76 57 81 45 67 37Z"/>
  <ellipse cx="40" cy="40" rx="26" ry="22" fill="#ffb387"/>
  <path fill="#f33453" d="M13 30C14 10 33 1 49 5Q68 6 71 25L53 17 61 29Z"/>
  <path fill="#b60b45" d="m59 23-9-10 13 6Z" stroke="none"/>
  <circle cx="70" cy="27" r="8" fill="#fff9df"/>
  <path d="M14 24Q40 15 61 24C70 28 66 38 59 37Q41 31 16 37C6 39 6 27 14 24Z" fill="#fffcf4"/>
  <path d="M23 28q16-5 30-1" stroke="#ffdea2" fill="none"/>
  <circle cx="30" cy="41" r="2"/><circle cx="50" cy="41" r="2"/>
  <ellipse cx="40" cy="58" rx="7" ry="8" fill="#752342"/>
  <path fill="white" d="M40 47C28 38 24 57 15 51Q21 68 40 55Q59 68 65 51C56 57 53 38 40 47Z"/>
  <ellipse cx="40" cy="47" rx="7" ry="5" fill="#ff6b61"/>
  <path d="M38 45h2" stroke="white" stroke-width="2"/>`)

export const holly=badge('holly',`
  <path fill="#169c68" d="M43 53Q32 27 47 5Q54 15 67 10Q62 21 76 27Q62 29 64 46Q49 40 43 53Z"/>
  <path fill="#38c78d" d="M40 56Q29 63 15 52Q21 41 4 37Q16 30 12 18Q26 25 33 13Q47 29 40 56Z"/>
  <path fill="none" stroke="#184743" stroke-width="3" d="M57 24 41 53 24 33"/>
  <circle cx="30" cy="54" r="11" fill="#ff3958"/><circle cx="52" cy="52" r="11" fill="#e80d42"/>
  <circle cx="42" cy="65" r="11" fill="#ff4554"/>
  <path d="M25 51l2-2m20 0 2-2M37 62l2-2" stroke="#fff" stroke-width="4"/>`)

export const gift=badge('gift',`
  <path d="M40 26Q29-2 17 10Q5 23 40 26Q74 23 63 10Q51-2 40 26Z" fill="#ffd660" stroke-width="4"/>
  <path d="M13 31h54v40H13Z" fill="currentColor" stroke-width="4"/>
  <path d="M15 44h50" stroke="#24072e" stroke-opacity=".3" stroke-width="6"/>
  <rect x="8" y="25" width="64" height="15" rx="3" fill="currentColor" stroke-width="4"/>
  <path d="M33 25h14v46H33Z" fill="#ffdc64" stroke-width="3"/>
  <path d="M16 31h10M20 51v11" stroke="#fff" stroke-width="4"/>`)

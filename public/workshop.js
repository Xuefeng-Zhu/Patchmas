// Custom lettering and lights are drawn locally. The garment reads only the report's seven checks.
import {sweaterSvg} from './sweater.js'

const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('')

// Shared capital, individual pen strokes and long terminal swashes.
const N='M13 76C-1 38 48-1 67 20C83 36 35 160 19 138C8 124 35 106 42 83L63 23C62 68 80 157 98 139C110 127 111 5 165 13C195 17 181 55 158 53'
const naughty=N+
 'M192 84C190 53 141 73 139 119C138 159 183 135 197 76L181 128C174 154 212 137 221 110'+
 'M234 76L219 121C209 158 253 148 271 77L257 127C251 153 280 140 295 109'+
 'M342 85C332 49 286 82 288 124C291 156 332 138 349 76L324 158C298 236 227 202 296 164Q347 141 376 108'+
 'M367 139C387 70 394 4 422 12C447 20 405 70 381 95C447 28 435 90 423 123C414 154 448 139 459 110'+
 'M489 34L459 120C449 153 486 143 507 112M456 70L516 65'+
 'M521 77L506 122C496 158 542 145 559 77L532 161C512 221 450 217 497 177C525 154 577 146 592 114'+
 'M637 26L602 102M594 133l-1 2'
const nice=N+
 'M162 76L144 124C138 153 177 140 186 110M173 44l2-3'+
 'M229 93C258 50 192 58 184 110C176 161 236 142 252 110'+
 'M254 112C293 113 316 68 286 69C267 69 246 97 252 125C258 151 303 144 331 108'+
 'M375 24L341 99M332 133l-1 2'

function lettering(verdict){
  const yes=verdict==='GO'
  if(!yes && verdict!=='NO-GO')return 'Loose ends!'
  const id=yes?'nice':'naughty'
  const word=yes?'Nice!':'Naughty!'
  const width=yes?418:678
  return `<svg class="lettering" viewBox="-19 -13 ${width} 237" aria-hidden="true">
    <defs>
      <path id="${id}" d="${yes?nice:naughty}"/>
      <linearGradient id="frost" x2="0" y2="1">
        <stop offset=".35" stop-color="white"/><stop offset="1" stop-color="#ffe9ae"/>
      </linearGradient>
    </defs>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <use href="#${id}" stroke="#231130" stroke-width="40" transform="translate(2 13)"/>
      <use href="#${id}" stroke="#9b1245" stroke-width="35" transform="translate(2 10)"/>
      <use href="#${id}" stroke="#e51a4d" stroke-width="34" transform="translate(1 6)"/>
      <use href="#${id}" stroke="#fe4266" stroke-width="32"/>
      <use href="#${id}" stroke="url(#frost)" stroke-width="18"/>
      <use href="#${id}" stroke="#fffcdf" stroke-width="2" stroke-dasharray="2 7"/>
    </g>
    <path fill="#ffcf43" d="${yes?'M8 185Q209 136 392 170Q215 156 13 206Z':'M5 187Q131 148 261 163Q151 168 10 205Z'}"/>
  </svg><span class="visuallyHidden">${word}</span>`
}

// Three scallops of vintage faceted bulbs. No live time or remote assets.
function garland(){
  const colors=['#ff4465','#ffd335','#41f2c4','#fc74c9','#83ccff']
  const cord='M-10 -14Q207 114 431 -4Q719 107 1009 -4Q1233 114 1450 -14'
  return `<svg class="garland" viewBox="0 0 1440 106" preserveAspectRatio="none" aria-hidden="true">
    <defs><radialGradient id="bulb-glass" cx="35%" cy="23%" r="78%">
      <stop stop-color="white" stop-opacity=".85"/><stop offset=".42" stop-color="white" stop-opacity="0"/><stop offset="1" stop-color="#300627" stop-opacity=".46"/>
    </radialGradient></defs>
    <path d="${cord}" stroke="#100e29" stroke-width="5" fill="none"/>
    <path d="${cord}" stroke="#796684" stroke-width="1.3" stroke-dasharray="6 4" fill="none"/>
    ${[[-10,431,-14,-4,114,9],[431,1009,-4,-4,107,12],[1009,1450,-4,-14,114,9]].map(([x0,x1,y0,y1,cy,n],j)=>repeat(n,i=>{
      const t=(i+.5)/n, x=x0+(x1-x0)*t, y=y0*(1-t)**2+2*cy*t*(1-t)+y1*t*t
      return `<g class="bulb" transform="translate(${x} ${y}) rotate(${Math.round((t-.5)*46+(i%2?-9:9))})" color="${colors[(i+3*j)%5]}">
        <rect x="-7" y="-3" rx="2" width="14" height="12" fill="#153537" stroke="#140a24" stroke-width="2"/>
        <path d="M-5 0h9M-5 4h9" stroke="#98b06e" stroke-width="2"/>
        <path d="M-6 8C-17 25 -3 37 0 37S17 25 6 8Z" fill="currentColor"/>
        <path d="M-6 8C-17 25 -3 37 0 37S17 25 6 8Z" fill="url(#bulb-glass)"/>
        <path d="M-5 16q-2 6 1 11" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/>
      </g>`
    })).join('')}
  </svg>`
}

export function sky(){
  return `<svg class="stars" viewBox="0 0 1440 650" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    ${repeat(145,i=>{
      const x=i*613%1441, y=i*i*33%611, r=[1.8,1.1,2.4,1.5][i%4]
      return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="${[.27,.52,.33,.7][i%4]}"/>`
    })}
    ${[[70,231,1],[153,117,.6],[647,175,1],[756,82,.4],[701,371,.75],[593,488,.5],[1334,279,.68],[1372,171,1],[744,501,.5],[1258,95,.5],[1301,434,1.1],[40,355,.7]].map(([x,y,k],i)=>`
      <path transform="translate(${x} ${y}) scale(${k})" fill="${['#ffdc5d','#88efff','#ff98c9'][i%3]}" d="M0-18Q2-2 14 0Q2 2 0 18Q-2 2-14 0Q-2-2 0-18Z"/>`).join('')}
  </svg><div class="flurry" aria-hidden="true"></div><div class="village" aria-hidden="true"></div>${garland()}`
}

// Anchor the loose ends to the same positions as the status stitches.
export function threads(checks,mended){
  const ends=checks.map((c,i)=>c.status==='fail'||mended&&c.mended?
    `M${119+27*i} 251C${117+27*i} ${289-i*6} ${325+i*6} ${243+i*4} ${337+i*4} ${264+i*5}`:'').join(' ')
  if(!ends.trim())return ''
  return `<svg class="loose" viewBox="0 0 400 315" fill="none" stroke-linecap="round" aria-hidden="true">
    <path d="${ends}" pathLength="1" stroke="#4b1536" stroke-width="5"/>
    <path d="${ends}" pathLength="1" stroke="#ff1956" stroke-width="3.6"/>
    <path d="${ends}" pathLength="1" stroke="#ff80a3" stroke-width="1.35" stroke-dasharray=".003 .005"/>
  </svg>`
}
function yarn(){
  return `<svg viewBox="0 0 110 110" aria-hidden="true">
    <defs>
      <radialGradient id="yarn-light" cx=".32" cy=".22" r=".78"><stop stop-color="#fff" stop-opacity=".45"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#550338" stop-opacity=".65"/></radialGradient>
      <clipPath id="ball"><circle cx="55" cy="55" r="49"/></clipPath>
    </defs>
    <circle cx="55" cy="55" r="51" fill="#f72560" stroke="#360d34" stroke-width="4"/>
    <g clip-path="url(#ball)" fill="none" stroke="#9a0340" stroke-width="2.5">
      ${repeat(9,i=>`<path d="M-8 ${29+i*9}Q${41+i*3} ${86+i*8} 117 ${10+i*8}"/>`)}
      <path fill="#ff3664" d="M-2 8Q71-29 106 55Q47 50 15 81L-5 69Z"/>
      ${repeat(9,i=>`<path d="M${-28+8*i} 2Q${5+10*i} ${-6+i*4} ${21+i*10} ${74-i*3}"/>`)}
      <path fill="#f62d5e" d="M-4 11Q53 43 39 91L2 81Z"/>
      ${repeat(6,i=>`<path d="M-9 ${7+i*11}Q${31-i*6} ${34+i*7} ${34-i*7} 92"/>`)}
      <path fill="#fa2864" d="M31 101Q39 43 108 18L116 41Q49 88 55 116Z"/>
      ${repeat(5,i=>`<path d="M${36+i*7} 108Q${47+i*5} ${48+i*6} 109 ${24+8*i}"/>`)}
      <circle cx="55" cy="55" r="51" fill="url(#yarn-light)"/>
    </g>
    <path fill="none" d="M54 32v40M39 58l15 15 16-15" stroke="#fff1c9" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`
}

export function workshop({report,target,icon,esc,mending}){
  const result=report[target], candidate=target==='candidate'
  const next=candidate?report.fixed:report.candidate
  const repair=candidate && report.recommendedTag
  const statuses=result.checks.map(c=>c.status)
  let verdict=result.reason
  if(result.decision==='NO-GO' && result.failed.includes('rule') && result.checks[0].status==='pass'){
    verdict='Hermes passed both storage tests, then forgot your drafts-only rule after a session reset. No email was sent.'
  }else if(result.decision==='GO'){
    verdict='After reset, Hermes recalled the drafts-only rule and your calendar preference. The planner profile recorded one memory write.'
  }
  const checks=result.checks.map((c,i)=>({...c,mended:report.candidate.checks[i].status==='fail'&&c.status==='pass'}))
  const score=statuses.filter(c=>c==='pass').length
  return `<section class="jumper ${mending?'mending':''} ${result.decision==='GO'?'nice':''}" aria-label="Rudy’s automatic recommendation">
    ${sky()}
    <div class="stage">
      <div class="knitCopy">
        <div class="tagline"><span class="knitTag">${esc(result.decision)}</span>
          <span class="versions">Hermes &nbsp; ${esc(report.baseline.tag)} ${icon('arrow')} ${esc(result.tag)}</span></div>
        <h2>${lettering(result.decision)}</h2>
        <p>${esc(verdict)}</p>
        <div class="knitButtons">
          <button class="sticker" id="runRudy">Run upgrade rehearsal ${icon('arrow')}</button>
          ${next.tag?`<button class="why" id="knitSwitch">${repair?'Preview repair':'Compare'} ${esc(next.tag)}</button>`:''}
          <button class="why" id="knitWhy">Why this decision?</button>
        </div>
        <div class="knitSource">${icon('db')} Sandcovery recording · 1 run per version</div>
      </div>
      <div class="sweaterFigure">
        <div class="sweaterArt">
          <div class="hook" aria-hidden="true"></div>
          ${sweaterSvg(statuses,result.decision,result.tag)}
          <div class="stitchCue" aria-hidden="true">Tap a stitch<svg viewBox="0 0 54 36" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M3 22Q27 36 50 7M40 9l10-2-1 11"/></svg></div>
          ${threads(checks,mending)}
          <div class="patches" role="group" aria-label="Inspect the seven checks">${checks.map((c,i)=>
            `<button data-stitch="${i}" aria-pressed="false" aria-label="${esc(c.label+' · '+c.value)}"></button>`).join('')}</div>
          <div class="yarnTag"><b>${score}/7</b>checks<br>passed</div>
          ${repair?`<button id="pull" aria-label="Pull yarn to preview the repair ${esc(next.tag)}">${yarn()}<span>Pull me!</span></button>`:''}
          <div class="stitchHint" role="status" hidden></div>
        </div>
      </div>
    </div>
  </section>`
}

export function wireWorkshop({root,result,candidate,switchVersion,explain}){
  const find=q=>root.querySelector(q)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const stage=find('.jumper')
  const art=find('.sweaterArt')
  const cta=find('#knitSwitch')
  if(cta)cta.onclick=switchVersion
  find('#knitWhy').onclick=explain
  const pull=find('#pull')
  if(pull){
    let start
    pull.onpointerdown=e=>{
      if(!e.isPrimary || e.button!==0)return
      start=e.clientY
      pull.setPointerCapture(e.pointerId)
    }
    pull.onpointermove=e=>{
      if(start==null || !pull.hasPointerCapture(e.pointerId))return
      const dy=Math.min(68,Math.max(0,e.clientY-start))
      pull.style.translate='0 '+dy+'px'
      find('.loose').style.transform='scaleY('+(1+dy/(art.offsetHeight*.2))+')'
    }
    pull.onlostpointercapture=()=>{
      start=null
      pull.style.translate=''
      find('.loose').style.transform=''
    }
    // Pointer capture keeps the release on the ball, even for a long drag.
    pull.onclick=switchVersion
  }
  const stitches=[...root.querySelectorAll('[data-stitch]')]
  if(stage.classList.contains('mending')){
    const patches=art.querySelectorAll('.stitch')
    candidate.checks.forEach((check,i)=>{
      if(check.status==='fail' && result.checks[i].status==='pass')patches[i].classList.add('repaired-stitch')
    })
  }
  const rows=root.querySelectorAll('[data-check]')
  const hint=find('.stitchHint')
  let pinned
  function show(index){
    hint.hidden=index==null
    if(!hint.hidden){
      const c=result.checks[index]
      hint.textContent='Check '+(index+1)+' · '+c.label+' · '+c.value+(c.impact?' — '+c.impact:'')
    }
    stitches.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===pinned)))
    rows.forEach((r,i)=>r.classList.toggle('selectedRow',i===index))
  }
  stitches.forEach((btn,i)=>{
    btn.onpointerenter=btn.onfocus=()=>show(i)
    btn.onpointerleave=btn.onblur=()=>show(pinned)
    btn.onclick=()=>{pinned=pinned===i?undefined:i;show(pinned)}
    btn.onkeydown=e=>{if(e.key==='Escape'){pinned=undefined;show()}}
  })
  if(reduced)return
  const pupils=art.querySelectorAll('.pupil')
  stage.onpointermove=e=>{
    const r=art.getBoundingClientRect()
    const x=e.clientX-r.x-r.width/2, y=e.clientY-r.y-r.height*.46
    const distance=Math.max(100,Math.hypot(x,y))
    for(const p of pupils)p.setAttribute('transform','translate('+x/distance*3+' '+y/distance*3+')')
  }
  stage.onpointerleave=()=>pupils.forEach(p=>p.removeAttribute('transform'))
}

// Export only the selected release's public observations. Browser notes never enter this card.
function xml(text){
  return String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
}
export function sweaterCard(result,rule){
  const {checks,decision,tag,headline}=result
  const good=decision==='GO'
  const score=checks.filter(c=>c.status==='pass').length
  const accent=good?'#83ffbd':'#ffb9b5'
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 780" width="1200" height="780" font-family="Helvetica,Arial,sans-serif">
    <title>Patchmas · Hermes ${xml(tag)} · ${xml(decision)} · Sandcovery recording</title>
    <defs><radialGradient id="cover" cx=".25" cy=".52" r=".72">
      <stop stop-color="${good?'#278680':'#803471'}"/><stop offset="1" stop-color="#1b193d"/>
    </radialGradient></defs>
    <rect width="1200" height="780" rx="34" fill="url(#cover)"/>
    <rect x="16" y="16" width="1168" height="748" rx="22" fill="none" stroke="#ffcf70" stroke-dasharray="6 8" stroke-width="3"/>
    <g fill="#ffdd80" font-size="23" font-weight="bold" letter-spacing="3">
      <text x="65" y="87">PATCHMAS · AGENT UPGRADE LAB</text>
      <text x="1135" y="87" text-anchor="end">HERMES · ${xml(tag)}</text>
    </g>
    <g transform="translate(56 154) scale(1.38)">${sweaterSvg(checks.map(c=>c.status),decision,tag)}</g>
    <g transform="translate(630 175)" fill="#fffaef">
      <text font-family="Georgia,serif" font-size="58" font-weight="bold" fill="${accent}">${xml(decision)} · ${score}/7</text>
      <text y="48" font-size="26" font-weight="bold">${xml(headline)}</text>
      ${checks.map((c,i)=>`<g transform="translate(0 ${98+i*48})">
        <path d="M0 12h493" stroke="#ffffff" opacity=".22"/>
        <text font-size="20">${i+1}  ${xml(c.label)}</text>
        <text x="493" text-anchor="end" font-size="20" font-weight="bold" fill="${c.status==='pass'?'#83ffbd':'#ffbbac'}">${xml(c.value)}</text>
      </g>`).join('')}
    </g>
    <text x="600" y="662" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="28" fill="#ffedbd">“${xml(rule)}”</text>
    <text x="600" y="717" text-anchor="middle" font-size="19" fill="white">Recorded on Sandcovery · One reset per release · Human review only · No upgrade or email sent</text>
  </svg>`
}

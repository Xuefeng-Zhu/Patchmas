// All paint servers, clips and reuse references are local to this SVG.
const ink='#291332', ivory='#fff6d6', red='#ef2241', berry='#a50e3f'
const pine='#03594f', mint='#43efcc', pink='#ff68b1', gold='#ffd251'
const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('')
const mirror=shape=>shape+'<g transform="translate(400 0) scale(-1 1)">'+shape+'</g>'
const circle=(x,y,r,fill)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`
const patch={
  pass:[mint,'M-6 0l4 5L6-5'],
  fail:[red,'M-5-5L5 5M-5 5L5-5'],
  warning:[gold,'M0-6v7M0 6v.2'],
  unknown:[ivory,'M-4-4C-3-9 5-8 4-3Q4-1 0 1V2M0 6v.2']
}
const torso='M151 20Q117 27 96 37L76 53Q95 92 96 135L91 265Q91 273 97 277L97 294Q97 301 105 301Q200 307 295 301Q303 301 303 294L303 277Q309 273 309 265L304 135Q305 92 324 53L304 37Q283 27 249 20Z'
const arm='M-36 10Q-35-17-13-22Q13-26 31-6L34 93L31 142Q30 148 26 150L28 171Q0 179-28 171L-26 150Q-32 147-33 138L-37 86Z'
const neckline='M148 19Q149 7 164 10Q200 17 236 10Q251 7 252 19Q250 62 200 63Q150 62 148 19Z'
const sleeve=content=>mirror(`<g transform="translate(104 59) rotate(23)">${content}</g>`)
const paint=(id,name)=>`url(#${id}-${name})`
const sparkle=(x,y,s)=>`<path transform="translate(${x} ${y}) scale(${s})" d="M0-8Q.8-.8 6 0Q.8.8 0 8Q-.8.8-6 0Q-.8-.8 0-8Z" fill="#fff"/>`

// The wool is shaded at three scales: individual yarn loops, interlaced
// cable borders, then soft folds over the full sleeve and chest.
function definitions(id,happy) {
  const stops=tones=>tones.map(([offset,color,opacity=1])=>
    `<stop offset="${offset}%" stop-color="${color}" stop-opacity="${opacity}"/>`).join('')
  const linear=(name,tones,direction='x2="0" y2="1"')=>
    `<linearGradient id="${id}-${name}" ${direction}>${stops(tones)}</linearGradient>`
  const radial=(name,tones,focus='cx=".36" cy=".26" r=".77"')=>
    `<radialGradient id="${id}-${name}" ${focus}>${stops(tones)}</radialGradient>`
  const bulbs=[['#aefff5','#14efc3','#007783'],['#fffab2','#ffbd02','#ec5119'],
    ['#fff0f9','#ff48a3','#a5006a'],['#f7faff','#98d7ff','#684bde']]
  return `<defs>
    <clipPath id="${id}-arm"><path d="${arm}"/></clipPath>
    <clipPath id="${id}-body"><path d="${torso}"/></clipPath>
    ${linear('fold',[[0,ink,.52],[6,ink,.22],[14,ivory,.14],[25,ivory,0],
      [44,ivory,.08],[70,ink,.07],[86,ink,.28],[95,pink,.14],[100,ink,.56]],'x2="1" y2="0"')}
    ${linear('rim',[[0,'#fffff7'],[48,'#fff4c6'],[72,'#f9b9e2'],[100,'#b4adff']])}
    ${linear('velvet',[[0,'#ff643d'],[35,red],[78,'#db0042'],[100,'#720b47']])}
    ${linear('felt',[[0,'#008980'],[32,pine],[100,'#00293f']])}
    ${linear('foil',[[0,'#fffbe0'],[35,gold],[63,'#f27d1b'],[100,'#a63721']])}
    ${linear('antler',[[0,'#ffc959'],[38,'#e99a37'],[65,'#b85528'],[100,'#893326']])}
    ${linear('glaze',[[0,'white',.65],[24,'white',.03],[58,ink,0],[100,ink,.34]])}
    ${radial('wool',[[0,'#ffe09c'],[43,'#fdab49'],[78,'#dc6634'],[100,'#9b3737']])}
    ${radial('cream',[[0,'#fffee7'],[60,'#ffdf99'],[100,'#e88950']])}
    ${radial('eye',[[0,'#fff'],[56,'#fffeff'],[87,'#c1dcff'],[100,'#8d80b5']])}
    ${radial('iris',[[0,'#140f2d'],[54,'#251645'],[78,'#584b98'],[100,'#1c1241']])}
    ${radial('nose',happy?
      [[0,'#e4ffbc'],[26,'#47ffbc'],[58,'#00d397'],[86,'#007f7d'],[100,'#05546c']]:
      [[0,'#ffe29d'],[24,'#ff6848'],[52,'#ff0c36'],[85,'#d00048'],[100,'#7b074f']])}
    ${radial('jingle',[[0,'#ffffea'],[24,'#ffed74'],[58,'#ffa611'],[88,'#c44810'],[100,'#ffe050']])}
    ${bulbs.map(([light,mid,dark],i)=>
      radial('glass'+i,[[0,'#fff'],[23,light],[61,mid],[95,dark],[100,light]])+
      radial('glow'+i,[[0,light,.88],[22,mid,.54],[100,mid,0]],'r=".5" cx=".5" cy=".5"')).join('')}
    <pattern id="${id}-knit" width="5" height="6" patternUnits="userSpaceOnUse">
      <path d="M.5 0Q.2 3.2 2.5 5.6Q5 3.1 4.6 0Q3.1.3 2.5 2.1Q2 .3.5 0" fill="${ink}" opacity=".32"/>
      <path d="M.7.2Q.4 2.8 2.5 4.5Q2.9 1.7.7.2M4.4.4Q2.6 1.6 2.7 4.5Q4.6 2.8 4.4.4" fill="${ivory}" opacity=".22"/>
      <path d="M1 .5l.8 1.9" stroke="#fff" opacity=".36" stroke-width=".55"/>
    </pattern>
    <pattern id="${id}-cable" width="14" height="20" patternUnits="userSpaceOnUse">
      <rect width="14" height="20" fill="#751040"/>
      <path d="M7-10C-8 2 22 0 7 10S22 20 7 30M7-10C22 2-8 0 7 10S-8 20 7 30" stroke="${ink}" stroke-width="7" fill="none"/>
      <path d="M7-10C-8 2 22 0 7 10S22 20 7 30" stroke="${red}" stroke-width="5" fill="none"/>
      <path d="M7-10C22 2-8 0 7 10S-8 20 7 30" stroke="#ff704f" stroke-width="5" fill="none"/>
      <path d="M10-2C8 3 0 2 4 7M10 18C8 23 0 22 4 27M4 3C6 0 11 4 9 8M6 11Q13 15 9 17" stroke="#ffe4b7" opacity=".83" stroke-width="1.3" fill="none"/>
    </pattern>
    <pattern id="${id}-rib" width="9" height="8" patternUnits="userSpaceOnUse">
      <rect width="9" height="8" fill="${berry}"/>
      <path d="M2-3V12" stroke="#6d0938" stroke-width="4"/>
      <path d="M4-3V12" stroke="${red}" stroke-width="5"/>
      <path d="M3-3V12" stroke="#ff9173" stroke-width="1.2"/>
      <path d="M1 0Q4 1 5 6Q8 2 8 0M1 4Q4 5 5 10Q8 6 8 4" fill="none" stroke="${ink}" opacity=".25"/>
    </pattern>
    <pattern id="${id}-tuft" width="6" height="7" patternUnits="userSpaceOnUse">
      <path d="M1 0l1.3 2M4 3l-1 1.7" stroke="${ink}" opacity=".13"/>
      <path d="M2 3l-1 2M4 0l1 2" stroke="${ivory}" opacity=".34"/>
    </pattern>
  </defs>`
}

function stitch(status,i,id){
  const [color,mark]=patch[status]
  return `<g class="stitch ${status}-stitch" transform="translate(${119+i*27} 243) rotate(${[1,-3,1,-1,3,-2,2][i]})">
    <g>
      <rect x="-12.5" y="-10.5" width="25" height="26" rx="6" fill="${ink}"/>
      <rect x="-12.5" y="-13" width="25" height="25" rx="5.5" fill="${color}" stroke="${ink}" stroke-width="1.4"/>
      <rect x="-12" y="-12.5" width="24" height="24" rx="5" fill="${paint(id,'glaze')}"/>
      <rect x="-10" y="-10.5" width="20" height="20" rx="3.5" fill="none" stroke="${ink}" stroke-opacity=".55" stroke-dasharray="2 3"/>
      <path d="${mark}" fill="none" stroke="${status==='fail'?ivory:ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
  </g>`
}

function star(x,y,scale,color){
  // Stepped Fair Isle snowflake.
  return `<g transform="translate(${x} ${y}) scale(${scale})" fill="${color}">
    ${repeat(4,i=>`<path transform="rotate(${i*90})" d="M-3-4v-8h-3v-6h3v-4h6v4h3v6H3v8Zm9-2v-6h4v-4h6v6h-4v4Z"/>`)}
    <path d="M-7 0 0-7 7 0 0 7Z"/>
  </g>`
}

function knitSleeves(id){
  return sleeve(`<g clip-path="url(#${id}-arm)">
    <path d="M-40-28H40V178H-40Z" fill="${paint(id,'velvet')}"/>
    <path d="M-38 19H38M-38 123H38" stroke="${pink}" stroke-width="9"/>
    <path d="M-39 27H39M-39 136H39" stroke="${gold}" stroke-width="4" stroke-dasharray="5 4"/>
    <path d="M-42 50H42V108H-42Z" fill="${paint(id,'felt')}" stroke="${mint}" stroke-width="5"/>
    <path d="M-42 34l10 8 10-8 11 8 11-8 11 8 11-8 10 8 10-8M-42 116H42" fill="none" stroke="${ivory}" stroke-width="5"/>
    ${star(-2,79,.98,ivory)}${circle(-2,79,5,pink)}
    ${[-1,1].map(sign=>[-1,1].map(d=>circle(18*sign,79+17*d,2.6,gold)).join('')).join('')}
    <path d="${arm}" fill="${paint(id,'knit')}"/>
    <g transform="translate(-35 -2)">
      <rect width="14" height="153" rx="7" fill="${paint(id,'cable')}"/>
      <rect x="56" width="14" height="153" rx="7" fill="${paint(id,'cable')}"/>
    </g>
    <path d="M-34 143Q-6 153 34 139" stroke="#771136" stroke-width="7" fill="none" opacity=".45"/>
    <path d="M-35 146Q0 152 35 146V180H-35Z" fill="${paint(id,'rib')}" stroke="${ink}" stroke-width="2.6"/>
    <path d="M-32 164Q0 170 32 164" fill="none" stroke="${ivory}" stroke-width="4" stroke-dasharray="4 3"/>
    <path d="${arm}" fill="${paint(id,'fold')}"/>
    <path d="M-35 45Q-35 4-27-1" stroke="${ivory}" opacity=".7" stroke-width="3.5" fill="none"/>
  </g><path d="${arm}" fill="none" stroke="${ink}" stroke-width="3"/>`)
}

function lights(id) {
  const garland='M91 43Q200 99 309 43'
  // Alternating foil whiskers follow the garland's arc.
  const tinsel=Array.from({length:4},(_,k)=>repeat(18,i=>{
    const x=92+3*(4*i+k)
    const y=71-(x-200)**2/425
    const dx=(i%3-1)*4, dy=4+(i*7+k*3)%5
    return `M${x-dx} ${(y-dy).toFixed(1)}l${2*dx} ${2*dy}`
  }))
  return `<path d="${garland}" fill="none" stroke="${ink}" stroke-width="9"/>
    ${tinsel.map((line,k)=>`<path d="${line}" stroke="${[gold,pink,ivory,mint][k]}" stroke-width="${k===2?1.5:2.4}"/>`).join('')}
    <path d="${garland}" fill="none" stroke="${ink}" stroke-width="2.6" stroke-dasharray="6 2"/>
    ${repeat(11,i=>{
      const x=100+i*20, y=71-(x-200)**2/425
      const bulb=[3,1,2,0,1,3,2,1,0,2,3][i]
      return `<g transform="translate(${x} ${y}) rotate(${(i%2?1:-1)*18})">
        ${circle(0,10,17,paint(id,'glow'+bulb))}
        <rect x="-3.6" y="-2" width="7.2" height="7.5" rx="1.6" fill="${ink}"/>
        <path d="M-2 0H2M-2 2H2" stroke="${gold}" stroke-width=".9"/>
        <path d="M-3 4C-12 12-2 20 0 20S12 12 3 4Z" fill="${paint(id,'glass'+bulb)}" stroke="${ink}" stroke-width="1.2"/>
        <path d="M-2 7q-2 1-1 4" stroke="#fff" stroke-width="1.9" fill="none" stroke-linecap="round"/>
        ${i%3===0?sparkle(5,12,.66):''}
      </g>`
    })}`
}

function antlers(id){
  const horn='M171 121Q148 111 146 81M154 106Q139 105 131 91M160 110Q171 105 171 93'
  return mirror(`
    <path d="${horn}" transform="translate(1 3)" fill="none" stroke="${ink}" stroke-width="15" opacity=".6"/>
    <path d="${horn}" fill="none" stroke="${ink}" stroke-width="15"/>
    <path d="${horn}" fill="none" stroke="${paint(id,'antler')}" stroke-width="11"/>
    <path d="M144 81Q144 94 150 103M128 90Q131 98 139 102M168 93L166 99M157 111L165 115" stroke="#fff0a5" stroke-width="2.6" fill="none"/>
    <path d="M147 95l6-2M147 89l5-1M156 107l3-4" stroke="#96411e" stroke-width="1.4" fill="none"/>
    <path d="M139 81Q138 76 142 76Q148 70 153 78Q154 86 148 82Q145 87 143 83Q138 84 139 81Z" fill="${ivory}" stroke="${ink}" stroke-width="1.2"/>
  `)
}

function eye(id,x,y,offset){
  // Do not mirror pupils. Both use the same translation axis for eye tracking.
  return `<ellipse cx="${x}" cy="${y+2}" rx="18.5" ry="23.5" fill="#963d23"/>
    <ellipse cx="${x}" cy="${y}" rx="17.5" ry="21.4" fill="${paint(id,'eye')}" stroke="${ink}" stroke-width="2.7"/>
    <g transform="translate(${x+offset} ${y-1})">
      <g class="pupil">
        <ellipse rx="10.5" ry="13" fill="${paint(id,'iris')}" stroke="${ink}" stroke-width="1.3"/>
        ${circle(-3.5,-5,4,'white')}${circle(4.8,3.4,2,'#8ce3ff')}
      </g>
    </g>`
}

function nose(id,happy){
  return `<ellipse cx="201" cy="165" rx="24" ry="17" fill="#762043" opacity=".55"/>
    <g class="nose">
      ${circle(200,157,35,paint(id,'glow'+(happy?0:2)))}
      <ellipse cx="200" cy="158" rx="23.5" ry="18.4" fill="${paint(id,'nose')}" stroke="${ink}" stroke-width="2.6"/>
      <path d="M181 158C182 146 196 141 207 143" stroke="${happy?'#cdfff5':'#ffbe8d'}" stroke-width="1.9" fill="none"/>
      <ellipse cx="191" cy="150" rx="6" ry="3.5" transform="rotate(-28 191 150)" fill="#fff"/>
      ${circle(199,148,1.8,ivory)}
      <path d="M209 172Q218 170 220 162" stroke="${happy?'#4bfff3':'#ff738d'}" fill="none" stroke-width="2.6"/>
      ${sparkle(220,150,.8)}
    </g>`
}

function reindeer(id,happy){
  const ear='M171 124Q145 103 122 117Q130 144 163 141Z'
  const head='M153 146Q152 117 185 110L178 100Q189 99 198 106L211 95L214 109Q245 113 247 145Q263 167 242 184Q230 199 201 201Q165 202 151 178Q142 164 153 146Z'
  return `<g transform="rotate(-5 200 154)" stroke-linecap="round" stroke-linejoin="round">
    ${antlers(id)}
    ${mirror(`<path d="${ear}" transform="translate(0 4)" fill="${ink}" opacity=".65"/>
      <path d="${ear}" fill="${paint(id,'wool')}" stroke="${ink}" stroke-width="3"/>
      <path d="M160 135Q148 119 131 120Q141 136 160 135" fill="${pink}" stroke="#963d23" stroke-width="2"/>
      <path d="M132 116Q145 111 157 120" stroke="#fff3bd" stroke-width="2" fill="none"/>`)}
    <path d="M129 95v13M266 92v12" stroke="${gold}" stroke-width="2"/>
    ${circle(129,110,7.7,ink)}${circle(129,110,6,paint(id,'glass2'))}${sparkle(126,108,.5)}
    ${circle(266,108,9,ink)}${circle(266,108,7.5,paint(id,'glass0'))}${sparkle(263,106,.54)}
    <path d="${head}" transform="translate(2 6)" stroke="${ink}" stroke-width="7" fill="${ink}" opacity=".58"/>
    <path d="${head}" fill="${paint(id,'wool')}" stroke="${ink}" stroke-width="3.5"/>
    <path d="${head}" fill="url(#${id}-tuft)"/>
    <path d="M155 149Q140 172 168 186M233 184Q254 171 245 150M157 137Q157 119 184 113M216 113Q236 115 241 132" stroke="#fff2c2" stroke-width="1.9" stroke-dasharray="2 4" fill="none"/>
    <path d="M177 106l8 6-10 2M201 108l8-7" stroke="#ffdf8a" stroke-width="2.3" fill="none"/>
    ${eye(id,182,138,3.5)}
    ${happy?`<path d="M205 141Q219 117 232 138M228 133l7-4" fill="none" stroke="${ink}" stroke-width="5"/>
      ${sparkle(216,133,1)}`:eye(id,218,136,-3.8)}
    <path d="${happy?'M169 117q5-6 12-5M211 115q7-5 15 1':'M169 117q6 0 13-7M215 109q5 6 13 7'}" stroke="${ink}" stroke-width="4" fill="none"/>
    ${mirror(`<ellipse cx="160" cy="160" rx="10" ry="8" fill="#ff6680"/>
      <path d="M156 158l-2 3M161 158l-2 4M166 159l-2 4" stroke="#ffcac4" stroke-width="1.5"/>`)}
    <ellipse cx="200" cy="175" rx="35" ry="22" fill="${paint(id,'cream')}" stroke="${ink}" stroke-width="2.3"/>
    <path d="M168 176Q178 201 216 192Q229 190 233 176" fill="none" stroke="#9d492c" stroke-width="1.3" stroke-dasharray="2 4"/>
    ${mirror(`${circle(174,172,1.5,'#9d492c')}${circle(179,169,1.5,'#9d492c')}${circle(181,175,1.5,'#9d492c')}`)}
    <path d="${happy?'M182 173Q199 179 218 171Q205 205 182 173':'M191 188Q185 170 200 170Q213 170 210 187Q201 195 191 188Z'}" fill="${ink}"/>
    <path d="M194 187q5-9 13-2q-4 6-13 2" fill="${pink}"/>
    <path d="M193 174l2 6 6-1v-5Z" fill="#fff"/>
    ${nose(id,happy)}
    <path d="M165 188Q200 201 234 188Q244 196 235 208Q201 221 165 208Q156 197 165 188Z" fill="${berry}" stroke="${ink}" stroke-width="3"/>
    <path d="M167 195Q199 207 234 195" fill="none" stroke="${pink}" stroke-width="10"/>
    <path d="M166 195Q200 208 234 195" stroke="${mint}" stroke-width="9" stroke-dasharray="6 7" fill="none"/>
    <path d="M165 203Q200 215 234 203" stroke="${ivory}" stroke-width="2" stroke-dasharray="2 4" fill="none"/>
    ${circle(200,207,12,ink)}${circle(200,207,10,paint(id,'jingle'))}
    <path d="M192 208Q200 211 208 208M200 209v6" stroke="#832431" fill="none" stroke-width="2"/>
    ${circle(200,210,2.4,ink)}${sparkle(196,203,.62)}
  </g>`
}

function collar(){
  return `<path d="${neckline}" transform="translate(0 4)" fill="${ink}" opacity=".48"/>
    <path d="${neckline}" fill="${berry}" stroke="${ink}" stroke-width="3.4"/>
    <path d="M158 20Q201 27 242 20Q233 47 200 46Q168 46 158 20" fill="${ink}"/>
    <path d="M160 19Q201 26 240 19" stroke="${red}" fill="none" stroke-width="6" stroke-dasharray="4 2"/>
    ${repeat(17,i=>{
      const t=(i-8)*.18
      const x=200+39*Math.sin(t),y=16+30*Math.cos(t)
      return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(-t*57.3).toFixed(1)})">
        <rect x="-3.7" y="-1" width="7.4" height="15" rx="3.5" fill="${i%2?pink:red}" stroke="#7f1236" stroke-width="1"/>
        <path d="M-1.6 1v7" stroke="#ffdfb3" stroke-width="1.6"/>
      </g>`
    })}`
}

// Each column packs five rows of V-shaped stitches from top to bottom.
const glyphs={
  0:[31,17,31],1:[9,31,1],2:[23,21,29],3:[17,21,31],4:[28,4,31],
  5:[29,21,23],6:[31,21,23],7:[16,16,31],8:[31,21,31],9:[29,21,31],
  V:[30,1,30],N:[31,8,4,31],O:[14,17,14],G:[31,17,23],
  R:[31,20,11],E:[31,21,17],I:[17,31,17],W:[30,1,6,1,30],'-':[4,4],'.':[1],' ':[0]
}
function hem(tag,verdict){
  if(!/^v\d+\.\d+\.\d+$/.test(tag))return ''
  const label=tag.toUpperCase()+'  '+verdict
  const columns=[...label].flatMap(ch=>[...glyphs[ch]||[],0])
  const dx=Math.min(3.5,180/columns.length)
  let yarn=''
  columns.forEach((column,i)=>{
    for(let row=0;row<5;row++)if(column & (16>>row)){
      const x=(200+(i-columns.length/2)*dx).toFixed(2)
      yarn+='M'+x+' '+(280+row*3.3)+'l1.1 2.1 1.1-2.1'
    }
  })
  return `<g aria-label="${label}">
    <rect x="105" y="276" width="190" height="23" rx="5" fill="#791136"/>
    <path d="${yarn}" stroke="#fff1b4" stroke-width="1.65" stroke-linecap="round" fill="none"/>
  </g>`
}

export function sweaterSvg(rows,label,tag) {
  const states=Array.from({length:7},(_,i)=>typeof rows?.[i]==='string' && Object.hasOwn(patch,rows[i])?rows[i]:'unknown')
  const verdict=String(label??'').toUpperCase().replace(/[^A-Z0-9-]/g,'').slice(0,12)
  const id='acl-knit-'+verdict+'-'+states.map(s=>s[0]).join('')
  const happy=verdict==='GO'||verdict==='REPLAY'
  const wire=repeat(22,i=>`l10 ${i%2?-8:8}`)
  return `<svg class="acl-sweater" xmlns="http://www.w3.org/2000/svg" width="400" height="315" viewBox="0 0 400 315" role="img" aria-label="${verdict} sweater. Checks from left to right, ${states.join(', ')}." stroke-linejoin="round">
    ${definitions(id,happy)}
    <g fill="${ivory}" stroke="${paint(id,'rim')}" stroke-width="11">
      ${sleeve(`<path d="${arm}"/>`)}
      <path d="${torso}"/><path d="${neckline}"/>
    </g>
    ${knitSleeves(id)}
    <g clip-path="url(#${id}-body)">
      <path d="${torso}" fill="${paint(id,'velvet')}"/>
      <path d="M67 59Q200 100 333 59V224H67Z" fill="${paint(id,'felt')}"/>
      <path d="M71 42Q200 111 329 42M90 220H310" stroke="${mint}" stroke-width="7" fill="none"/>
      ${mirror(`
        ${star(120,101,.49,gold)}
        ${star(124,155,.74,ivory)}
        ${circle(124,155,3.5,pink)}
        <path d="M123 202l-12-11v-9h9v4h5v-4h10v9Z" fill="${pink}"/>
        <path d="M144 186l4 6-4 6-4-6ZM136 200l4 6-4 6-4-6Z" fill="${mint}"/>
        ${circle(115,124,3,mint)}${circle(111,138,3,pink)}${circle(151,203,2.5,gold)}
        ${star(118,42,.38,ivory)}
      `)}
      <path d="M86 222H314V271H86Z" fill="${berry}"/>
      <path d="M85 225H315" stroke="${gold}" stroke-width="3" stroke-dasharray="4 4"/>
      <path d="M90 259${wire}" stroke="${ivory}" stroke-width="4" fill="none"/>
      <path d="${torso}" fill="${paint(id,'knit')}"/>
      ${mirror(`<g transform="translate(94 96) rotate(1.7)">
        <rect width="14" height="122" rx="6" fill="${paint(id,'cable')}"/>
      </g>`)}
      <path d="M91 272Q200 278 309 272V306H91Z" fill="${paint(id,'rib')}" stroke="${ink}" stroke-width="3"/>
      <path d="M95 292Q200 299 305 292" stroke="${ivory}" stroke-width="4" stroke-dasharray="5 4" fill="none"/>
      <path d="${torso}" fill="${paint(id,'fold')}"/>
      ${hem(tag,verdict)}
      ${lights(id)}${reindeer(id,happy)}
      ${states.map((state,i)=>stitch(state,i,id)).join('')}
    </g>
    <path d="${torso}" fill="none" stroke="${ink}" stroke-width="3.4"/>
    ${collar()}
    ${sparkle(91,45,1)}${sparkle(299,29,.85)}${sparkle(308,140,.9)}${sparkle(104,204,.55)}
    ${sparkle(47,121,1.3)}${sparkle(356,146,1.25)}${sparkle(99,277,1.15)}${sparkle(300,296,1)}
  </svg>`
}

import {sweaterSvg} from './sweater.js'
import {letter,globe,gift} from './holiday.js'

// This player only steps through a previously verified local file.
const frames=[
  ['initial','Seed file','Orchard saved','The first read confirmed two open tasks in list view. Fly then saved checkpoint v1.'],
  ['beforeA','Reset for A','Start A from v1','The first restore returned the exact original file.'],
  ['afterA','Edit A','Finish Field notes','Only the first task changed. The layout stayed on list.'],
  ['beforeB','Reset for B','Undo the task change','Restoring v1 put Field notes back on the open list before the next edit.'],
  ['afterB','Edit B','Switch to board','Both tasks stayed open. Only the layout changed.'],
  ['final','Restore v1','Back to the original','The last read matched the original file byte for byte.'],
  ['inventory','Cleanup','All wrapped up','The checkpoint list was empty before Sprite deletion. The original inventory was unchanged.']
]

export function showReplay({main,request,icon,esc,download,openDetail,fmt,price}){
  let closed=false, timer=null, index=frames.length-1
  const find=id=>main.querySelector('#'+id)
  main.innerHTML='<p role="status">Verifying the recorded Fly replay…</p>'
  request('/api/replay').then(data=>{
    if(closed)return
    const steps=Object.fromEntries(data.steps.map(s=>[s.step,s]))
    const ms=Date.parse(steps.inventory.time)-Date.parse(steps.preflight.time)
    const elapsed=r=>((Date.parse(r.time)-Date.parse(steps.preflight.time))/1000).toFixed(3)
    main.innerHTML=`<div class="heading"><div class="reportName">${globe}<div>
      <div class="eyebrow">Fly Sprites 2 <span>/</span> Orchard</div>
      <h1>One checkpoint, two edits</h1></div></div>
      <div class="source">${icon('db')}<div><b>Recorded on Fly</b><small>${fmt(steps.initial.time)} · Read only</small></div></div></div>
      <p class="intro">One Sprite restored the same v1 checkpoint three times. All six file checks passed. Both edits ran sequentially.</p>
      <section class="surface player">
        <div class="scene">
          <div class="sceneText"><div id="stepNumber" class="eyebrow"></div>
          <div aria-live="polite" aria-atomic="true"><h2 id="action"></h2><p id="description"></p></div>
          <div id="readHash"></div>
          <div class="transport"><button id="play" class="primary"></button><button class="linkBtn" id="inspect">${icon('file')}View receipt</button></div></div>
          <div class="miniJumper" id="garment"></div>
          <div class="project" id="project"></div>
        </div>
        <div id="sequence" role="group" aria-label="Replay steps">
          ${frames.map(([key,name],i)=>`<button data-index="${i}"><b>${i+1}</b><span>${name}</span><small>+${elapsed(steps[key])} s</small></button>`).join('')}
        </div>
      </section>
      <div class="foot"><span>Local playback · No connection to Fly · ${(ms/1000).toFixed(3)} s including cleanup</span>
      <span>Estimated usage <b>${price(data.estimatedUsd)}</b> · ${data.meter.partial?'Awaiting Fly metering':'Public rates before credits'}</span></div>
      <section class="surface replayTable"><div class="cardhead"><h2>${letter}File readbacks</h2>
        <button id="saveReplay" class="linkBtn">${icon('save')}Download JSON</button></div>
        <table><thead><tr><th>Read</th><th>Field notes</th><th>Layout</th><th>SHA-256</th></tr></thead>
        <tbody>${frames.slice(0,6).map(([k,title],i)=>`<tr data-read="${i}"><th scope="row">${title}</th>
          <td>${k==='afterA'?'Done':'Open'}</td><td>${k==='afterB'?'Board':'List'}</td>
          <td><code>${esc(steps[k].sha256.slice(0,10))}</code></td></tr>`).join('')}</tbody></table>
        <div class="finding">${icon('info')}<div><strong>What this proves</strong>
          <p>After restoring v1, the second edit began with the original task state. This test used synthetic JSON only. It did not run Hermes, copy external services or test simultaneous forks.</p></div></div>
      </section>
      <div class="foot"><a href="#restore" class="linkBtn">Earlier cold-stop test ${icon('arrow')}</a>
        <a href="#lab" class="linkBtn">Local fork simulation ${icon('arrow')}</a></div>`
    function update(){
      const [key,,title,desc]=frames[index]
      const state=steps[key]
      const done=key==='afterA', board=key==='afterB', cleanup=key==='inventory'
      find('stepNumber').textContent='Step '+(index+1)+' of 7  /  +'+elapsed(state)+' s'
      find('action').textContent=title
      find('description').textContent=desc
      find('readHash').textContent=cleanup?'Checkpoint and Sprite deleted · HTTP 204':
        state.bytes+' bytes · SHA-256 '+state.sha256.slice(0,12)+'…'
      find('garment').innerHTML=sweaterSvg(frames.map((_,i)=>i<=index?'pass':'unknown'),'REPLAY')
      find('project').innerHTML=cleanup?`<div class="wrapped">${icon('ok')}${gift}<b>Cleanup verified</b>
         <small>0 checkpoints left<br>Temporary Sprite absent</small></div>`:`
        <b>Orchard</b><div class="sheetState ${board?'board':''}">
        <div class="task ${done?'done':''}"><span>${done?icon('ok'):''}</span>Field notes</div>
        <div class="task"><span></span>Map legend</div></div>
        <div class="pair">Layout <b>${board?'Board':'List'}</b></div><div class="pair">Units <b>Metric</b></div>`
      for(const b of main.querySelectorAll('[data-index]'))b.setAttribute('aria-current',Number(b.dataset.index)===index?'step':'false')
      for(const row of main.querySelectorAll('[data-read]'))row.classList.toggle('selectedRow',Number(row.dataset.read)===index)
      find('play').innerHTML=timer?'Pause':icon('play')+(index===6?'Play recording':'Continue')
    }
    function pause(){clearInterval(timer);timer=null}
    for(const btn of main.querySelectorAll('[data-index]')){
      btn.onclick=()=>{pause();index=Number(btn.dataset.index);update()}
    }
    find('play').onclick=()=>{
      if(timer)pause()
      else {
        if(index===6)index=0
        timer=setInterval(()=>{index++;if(index===6)pause();update()},2200)
      }
      update()
    }
    find('saveReplay').onclick=()=>download(data,'orchard-fly-replay')
    find('inspect').onclick=()=>{
      pause();update()
      openDetail('Sequential replay','Fly Sprites 2 · Recorded UTC',`
          <p>The initial file read took place at <code>${esc(steps.initial.time)}</code>. Fly created v1 at <code>${esc(steps.checkpoint.created)}</code>. The controller confirmed the same creation time before each restore and deletion.</p>
        <h3>Readbacks · SHA-256</h3>
        ${frames.slice(0,6).map(([k,t])=>`<p>${t} · ${steps[k].bytes} bytes</p><pre>${esc(steps[k].sha256)}</pre>`).join('')}
        <h3>Lifecycle requests</h3>
        <pre>${data.requests.filter(r=>r.method!=='GET').map(r=>esc(r.time.slice(11,23)+'  '+r.status+'  '+r.method+' '+(r.route||'/sprite')+(r.checkpointId?' '+r.checkpointId:''))).join('\n')}</pre>
        <p>Each POST /exec only read the fixed JSON file. The operator confirmed free coverage before creation and an unchanged inventory after cleanup. Account figures are withheld.</p>
        <h3>Usage estimate · ${price(data.estimatedUsd)}</h3>
        <p>Calculated using public rates. The actual invoice may update later.</p><pre>${esc(JSON.stringify(data.meter,null,2))}</pre>`)
    }
    update()
  }).catch(e=>{if(!closed)main.textContent='Could not display the replay. '+e.message})
  return ()=>{closed=true;clearInterval(timer)}
}

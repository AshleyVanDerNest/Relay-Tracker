'use strict'
const $=s=>document.querySelector(s), app=$('#app'), modal=$('dialog'), form=$('form')
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;')
const statuses=['To do','In progress','Blocked','Completed'], levels=['High','Medium','Low']
const colors=['#7356eb','#15af9a','#ff9955','#4084ee','#e96395']
const palettes=[['#eef0f5','#586173'],['#e5efff','#225ebc'],['#ffe8e8','#bd383f'],['#def7ee','#127957'],['#ede7ff','#6545ba'],['#ffefdb','#995719']]
const tint=i=>'background:'+palettes[i][0]+';color:'+palettes[i][1]
function icon(path,size=17){
 return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>'
}
const plus=icon('M12 5v14M5 12h14'), folder=icon('M2 6q0-2 2-2h6l3 3h7q2 0 2 2v9q0 2-2 2H4q-2 0-2-2Z')
const art=`<svg viewBox="0 0 500 150" preserveAspectRatio="none" aria-hidden="true">
<circle cx="355" cy="78" r="54" fill="#fff6db"/>
<path fill="#dedafa" d="M0 150L128 86L160 96L219 57L311 116L445 69L500 93V150"/>
<path fill="#c4bafa" d="M64 150L199 89L240 102L315 40L400 107L500 67V150"/>
<path fill="#9988ef" d="M315 40L400 107L474 80L500 98V150H344L303 78L274 95Z"/>
<path fill="#fff" d="M270 77L315 40L353 70L325 62L314 71L305 61Z"/>
<path fill="#ab9afa" d="M0 150Q119 84 239 122T500 99V150"/>
<path fill="#8169e5" d="M137 150Q212 108 294 121T500 88V150"/>
<path fill="#6650cd" d="M312 150Q414 140 500 94V150"/>
<path stroke="#5640bc" stroke-width="2" d="M315 41V7"/><path fill="#704bea" d="M316 7L348 15L316 23"/>
<path fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="5 5" d="M80 150Q313 99 273 94T312 51"/>
<path stroke="#a195df" fill="none" stroke-width="2" d="M158 38l7 4 7-6m19-14 5 3 6-4m221 25 7 4 8-6"/></svg>`
const uid=()=>crypto.randomUUID()
function date(offset=0){
 const d=new Date()
 d.setDate(d.getDate()+offset)
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
function samples(){
 const result=[]
 function add(kind,name,parent,extra={}){
  const id=uid()
  result.push({id,kind,name,parent,...extra})
  return id
 }
 const people=['Alex Morgan','Sam Patel','Jamie Chen','Taylor Adams']
 function phase(p,name,names,states){
  const g=add('phase',name,p)
  names.forEach((n,i)=>add('task',n,g,{owner:people[i%4],due:date(i*2+1),priority:[1,0,0,2][i%4],status:states[i]}))
 }
 const p=add('project','Riverside Precinct',null)
 phase(p,'Roads & stormwater',['Confirm road alignment','Review stormwater layout','Resolve services clash','Submit drawings to City'],[3,1,2,0])
 phase(p,'Bulk earthworks',['Verify survey levels','Finalise platform design','Update cut and fill quantities','Issue earthworks drawings'],[3,3,1,0])
 phase(p,'Water reticulation',['Confirm connection points','Prepare network layout'],[3,1])
 phase(add('project','Campus Upgrade',null),'Design review',['Review site plan','Issue comments'],[3,0])
 phase(add('project','Harbour Park',null),'Planning',['Arrange kick-off meeting'],[1])
 return result
}
const live=Boolean(config.url||config.key), storage='relay.demo.v1'
let rows=[],current='',filters={},sort='due',closed=new Set(), db, sync='Local demo · This browser only',timer
const get=id=>rows.find(r=>r.id===id), children=id=>rows.filter(r=>r.parent===id)
const opts=(a,v)=>a.map((x,i)=>'<option value="'+i+'" '+(v===i?'selected':'')+'>'+esc(x)+'</option>').join('')
const values=(a,v)=>a.map(([id,n])=>'<option value="'+esc(id)+'" '+(v===id?'selected':'')+'>'+esc(n)+'</option>').join('')
function progress(tasks,large=false){
 const n=tasks.filter(t=>t.status===3).length,total=tasks.length,pct=total?Math.round(n*100/total):0
 const bar='<progress aria-label="Completion" max="100" value="'+pct+'"></progress>'
 return large?`<div>Project progress<div class="row" style="margin-top:9px"><strong>${pct}%</strong><span class="muted">${n} of ${total} tasks completed</span></div>${bar}</div>`:
 `<span class="muted">${n}/${total}</span>${bar}`
}
function task(t){
 const initials=t.owner.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()
 const done=t.status===3
 return `<tr data-id="${t.id}"><td><div class="row"><input type="checkbox" aria-label="Complete task" ${done?'checked':''}><button class="task ${done?'done':''}" data-act="edit">${esc(t.name)}</button></div></td>
 <td><div class="who"><span class="avatar" style="${tint(1+t.owner.charCodeAt(0)%5)}">${esc(initials)}</span>${esc(t.owner)}</div></td>
 <td style="color:${!done&&t.due<date()?'#bc3642':'#50576b'}">${new Date(t.due+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</td>
 <td><div class="row"><i style="border-radius:100%;width:8px;height:8px;background:${['#ed606c','#efa532','#2db39a'][t.priority]}"></i>${levels[t.priority]}</div></td>
 <td><select aria-label="Task status" class="status" style="${tint(t.status)}">${opts(statuses,t.status)}</select></td></tr>`
}
function render(){
 const projects=children(null)
 if(!get(current)){current=projects[0]?.id;filters={}}
 const phases=children(current),all=phases.flatMap(g=>children(g.id))
 const owners=[...new Set(all.map(t=>t.owner))].sort()
 if(!owners.includes(filters.owner))delete filters.owner
 const phaseOptions=phases.map(g=>[g.id,g.name])
 function filter(key,label,list){
 return `<select aria-label="${label}" data-filter="${key}"><option value="">${label}</option>${values(list,filters[key])}</select>`
 }
 const x=$('aside')?.scrollTop||0
 app.innerHTML=`<aside><div class="brand"><span style="color:#6949e8">${icon('M2 8L12 2L22 8L12 14Z M2 13L12 19L22 13 M2 17L12 23L22 17',31)}</span>Relay</div>
 <div class="row between" style="padding:0 6px 10px 11px"><small>PROJECTS</small><button class="bare" style="width:auto" aria-label="New project" data-act="project">${plus}</button></div>
 <nav>${projects.map((p,i)=>`<button data-act="switch" data-id="${p.id}" class="${current===p.id?'active':''}"><i class="tile" style="--c:${colors[i%5]}"></i>${esc(p.name)}</button>`).join('')}
 <button class="muted" data-act="project">${plus} New project</button></nav>
 <footer><span id="sync">${esc(sync)}</span>${live?'<button data-act="logout">Sign out</button>':''}</footer></aside>
 <main><header><div class="row">${folder} Workspace <span> / </span> Projects</div><button data-act="export">${icon('M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5')} Export</button></header>
 <section><div class="row between"><h1>${esc(get(current)?.name||'Create your first project')}</h1>
 <button class="primary" data-act="${current?'task':'project'}">${plus} ${current?'Add task':'New project'}</button></div>
 ${current?`<div class="hero">${art}${progress(all,true)}</div>
 <div class="row filters">${filter('status','All statuses',statuses.map((s,i)=>[String(i),s]))}${filter('owner','All assignees',owners.map(n=>[n,n]))}${filter('parent','All deliverables',phaseOptions)}
 <select aria-label="Sort" class="push" id="sort">${values([['due','Sort by due date'],['priority','Sort by priority']],sort)}</select></div>
 ${phases.map((g,i)=>{
 const tasks=children(g.id), visible=tasks.filter(t=>Object.entries(filters).every(([k,v])=>!v||String(t[k])===v))
 .sort((a,b)=>(sort==='priority'?a.priority-b.priority:0)||a.due.localeCompare(b.due))
 if(filters.parent&&filters.parent!==g.id||!visible.length&&(filters.status||filters.owner))return ''
 return `<article data-id="${g.id}"><div class="group" data-act="collapse"><button class="bare" aria-label="Toggle deliverable">${icon(closed.has(g.id)?'M9 6l6 6-6 6':'M6 9l6 6 6-6')}</button><i class="tile" style="--c:${colors[i%5]}"></i><b>${esc(g.name)}</b><span class="push"></span>${progress(tasks)}</div>
 ${closed.has(g.id)?'':`<div class="scroll"><table><thead><tr><th>Task name</th><th>Assignee</th><th>Due date</th><th>Priority</th><th>Status</th></tr></thead><tbody>${visible.map(task).join('')}</tbody></table></div><button class="bare add" data-act="task">${plus} Add task</button>`}</article>`
 }).join('')||'<p>No deliverables or tasks match this view.</p>'}
 <button data-act="phase">${plus} Add deliverable</button>`:''}</section></main>`
 $('aside').scrollTop=x
}
function notify(msg){
 clearTimeout(timer)
 $('output').textContent=msg
 $('output').hidden=false
 timer=setTimeout(()=>$('output').hidden=true,4500)
}
function show(title,body,submit,save,locked=false){
 form.innerHTML=`<h2>${title}</h2>${body}<div role="alert" style="color:#b43440"></div><div class="row between">${locked?'':'<button type="button" id="cancel">Cancel</button>'}<button class="primary">${submit}</button></div>`
 if(!locked)$('#cancel').onclick=()=>modal.close()
 modal.oncancel=e=>{if(locked)e.preventDefault()}
 form.onsubmit=async e=>{
  e.preventDefault()
  const button=form.querySelector('.primary')
  button.disabled=true
  try{await save(Object.fromEntries(new FormData(form)));modal.close()}
  catch(err){form.querySelector('[role=alert]').textContent=err.message}
  finally{button.disabled=false}
 }
 modal.showModal()
}
function editor(kind,id){
 const t=kind==='edit'?get(id):null
 if(t)kind='task'
 const phases=children(current)
 if(kind==='task'&&!phases.length)kind='phase'
 const label={phase:'deliverable',project:'project',task:'task'}[kind]
 const field=(title,k,v='',type='text')=>`<label>${title}<input required pattern=".*\\S.*" maxlength="140" name="${k}" type="${type}" value="${esc(v)}" ${k==='owner'?'list="people"':''}></label>`
 const parent=current
 show(t?'Edit task':'Add '+label,field('Name','name',t?.name)+(kind==='task'?`
 <label>Deliverable<select name="parent">${values(phases.map(p=>[p.id,p.name]),t?.parent||id||filters.parent)}</select></label>
 ${field('Assignee','owner',t?.owner)}<datalist id="people">${[...new Set(rows.map(r=>r.owner).filter(Boolean))].map(n=>'<option value="'+esc(n)+'">').join('')}</datalist>
 ${field('Due date','due',t?.due||date(),'date')}
 <label>Priority<select name="priority">${opts(levels,t?.priority??1)}</select></label>
 <label>Status<select name="status">${opts(statuses,t?.status??0)}</select></label>`:''),t?'Save changes':'Add '+label,async data=>{
 const item={kind,name:data.name.trim(),parent:kind==='project'?null:parent}
 if(kind==='task')Object.assign(item,{owner:data.owner.trim(),parent:data.parent,due:data.due,status:+data.status,priority:+data.priority})
 await write(item,t)
 })
}
app.onclick=async e=>{
 const a=e.target.closest('[data-act]')?.dataset.act,id=e.target.closest('[data-id]')?.dataset.id
 if(a==='switch'){current=id;filters={};render()}
 if(a==='collapse'){closed.has(id)?closed.delete(id):closed.add(id);render()}
 if(['task','edit','phase','project'].includes(a))editor(a,id)
 if(a==='logout'){await db.auth.signOut({scope:'local'});location.reload()}
 if(a==='export'){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:'application/json'}))
 link.download='Relay-all-projects-'+date()+'.json'
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000)
 }
}
app.onchange=async({target:s})=>{
 if(s.dataset.filter){filters[s.dataset.filter]=s.value;render();return}
 if(s.id==='sort'){sort=s.value;render();return}
 const t=get(s.closest('tr').dataset.id)
 s.disabled=true
 try{await write({status:s.type==='checkbox'?(s.checked?3:0):+s.value},t)}
 catch(err){render();notify(err.message)}
}
let revision=0
async function write(item,t){
 const record=t?{...item,version:t.version+1}:{...item,id:uid(),version:1}
 if(live){
 const table=db.from('relay_items')
 const {data,error}=await (t?table.update(record).eq('id',t.id).eq('version',t.version):table.insert(record)).select()
 if(error)throw error
 if(!data.length){await refresh();throw Error('Someone edited this task. Close and reopen it to review changes.')}
 ++revision
 rows=rows.filter(r=>r.id!==data[0].id).concat(data).sort((a,b)=>a.created.localeCompare(b.created))
 }else{
 const next=t?rows.map(r=>r.id===t.id?{...r,...record}:r):[...rows,record]
 localStorage.setItem(storage,JSON.stringify(next));rows=next
 }
 if(!t||item.name){filters={};closed.delete(item.parent)}
 if(item.kind==='project')current=record.id
 render()
 if(live)refresh()
}
function state(msg){
 sync=msg
 if($('#sync'))$('#sync').textContent=msg
}
let connected=false
async function refresh(){
 const rev=++revision,next=[]
 try{
 for(;;){
 const {data,error}=await db.from('relay_items').select('*').order('created').order('id').range(next.length,next.length+499)
 if(error)throw error
 next.push(...data)
 if(data.length<500)break
 }
 if(rev!==revision)return
 state(connected?'● Live updates':'Checking every 20 seconds')
 if(!$('#sync')||JSON.stringify(rows)!==JSON.stringify(next)){rows=next;render()}
 }catch(err){state('Sync failed · Retrying');notify(err.message)}
}
async function start(){
 if(!live){
 rows=JSON.parse(localStorage.getItem(storage)||'null')||samples()
 localStorage.setItem(storage,JSON.stringify(rows))
 render();return
 }
 if(!config.key.startsWith('sb_publishable_')||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.url))throw Error('Check the project URL and publishable key in config.js.')
 const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm')
 db=createClient(config.url,config.key)
 const {data:{session}}=await db.auth.getSession()
 if(!session){
 show('Relay · Team sign in','<label>Email<input type="email" name="email" required></label><label>Password<input type="password" name="password" required></label>','Sign in',async credentials=>{
 const {error}=await db.auth.signInWithPassword(credentials)
 if(error)throw error
 location.reload()
 },true);return
 }
 db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')location.reload()})
 const {data,error}=await db.from('relay_members').select('id')
 if(error||!data.length){
 app.innerHTML='<section>Access unavailable. Check your connection or ask the project administrator to confirm membership. <button data-act="logout">Sign out</button></section>';return
 }
 state('Connecting…');render()
 db.channel('team').on('postgres_changes',{event:'*',schema:'public',table:'relay_items'},refresh)
 .subscribe(status=>{connected=status==='SUBSCRIBED';refresh()})
 await refresh()
 setInterval(refresh,20000)
 window.addEventListener('focus',refresh)
}
start().catch(e=>app.textContent='Relay could not start. '+e.message)

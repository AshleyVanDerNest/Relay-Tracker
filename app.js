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
 const people=['Ashley','Sam Patel','Alex Morgan','Jamie Chen','Taylor Adams']
 const packs=[
 ['Roads & stormwater','Confirm road alignment','Check culvert capacity','Resolve services clash','Issue drainage layout','Review municipal comments'],
 ['Bulk earthworks','Verify survey levels','Finalise platform design','Update cut and fill quantities','Check retaining heights','Issue earthworks drawings'],
 ['Water reticulation','Confirm connection points','Prepare network layout','Check pressure zones','Review valve schedule','Submit wayleave application'],
 ['Construction monitoring','Review material submission','Inspect trench backfill','Update snag register','Close out site instructions','Issue inspection notes'],
 ['Tender documentation','Measure pipe quantities','Prepare pricing schedule','Check drawing revisions','Coordinate tender review','Issue tender package']]
 ;['Riverside Precinct','Cape Logistics Park','Hillside Campus','Harbour Quarter','Westlake Estate'].forEach((name,i)=>{
 const p=add('project',name,null)
 for(let j=0;j<2;j++){
 const [title,...tasks]=packs[(i+j)%5],g=add('phase',title,p)
 tasks.forEach((n,k)=>{
 const a=j*5+k,done=a<[7,4,6,3,8][i]
 add('task',n,g,{owner:people[(a*a+i+j)%5],status:done?3:([18,26,34].includes(i*10+a)?2:(a+i)%2),due:date(done?-a:([7,14,35].includes(i*10+a)?-1-i:(i*7+a*3)%16)),priority:a===7?0:(i+a)%3})
 })
 }
 })
 return result
}
const live=Boolean(config.url||config.key), storage='relay.phase1.preview'
let rows=[],current='',filters={},sort='due',closed=new Set(), db, sync='Local demo · This browser only',timer
const get=id=>rows.find(r=>r.id===id), children=id=>rows.filter(r=>r.parent===id)
const opts=(a,v)=>a.map((x,i)=>'<option value="'+i+'" '+(v===i?'selected':'')+'>'+esc(x)+'</option>').join('')
const values=(a,v)=>a.map(([id,n])=>'<option value="'+esc(id)+'" '+(v===id?'selected':'')+'>'+esc(n)+'</option>').join('')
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
 const phases=t?children(get(t.parent).parent):current?children(current):rows.filter(r=>r.kind==='phase')
 if(kind==='task'&&!phases.length)kind='phase'
 const label={phase:'deliverable',project:'project',task:'task'}[kind]
 const field=(title,k,v='',type='text')=>`<label>${title}<input required pattern=".*\\S.*" maxlength="140" name="${k}" type="${type}" value="${esc(v)}" ${k==='owner'?'list="people"':''}></label>`
 const parent=current
 show(t?'Edit task':'Add '+label,field('Name','name',t?.name)+(kind==='task'?`
 <label>Deliverable<select name="parent">${values(phases.map(p=>[p.id,get(p.parent).name+' · '+p.name]),t?.parent||id||filters.parent)}</select></label>
 ${field('Assignee','owner',t?.owner)}<datalist id="people">${[...new Set(rows.map(r=>r.owner).filter(Boolean))].map(n=>'<option value="'+esc(n)+'">').join('')}</datalist>
 ${field('Due date','due',t?.due||date(),'date')}
 <label>Priority<select name="priority">${opts(levels,t?.priority??1)}</select></label>
 <label>Status<select name="status">${opts(statuses,t?.status??0)}</select></label>`:''),t?'Save changes':'Add '+label,async data=>{
 const item={kind,name:data.name.trim(),parent:kind==='project'?null:parent}
 if(kind==='task')Object.assign(item,{owner:data.owner.trim(),parent:data.parent,due:data.due,status:+data.status,priority:+data.priority})
 await write(item,t)
 })
}
let view=0,q='',month=0,drag,visible=[],account=''
const names=['Dashboard','Projects','All tasks','Board','Calendar','Workload','Weekly review']
const paths=['M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z','','M4 5l2 2 3-4M12 6h9M4 13l2 2 3-4M12 14h9M4 21h17','M3 4h5v16H3zM11 4h4v10h-4zM18 4h4v13h-4z','M3 5h18v16H3zM3 10h18M8 3v4M16 3v4','M3 20v-7h4v7zM10 20V4h4v16zM17 20V9h4v11z','M5 4h14v17H5zM9 2h6v5H9zM8 13l3 3 5-6']
const hue=['#8da1b9','#8174db','#e79831','#11ac92']
const tile=(i,j)=>`<span class="tile" style="${tint(j)}">${i}</span>`
const btn=(a,s,c='',id='')=>`<button class="${c}" data-a="${a}" data-id="${esc(id)}">${s}</button>`
const tag=(s,i)=>`<span class="tag" style="${tint(i)}">${esc(s)}</span>`
const person=n=>`<span class="avatar">${esc(n.split(/\s+/).slice(0,2).map(w=>w.charAt(0)).join('').toUpperCase())}</span> ${esc(n)}`
const tasks=()=>rows.filter(t=>t.kind==='task'),projects=()=>rows.filter(t=>t.kind==='project'),project=t=>get(get(t.parent)?.parent)
const open=t=>t.status!==3,late=t=>open(t)&&t.due<date(),blocked=t=>t.status===2
const end=()=>date((7-new Date().getDay())%7),week=t=>open(t)&&t.due>=date()&&t.due<=end()
const checks=[()=>true,open,t=>!open(t),late,blocked,week,t=>late(t)||blocked(t)||open(t)&&t.priority===0,t=>open(t)&&t.due>=date()&&t.due<=date(6)]
const labels=['Any deadline','Open','Completed','Overdue','Blocked','Due this week','Needs attention','Next 7 days']
const fmt=d=>new Date(d+'T12:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:d.slice(0,4)!==date().slice(0,4)?'numeric':undefined})
function due(t){
 const days=(Date.parse(t.due)-Date.parse(date()))/86400000
 return tag(!open(t)?'Completed':days<0?-days+'d overdue':days===0?'Today':days===1?'Tomorrow':days+'d left',!open(t)?3:days<0?2:days<=1?5:0)
}
function bar(n,total){
 const p=total?Math.round(n*100/total):0
 return `<span class="bar"><i style="width:${p}%"></i></span>${p}%`
}
function portfolio(ps){
 return `<div class="scroll"><table><thead><tr><th>Project</th><th>Progress</th><th>Open</th><th>Overdue</th><th>Health</th></tr></thead><tbody>${ps.map(p=>{
 const a=tasks().filter(t=>project(t)?.id===p.id),o=a.filter(open).length,l=a.filter(late)
 return `<tr><td>${btn('project',esc(p.name),'bare title',p.id)}</td><td style="white-space:nowrap">${bar(a.length-o,a.length)}</td><td>${o}</td><td>${l.length}</td><td>${!a.length?tag('No tasks',0):!o?tag('Complete',1):l.some(t=>!t.priority)?tag('Critical',2):l.length||a.some(blocked)?tag('At risk',5):tag('On track',3)}</td></tr>`
 }).join('')}</tbody></table></div>`
}
const heading=(s,a='')=>`<div class="row between pad"><h2>${s}</h2>${a}</div>`
const box=(s,b,a='')=>`<section class="box">${heading(s,a)}${b}</section>`
function dashboard(){
 const a=tasks(),ps=projects(),counts=statuses.map((_,i)=>a.filter(t=>t.status===i).length)
 let z=0
 const ring=counts.map((n,i)=>hue[i]+' '+z+'% '+(z+=n*100/(a.length||1))+'%').join(',')
 return `<div class="stats">${['Active projects','Open tasks','Completed','Overdue','Blocked','Due this week'].map((s,i)=>btn('metric',tile([folder,icon(paths[2]),icon('M21 12a9 9 0 1 1-5-8M8 11l4 4 9-10'),icon('M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v6l3 1'),icon('M12 3L2 21h20zM12 10v4m0 3v.1'),icon(paths[4])][i],[1,4,3,2,5,1][i])+`<div>${s}</div><strong>${i?a.filter(checks[i]).length:ps.filter(p=>active(p)).length}</strong>`,'stat',i)).join('')}</div>
 <div class="split">${box('Project overview',ps.length?portfolio(ps.slice(0,5)):'<p class="pad">Create your first project to start.</p>',btn('1','All projects →','bare'))}
 <section class="box pad"><h2>Task status</h2><div class="ring" style="background:${a.length?'conic-gradient('+ring+')':'var(--line)'}"><div><b>${a.length}</b><small>Total tasks</small></div></div>${statuses.map((s,i)=>btn('status',`<span><i class="dot" style="background:${hue[i]}"></i>${s}</span><b>${counts[i]}</b>`,'legend bare',i)).join('')}</section></div>
 ${box('Needs attention',list(a.filter(checks[6]).sort(byDate).slice(0,5)),btn('metric','View all →','bare',6))}
 ${box('Next 7 days',list(a.filter(checks[7]).sort(byDate).slice(0,6)),btn('metric','View all →','bare',7))}
 ${workload(a)}`
}
const active=p=>{const a=tasks().filter(t=>project(t)?.id===p.id);return !a.length||a.some(open)}
const byDate=(a,b)=>a.due.localeCompare(b.due)||a.priority-b.priority
const picker=t=>`<select aria-label="Status" data-task="${t.id}" style="${tint([0,4,5,3][t.status])}">${opts(statuses,t.status)}</select>`
const title=t=>btn('edit',esc(t.name),'bare title',t.id)+`<small>${esc(project(t)?.name)} · ${esc(get(t.parent)?.name)}</small>`
const priority=t=>tag(levels[t.priority],[2,5,0][t.priority])
function list(a){
 return a.length?`<div class="scroll"><table class="tasks"><thead><tr><th>Task / Deliverable</th><th>Assignee</th><th>Priority</th><th>Due date</th><th>Deadline</th><th>Status</th></tr></thead><tbody>${a.map(t=>`<tr><td>${title(t)}</td><td>${person(t.owner)}</td><td>${priority(t)}</td><td>${fmt(t.due)}</td><td>${due(t)}</td><td>${picker(t)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="pad">No tasks in this group.</p>'
}
const owners=a=>[...new Set(a.map(t=>t.owner))].sort()
function workload(a){
 const max=Math.max(1,...owners(a).map(n=>a.filter(t=>t.owner===n&&open(t)).length))
 return box('Team workload',`<div class="scroll"><table><thead><tr><th>Assignee</th><th>Open tasks</th><th>Due this week</th><th>Overdue</th><th>Blocked</th><th>Completed</th></tr></thead><tbody>${owners(a).map(n=>{
 const b=a.filter(t=>t.owner===n),k=b.filter(open).length
 return `<tr><td>${btn('owner',person(n),'bare',n)}</td><td><span class="bar"><i style="width:${k/max*100}%"></i></span>${k}</td>${[week,late,blocked,t=>!open(t)].map(f=>'<td>'+b.filter(f).length+'</td>').join('')}</tr>`
 }).join('')}</tbody></table></div><p class="pad">Bars compare open task counts. Tasks are equally weighted.</p>`)
}
function board(a){
 return '<div class="board">'+statuses.map((s,i)=>{
 const b=a.filter(t=>t.status===i)
 return `<div class="lane" data-lane="${i}"><h3><i class="dot" style="background:${hue[i]}"></i>${s} · ${b.length}</h3>${b.map(t=>`<div draggable="true" data-drag="${t.id}" class="box card">${priority(t)}<div>${title(t)}</div><br>${person(t.owner)}<p>${fmt(t.due)} · ${due(t)}</p>${picker(t)}</div>`).join('')}</div>`
 }).join('')+'</div>'
}
function calendar(a){
 let d=new Date();d.setDate(1);d.setMonth(d.getMonth()+month)
 const m=d.getMonth(),title=d.toLocaleDateString('en-GB',{month:'long',year:'numeric'})
 let s='Mon Tue Wed Thu Fri Sat Sun'.split(' ').map(x=>'<b class="pad" style="background:var(--card)">'+x+'</b>').join('')
 d.setDate(1-(d.getDay()+6)%7)
 for(let i=0;i<42;i++,d.setDate(d.getDate()+1)){
 const k=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
 s+=`<div class="day ${k===date()?'today':''}">${m===d.getMonth()?d.getDate()+a.filter(t=>t.due===k).map(t=>`<button data-a="edit" data-id="${t.id}" title="${esc(t.owner+' · '+t.name)}" class="tag" style="${tint(late(t)?2:[0,4,5,3][t.status])}">${esc(t.name)}</button>`).join(''):''}</div>`
 }
 return box(title,'<div class="scroll"><div class="grid">'+s+'</div></div>',`<div>${btn('prev','‹')} ${btn('now','Today')} ${btn('next','›')}</div>`)
}
function tools(){
 const pick=(k,l,p,v=filters[k])=>`<select aria-label="${l}" data-filter="${k}">${values([['',l],...p],v)}</select>`
 const pairs=a=>a.map((n,i)=>[String(i),n])
 return `<div class="row tools">${pick('project','All projects',projects().map(p=>[p.id,p.name]),current)}
 ${pick('parent','Deliverables',rows.filter(t=>t.kind==='phase'&&(!current||current===t.parent)).map(t=>[t.id,(current?'':get(t.parent)?.name+' · ')+t.name]))}
 ${pick('owner','Assignees',owners(tasks()).map(n=>[n,n]))}${pick('status','Status',pairs(statuses))}${pick('priority','Priority',pairs(levels))}
 ${pick('deadline','Deadlines',pairs(labels).slice(1))}${pick('sort','Due first',[['priority','Priority first']],sort)}${btn('clear','Clear','bare')}</div>`
}
function render(){
 const a=tasks().filter(t=>(!current||project(t)?.id===current)&&['parent','owner','status','priority'].every(k=>!filters[k]||String(t[k])===filters[k])&&checks[filters.deadline||0](t)&&[t.name,t.owner,get(t.parent)?.name,project(t)?.name].join(' ').toLowerCase().includes(q.toLowerCase().trim())).sort((x,y)=>sort==='priority'?x.priority-y.priority||byDate(x,y):byDate(x,y))
 visible=view===6?a.filter(open):a
 const p=get(current),ps=projects().filter(t=>!filters.active||active(t))
 let body=''
 if(!view)body=dashboard()
 if(view===1)body=box(filters.active?'Active projects':'Project portfolio',portfolio(ps),filters.active?btn('1','Show all','bare'):'')
 if(view===2){
 if(current)body=children(current).map(g=>{
 const b=a.filter(t=>t.parent===g.id)
 if(filters.parent&&g.id!==filters.parent)return ''
 return box(esc(g.name),list(b),`<div>${bar(b.filter(t=>!open(t)).length,b.length)} ${btn('task','+ Task','bare',g.id)}</div>`)
 }).join('')||'<p class="pad">Add a deliverable to start capturing tasks.</p>'
 else body=(q?'<div class="row tools">'+projects().filter(p=>p.name.toLowerCase().includes(q.toLowerCase())).map(p=>btn('project',folder+esc(p.name),'',p.id)).join('')+'</div>':'')+box('Task register · '+a.length,list(a))
 }
 if(view===3)body=board(a)
 if(view===4)body=calendar(a)
 if(view===5)body=workload(a)
 if(view===6)body=`<p class="pad">Open actions as of ${date()} · Each task appears once, under its first applicable heading.</p>`+['Blocked','Overdue','Next 7 days','Later'].map((n,i)=>box(n,list(visible.filter(t=>(blocked(t)?0:late(t)?1:checks[7](t)?2:3)===i)))).join('')
 const avatar=live?esc(account.slice(0,2).toUpperCase()):'AV'
 app.innerHTML=`<aside><div class="logo">${icon('M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',30)}Relay</div>
 ${names.map((n,i)=>(i===0?'<small>WORKSPACE</small>':i===5?'<small>TEAM</small>':'')+btn(i,(i===1?folder:icon(paths[i],19))+n,i===view?'active':'')).join('')}
 <svg class="terrain" viewBox="0 0 226 135" fill="none" stroke="#319492" stroke-width=".7">${Array.from({length:23},(_,i)=>`<path d="M-5 ${40+i*5} Q42 ${96+i*3} 97 ${58+i*4} T231 ${8+i*6}"/>`).join('')}</svg>
 <div class="foot"><b id="sync">${esc(sync)}</b><br>Relay 2.0 · Phase 1</div>${live?btn('logout','Sign out'):btn('reset','Reset sample data')}</aside>
 <main><header><button class="bare" data-a="menu" aria-label="Toggle navigation">${icon('M3 5h18v14H3zM9 5v14',21)}</button>
 <input id="search" type="search" placeholder="Search projects, tasks, people…" aria-label="Search all tasks" value="${esc(q)}">
 ${btn('csv',icon('M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5')+'<span class="wide">Export CSV</span>','push')}
 <button data-a="theme" class="bare" aria-label="Toggle dark mode">${icon('M21 14A9 9 0 0 1 10 3a9 9 0 0 0 11 11Z',20)}</button><span class="avatar">${avatar}</span></header>
 <div class="wrap"><div class="row between"><div><h1>${view===2&&p?esc(p.name):names[view]}</h1><p>${!view?new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):['','Select a project to manage its deliverables.',a.length+' tasks in view','Drag a card or change its status.','Tasks by due date','Assignments across the team','Delivery meeting · Open actions'][view]}${live?'':' · Local preview'}</p></div>
 <div class="row actions">${view===6?btn('print','Print / PDF'):''}${current?btn('phase','+ Deliverable'):btn('projectNew','+ Project')}${btn('task',plus+' Add task','primary')}</div></div>
 ${view>1?tools():''}${body}</div></main>`
}
function go(i){view=i;current='';q='';filters={};sort='due';month=0}
function csv(){
 const lines=[['Project','Deliverable','Task','Assignee','Due','Priority','Status'],...visible.map(t=>[project(t)?.name,get(t.parent)?.name,t.name,t.owner,t.due,levels[t.priority],statuses[t.status]])]
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob(['\ufeff'+lines.map(line=>line.map(x=>'"'+(/^\s*[=+\-@\t\r]/.test(x)?"'":'')+x.replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
 link.download='Relay-'+date()+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
app.onclick=async e=>{
 const b=e.target.closest('button'),mobile=innerWidth<=850
 if(mobile&&!e.target.closest('aside')&&document.body.classList.contains('fold')){document.body.classList.remove('fold');return}
 if(!b)return
 const {a,id}=b.dataset
 if(a==='menu'){document.body.classList.toggle('fold');return}
 if(mobile)document.body.classList.remove('fold')
 if(a==='theme'){localStorage.setItem('relayDark',document.body.classList.toggle('dark'));return}
 if(a==='logout'||b.dataset.act==='logout'){await db.auth.signOut();location.reload();return}
 if(a==='reset'){if(confirm('Replace all local edits with fresh sample projects?')){localStorage.removeItem(storage);location.reload()}return}
 if(a==='csv')return csv()
 if(a==='print')return window.print()
 if(a==='projectNew')return editor('project')
 if(a==='task'&&current&&!children(current).length){notify('Add a deliverable before adding tasks.');return editor('phase')}
 if(a==='task'&&!projects().length){notify('Create a project first');return editor('project')}
 if(a==='task'&&!current&&!rows.some(t=>t.kind==='phase')){go(1);render();return notify('Select a project and add its first deliverable.')}
 if(['task','phase','edit'].includes(a))return editor(a,id)
 if(/^\d+$/.test(a))go(+a)
 if(a==='clear')go(view)
 if(a==='project'){go(2);current=id}
 if(a==='metric'){go(id==='0'?1:2);if(view===1)filters.active=true;else filters.deadline=id}
 if(a==='owner'||a==='status'){go(2);filters[a]=id}
 if(a==='next')month++
 if(a==='prev')month--
 if(a==='now')month=0
 render();window.scrollTo(0,0)
}
app.oninput=e=>{
 if(e.target.id!=='search')return
 const v=e.target.value,pos=e.target.selectionStart
 go(2);q=v;render();$('#search').focus();$('#search').setSelectionRange(pos,pos)
}
async function change(id,status){
 const t=get(id)
 if(!t||t.status===status)return
 try{await write({status},t)}catch(err){render();notify(err.message)}
}
app.onchange=e=>{
 const {task,filter}=e.target.dataset,v=e.target.value
 if(task)return change(task,+v)
 if(!filter)return
 if(filter==='project'){current=v;delete filters.parent}
 else if(filter==='sort')sort=v
 else filters[filter]=v
 render()
}
app.ondragstart=e=>{drag=e.target.closest('[data-drag]')?.dataset.drag;if(drag)e.dataTransfer.setData('text/plain',drag)}
app.ondragover=e=>{const lane=e.target.closest('.lane');if(lane&&drag){e.preventDefault();$('.over')?.classList.remove('over');lane.classList.add('over')}}
app.ondragend=()=>{drag=null;$('.over')?.classList.remove('over')}
app.ondrop=e=>{e.preventDefault();const lane=e.target.closest('.lane');if(drag&&lane)change(drag,+lane.dataset.lane);app.ondragend()}
document.body.classList.toggle('dark',localStorage.getItem('relayDark')==='true')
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
 if(item.kind==='project'){go(2);current=record.id}else if(item.name){q='';if(view===0||view===1){go(2);current=get(item.parent)?.parent||''}}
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
 account=session.user.email||'Me'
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

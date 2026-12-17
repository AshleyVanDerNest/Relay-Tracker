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
 const people=['Demo','Sam Patel','Alex Morgan','Jamie Chen','Taylor Adams']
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
const live=Boolean(config.url||config.key), storage='relay.phase2.preview'
let rows=[],current='',filters={},sort='due',closed=new Set(), db, sync='Local demo · This browser only',timer
const get=id=>rows.find(r=>r.id===id), children=id=>rows.filter(r=>r.parent===id&&shown(r))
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
let me='ash',team=['Demo','Sam Patel','Alex Morgan','Jamie Chen','Taylor Adams'].map((display_name,i)=>({id:i?'demo'+i:'ash',display_name,access_role:i?'editor':'admin'}))
const selfUser=()=>team.find(x=>x.id===me),reader=()=>selfUser()?.access_role==='viewer'
const who=()=>selfUser()?.display_name||account
const info=t=>t?.details||{},stateOf=t=>t?.lifecycle||'active'
const shown=t=>!!t&&stateOf(t)==='active'&&(!t.parent||shown(get(t.parent)))
const sub=(x,a,id,c='')=>btn(a,x,'sub '+c,id)
const mine=t=>info(t).member?info(t).member===me:t.owner.toLowerCase()===who().toLowerCase()
const input=(s,k,v='',type='text',att='')=>`<label>${s}<input type="${type}" name="${k}" value="${esc(v)}" maxlength="140" ${att}></label>`
const area=(s,k,v='')=>`<label>${s}<textarea name="${k}" rows="2" maxlength="3000">${esc(v)}</textarea></label>`
const choose=(s,k,l,v)=>`<label>${s}<select name="${k}">${values(l,v)}</select></label>`
const choices=()=>team.map(x=>[x.id,x.display_name||x.id])
const inProject=p=>rows.filter(t=>t.kind==='task'&&project(t)?.id===p&&stateOf(t)!=='trash')
const complete=t=>t.kind==='task'?!open(t):!(t.kind==='phase'?children(t.id):inProject(t.id)).some(x=>shown(x)&&open(x))
const action=t=>complete(t)?sub('Archive','archive',t.id,'safe'):''
const depends=t=>get(info(t).dependency)
const waitFor=t=>depends(t)&&open(depends(t))&&stateOf(depends(t))!=='trash'
const history=t=>`<details><summary>Activity · ${(t.history||[]).length}</summary>${[...(t.history||[])].reverse().map(x=>`<div class="note"><small>${esc(new Date(x.at).toLocaleString('en-GB'))} · ${esc(x.actor)}</small><br>${esc([x.action,x.name,x.owner,statuses[x.status],x.due].filter(Boolean).join(' · '))}</div>`).join('')||'No changes recorded since upgrade.'}</details>`
const kits=[
 ['Civil design',['Roads','Confirm road alignment','Coordinate road levels','Issue road drawings'],['Stormwater','Confirm catchment areas','Check culvert capacities','Issue drainage plan'],['Water & sewer','Verify service connections','Check pipe sizing','Issue coordinated layout']],
 ['Municipal submission',['Submission package','Check drawings','Sign off design report','Submit to municipality'],['Comments','Log authority feedback','Resolve comments','Resubmit package']],
 ['Construction close-out',['Site inspections','Arrange joint inspection','Issue snag register','Verify remedial work'],['Handover','Review as-built drawings','Compile handover pack','Confirm acceptance']]]
function manage(t,mode){
 if(reader())return
 modal.close()
 const trash=mode==='trash',back=mode==='restore'
 const label=back?'Restore':trash?'Delete':'Archive'
 const n=t.kind==='project'?inProject(t.id).filter(shown).length:t.kind==='phase'?children(t.id).length:0
 show(label+' '+({phase:'deliverable',project:'project',task:'task'})[t.kind]+'?',`<strong>${esc(t.name)}</strong><p>${back?'Return to the active workspace with the saved status.':trash?'Move to the Recycle bin. You can restore it later.':('Remove from active lists and reports.'+(t.kind==='task'?'':' Includes '+n+' visible tasks. Previously archived items stay archived.'))}</p>${tasks().some(x=>depends(x)?.id===t.id)?'<p>Another task references this item. Review the link after this change.</p>':''}`,label,async()=>{
 if(!back&&!trash&&!complete(t))throw Error('Complete every open task first.')
 await write({lifecycle:back?'active':mode},t)
 if(t.id===current){go(1);render()}
 notify(back?'Restored':trash?'Moved to Recycle bin':'Moved to Archive')
 })
}
function editor(kind,id){
 const t=kind==='edit'?get(id):null
 if(t)kind=t.kind
 const d=info(t),p=t?.kind==='task'?project(t)?.id:current
 const phases=rows.filter(x=>x.kind==='phase'&&shown(x)&&(!p||x.parent===p))
 const name={project:'project',phase:'deliverable',task:'task'}[kind]
 const task=kind==='task',proj=kind==='project'
 const parent=t?.parent||(get(id)?.kind==='phase'?id:null)||filters.parent||phases[0]?.id
 const nameField=input(t?'Rename '+name:'Name','name',t?.name,'text','required')
 let fields=nameField
 if(task){
 const members=[['','Other / existing name'],...choices()]
 if(d.member&&!team.some(x=>x.id===d.member))members.push([d.member,t.owner+' (former)'])
 fields+=choose('Project / deliverable','parent',phases.map(x=>[get(x.parent).name+' · '+x.name,x.id]).map(x=>x.reverse()),parent)
 fields+=`<div class="two">${choose('Registered assignee','member',members,d.member||(!t?me:''))}${input('Other name','owner',t?.owner||'')}
 ${input('Start date','start',d.start,'date')+input('Due date','due',t?.due||date(),'date','required')}
 ${input('Estimated hours','hours',d.hours,'number','min="0" step="0.25" max="99999"')}
 ${choose('Priority','priority',levels.map((s,i)=>[String(i),s]),String(t?.priority??1))}
 ${choose('Status','status',statuses.map((s,i)=>[String(i),s]),String(t?.status??0))}
 <label>Milestone<select name="milestone">${values([['','Standard task'],['yes','Milestone']],d.milestone?'yes':'')}</select></label></div>`
 fields+=area('Description','description',d.description)+choose('Predecessor','dependency',[])+input('Blocker / information needed','reason',d.reason)+area('Add comment','comment')
 fields+=(d.notes||[]).slice().reverse().map(n=>`<div class="note"><small>${esc(n.author)} · ${esc(new Date(n.at).toLocaleString('en-GB'))}</small><br>${esc(n.text)}</div>`).join('')
 }else if(proj){
 fields+=`<div class="two">${[['Number','number'],['Client','client'],['Project manager','manager'],['Lead engineer','lead'],['Stage','stage'],['Location','location']].map(([l,k])=>input(l,k,d[k])).join('')}${input('Start','start',d.start,'date')+input('Target completion','finish',d.finish,'date')}</div>`+input('Document folder URL','link',d.link,'url')+area('Scope','description',d.description)
 if(!t)fields+=choose('Start from a template','kit',[['','Blank project'],...kits.map(([n],i)=>[String(i),n])])
 }
 if(t)fields+=history(t)+(reader()?'':`<div class="row">${complete(t)?'<button type="button" class="safe" id="putAway">Archive</button>':'<small>Complete all work to archive.</small>'}${task?'<button type="button" class="danger push" id="remove">Delete task</button>':''}</div>`)
 const origin=current
 show((reader()?'View ':t?'Edit ':'New ')+name,fields,reader()?'Close':t?'Save changes':'Create '+name,async f=>{
 if(reader())return
 const record={kind,name:f.name.trim(),parent:proj?null:task?f.parent:origin,details:{...d}}
 if(!record.name)throw Error('Enter a name.')
 if(task){
 let x=get(f.dependency),seen=new Set()
 while(x){if(x.id===t?.id||seen.has(x.id))throw Error('Circular dependency. Choose a different task.');seen.add(x.id);x=depends(x)}
 if(f.start&&f.start>f.due)throw Error('Start must be on or before the due date.')
 const owner=f.member?(team.find(m=>m.id===f.member)?.display_name||t?.owner||f.member):f.owner?.trim()
 if(!owner)throw Error('Select an assignee or enter a name.')
 Object.assign(record,{owner,due:f.due,priority:+f.priority,status:+f.status})
 Object.assign(record.details,{start:f.start,hours:f.hours,member:f.member,description:f.description,reason:f.reason,dependency:f.dependency,milestone:!!f.milestone})
 if(f.comment.trim())record.details.notes=[...(d.notes||[]),{text:f.comment.trim(),author:who(),at:new Date().toISOString()}]
 }else if(proj){
 if(f.start&&f.finish&&f.start>f.finish)throw Error('Check project dates.')
 for(const key of ['start','finish','description','number','client','manager','lead','stage','location','link'])record.details[key]=f[key]
 }
 await write(record,t)
 if(!t&&proj&&f.kit){
 const pid=current
 try{
 for(const [i,[phase,...items]] of kits[+f.kit].slice(1).entries()){
 const g=await write({kind:'phase',name:phase,parent:pid})
 for(const [j,title] of items.entries())await write({kind:'task',parent:g,name:title,owner:who(),status:0,priority:1,due:date(7*i+j+1),details:{member:me,milestone:j===items.length-1}})
 }
 }catch(e){notify('Template partly created. Review before adding remaining items. '+e.message)}
 }
 })
 if(task){
 const el=form.elements
 const selectDep=()=>{
 el.dependency.innerHTML=values([['','No predecessor'],...inProject(get(el.parent.value)?.parent).filter(x=>x.id!==t?.id&&(shown(x)||x.id===d.dependency)).map(x=>[x.id,x.name])],d.dependency)
 }
 selectDep();el.parent.onchange=selectDep
 el.member.onchange=()=>{el.owner.disabled=!!el.member.value;el.owner.value=team.find(m=>m.id===el.member.value)?.display_name||t?.owner||''}
 el.member.onchange()
 }
 if(reader())form.querySelectorAll('input,select,textarea').forEach(e=>e.disabled=true)
 if($('#remove'))$('#remove').onclick=()=>manage(t,'trash')
 if($('#putAway'))$('#putAway').onclick=()=>manage(t,'archive')
}
function vault(mode){
 const a=rows.filter(t=>stateOf(t)===mode).sort((x,y)=>String(y.changed_at).localeCompare(String(x.changed_at)))
 return box(mode==='trash'?'Deleted tasks · '+a.length:'Archived work · '+a.length,a.map(t=>{
 const par=get(t.parent)
 return `<div class="record row"><div><small>${esc([project(t)?.name,par?.name,t.kind==='phase'?'Deliverable':t.kind].filter(Boolean).join(' / '))}</small><b>${esc(t.name)}</b><small>${esc(t.owner)} ${esc(t.due)} · ${esc(t.changed_at?.slice(0,10))}</small>${history(t)}</div>${par&&!shown(par)?'Restore the parent first':sub('Restore','restore',t.id,'safe')}</div>`
 }).join('')||'<p class="pad">Nothing here yet.</p>')
}
function timeline(a){
 if(!a.length)return '<p class="pad">No tasks in this range.</p>'
 const start=t=>info(t).start||t.due
 let days=a.flatMap(t=>[start(t),t.due]).sort(),first=days[0],last=days.at(-1)
 const diff=d=>(Date.parse(d)-Date.parse(first))/86400000,unit=100/(diff(last)+1)
 return box('Gantt · '+fmt(first)+' – '+fmt(last),`<div class="scroll"><table class="timeline"><thead><tr><th>Task</th><th>Start → Due</th><th><div class="row between"><span>${fmt(first)}</span><span>${fmt(last)}</span></div></th><th>Predecessor</th></tr></thead><tbody>${a.map(t=>`<tr><td>${title(t)}</td><td>${fmt(start(t))} → ${fmt(t.due)}</td><td><div class="track"><button data-a="edit" data-id="${t.id}" aria-label="Edit schedule" style="left:${unit*diff(start(t))}%;width:${unit*(1+diff(t.due)-diff(start(t)))}%;background:${late(t)?'#d6575f':hue[t.status]}"></button>${date()>=first&&date()<=last?'<i style="left:'+unit*diff(date())+'%"></i>':''}</div></td><td>${esc(depends(t)?.name||'—')}</td></tr>`).join('')}</tbody></table></div><p class="pad">Red line marks today within the range. Tasks without start dates appear on their due date.</p>`)
}
function moreViews(a){
 if(view===7)return box('Assigned to '+esc(who()),list(a))
 if(view===8)return box('Milestones',list(a))
 if(view===9)return timeline(a)
 if(view===10)return box('Blockers & dependencies',a.map(t=>`<div class="record row"><div>${title(t)}<p>${esc(info(t).reason||'No blocker recorded')}</p><small>Predecessor · ${esc(depends(t)?.name||'None')} ${depends(t)?stateOf(depends(t))==='trash'?'(deleted)':waitFor(t)?'(pending)':'(done)':''}</small></div>${person(t.owner)} ${due(t)} ${picker(t)}</div>`).join('')||'<p class="pad">No linked tasks.</p>')
 if(view===11)return box('Project register',projects().map(p=>`<div class="record row"><div>${btn('project',esc(p.name),'bare',p.id)}<p>${esc(['number','client','manager','stage','location','finish'].map(k=>info(p)[k]).filter(Boolean).join(' · '))}</p><small>${esc(info(p).description)}</small></div>${sub('Details','edit',p.id)} ${action(p)}</div>`).join(''))
 if(view===12||view===13)return vault(view===12?'archive':'trash')
 if(view===14)return box('Recent changes',rows.flatMap(t=>(t.history||[]).map(x=>({...x,t}))).sort((x,y)=>y.at.localeCompare(x.at)).slice(0,200).map(x=>`<div class="record"><small>${esc(new Date(x.at).toLocaleString('en-GB'))} · ${esc(x.actor)}</small>${esc(x.action)} · <b>${esc(x.name)}</b> ${esc(statuses[x.status])}</div>`).join('')||'<p class="pad">Changes will appear here as you work.</p>')
 return ''
}
let view=0,q='',month=0,drag,visible=[],account=''
const names=['Dashboard','Projects','All tasks','Board','Calendar','Resource Planner','Weekly review']
const paths=['M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z','','M4 5l2 2 3-4M12 6h9M4 13l2 2 3-4M12 14h9M4 21h17','M3 4h5v16H3zM11 4h4v10h-4zM18 4h4v13h-4z','M3 5h18v16H3zM3 10h18M8 3v4M16 3v4','M3 20v-7h4v7zM10 20V4h4v16zM17 20V9h4v11z','M5 4h14v17H5zM9 2h6v5H9zM8 13l3 3 5-6']
names.push('My tasks','Milestones','Timeline','Dependencies','Project register','Archive','Recycle bin','Activity')
paths.push('M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-3q8-9 16 0v3','M5 22V3l15 4-15 6','M3 4v16h18M6 8h6M9 12h8M13 16h8','M4 8l4-4h5l2 2M20 16l-4 4h-5l-2-2M7 17L17 7','M3 4h18v16H3zM3 10h18M9 4v16','M3 4h18v5H3zM5 9v11h14V9M10 13h4','M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15','M2 12h5l3-8 4 16 3-8h5')
function accessPanel(){
 return box('Team permissions',team.map(m=>`<div class="record row"><div><b>${esc(m.display_name||m.id)}</b><small>${esc(m.access_role)} · ${m.allowed_projects==null?'All current and future projects':m.allowed_projects.length+' selected projects'}</small></div>${m.access_role==='admin'?'':sub('Manage','manage',m.id)}</div>`).join(''),tag(live?'Administrator':'Preview only',3))+'<p class="pad">Add new users in Supabase first. Only unrestricted editors and administrators can create projects. Membership and access changes apply after refresh.</p>'
}
function manageMember(id){
 const m=team.find(x=>x.id===id)
 if(!m||m.access_role==='admin'||selfUser()?.access_role!=='admin')return
 show('Manage member',input('Display name','display',m.display_name,'text','required')+choose('Role','role',[['viewer','Viewer'],['editor','Editor']],m.access_role)+choose('Access','scope',[['selected','Selected projects only'],['all','All current and future projects']],m.allowed_projects==null?'all':'selected')+'<div id="scopes">'+rows.filter(t=>t.kind==='project').map(p=>`<label class="row"><input type="checkbox" name="permitted" style="width:auto" value="${p.id}" ${m.allowed_projects?.includes(p.id)?'checked':''}>${esc(p.name)} ${shown(p)?'':'(archived)'}</label>`).join('')+'</div><p>Selected projects with no boxes ticked gives no project access.</p>','Save access',async f=>{
 const permitted=f.scope==='all'?null:new FormData(form).getAll('permitted')
 if(!f.display.trim()||f.display.length>100)throw Error('Use 1–100 characters.')
 if(live){
 const {error}=await db.rpc('relay_set_access',{target_id:id,new_name:f.display,new_role:f.role,permitted})
 if(error)throw error
 }
 Object.assign(m,{display_name:f.display,access_role:f.role,allowed_projects:permitted})
 if(!live)localStorage.setItem(storage+'Team',JSON.stringify(team))
 render()
 })
 form.elements.scope.onchange=()=>$('#scopes').hidden=form.elements.scope.value==='all'
 form.elements.scope.onchange()
}

names.push('Team access');paths.push('M12 2L3 6v6q0 6 9 10 9-4 9-10V6zM8 12l3 3 5-6')
const hue=['#8da1b9','#8174db','#e79831','#11ac92']
const tile=(i,j)=>`<span class="tile" style="${tint(j)}">${i}</span>`
const btn=(a,s,c='',id='')=>`<button class="${c}" data-a="${a}" data-id="${esc(id)}">${s}</button>`
const tag=(s,i)=>`<span class="tag" style="${tint(i)}">${esc(s)}</span>`
const person=n=>`<span class="avatar">${esc(n.split(/\s+/).slice(0,2).map(w=>w.charAt(0)).join('').toUpperCase())}</span> ${esc(n)}`
const tasks=()=>rows.filter(t=>t.kind==='task'&&shown(t)),projects=()=>rows.filter(t=>t.kind==='project'&&shown(t)),project=t=>get(get(t.parent)?.parent)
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
 `
}
const active=p=>{const a=tasks().filter(t=>project(t)?.id===p.id);return !a.length||a.some(open)}
const byDate=(a,b)=>a.due.localeCompare(b.due)||a.priority-b.priority
const picker=t=>`<select aria-label="Status" data-task="${t.id}" style="${tint([0,4,5,3][t.status])}">${opts(statuses,t.status)}</select>`
const title=t=>btn('edit',(info(t).milestone?'◆ ':'')+esc(t.name),'bare title',t.id)+`<small>${esc(project(t)?.name)} · ${esc(get(t.parent)?.name)}</small><span class="flag">${waitFor(t)?'Waiting · ':''}${info(t).hours?esc(info(t).hours)+' h ':''}${info(t).notes?.length?' · '+info(t).notes.length+' comments':''}</span>`
const priority=t=>tag(levels[t.priority],[2,5,0][t.priority])
function list(a){
 return a.length?`<div class="scroll"><table class="tasks"><thead><tr><th>Task / Deliverable</th><th>Assignee</th><th>Priority</th><th>Due date</th><th>Deadline</th><th>Status</th><th class="no">Actions</th></tr></thead><tbody>${a.map(t=>`<tr><td>${title(t)}</td><td>${person(t.owner)}</td><td>${priority(t)}</td><td>${fmt(t.due)}</td><td>${due(t)}</td><td>${picker(t)}</td><td class="no"><div class="row">${sub(reader()?'View':'Edit','edit',t.id)}${action(t)}</div></td></tr>`).join('')}</tbody></table></div>`:'<p class="pad">No tasks in this group.</p>'
}
const owners=a=>[...new Set(a.map(t=>t.owner))].sort()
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
 ${pick('parent','Deliverables',rows.filter(t=>t.kind==='phase'&&shown(t)&&(!current||current===t.parent)).map(t=>[t.id,(current?'':get(t.parent)?.name+' · ')+t.name]))}
 ${pick('owner','Assignees',owners(tasks()).map(n=>[n,n]))}${pick('status','Status',pairs(statuses))}${pick('priority','Priority',pairs(levels))}
 ${pick('deadline','Deadlines',pairs(labels).slice(1))}${pick('sort','Due first',[['priority','Priority first']],sort)}${btn('clear','Clear','bare')}</div>`
}
function render(){
 if(!canPlan()){plan=null;dirty=false;if(view===5)go(0)}
 if(current&&!shown(get(current)))current=''
 document.body.classList.toggle('viewOnly',reader())
 const a=tasks().filter(t=>(view!==7||mine(t))&&(view!==8||info(t).milestone)&&(view!==10||blocked(t)||info(t).dependency||info(t).reason)&&(!current||project(t)?.id===current)&&['parent','owner','status','priority'].every(k=>!filters[k]||String(t[k])===filters[k])&&checks[filters.deadline||0](t)&&[t.name,t.owner,get(t.parent)?.name,project(t)?.name].join(' ').toLowerCase().includes(q.toLowerCase().trim())).sort((x,y)=>sort==='priority'?x.priority-y.priority||byDate(x,y):byDate(x,y))
 visible=view===6?a.filter(open):a
 const p=get(current),ps=projects().filter(t=>!filters.active||active(t))
 if(view===15&&selfUser()?.access_role!=='admin')go(0);let body=view===15?accessPanel():view>=7?moreViews(a):''
 if(!view)body=dashboard()
 if(view===1)body=box(filters.active?'Active projects':'Project portfolio',portfolio(ps),filters.active?btn('1','Show all','bare'):'')
 if(view===2){
 if(current)body=children(current).map(g=>{
 const b=a.filter(t=>t.parent===g.id)
 if(filters.parent&&g.id!==filters.parent)return ''
 return box(esc(g.name),list(b),`<div>${bar(b.filter(t=>!open(t)).length,b.length)} ${sub('Details','edit',g.id)} ${action(g)} ${btn('task','+ Task','bare',g.id)}</div>`)
 }).join('')||'<p class="pad">Add a deliverable to start capturing tasks.</p>'
 else body=(q?'<div class="row tools">'+projects().filter(p=>p.name.toLowerCase().includes(q.toLowerCase())).map(p=>btn('project',folder+esc(p.name),'',p.id)).join('')+'</div>':'')+box('Task register · '+a.length,list(a))
 }
 if(view===3)body=board(a)
 if(view===4)body=calendar(a)
 if(view===5)body=planner()
 if(view===6)body=`<p class="pad">Open actions as of ${date()} · Each task appears once, under its first applicable heading.</p>`+['Blocked','Overdue','Next 7 days','Later'].map((n,i)=>box(n,list(visible.filter(t=>(blocked(t)?0:late(t)?1:checks[7](t)?2:3)===i)))).join('')
 if(view===2&&p)body=`<div class="row pills">${sub('Project details','edit',p.id)} ${action(p)}<small>Archive becomes available when all tasks are complete.</small></div>`+body
 const avatar=live?esc(account.slice(0,2).toUpperCase()):'AV'
 app.innerHTML=`<aside><div class="logo">${icon('M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',30)}Relay</div>
 ${names.map((n,i)=>i===5&&!canPlan()?"":i===15&&selfUser()?.access_role!=='admin'?'':(i===0?'<small>WORKSPACE</small>':i===5?'<small>TEAM</small>':'')+btn(i,(i===1?folder:icon(paths[i],19))+n,i===view?'active':'')).join('')}
 <svg class="terrain" viewBox="0 0 226 135" fill="none" stroke="#319492" stroke-width=".7">${Array.from({length:23},(_,i)=>`<path d="M-5 ${40+i*5} Q42 ${96+i*3} 97 ${58+i*4} T231 ${8+i*6}"/>`).join('')}</svg>
 <div class="foot"><b id="sync">${esc(sync)}</b><br>Relay 3.1 · ${esc(selfUser()?.access_role)}</div>${live?btn('logout','Sign out'):btn('reset','Reset sample data')}</aside>
 <main><header><button class="bare" data-a="menu" aria-label="Toggle navigation">${icon('M3 5h18v14H3zM9 5v14',21)}</button>
 <input id="search" type="search" placeholder="Search projects, tasks, people…" aria-label="Search all tasks" value="${esc(q)}">
 ${view<11?btn('csv',icon('M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5')+'<span class="wide">Export CSV</span>','push'):'<span class="push"></span>'}
 <button data-a="theme" class="bare" aria-label="Toggle dark mode">${icon('M21 14A9 9 0 0 1 10 3a9 9 0 0 0 11 11Z',20)}</button><span class="avatar">${avatar}</span></header>
 <div class="wrap"><div class="row between"><div><h1>${view===2&&p?esc(p.name):names[view]}</h1><p>${!view?new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):['','Select a project to manage its deliverables.',a.length+' tasks in view','Drag a card or change its status.','Tasks by due date','Manual allocations · Independent of tasks','Delivery meeting · Open actions','Tasks assigned to your account','Flag any task as a milestone in Edit.','Start and due dates','Review predecessor links and blockers.','Project details, scope and contacts','Completed work · Restore to return to active views.','Deleted tasks remain recoverable.','Latest 200 changes','Member roles and project visibility'][view]}${live?'':' · Local preview'}</p></div>
 <div class="row actions">${view===5?(plan?btn("line",plus+" Add project","primary"):""):`${view===6?btn('print','Print / PDF'):''}${current?btn('phase','+ Deliverable'):btn('projectNew','+ Project')}${btn('task',plus+' Add task','primary')}`}</div></div>
 ${view!==5&&view>1&&view<11?tools():''}${body}</div></main>`
 if(view===5&&plan)filterPlan()
 if(reader())app.querySelectorAll('[data-task]').forEach(el=>el.disabled=true)
}
function go(i){view=i;current='';q='';filters={};sort='due';month=0}
function csv(){
 const lines=[['Project','Deliverable','Task','Assignee','Due','Priority','Status'],...visible.map(t=>[project(t)?.name,get(t.parent)?.name,t.name,t.owner,t.due,levels[t.priority],statuses[t.status]])]
 downloadCSV(lines,'Relay-')
}
function downloadCSV(lines,prefix){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob(['\ufeff'+lines.map(line=>line.map(x=>'"'+(/^\s*[=+\-@\t\r]/.test(x)?"'":'')+x.replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
 link.download=prefix+date()+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
app.onclick=async e=>{
 const b=e.target.closest('button'),mobile=innerWidth<=850
 if(mobile&&!e.target.closest('aside')&&document.body.classList.contains('fold')){document.body.classList.remove('fold');return}
 if(!b)return
 const {a,id}=b.dataset
 if(view===5&&busy&&a!=='csv')return notify('Wait for the save to finish.');
 if(view===5&&dirty&&(/^\d+$/.test(a)||a==='reset')&&a!=='5'){if(!confirm('Leave without saving your plan?'))return;dirty=false;plan=null}
 if(a==='menu'){document.body.classList.toggle('fold');return}
 if(mobile)document.body.classList.remove('fold')
 if(a==='theme'){localStorage.setItem('relayDark',document.body.classList.toggle('dark'));return}
 if(a==='logout'&&dirty){if(!confirm('Sign out and lose unsaved allocations?'))return;dirty=false}
 if(a==='logout'||b.dataset.act==='logout'){await db.auth.signOut();location.reload();return}
 if(a==='reset'){if(confirm('Replace all local edits with fresh sample projects?')){dirty=false;localStorage.removeItem(planKey);localStorage.removeItem(storage+'Team');localStorage.removeItem(storage);location.reload()}return}
 if(view===5&&a!=='logout'){
 if(!validatePlan())return
 if(a==='csv')return plan&&planCSV()
 if(['savePlan','reloadPlan','wide','staff','toggleLine','line'].includes(a))return planAction(a,id)
 }
 if(a==='csv')return csv()
 if(a==='print')return window.print()
 if(['archive','restore'].includes(a))return manage(get(id),a)
 if(a==='manage')return manageMember(id)
 if(a==='projectNew')return selfUser()?.allowed_projects?notify('Project creation requires full workspace access.'):editor('project')
 if(a==='task'&&current&&!children(current).length){notify('Add a deliverable before adding tasks.');return editor('phase')}
 if(a==='task'&&!projects().length){notify('Create a project first');return editor('project')}
 if(a==='task'&&!current&&!rows.some(t=>t.kind==='phase'&&shown(t))){go(1);render();return notify('Select a project and add its first deliverable.')}
 if(['task','phase','edit'].includes(a))return editor(a,id)
 if(/^\d+$/.test(a)){go(+a);if(view===5&&!dirty)readPlan()}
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
 if(view===5&&e.target.id!=='search')return planInput(e.target)
 if(e.target.id!=='search')return
 if(view===5&&dirty){notify('Save the plan before searching tasks.');e.target.value='';return}
 const v=e.target.value,pos=e.target.selectionStart
 go(2);q=v;render();$('#search').focus();$('#search').setSelectionRange(pos,pos)
}
async function change(id,status){
 const t=get(id)
 if(reader()||!t||t.status===status)return
 try{await write({status},t)}catch(err){render();notify(err.message)}
}
app.onchange=e=>{
 if(e.target.id==='activePlan'){scope=e.target.value;filterPlan();return}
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
// Independent resource register. No reads or writes to task records.
const planKey='relay.resource.31',initialPlan=null
let plan,baseRevision=0,dirty=false,busy=false,scope='all',wide=false,term='',errPlan='',lastSave='',pending=false
const canPlan=()=>selfUser()?.access_role==='admin'&&selfUser().allowed_projects==null
const fields=[['number','Project number'],['name','Project name'],['client','Client'],['manager','Project manager'],['lead','Lead engineer']]
const totals=()=>plan.people.map((_,i)=>plan.lines.reduce((s,r)=>s+(r.active?Math.round(r.pct[i]*100):0),0)/100)
const band=n=>n>=110?'sky':n>=95?'leaf':n>=85?'sun':n>=75?'amber':'rose'
const pctText=n=>Number(n.toFixed(2))+'%'
const gap=n=>n===100?'Fully allocated':pctText(Math.abs(100-n))+(n>100?' over':' available')
const planStatus=()=>errPlan||(busy?'Saving…':dirty?'Unsaved changes':lastSave||(live?'Saved in Supabase':'Saved in this browser'))
function ribbon(){
 const a=totals(),n=plan.lines.filter(r=>r.active).length
 return `<div class="row between"><h2>Team capacity</h2><small>${n} active rows · ${a.filter(x=>x>100).length} over capacity · ${a.filter(x=>x<100).length} with availability</small></div><div class="capacity">${a.map((v,i)=>`<div class="personBox ${band(v)}"><div class="row"><span class="avatar">${esc(plan.people[i].split(' ').map(x=>x[0]).filter(Boolean).filter((_,j,l)=>!j||j===l.length-1).join('').toUpperCase())}</span><b>${esc(plan.people[i])}</b></div><strong>${pctText(v)}</strong><small>${gap(v)}</small><div class="meter"><i style="width:${Math.min(100,v)}%"></i></div></div>`).join('')}</div>`
}
function planGrid(){
 const a=totals()
 return `<table class="matrix"><thead><tr><th class="pin">Project name <br><small>Number · Client</small></th><th>Active</th>${wide?'<th>Project manager</th><th>Lead engineer</th>':''}${plan.people.map((n,i)=>`<th><button title="Rename team member" data-a="staff" data-id="${i}">${esc(n)}</button><span class="sum ${band(a[i])}" data-sum="${i}">${pctText(a[i])}</span></th>`).join('')}</tr></thead>
 <tbody>${plan.lines.map(r=>`<tr data-line="${r.id}" class="${r.active?'':'off'}"><td class="pin"><button data-a="line" data-id="${r.id}" class="bare title">${esc(r.name)}</button><small>${esc(r.number)} · ${esc(r.client)}</small></td><td><button aria-label="Active ${esc(r.name)}" aria-pressed="${r.active}" data-a="toggleLine" data-id="${r.id}" class="sub ${r.active?'safe':''}">${r.active?'Yes':'No'}</button></td>${wide?'<td>'+esc(r.manager)+'</td><td>'+esc(r.lead)+'</td>':''}${plan.people.map((n,i)=>`<td><label class="allocation"><input type="number" min="0" max="100" step="0.01" inputmode="decimal" aria-label="${esc(r.name+' · '+n)}" data-pct="${i}" placeholder="0" value="${r.pct[i]||''}"><span>%</span></label></td>`).join('')}</tr>`).join('')}</tbody></table>`
}
function planner(){
 if(!plan)return `<div class="notice">${esc(errPlan||'Loading allocations…')} ${errPlan?btn('reloadPlan','Retry'):''}</div>`
 return `<div class="plan"><section id="capacity" class="box pad">${ribbon()}</section>
 <section class="box"><div class="row pad"><input type="search" id="findPlan" placeholder="Find project, client or lead" value="${esc(term)}"><select id="activePlan" aria-label="Project status">${values([['all','All rows'],['on','Active'],['off','Inactive']],scope)}</select>${btn('wide',wide?'Hide managers':'Show managers','sub')}${btn('staff','+ Team member','sub push')}</div>
 <div class="scroll planScroll">${planGrid()}</div><p id="emptyPlan" class="pad" hidden>No matching rows.</p>
 <div class="pad"><p>Enter 25 for 25%. Totals include all active rows, even when filtered. Select a project name to edit its details.</p>
 <div class="legendPlan">${['Below 75%','75 to <85%','85 to <95%','95 to <110%','110% and above'].map((x,i)=>`<small class="${band([0,75,85,95,110][i])}"><i></i>${x}</small>`).join('')}</div></div></section>
 <div class="row saveStrip"><span id="planState" role="status">${esc(planStatus())}</span>${btn('reloadPlan','Reload','bare push')}${btn('savePlan','Save plan','primary')}</div></div>`
}
function filterPlan(){
 let k=0
 document.querySelectorAll('[data-line]').forEach((tr,i)=>{
 const r=plan.lines[i]
 tr.hidden=(scope!=='all'&&r.active!==(scope==='on'))||!fields.map(([key])=>r[key]).join(' ').toLowerCase().includes(term.toLowerCase().trim())
 if(!tr.hidden)k++
 })
 if($('#emptyPlan'))$('#emptyPlan').hidden=!!k
}
function planMessage(){
 if($('#planState'))$('#planState').textContent=planStatus()
}
function rebuild(){
 const x=$('.planScroll')?.scrollLeft||0,y=$('.planScroll')?.scrollTop||0
 render()
 if($('.planScroll')){$('.planScroll').scrollLeft=x;$('.planScroll').scrollTop=y}
}
function markPlan(){dirty=true;errPlan='';rebuild()}
function validatePlan(){
 if($('.allocation input:invalid')){notify('Enter a value from 0 to 100 with up to two decimal places.');return false}
 return true
}
function planInput(el){
 if(el.id==='findPlan'){term=el.value;filterPlan();return}
 if(!el.hasAttribute('data-pct'))return
 if(!el.validity.valid){errPlan='Each cell accepts 0–100%.';planMessage();return}
 const r=plan.lines.find(x=>x.id===el.closest('tr').dataset.line),i=+el.dataset.pct
 r.pct[i]=Number(el.value||0);dirty=true;errPlan=''
 const v=totals()[i],out=$('[data-sum="'+i+'"]')
 out.textContent=pctText(v);out.className='sum '+band(v)
 $('#capacity').innerHTML=ribbon();planMessage()
}
async function readPlan(){
 if(!canPlan()||pending)return
 pending=true;if(view===5&&plan){document.querySelector(".plan")?.setAttribute("inert","")}
 try{
 let row
 if(live){
 const result=await db.from('relay_plan').select('sheet,revision').eq('id',1).single()
 if(result.error)throw result.error
 row=result.data
 }else row=JSON.parse(localStorage.getItem(planKey)||'null')||{sheet:structuredClone(initialPlan),revision:0}
 if(!row?.sheet)throw Error('Check planner installation.')
 if(!canPlan())return
 plan=row.sheet;baseRevision=row.revision;dirty=false;errPlan='';lastSave=''
 }catch(e){errPlan='Could not load the plan. Check the planner SQL and administrator access. '+e.message}
 finally{pending=false;if(view===5)rebuild()}
}
async function savePlan(){
 if(!dirty||busy||!validatePlan())return
 busy=true;errPlan='';planMessage()
 const sheet=structuredClone(plan)
 try{
 const next={revision:baseRevision+1,sheet}
 if(live){
 const result=await db.from('relay_plan').update(next).eq('id',1).eq('revision',baseRevision).select('revision')
 if(result.error)throw result.error
 if(!result.data.length)throw Error('Plan changed or access revoked. Export your edits before reloading.')
 }else{
 if((JSON.parse(localStorage.getItem(planKey)||'null')?.revision||0)!==baseRevision)throw Error('Another tab saved changes. Export before reloading.')
 localStorage.setItem(planKey,JSON.stringify(next))
 }
 baseRevision++;dirty=JSON.stringify(plan)!==JSON.stringify(sheet);lastSave=live?'Saved in Supabase':'Saved in this browser'
 }catch(e){errPlan='Unsaved · '+e.message}
 finally{busy=false;planMessage()}
}
function planAction(a,id){
 if(a==='savePlan'){savePlan();return}
 if(a==='reloadPlan'){
 if(!busy&&(!dirty||confirm('Discard unsaved allocations and reload?')))readPlan()
 return
 }
 if(a==='wide'){wide=!wide;rebuild();return}
 if(a==='staff'){
 const i=id===''?-1:+id
 show(i<0?'Add team member':'Rename team member',input('Full name','staff',plan.people[i],'text','required')+'<p>Planner names are independent of sign-in accounts.</p>','Apply',f=>{
 const n=f.staff.trim()
 if(!n||plan.people.some((v,j)=>i!==j&&v.toLowerCase()===n.toLowerCase()))throw Error('Enter a unique name.')
 if(i<0){plan.people.push(n);plan.lines.forEach(r=>r.pct.push(0))}else plan.people[i]=n
 markPlan()
 })
 return
 }
 const r=plan.lines.find(x=>x.id===id)
 if(a==='toggleLine'){r.active=!r.active;markPlan();return}
 if(a==='line'){
 show(r?'Edit planning row':'Add planning project','<div class="two">'+fields.map(([k,l])=>input(l,k,r?.[k],'text',['name','number'].includes(k)?'required':'')).join('')+choose('Active','active',[['Y','Yes'],['N','No']],r?.active===false?'N':'Y')+'</div><p>Inactive rows keep their allocations and are excluded from utilisation.</p>','Apply',f=>{
 const d=Object.fromEntries(fields.map(([k])=>[k,f[k].trim()]))
 if(!d.name||!d.number)throw Error('Enter a project name and number.')
 d.active=f.active==='Y'
 if(r)Object.assign(r,d)
 else{plan.lines.unshift({...d,id:uid(),pct:plan.people.map(()=>0)});term='';scope='all'}
 markPlan()
 if(!r)$('.planScroll').scrollTo(0,0)
 })
 }
}
function planCSV(){
 const lines=[['Project number','Project name','Client','Active','Project manager','Lead engineer',...plan.people],['Active utilisation','','','','','',...totals().map(pctText)],...plan.lines.map(r=>[r.number,r.name,r.client,r.active?'Y':'N',r.manager,r.lead,...r.pct.map(pctText)])]
 downloadCSV(lines,'Resource-plan-')
}
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}})

let revision=0
async function write(item,t){
 const record=t?{...item,version:t.version+1}:{...item,id:uid(),version:1}
 if(reader())throw Error('Read-only access')
 if(live){
 const table=db.from('relay_items')
 const {data,error}=await (t?table.update(record).eq('id',t.id).eq('version',t.version):table.insert(record)).select()
 if(error)throw error
 if(!data.length){await refresh();throw Error('Someone edited this task. Close and reopen it to review changes.')}
 ++revision
 rows=rows.filter(r=>r.id!==data[0].id).concat(data).sort((a,b)=>a.created.localeCompare(b.created))
 }else{
 record.changed_at=new Date().toISOString()
 record.history=[...(t?.history||[]),{actor:who(),at:record.changed_at,action:!t?'Created':item.lifecycle?({active:'Restored',archive:'Archived',trash:'Deleted'})[item.lifecycle]:item.name&&item.name!==t.name?'Renamed from '+t.name:item.status!==undefined&&item.status!==t.status?'Status changed':'Edited',name:item.name||t?.name,status:item.status??t?.status,owner:item.owner||t?.owner,due:item.due||t?.due}]
 const next=t?rows.map(r=>r.id===t.id?{...r,...record}:r):[...rows,record]
 localStorage.setItem(storage,JSON.stringify(next));rows=next
 }
 if(!t||item.name){filters={};closed.delete(item.parent)}
 if(item.kind==='project'){go(2);current=record.id}else if(item.name){q='';if(view===0||view===1){go(2);current=get(item.parent)?.parent||''}}
 render()
 if(live)refresh()
 return record.id
}
function state(msg){
 sync=msg
 if($('#sync'))$('#sync').textContent=msg
}
let connected=false
async function refresh(){
 const rev=++revision,next=[]
 try{
 const directory=await db.from('relay_members').select('id,display_name,access_role,allowed_projects')
 if(directory.error)throw directory.error
 if(rev!==revision)return
 const changed=JSON.stringify(team)!==JSON.stringify(directory.data)
 team=directory.data
 if(!selfUser()){rows=[];modal.close();app.innerHTML='<section>Access unavailable. <button data-act="logout">Sign out</button></section>';return}
 for(;;){
 const {data,error}=await db.from('relay_items').select('*').order('created').order('id').range(next.length,next.length+499)
 if(error)throw error
 next.push(...data)
 if(data.length<500)break
 }
 if(rev!==revision)return
 state(connected?'● Live updates':'Checking every 20 seconds')
 if(changed||!$('#sync')||JSON.stringify(rows)!==JSON.stringify(next)||document.body.classList.contains('viewOnly')!==reader()){if(modal.open&&(changed||reader()))modal.close();rows=next;if(view!==5||!canPlan())render()}
 }catch(err){state('Sync failed · Retrying');notify(err.message)}
}
async function start(){
 if(!live){
 if(!initialPlan)throw Error('Check config.js. Use the standalone file for preview.')
 team=JSON.parse(localStorage.getItem(storage+'Team')||'null')||team
 rows=JSON.parse(localStorage.getItem(storage)||'null')||samples()
 if(!localStorage.getItem(storage))rows.filter(t=>t.kind==='task').forEach((t,i)=>{t.details={member:team.find(x=>x.display_name===t.owner).id,start:new Date(Date.parse(t.due)-86400000*(i%5+1)).toISOString().slice(0,10),hours:(i%6+1)*2,milestone:i%5===4,reason:blocked(t)?'Awaiting survey information':''}})
 localStorage.setItem(storage,JSON.stringify(rows));if(initialPlan){view=5;await readPlan()}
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
 me=session.user.id
 const {data,error}=await db.from('relay_members').select('id,display_name,access_role,allowed_projects')
 team=data||[]
 if(error||!selfUser()){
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

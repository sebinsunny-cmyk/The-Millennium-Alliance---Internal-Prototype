(function(){try{if(sessionStorage.getItem("maAuthed")!=="1"){location.replace("login.html");}}catch(e){}})();
;

const $=(s,r=document)=>r.querySelector(s); const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const A=s=>MA.esc(s);

/* ---------- mock data ---------- */
const ROLES=['Admin','Operator','Coordinator','Viewer'];
const SCOPES=['All events','EU assemblies','US dinners','Assigned events only'];

let users=[
  {id:'u1', name:'Rebecca Shaw',   email:'rebecca.shaw@millenniumalliance.com',   role:'Admin',       scope:'All events',            status:'Active',   lastLogin:'Jul 13, 2026'},
  {id:'u2', name:'Marcus Feld',    email:'marcus.feld@millenniumalliance.com',    role:'Operator',    scope:'EU assemblies',         status:'Active',   lastLogin:'Jul 12, 2026'},
  {id:'u3', name:'Priya Nair',     email:'priya.nair@millenniumalliance.com',     role:'Coordinator', scope:'US dinners',            status:'Active',   lastLogin:'Jul 11, 2026'},
  {id:'u4', name:'Dylan Ortega',   email:'dylan.ortega@millenniumalliance.com',   role:'Coordinator', scope:'Assigned events only',  status:'Inactive', lastLogin:'May 28, 2026'},
  {id:'u5', name:'Hana Kimura',    email:'hana.kimura@millenniumalliance.com',    role:'Viewer',      scope:'All events',            status:'Active',   lastLogin:'Jul 09, 2026'},
  {id:'u6', name:'Albert Nunez',   email:'albert.nunez@millenniumalliance.com',   role:'Operator',    scope:'US dinners',            status:'Invited',  lastLogin:'—'},
  {id:'u7', name:'Gabriella Rossi',email:'gabriella.rossi@millenniumalliance.com',role:'Viewer',      scope:'EU assemblies',         status:'Inactive', lastLogin:'Apr 02, 2026'},
  {id:'u8', name:'Wesley Tan',     email:'wesley.tan@millenniumalliance.com',     role:'Coordinator', scope:'Assigned events only',  status:'Invited',  lastLogin:'—'}
];

let editId=null;      // id currently being edited (null = invite mode)
let deleteId=null;    // id pending delete confirmation
let filter='';        // search term

function nextId(){ let n=1; while(users.some(u=>u.id==='u'+n)) n++; return 'u'+n; }

/* ---------- render ---------- */
function statusPill(st){
  const cls={Active:'active',Inactive:'inactive',Invited:'invited'}[st]||'inactive';
  return '<span class="upill '+cls+'"><span class="d"></span>'+A(st)+'</span>';
}
function actionsCell(u){
  let html='<div class="row-actions">';
  html+='<span class="tip-wrap"><button class="iact" type="button" aria-label="Edit '+A(u.name)+'" onclick="openEdit(\''+u.id+'\')"><i data-lucide="pencil"></i></button><span class="tip">Edit</span></span>';
  if(u.status==='Active'){
    html+='<span class="tip-wrap"><button class="iact" type="button" aria-label="Deactivate '+A(u.name)+'" onclick="deactivate(\''+u.id+'\')"><i data-lucide="user-x"></i></button><span class="tip">Deactivate</span></span>';
  } else {
    html+='<span class="tip-wrap"><button class="iact" type="button" aria-label="Re-activate '+A(u.name)+'" onclick="reactivate(\''+u.id+'\')"><i data-lucide="user-check"></i></button><span class="tip">Re-activate</span></span>';
  }
  html+='<span class="tip-wrap"><button class="iact danger" type="button" aria-label="Delete '+A(u.name)+'" onclick="askDelete(\''+u.id+'\')"><i data-lucide="trash-2"></i></button><span class="tip">Delete</span></span>';
  html+='</div>';
  return html;
}
function render(){
  const q=filter.trim().toLowerCase();
  const rows=users.filter(u=> !q || (u.name+' '+u.email).toLowerCase().indexOf(q)>=0 );
  const body=$('#usersBody');
  body.innerHTML=rows.map(function(u){
    return '<tr>'
      +'<td><div class="del"><span class="av" style="background:'+MA.avColor(u.name)+'">'+MA.initials(u.name)+'</span>'
        +'<span class="who"><span class="nm">'+A(u.name)+'</span><span class="ti">'+A(u.email)+'</span></span></div></td>'
      +'<td><span class="rtag">'+A(u.role)+'</span></td>'
      +'<td>'+A(u.scope)+'</td>'
      +'<td>'+statusPill(u.status)+'</td>'
      +'<td'+(u.lastLogin==='—'?' class="muted"':'')+'>'+A(u.lastLogin)+'</td>'
      +'<td class="actions-col">'+actionsCell(u)+'</td>'
    +'</tr>';
  }).join('');
  $('#usersWrap').classList.toggle('hidden', rows.length===0);
  $('#usersEmpty').classList.toggle('hidden', rows.length!==0);
  if(window.lucide) lucide.createIcons();
}

/* ---------- search ---------- */
const searchInput=$('#userSearch'), searchClear=$('#userSearchClear');
searchInput.addEventListener('input',function(){ filter=this.value; searchClear.classList.toggle('show', !!this.value); render(); });
searchClear.addEventListener('click',function(){ searchInput.value=''; filter=''; searchClear.classList.remove('show'); render(); searchInput.focus(); });

/* ---------- modal plumbing ---------- */
function fillSelect(sel,opts){ sel.innerHTML=opts.map(function(o){return '<option value="'+A(o)+'">'+A(o)+'</option>';}).join(''); }
fillSelect($('#fRole'),ROLES);
fillSelect($('#fScope'),SCOPES);

const userScrim=$('#userScrim'), confirmScrim=$('#confirmScrim'), userForm=$('#userForm');
function clearInvalid(){ $$('.field').forEach(function(f){ f.classList.remove('invalid'); }); }
function openScrim(sc){ sc.classList.add('open'); }
function closeScrim(sc){ sc.classList.remove('open'); }
function closeAll(){ closeScrim(userScrim); closeScrim(confirmScrim); editId=null; deleteId=null; }

function openInvite(){
  editId=null; clearInvalid();
  $('#userModalTitle').textContent='Invite user';
  $('#userSubmit').textContent='Send invite';
  $('#fName').value=''; $('#fEmail').value=''; $('#fRole').value=ROLES[1]; $('#fScope').value=SCOPES[0];
  openScrim(userScrim); if(window.lucide) lucide.createIcons();
  setTimeout(function(){ $('#fName').focus(); },30);
}
function openEdit(id){
  const u=users.find(function(x){return x.id===id;}); if(!u) return;
  editId=id; clearInvalid();
  $('#userModalTitle').textContent='Edit user';
  $('#userSubmit').textContent='Save changes';
  $('#fName').value=u.name; $('#fEmail').value=u.email; $('#fRole').value=u.role; $('#fScope').value=u.scope;
  openScrim(userScrim); if(window.lucide) lucide.createIcons();
  setTimeout(function(){ $('#fName').focus(); },30);
}
window.openEdit=openEdit;

userForm.addEventListener('submit',function(e){
  e.preventDefault();
  clearInvalid();
  const name=$('#fName').value.trim(), email=$('#fEmail').value.trim();
  const role=$('#fRole').value, scope=$('#fScope').value;
  let ok=true;
  if(!name){ $('#f-name').classList.add('invalid'); ok=false; }
  if(!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){ $('#f-email').classList.add('invalid'); ok=false; }
  if(!ok) return;
  if(editId){
    const u=users.find(function(x){return x.id===editId;});
    if(u){ u.name=name; u.email=email; u.role=role; u.scope=scope; }
    closeAll(); render(); MA.toast('User updated');
  } else {
    users.push({id:nextId(), name:name, email:email, role:role, scope:scope, status:'Invited', lastLogin:'—'});
    closeAll(); render(); MA.toast('Invitation sent to '+email);
  }
});

/* ---------- status mutations ---------- */
function deactivate(id){ const u=users.find(function(x){return x.id===id;}); if(!u) return; u.status='Inactive'; render(); MA.toast(u.name+' deactivated',{icon:'user-x'}); }
function reactivate(id){ const u=users.find(function(x){return x.id===id;}); if(!u) return; u.status='Active'; render(); MA.toast(u.name+' re-activated',{icon:'user-check'}); }
window.deactivate=deactivate; window.reactivate=reactivate;

/* ---------- delete (styled confirm) ---------- */
function askDelete(id){
  const u=users.find(function(x){return x.id===id;}); if(!u) return;
  deleteId=id;
  $('#confirmMsg').innerHTML='Are you sure you want to delete <b>'+A(u.name)+'</b>? This action cannot be undone.';
  openScrim(confirmScrim); if(window.lucide) lucide.createIcons();
}
window.askDelete=askDelete;
$('#confirmDelete').addEventListener('click',function(){
  const u=users.find(function(x){return x.id===deleteId;});
  if(u){ users=users.filter(function(x){return x.id!==deleteId;}); closeAll(); render(); MA.toast(u.name+' deleted',{icon:'trash-2'}); }
});

/* ---------- dismiss handlers (scrim click, ×, Cancel, Esc) ---------- */
$('#inviteBtn').addEventListener('click',openInvite);
[userScrim,confirmScrim].forEach(function(sc){
  sc.addEventListener('click',function(e){ if(e.target===sc) closeAll(); });
  sc.querySelectorAll('[data-close]').forEach(function(b){ b.addEventListener('click',closeAll); });
});
document.addEventListener('keydown',function(e){ if(e.key==='Escape'){ if(userScrim.classList.contains('open')||confirmScrim.classList.contains('open')) closeAll(); } });

/* ---------- rail + profile + boot ---------- */
const MA_MARK="data:image/svg+xml;base64,"+btoa(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='48' fill='#1B4DA0'/><g stroke='#fff' stroke-width='2.4' fill='none' stroke-linecap='round'><line x1='30' y1='28' x2='30' y2='72'/><line x1='30' y1='36' x2='72' y2='52'/><line x1='66' y1='30' x2='66' y2='60'/><path d='M30 50 q14 -10 36 2'/></g></svg>`);
const MA_FULL="data:image/svg+xml;base64,"+btoa(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 100'><circle cx='44' cy='50' r='40' fill='#1B4DA0'/><g stroke='#fff' stroke-width='2' fill='none' stroke-linecap='round'><line x1='28' y1='30' x2='28' y2='70'/><line x1='28' y1='37' x2='62' y2='51'/><line x1='57' y1='32' x2='57' y2='58'/><path d='M28 50 q12 -9 31 2'/></g><g fill='#1B4DA0' font-family='Poppins,Arial,sans-serif' font-weight='600'><text x='100' y='38' font-size='20' letter-spacing='2'>THE</text><text x='100' y='61' font-size='20' letter-spacing='1'>MILLENNIUM</text><text x='100' y='84' font-size='20' letter-spacing='1'>ALLIANCE</text></g></svg>`);
document.getElementById('railLogo').src=MA_MARK;
document.getElementById('railLogoFull').src=MA_FULL;
function toggleRail(){ const rail=$('#rail'),btn=$('#railToggle'); const ex=rail.classList.toggle('is-expanded');
  btn.setAttribute('aria-label',ex?'Collapse navigation':'Expand navigation');
  btn.innerHTML='<i data-lucide="'+(ex?'panel-left-close':'panel-left-open')+'"></i>'; if(window.lucide)lucide.createIcons(); }
function toggleProfile(ev){ if(ev) ev.stopPropagation(); var w=document.getElementById('profileWrap'); if(w) w.classList.toggle('open'); }
function maLogout(){ try{ sessionStorage.removeItem('maAuthed'); }catch(e){} location.href='login.html'; }
document.addEventListener('click',function(e){ var w=document.getElementById('profileWrap'); if(w&&w.classList.contains('open')&&!w.contains(e.target)) w.classList.remove('open'); });

render();
if(window.lucide) lucide.createIcons();

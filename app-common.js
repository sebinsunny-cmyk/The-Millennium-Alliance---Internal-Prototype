/* ===== Millennium Alliance — shared cross-page engine =====
   Depends on: data.js (EVENTS, DINNERS, ASSEMBLIES) + Lucide.
   Provides: universal search, pins, saved filters, toast.
   In-session only (no persistence) per project rules. */
(function(){
  'use strict';
  var hasData = (typeof EVENTS!=='undefined');

  /* ---------- in-session stores ---------- */
  var MA = window.MA = window.MA || {};
  MA.pins = MA.pins || [];                 // array of event ids
  MA.savedViews = MA.savedViews || {};     // scope -> [{name, state}]
  MA.recent = MA.recent || [];             // recent search picks [{type,id,event,label,sub}]

  /* ---------- helpers ---------- */
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function initials(n){return String(n||'').split(' ').map(function(w){return w[0];}).slice(0,2).join('').toUpperCase();}
  MA.esc=esc; MA.initials=initials;
  function hl(text,q){ if(!q) return esc(text); var t=String(text||''); var i=t.toLowerCase().indexOf(q.toLowerCase());
    if(i<0) return esc(t); return esc(t.slice(0,i))+'<mark>'+esc(t.slice(i,i+q.length))+'</mark>'+esc(t.slice(i+q.length)); }
  MA.highlight=hl;

  /* avatar palette (token-derived) */
  var _cs=getComputedStyle(document.documentElement);
  var AV=['--color-primary','--color-secondary-strong','--chart-4','--color-info','--color-success','--color-primary-strong','--chart-2']
    .map(function(t){return _cs.getPropertyValue(t).trim();});
  function avColor(n){var h=0;for(var i=0;i<String(n).length;i++)h=(h*31+String(n).charCodeAt(i))%AV.length;return AV[h];}
  MA.avColor=avColor;

  /* ---------- global search index ---------- */
  var INDEX=[];
  function buildIndex(){
    if(!hasData) return;
    INDEX=[];
    // events
    EVENTS.forEach(function(e){
      INDEX.push({type:'event', id:e.id, eventType:e.type,
        label:(e.campaign||e.id.toUpperCase()),
        sub:e.type+' · '+e.location+' · '+(e.date||''),
        hay:[e.id,e.campaign,e.location,e.type].join(' ').toLowerCase()});
    });
    // delegates (from dinners + assemblies)
    function addDels(src,evId,evName,evType){
      (src.delegates||[]).forEach(function(d){
        INDEX.push({type:'delegate', id:d.n, event:evId, eventName:evName, eventType:evType,
          label:d.n, sub:(d.t?d.t+' · ':'')+d.co+' · '+evName,
          hay:[d.n,d.co,d.t,d.grade,d.track].join(' ').toLowerCase()});
      });
    }
    if(typeof DINNERS!=='undefined') Object.keys(DINNERS).forEach(function(k){var x=DINNERS[k];addDels(x,k,x.name,'Dinner');});
    if(typeof ASSEMBLIES!=='undefined') Object.keys(ASSEMBLIES).forEach(function(k){var x=ASSEMBLIES[k];addDels(x,k,x.name,'Assembly');});
    // sponsors (assemblies)
    if(typeof ASSEMBLIES!=='undefined') Object.keys(ASSEMBLIES).forEach(function(k){var x=ASSEMBLIES[k];
      (x.sponsors||[]).forEach(function(s){
        INDEX.push({type:'sponsor', id:s.org, event:k, eventName:x.name,
          label:s.org, sub:s.region+' · '+s.track+' · '+x.name,
          hay:[s.org,s.region,s.track].join(' ').toLowerCase()});
      });
    });
  }
  MA.search=function(q){
    q=(q||'').trim().toLowerCase();
    if(q.length<2) return {event:[],delegate:[],sponsor:[]};
    var out={event:[],delegate:[],sponsor:[]};
    for(var i=0;i<INDEX.length;i++){ var it=INDEX[i];
      if(it.hay.indexOf(q)>=0){ if(out[it.type].length<6) out[it.type].push(it); }
    }
    return out;
  };

  /* ---------- default mock recent searches (in-session seed) ---------- */
  function seedRecents(){
    if(MA.recent.length || !INDEX.length) return;
    var by=function(t){ return INDEX.filter(function(x){return x.type===t;}); };
    var dels=by('delegate'), evs=by('event'), spons=by('sponsor');
    var picks=[];
    if(dels[0]) picks.push(dels[0]);
    if(evs[0]) picks.push(evs[0]);
    if(spons[0]) picks.push(spons[0]);
    if(dels.length>5) picks.push(dels[5]);
    MA.recent = picks.slice(0,4).map(function(it){
      return {type:it.type,id:it.id,event:it.event,eventType:it.eventType,label:it.label,sub:it.sub};
    });
  }

  /* ---------- routing ---------- */
  function go(it){
    pushRecent(it);
    if(it.type==='event'){ location.href=(it.eventType==='Dinner'?'dinner-detail.html':'assembly-detail.html')+'?id='+encodeURIComponent(it.id)+'&from=search'; }
    else if(it.type==='delegate'){ location.href='delegate-detail-dir.html?event='+encodeURIComponent(it.event)+'&name='+encodeURIComponent(it.id); }
    else if(it.type==='sponsor'){ location.href='sponsor-detail-dir.html?event='+encodeURIComponent(it.event)+'&org='+encodeURIComponent(it.id); }
  }
  MA.go=go;
  function pushRecent(it){ MA.recent=MA.recent.filter(function(r){return !(r.type===it.type&&r.id===it.id&&r.event===it.event);});
    MA.recent.unshift({type:it.type,id:it.id,event:it.event,eventType:it.eventType,label:it.label,sub:it.sub}); MA.recent=MA.recent.slice(0,6); }

  /* ---------- header search dropdown ---------- */
  var wrapEl,inputEl,resultsEl,activeIdx=-1,flat=[],searchBound=false;
  function bindSearch(){
    if(searchBound) return;
    wrapEl=document.getElementById('hsearch');
    inputEl=document.getElementById('usearchInput');
    resultsEl=document.getElementById('usearchResults');
    if(!wrapEl||!inputEl||!resultsEl) return;
    searchBound=true;
    var clearBtn=wrapEl.querySelector('.hs-clear');
    if(!clearBtn){ clearBtn=document.createElement('button'); clearBtn.type='button'; clearBtn.className='hs-clear'; clearBtn.setAttribute('aria-label','Clear search'); clearBtn.innerHTML='&times;'; wrapEl.insertBefore(clearBtn, wrapEl.querySelector('.hsearch-panel')); }
    function syncClear(){ wrapEl.classList.toggle('has-text', !!inputEl.value); }
    clearBtn.addEventListener('click',function(e){ e.preventDefault(); e.stopPropagation(); inputEl.value=''; syncClear(); renderResults(''); openDrop(); inputEl.focus(); });
    inputEl.addEventListener('input',function(){ syncClear(); renderResults(inputEl.value); openDrop(); });
    inputEl.addEventListener('focus',function(){ syncClear(); renderResults(inputEl.value); openDrop(); });
    inputEl.addEventListener('keydown',onKey);
    document.addEventListener('click',function(e){ if(wrapEl&&!wrapEl.contains(e.target)) closeDrop(); });
  }
  function openDrop(){ if(wrapEl){ wrapEl.classList.add('open'); if(inputEl) inputEl.setAttribute('aria-expanded','true'); } }
  function closeDrop(){ if(wrapEl){ wrapEl.classList.remove('open'); if(inputEl) inputEl.setAttribute('aria-expanded','false'); } activeIdx=-1; }
  function openSearch(){ if(!searchBound) bindSearch(); if(inputEl){ inputEl.focus(); renderResults(inputEl.value); openDrop(); } }
  function closeSearch(){ closeDrop(); }
  MA.openSearch=openSearch; MA.closeSearch=closeSearch;

  function itemHTML(it,q){
    var ic,inner;
    if(it.type==='event'){ ic='<span class="ic ev"><i data-lucide="'+(it.eventType==='Dinner'?'utensils':'building-2')+'"></i></span>';
      inner='<span class="badge">'+esc(it.eventType||'Event')+'</span>'; }
    else if(it.type==='delegate'){ ic='<span class="ic del"><span class="av" style="background:'+avColor(it.label)+'">'+initials(it.label)+'</span></span>';
      inner='<span class="badge">Delegate</span>'; }
    else { ic='<span class="ic spon"><i data-lucide="handshake"></i></span>'; inner='<span class="badge">Sponsor</span>'; }
    return '<a class="usearch-item" data-go="1">'+ic+
      '<span class="um"><span class="ut">'+hl(it.label,q)+'</span><span class="us">'+hl(it.sub,q)+'</span></span>'+inner+'</a>';
  }
  function renderResults(q){
    if(!resultsEl) return;
    flat=[]; var html='';
    if((q||'').trim().length<2){
      if(MA.recent.length){
        html+='<div class="usearch-group"><div class="gh"><i data-lucide="clock" style="width:13px;height:13px"></i> Recent'+
          '<button class="recent-clear" onclick="MA.clearRecent()">Clear</button></div>';
        MA.recent.forEach(function(it){ flat.push(it); html+=itemHTML(it,''); }); html+='</div>';
      } else {
        html='<div class="usearch-empty"><i data-lucide="search"></i><div>Search across events, delegates and sponsors.</div></div>';
      }
    } else {
      var r=MA.search(q);
      var groups=[['event','Events','calendar'],['delegate','Delegates','users'],['sponsor','Sponsors','handshake']];
      var any=false;
      groups.forEach(function(g){ var arr=r[g[0]]; if(!arr.length) return; any=true;
        html+='<div class="usearch-group"><div class="gh"><i data-lucide="'+g[2]+'" style="width:13px;height:13px"></i> '+g[1]+' ('+arr.length+')</div>';
        arr.forEach(function(it){ flat.push(it); html+=itemHTML(it,q); }); html+='</div>';
      });
      if(!any) html='<div class="usearch-empty"><i data-lucide="search-x"></i><div>No matches for “'+esc(q)+'”.</div></div>';
    }
    resultsEl.innerHTML=html; activeIdx=-1;
    var nodes=resultsEl.querySelectorAll('.usearch-item');
    nodes.forEach(function(n,i){ n.addEventListener('click',function(e){ e.preventDefault(); go(flat[i]); }); });
    if(window.lucide) lucide.createIcons();
  }
  function onKey(e){
    var nodes=resultsEl.querySelectorAll('.usearch-item');
    if(e.key==='Escape'){ closeDrop(); inputEl.blur(); }
    else if(e.key==='ArrowDown'){ e.preventDefault(); openDrop(); activeIdx=Math.min(activeIdx+1,nodes.length-1); paintActive(nodes); }
    else if(e.key==='ArrowUp'){ e.preventDefault(); activeIdx=Math.max(activeIdx-1,0); paintActive(nodes); }
    else if(e.key==='Enter'){ if(activeIdx>=0&&flat[activeIdx]) go(flat[activeIdx]); else if(flat[0]) go(flat[0]); }
  }
  function paintActive(nodes){ nodes.forEach(function(n,i){ n.classList.toggle('active',i===activeIdx); if(i===activeIdx) n.scrollIntoView({block:'nearest'}); }); }
  MA.clearRecent=function(){ MA.recent=[]; renderResults(inputEl?inputEl.value:''); };

  /* ---------- pins (in-session) ---------- */
  MA.isPinned=function(id){ return MA.pins.indexOf(id)>=0; };
  MA.togglePin=function(id){ var i=MA.pins.indexOf(id); if(i>=0){MA.pins.splice(i,1); return false;} MA.pins.push(id); return true; };
  /* generic keyed pins for any scope (e.g. roster rows): scope -> [ids] */
  MA.keyedPins = MA.keyedPins || {};
  MA.isPinnedKey=function(scope,id){ return (MA.keyedPins[scope]||[]).indexOf(id)>=0; };
  MA.togglePinKey=function(scope,id){ if(!MA.keyedPins[scope]) MA.keyedPins[scope]=[];
    var a=MA.keyedPins[scope], i=a.indexOf(id); if(i>=0){a.splice(i,1); return false;} a.push(id); return true; };
  MA.pinCount=function(scope){ return (MA.keyedPins[scope]||[]).length; };

  /* ---------- saved filter views (in-session, per scope) ---------- */
  MA.getViews=function(scope){ return MA.savedViews[scope]||[]; };
  MA.saveView=function(scope,name,state){ if(!MA.savedViews[scope]) MA.savedViews[scope]=[];
    MA.savedViews[scope]=MA.savedViews[scope].filter(function(v){return v.name!==name;});
    MA.savedViews[scope].push({name:name,state:JSON.parse(JSON.stringify(state))}); };
  MA.deleteView=function(scope,name){ MA.savedViews[scope]=(MA.savedViews[scope]||[]).filter(function(v){return v.name!==name;}); };

  /* ---------- toast ---------- */
  MA.toast=function(msg,opts){ opts=opts||{};
    var wrap=document.getElementById('maToastWrap');
    if(!wrap){ wrap=document.createElement('div'); wrap.className='toast-wrap'; wrap.id='maToastWrap'; document.body.appendChild(wrap); }
    var t=document.createElement('div'); t.className='toast '+(opts.type||'success');
    t.innerHTML='<i data-lucide="'+(opts.icon||'check-circle')+'"></i>'+esc(msg);
    wrap.appendChild(t); if(window.lucide) lucide.createIcons();
    setTimeout(function(){ t.classList.add('fade'); setTimeout(function(){ t.remove(); },220); }, opts.ms||2600);
  };

  /* ---------- breadcrumbs / back nav (origin-aware) ---------- */
  /* trail = ordered array of {label, href}. Last item renders as plain current-page text.
     Renders: [back-arrow] item / item / current  into the given .crumbs nav element.
     Back arrow goes to the last linked item's href (the immediate parent), or history.back() if none. */
  MA.renderCrumbs=function(navEl, trail){
    if(!navEl||!trail||!trail.length) return;
    var html='';
    trail.forEach(function(it,idx){
      if(idx>0) html+='<span class="sep">/</span>';
      var last=(idx===trail.length-1);
      // first crumb is the back affordance: link (with leading arrow) to its href,
      // or, if it has no href, history.back()
      if(idx===0){
        var firstAttr = it.href ? ('href="'+it.href+'"') : ('href="#" onclick="history.back();return false"');
        html+='<a '+firstAttr+'><i data-lucide="arrow-left"></i> '+esc(it.label)+'</a>';
        return;
      }
      if(last||!it.href) html+='<span'+(last?' class="crumb-current"':'')+'>'+esc(it.label)+'</span>';
      else html+='<a href="'+it.href+'">'+esc(it.label)+'</a>';
    });
    navEl.innerHTML=html;
    if(window.lucide) lucide.createIcons();
  };
  /* origin root from ?from= : returns {label, href} for the section the user came from */
  MA.originRoot=function(){
    var from=new URLSearchParams(location.search).get('from');
    switch(from){
      case 'delegates': return {label:'Delegates', href:'delegates.html'};
      case 'sponsors':  return {label:'Sponsors',  href:'sponsors.html'};
      case 'events':    return {label:'Events',    href:'index.html'};
      case 'registrations': return {label:'Registrations', href:'registrations.html'};
      default: return null; /* arrived from a roster/search → caller supplies event-rooted trail */
    }
  };

  /* ---------- global keyboard: '/' opens, Esc closes ---------- */
  document.addEventListener('keydown',function(e){
    var tag=(e.target.tagName||'').toLowerCase(); var typing=(tag==='input'||tag==='textarea'||e.target.isContentEditable);
    if(e.key==='/'&&!typing){ e.preventDefault(); openSearch(); }
    if((e.key==='k'||e.key==='K')&&(e.metaKey||e.ctrlKey)){ e.preventDefault(); openSearch(); }
  });

  /* ---------- assigned delegate pool (mock — the signed-in user's delegates) ---------- */
  MA.assignedPool = MA.assignedPool || [
    {n:'Priya Raman', t:'Chief Data Officer', co:'Helix Analytics', dom:'helixanalytics.com'},
    {n:'Tobias Lund', t:'VP, Engineering', co:'Cobalt Robotics', dom:'cobaltrobotics.com'},
    {n:'Amara Okoye', t:'Head of Platform', co:'Northstar Bank', dom:'northstarbank.com'},
    {n:'Devin Cho', t:'CISO', co:'Sentinel Health', dom:'sentinelhealth.io'},
    {n:'Greta Sorensen', t:'SVP, Operations', co:'Atlas Freight', dom:'atlasfreight.com'},
    {n:'Mateo Rivas', t:'CTO', co:'Verda Energy', dom:'verda-energy.com'},
    {n:'Hana Kim', t:'Director, AI', co:'Lumen Labs', dom:'lumenlabs.ai'},
    {n:'Wesley Tan', t:'VP, IT', co:'Pinnacle Retail', dom:'pinnacleretail.com'},
    {n:'Bianca Moreau', t:'Head of Data Science', co:'Crest Insurance', dom:'crest-ins.com'},
    {n:'Ravi Anand', t:'Chief Architect', co:'Forge Industrial', dom:'forgeind.com'}
  ];

  /* ---------- add-delegate picker: MA.openAddDelegate(existingNames[], onAdd(selected[])) ---------- */
  var pkOverlay, pkSel={};
  MA.openAddDelegate=function(existingNames, onAdd){
    pkSel={};
    var pool=MA.assignedPool.filter(function(d){ return existingNames.indexOf(d.n)<0; });
    if(!pkOverlay){
      pkOverlay=document.createElement('div'); pkOverlay.className='usearch-overlay'; pkOverlay.id='pkOverlay';
      pkOverlay.innerHTML='<div class="usearch-panel" role="dialog" aria-label="Add delegates">'+
        '<div class="usearch-box"><i data-lucide="user-plus" class="lead"></i>'+
          '<input type="text" id="pkInput" placeholder="Search your assigned delegates…" autocomplete="off">'+
          '<span class="esc">Esc</span></div>'+
        '<div class="usearch-results" id="pkResults"></div>'+
        '<div class="usearch-foot" style="justify-content:space-between;align-items:center">'+
          '<span id="pkCount" style="font-size:var(--text-caption);color:var(--color-text-muted)">0 selected</span>'+
          '<span><button class="clear-all" id="pkCancel">Cancel</button>'+
          '<button id="pkAdd" style="border:none;background:var(--color-primary);color:#fff;font-family:var(--font-sans);font-size:var(--text-label);font-weight:600;padding:8px 16px;border-radius:var(--radius-sm);cursor:pointer;margin-left:8px">Add as Pending</button></span>'+
        '</div></div>';
      document.body.appendChild(pkOverlay);
      pkOverlay.addEventListener('click',function(e){ if(e.target===pkOverlay) closePk(); });
      pkOverlay.querySelector('#pkCancel').addEventListener('click',closePk);
      pkOverlay.querySelector('#pkInput').addEventListener('input',function(){ paintPk(pool,this.value); });
    }
    pkOverlay.querySelector('#pkAdd').onclick=function(){
      var chosen=pool.filter(function(d){ return pkSel[d.n]; });
      if(!chosen.length){ MA.toast('Select at least one delegate',{icon:'info'}); return; }
      closePk(); if(onAdd) onAdd(chosen);
    };
    pkOverlay.classList.add('open');
    pkOverlay.querySelector('#pkInput').value='';
    paintPk(pool,''); pkOverlay.querySelector('#pkInput').focus();
    if(window.lucide) lucide.createIcons();
  };
  function closePk(){ if(pkOverlay) pkOverlay.classList.remove('open'); }
  function paintPk(pool,q){
    q=(q||'').trim().toLowerCase();
    var list=pool.filter(function(d){ return !q || (d.n+' '+d.co+' '+(d.t||'')).toLowerCase().indexOf(q)>=0; });
    var res=pkOverlay.querySelector('#pkResults');
    if(!list.length){ res.innerHTML='<div class="usearch-empty"><i data-lucide="user-x"></i><div>'+(pool.length?'No matches.':'All your assigned delegates are already on this event.')+'</div></div>'; }
    else {
      res.innerHTML='<div class="usearch-group">'+list.map(function(d){
        var on=pkSel[d.n]?'checked':'';
        return '<label class="usearch-item" style="cursor:pointer">'+
          '<span class="ic del"><span class="av" style="background:'+MA.avColor(d.n)+'">'+MA.initials(d.n)+'</span></span>'+
          '<span class="um"><span class="ut">'+esc(d.n)+'</span><span class="us">'+esc((d.t?d.t+' · ':'')+d.co)+'</span></span>'+
          '<input type="checkbox" data-n="'+esc(d.n)+'" '+on+' style="width:18px;height:18px;accent-color:var(--color-primary)"></label>';
      }).join('')+'</div>';
      res.querySelectorAll('input[type=checkbox]').forEach(function(cb){
        cb.addEventListener('change',function(){ pkSel[this.dataset.n]=this.checked; updatePkCount(); });
      });
    }
    updatePkCount();
    if(window.lucide) lucide.createIcons();
  }
  function updatePkCount(){ var n=Object.keys(pkSel).filter(function(k){return pkSel[k];}).length;
    var c=pkOverlay&&pkOverlay.querySelector('#pkCount'); if(c) c.textContent=n+' selected'; }

  /* ---------- shared grid column editor ---------- */
  MA.grids = MA.grids || {};
  MA.gridInit=function(scope,allOrder,defHidden,labels,required,onChange){
    var g=MA.grids[scope]; if(!g){ g=MA.grids[scope]={order:allOrder.slice(),hidden:defHidden.slice()}; }
    g.allOrder=allOrder.slice(); g.defHidden=defHidden.slice(); g.labels=labels; g.required=required||{}; g.onChange=onChange; return g;
  };
  MA.gridVisible=function(scope){ var g=MA.grids[scope]; if(!g) return []; return g.order.filter(function(k){return g.hidden.indexOf(k)<0;}); };
  MA.gridHeadCell=function(scope){ return '<th class="col-actions"><div class="col-edit" id="colEdit-'+scope+'"><button class="col-edit-btn" type="button" onclick="MA.toggleColEdit(event,\''+scope+'\')"><i data-lucide="sliders-horizontal"></i> Edit</button><div class="col-menu" id="colMenu-'+scope+'"></div></div></th>'; };
  MA.toggleColEdit=function(ev,scope){ ev.stopPropagation(); var w=document.getElementById('colEdit-'+scope); if(!w)return; var o=w.classList.contains('open');
    document.querySelectorAll('.col-edit.open').forEach(function(x){x.classList.remove('open'); var mm=x.querySelector('.col-menu'); if(mm){mm.style.position='';mm.style.top='';mm.style.left='';mm.style.right='';mm.style.zIndex='';}});
    if(!o){ w.classList.add('open'); MA.renderColMenu(scope);
      var btn=w.querySelector('.col-edit-btn'), m=document.getElementById('colMenu-'+scope);
      if(btn&&m){
        var r=btn.getBoundingClientRect();
        m.style.position='fixed'; m.style.right=(window.innerWidth-r.right)+'px'; m.style.left='auto'; m.style.zIndex='120';
        var GAP=8, MARGIN=12, below=window.innerHeight-r.bottom-GAP-MARGIN, above=r.top-GAP-MARGIN, useAbove=below<260&&above>below, avail=useAbove?above:below;
        if(useAbove){ m.style.top='auto'; m.style.bottom=(window.innerHeight-r.top+GAP)+'px'; }
        else { m.style.bottom='auto'; m.style.top=(r.bottom+GAP)+'px'; }
        var list=m.querySelector('.col-list'); if(list){ list.style.maxHeight=Math.max(140, avail-96)+'px'; }
      }
    }
  };
  MA.renderColMenu=function(scope){ var g=MA.grids[scope]; var m=document.getElementById('colMenu-'+scope); if(!m)return;
    var h='<div class="sv-h">Show &amp; reorder columns</div><div class="col-list">';
    g.order.forEach(function(k){ var on=g.hidden.indexOf(k)<0; var req=!!g.required[k];
      h+='<div class="col-item" draggable="true" data-key="'+k+'"><i data-lucide="grip-vertical" class="col-grip"></i><span class="dd-box '+(on?'selected':'')+(req?' locked':'')+'"><i data-lucide="check"></i></span><span class="col-name">'+esc(g.labels[k]||k)+(req?' <span class="col-req">(required)</span>':'')+'</span></div>'; });
    h+='</div><button class="col-reset" type="button" onclick="MA.resetCols(\''+scope+'\')">Reset to default</button>';
    m.innerHTML=h; MA._wireColDnD(scope,m); if(window.lucide) lucide.createIcons(); };
  MA.toggleCol=function(scope,k){ var g=MA.grids[scope]; if(g.required[k])return; var i=g.hidden.indexOf(k); if(i>=0)g.hidden.splice(i,1); else g.hidden.push(k); MA.renderColMenu(scope); g.onChange(); };
  MA.resetCols=function(scope){ var g=MA.grids[scope]; g.order=g.allOrder.slice(); g.hidden=g.defHidden.slice(); MA.renderColMenu(scope); g.onChange(); };
  MA._wireColDnD=function(scope,m){ var g=MA.grids[scope]; var list=m.querySelector('.col-list'); if(!list)return; var drag=null;
    Array.prototype.forEach.call(list.querySelectorAll('.col-item'),function(it){
      it.addEventListener('click',function(e){ if(e.target.closest('.col-grip'))return; MA.toggleCol(scope,it.dataset.key); });
      it.addEventListener('dragstart',function(){ drag=it.dataset.key; it.classList.add('dragging'); });
      it.addEventListener('dragend',function(){ it.classList.remove('dragging'); drag=null; });
      it.addEventListener('dragover',function(e){ e.preventDefault(); });
      it.addEventListener('drop',function(e){ e.preventDefault(); var tk=it.dataset.key; if(!drag||drag===tk)return; var o=g.order; o.splice(o.indexOf(drag),1); o.splice(o.indexOf(tk),0,drag); MA.renderColMenu(scope); g.onChange(); });
    }); };
  document.addEventListener('click',function(e){ if(!e.target.closest('.col-edit')) document.querySelectorAll('.col-edit.open').forEach(function(o){o.classList.remove('open');}); });

  /* ---------- init ---------- */
  buildIndex();
  seedRecents();
  document.addEventListener('DOMContentLoaded',function(){
    bindSearch();
    // header brand logo: reuse the expanded-rail wordmark asset already embedded per page
    var hlg=document.getElementById('hdrLogo'), rf=document.getElementById('railLogoFull');
    if(hlg&&rf&&rf.getAttribute('src')) hlg.src=rf.src;
    var rbi=document.getElementById('railBrand'); if(rbi&&rf&&rf.getAttribute('src')) rbi.src=rf.src;
    // origin-aware nav highlight: rows opened from Registrations keep Registrations active
    if(new URLSearchParams(location.search).get('from')==='registrations'){
      var _rail=document.getElementById('rail');
      if(_rail){ var _reg=_rail.querySelector('.nav-btn[aria-label="Registrations"]');
        if(_reg){ _rail.querySelectorAll('.nav-btn.active').forEach(function(b){b.classList.remove('active');}); _reg.classList.add('active'); } }
    }
    // legacy trigger buttons (if any remain) focus the search
    var t=document.querySelectorAll('[data-usearch]');
    t.forEach(function(b){ b.addEventListener('click',function(){ openSearch(); }); });
    if(window.lucide) lucide.createIcons();
  });
})();

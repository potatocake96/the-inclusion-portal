(async function(){
  await TIPApp.guard(); if(!TIPApp.meDoc) return;
  const root = document.getElementById('leaderApp');


function TIP_printSummary(html, title){
  const w = window.open('', '_blank');
  if(!w) { TIP.toast('Pop-ups blocked'); return; }
  const cssHref = 'portal.css';
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>
    <link rel="stylesheet" href="${cssHref}">
    <style>
      body{ background:#fff; }
      .modal{ box-shadow:none; border:none; }
      .card{ break-inside: avoid; }
      .hr{ border-top:1px solid var(--line); margin:12px 0; }
      @media print { .no-print{ display:none!important } .modal { padding:0 } }
      .pill{ border:1px solid var(--line); padding:.15rem .5rem; border-radius:999px; display:inline-block; margin:2px 6px 2px 0; }
      .pillset{ margin:4px 0 }
      .muted{ color:var(--muted) }
      .small{ font-size:.9rem }
    </style>
  </head><body>` + html + `</body></html>`);
  w.document.close();
  w.focus();
  w.onload = () => { try{ w.print(); }catch(_){} setTimeout(()=> w.close(), 400); };
}


  // Resolve schoolId robustly
  let sid = TIPApp.meDoc?.schoolId || '';
  if(!sid){
    try{
      const byUid = await db.collection('users').doc(TIPApp.me.uid).get();
      sid = byUid.data()?.schoolId || sid;
      if(!sid && TIPApp.me.email){
        const byEmail = await db.collection('users').doc(TIPApp.me.email).get();
        sid = byEmail.data()?.schoolId || sid;
      }
    }catch(_){}
  }

  // UI skeleton
  root.innerHTML = `
    <div class="card centered">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
        <h3 style="margin:.2rem 0"><i data-lucide="users"></i> Students</h3>
        <div class="actions">
          <button id="addBtn" class="btn btn--primary"><i data-lucide="plus"></i> Add student</button>
          <a href="students.html" class="btn">Open table</a>
        </div>
      </div>

      <div class="grid2" style="margin-top:6px">
        <div><label>Search</label><input id="q" placeholder="Type a name…"></div>
        <div><label>Year</label><input id="year" placeholder="e.g. 7"></div>
      </div>

      <div class="table-wrap" style="margin-top:10px">
        <div class="table" style="--cols: 1.1fr .4fr .5fr 2fr">
          <div class="t-head">
            <div>Name</div><div>Year</div><div>Class</div><div>Actions</div>
          </div>
          <div id="list"></div>
        </div>
      </div>
    </div>
    <div class="toasts"></div>
  `;
  if(window.lucide?.createIcons) lucide.createIcons();

  const qEl = document.getElementById('q');
  const yearEl = document.getElementById('year');
  const list = document.getElementById('list');
  document.getElementById('addBtn').onclick = async ()=>{
    if(!sid){ TIP.toast('Set your School ID first.'); return; }
    const name = prompt('Student name?'); if(!name) return;
    const sRef = db.collection('schools').doc(sid).collection('students').doc();
    await sRef.set({ name, year:'', className:'', barriers:[], adjustments:[], leaderNotes:'', nccd:{} });
    TIP.toast('Added'); render();
  };

  async function render(){
    if(!sid){ list.innerHTML = '<div class="small muted">Set your School ID in your user profile.</div>'; return; }
    const q = (qEl.value||'').toLowerCase().trim();
    const yr = (yearEl.value||'').trim();
    let qs = await db.collection('schools').doc(sid).collection('students').orderBy('name').get();
    const arr = qs.docs.map(d=>({ id:d.id, ...d.data() })).filter(s=> !s.archived);
    const filtered = arr.filter(s=> (q? (s.name||'').toLowerCase().includes(q) : true) && (yr? (String(s.year||'')===yr) : true));
    list.innerHTML = '';
    if(!filtered.length){ list.innerHTML = '<div class="small muted">No students.</div>'; return; }
    filtered.forEach(s=>{
      const row = document.createElement('div'); row.className = 't-row';
      row.innerHTML = `
        <div><button class="btn" data-view="${s.id}">${s.name||''}</button></div>
        <div>${s.year||''}</div>
        <div>${s.className||''}</div>
        <div class="actions">
          <button class="btn" data-open="${s.id}"><i data-lucide="pencil"></i> Edit</button>
          <button class="btn" data-ev="${s.id}"><i data-lucide="files"></i> Evidence & consultations</button>
          <button class="btn btn--danger" data-arc="${s.id}"><i data-lucide="archive"></i> Archive</button>
        </div>`;
      list.appendChild(row);
    });
    if(window.lucide?.createIcons) lucide.createIcons();

    // Wire actions
    list.querySelectorAll('button[data-view]').forEach(b=> b.onclick = ()=> openSummary(b.dataset.view));
    list.querySelectorAll('button[data-open]').forEach(b=> b.onclick = ()=> openEdit(b.dataset.open));
    list.querySelectorAll('button[data-ev]').forEach(b=> b.onclick = ()=> openEvidence(b.dataset.ev));
    list.querySelectorAll('button[data-arc]').forEach(b=> b.onclick = async ()=>{
      if(!confirm('Archive this student?')) return;
      await db.collection('schools').doc(sid).collection('students').doc(b.dataset.arc).set({ archived:true }, { merge:true });
      TIP.toast('Archived'); render();
    });
  }

  qEl.addEventListener('input', render);
  yearEl.addEventListener('input', render);

  // ----- dialogs & helpers -----
  function ensureDlg(){
    let dlg = document.getElementById('leaderDlg');
    if(!dlg){
      dlg = document.createElement('dialog'); dlg.id='leaderDlg';
      dlg.innerHTML = `<div class="modal" style="max-width:860px">
        <button class="modal-close" aria-label="Close" title="Close">✕</button>
        <h3 id="lDlgTitle" style="margin:.2rem 0 6px"></h3>
        <div id="lDlgBody"></div>
      </div>`;
      document.body.appendChild(dlg);
      dlg.querySelector('.modal-close').addEventListener('click', ()=> dlg.close());
      dlg.addEventListener('click', (e)=>{
        const box = dlg.querySelector('.modal');
        if(box && !box.contains(e.target)) { e.stopPropagation(); dlg.close(); }
      });
      document.addEventListener('keydown', (e)=>{ if(e.key==='Escape') dlg.close(); });
    }
    return dlg;
  }

  function chipEditor(containerId, arr, placeholder){
    const wrap = document.getElementById(containerId);
    function draw(){
      wrap.innerHTML = `<div class="chips"></div>
        <div style="display:flex;gap:8px;align-items:center;margin-top:6px">
          <input class="chip-input" id="${containerId}-in" placeholder="${placeholder}">
          <button type="button" class="btn" id="${containerId}-add"><i data-lucide="plus"></i> Add</button>
        </div>`;
      const holder = wrap.querySelector('.chips');
      arr.forEach((v,i)=>{
        const c = document.createElement('span'); c.className='chip';
        c.innerHTML = `${v} <button type="button" class="x" aria-label="Remove" title="Remove" data-i="${i}">✕</button>`;
        holder.appendChild(c);
      });
      if(window.lucide?.createIcons) lucide.createIcons();
      wrap.querySelectorAll('button.x').forEach(b=> b.addEventListener('click', (e)=>{ e.preventDefault(); e.stopPropagation();  arr.splice(parseInt(b.dataset.i,10),1); draw(); }));
      const input = wrap.querySelector(`#${containerId}-in`);
      const addBtn = wrap.querySelector(`#${containerId}-add`);
      const add = ()=>{
        const v = (input.value||'').trim(); if(!v) return;
        if(!arr.includes(v)) arr.push(v); input.value=''; draw();
      };
      addBtn.addEventListener('click', (e)=>{ e.preventDefault(); e.stopPropagation(); add(); });
      input.addEventListener('keydown', (e)=>{ if(e.key==='Enter'){ e.preventDefault(); e.stopPropagation(); add(); }});
    }
    draw();
  }

  async function openEdit(id){
    const dlg = ensureDlg();
    const sRef = db.collection('schools').doc(sid).collection('students').doc(id);
    const snap = await sRef.get(); const s = snap.data()||{};

    let barriersArr = Array.isArray(s.barriers)? s.barriers.slice(): [];
    let adjustArr   = Array.isArray(s.adjustments)? s.adjustments.slice(): [];

    document.getElementById('lDlgTitle').innerHTML = `<i data-lucide="pencil"></i> Edit ${s.name||''}`;
    document.getElementById('lDlgBody').innerHTML = `
      <div class="form-row">
        <div><label>Name</label><input id="e_name" value="${s.name||''}"/></div>
        <div><label>Year</label><input id="e_year" value="${s.year||''}"/></div>
      </div>
      <div class="form-row" style="margin-top:6px">
        <div><label>Class</label><input id="e_class" value="${s.className||''}"/></div>
        <div><label>Leader notes</label><input id="e_notes" value="${s.leaderNotes||''}"/></div>
      </div>

      <div class="hr"></div>
      <label>Barriers</label>
      <div id="barWrap"></div>

      <div class="hr"></div>
      <label>Adjustments</label>
      <div id="adjWrap"></div>

      <div class="hr"></div>
      <div class="form-row">
        <div>
          <label>NCCD Level</label>
          <select id="e_level">
            ${['','QDTP','Supplementary','Substantial','Extensive'].map(x=>`<option ${x===(s.nccd?.level||'')?'selected':''}>${x}</option>`).join('')}
          </select>
        </div>
        <div>
          <label>NCCD Category</label>
          <select id="e_cat">
            ${['','Physical','Cognitive','Sensory','Social/Emotional'].map(x=>`<option ${x===(s.nccd?.category||'')?'selected':''}>${x}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-row" style="margin-top:8px;justify-content:flex-end">
        <div style="display:flex;gap:8px">
          <button id="e_export" class="btn"><i data-lucide="file-down"></i> Export PDF</button>
          <button id="e_save" class="btn btn--primary"><i data-lucide="save"></i> Save</button>
        </div>
      </div>
    `;
    if(window.lucide?.createIcons) lucide.createIcons();

    chipEditor('barWrap', barriersArr, 'Add barrier…');
    chipEditor('adjWrap', adjustArr, 'Add adjustment…');

    document.getElementById('e_save').onclick = async ()=>{
      const payload = {
        name: document.getElementById('e_name').value.trim(),
        year: document.getElementById('e_year').value.trim(),
        className: document.getElementById('e_class').value.trim(),
        leaderNotes: document.getElementById('e_notes').value.trim(),
        barriers: barriersArr,
        adjustments: adjustArr,
        nccd: {
          level: document.getElementById('e_level').value,
          category: document.getElementById('e_cat').value,
          lastReviewed: s.nccd?.lastReviewed || null,
          evidence: Array.isArray(s.nccd?.evidence)? s.nccd.evidence: []
        }
      };
      await sRef.set(payload, { merge:true });
      TIP.toast('Saved'); dlg.close(); render();
    };

    document.getElementById('e_export').onclick = async ()=>{
      const name = s.name||'';
      const doc = new jspdf.jsPDF({ unit:'pt', format:'a4' });
      doc.text(`Student report — ${name}`, 40, 64);
      let y = 92;
      const lines = [
        `Year: ${s.year||''}`,
        `Class: ${s.className||''}`,
        `NCCD Level: ${s.nccd?.level||''}`,
        `NCCD Category: ${s.nccd?.category||''}`,
      ];
      lines.forEach(L=>{ doc.text(L, 40, y); y += 16; });
      y += 8;
      doc.text('Barriers:', 40, y); y += 14;
      (barriersArr.length? barriersArr: ['—']).forEach(b=>{ doc.text(`• ${b}`, 56, y); y += 14; });
      y += 6;
      doc.text('Adjustments:', 40, y); y += 14;
      (adjustArr.length? adjustArr: ['—']).forEach(b=>{ doc.text(`• ${b}`, 56, y); y += 14; });
      // teacher logs
      try{
        const qs = await db.collection('schools').doc(sid).collection('logs')
          .where('studentId','==', id).orderBy('ts','desc').limit(30).get();
        if(!qs.empty && doc.autoTable){
          const body = qs.docs.map(d=>{ const l=d.data(); return [ new Date(l.ts||0).toLocaleString(), l.userEmail||'', `${l.barrier||''}${l.adjustment? ' → '+l.adjustment:''}`, (l.mins||0)+'m', (l.notes||'').replace(/\n/g,' ') ]; });
          doc.autoTable({ startY: (doc.lastAutoTable?.finalY||y)+16, head:[['When','User','Barrier→Adjustment','Minutes','Notes']], body, styles:{ fontSize:9 } });
        }
      }catch(_){}
      doc.save(`student-report-${name||'student'}.pdf`);
    };

    dlg.showModal();
  }

  function ensureEvDlg(){
    let dlg = document.getElementById('leaderEvidenceDlg');
    if(!dlg){
      dlg = document.createElement('dialog'); dlg.id='leaderEvidenceDlg';
      dlg.innerHTML = `<div class="modal" style="max-width:860px">
        <button class="modal-close" aria-label="Close" title="Close">✕</button>
        <h3 style="margin:.2rem 0 8px"><i data-lucide="files"></i> Evidence & consultations</h3>
        <div id="evBody"></div>
      </div>`;
      document.body.appendChild(dlg);
      dlg.querySelector('.modal-close').addEventListener('click', ()=> dlg.close());
      dlg.addEventListener('click', (e)=>{
        const box = dlg.querySelector('.modal');
        if(box && !box.contains(e.target)) { e.stopPropagation(); dlg.close(); }
      });
      document.addEventListener('keydown', (e)=>{ if(e.key==='Escape') dlg.close(); });
    }
    return dlg;
  }

  async function openEvidence(id){
    const dlg = ensureEvDlg();
    const sRef = db.collection('schools').doc(sid).collection('students').doc(id);
    const snap = await sRef.get(); const s = snap.data()||{};
    s.nccd = s.nccd || {}; s.nccd.evidence = Array.isArray(s.nccd.evidence)? s.nccd.evidence: [];

    function draw(){
      const ev = s.nccd.evidence;
      const body = dlg.querySelector('#evBody');
      body.innerHTML = `
  <div class="card" style="margin-bottom:8px; max-width:860px">
    <div class="form-row">
      <div><label>Type</label>
        <select id="evType">
          ${['meeting','email','phone','observation','other'].map(t=>`<option value="${t}">${t[0].toUpperCase()+t.slice(1)}</option>`).join('')}
        </select>
      </div>
      <div><label>Date</label><input id="evDate" type="date" value="${new Date().toISOString().slice(0,10)}"/></div>
    </div>
    <div class="form-row" style="margin-top:6px">
      <div style="grid-column:1 / -1">
        <label>Notes</label>
        <textarea id="evNotes" rows="8" style="width:100%"></textarea>
      </div>
    </div>
    <div style="display:flex;justify-content:flex-end;margin-top:10px">
      <button id="evAdd" class="btn btn--primary"><i data-lucide="save"></i> Save entry</button>
    </div>
  </div>
  <div id="evList"></div>
`;
      const list = body.querySelector('#evList');
      if(!ev.length) list.innerHTML = '<div class="small muted">No evidence yet.</div>';
      ev.forEach((e,i)=>{
        const row = document.createElement('div'); row.className = 'card';
        row.innerHTML = `<div class="small muted">${e.date||''} • ${e.type||''} • ${e.by||''}</div>
          <div>${(e.notes||'').replace(/\n/g,'<br>')}</div>
          <div style="margin-top:6px;display:flex;gap:8px;justify-content:flex-end">
            <button class="btn" data-del="${i}"><i data-lucide="trash-2"></i> Delete</button>
          </div>`;
        list.appendChild(row);
      });
      if(window.lucide?.createIcons) lucide.createIcons();

      body.querySelector('#evAdd').onclick = async ()=>{
        const t = body.querySelector('#evType').value;
        const d = body.querySelector('#evDate').value;
        const n = body.querySelector('#evNotes').value.trim();
        if(!t || !d) { TIP.toast('Type and date required'); return; }
        s.nccd.evidence.push({ type:t, date:d, notes:n, by: (TIPApp.me.email||'') });
        await sRef.set({ nccd: s.nccd }, { merge:true });
        draw();
      };
      body.querySelectorAll('button[data-del]').forEach(b=> b.onclick = async ()=>{
        s.nccd.evidence.splice(parseInt(b.dataset.del,10),1);
        await sRef.set({ nccd: s.nccd }, { merge:true });
        draw();
      });
    }
    draw(); dlg.showModal();
  }

  async function openSummary(id){
    const sRef = db.collection('schools').doc(sid).collection('students').doc(id);
    const sDoc = await sRef.get(); const s = sDoc.data()||{};
    const logs = await db.collection('schools').doc(sid).collection('logs').where('studentId','==', id).orderBy('ts','desc').limit(10).get();

    let dlg = document.getElementById('leaderSummaryDlg');
    if(!dlg){
      dlg = document.createElement('dialog'); dlg.id='leaderSummaryDlg';
      dlg.innerHTML = `<div class="modal" style="max-width:840px">
        <button class="modal-close" aria-label="Close" title="Close">✕</button>
        <h3 style="margin:.2rem 0 8px"><i data-lucide="user"></i> ${s.name||''} — summary</h3>
        <div id="sumBody"></div>
        <div class="actions" style="margin-top:10px;justify-content:flex-end">
          <button id="sumExport" class="btn"><i data-lucide="file-down"></i> Export PDF</button>
        </div>
      </div>`;
      document.body.appendChild(dlg);
      dlg.querySelector('.modal-close').addEventListener('click', ()=> dlg.close());
      dlg.addEventListener('click', (e)=>{
        const box = dlg.querySelector('.modal');
        if(box && !box.contains(e.target)) { e.stopPropagation(); dlg.close(); }
      });
      document.addEventListener('keydown', (e)=>{ if(e.key==='Escape') dlg.close(); });
    }else{
      dlg.querySelector('h3').innerHTML = `<i data-lucide="user"></i> ${s.name||''} — summary`;
    }

    const ev = (s.nccd?.evidence)||[];
    
const body = dlg.querySelector('#sumBody');
body.innerHTML = `
  <div class="grid2">
    <div>
      <label>Basics</label>
      <div class="card">
        <div><b>Year:</b> ${s.year||'—'}</div>
        <div><b>Class:</b> ${s.className||'—'}</div>
      </div>
      <div style="height:6px"></div>
      <label>Barriers</label>
      <div class="pillset">${(s.barriers||[]).map(x=>`<span class="pill">${x}</span>`).join('')||'<span class="muted small">None</span>'}</div>
      <div style="height:6px"></div>
      <label>Adjustments</label>
      <div class="pillset">${(s.adjustments||[]).map(x=>`<span class="pill">${x}</span>`).join('')||'<span class="muted small">None</span>'}</div>
    </div>
    <div>
      <label>NCCD</label>
      <div class="card">
        <div><b>Level:</b> ${s.nccd?.level||'—'}</div>
        <div><b>Category:</b> ${s.nccd?.category||'—'}</div>
        <div><b>Last reviewed:</b> ${s.nccd?.lastReviewed? new Date(s.nccd.lastReviewed).toLocaleDateString(): '—'}</div>
      </div>
    </div>
  </div>
  <div class="hr"></div>
  <label>Evidence & consultations</label>
  <div>${(s.nccd?.evidence||[]).length? '' : '<div class="small muted">No evidence yet.</div>'}</div>
  <div id="evListPrev"></div>
  <div class="hr"></div>
  <label>Recent teacher logs</label>
  <div id="logPrev"></div>
`;

    const evList = body.querySelector('#evListPrev');
    (ev||[]).slice(0,6).forEach(e=>{
      const row = document.createElement('div'); row.className='card';
      row.innerHTML = `<div class="small muted">${e.date||''} • ${e.type||''} • ${e.by||''}</div><div>${(e.notes||'').replace(/\n/g,'<br>')}</div>`;
      evList.appendChild(row);
    });
    const logPrev = body.querySelector('#logPrev');
    if(!logs.empty){
      logs.docs.forEach(d=>{
        const l = d.data();
        const row = document.createElement('div'); row.className='card';
        row.innerHTML = `<div class="small muted">${new Date(l.ts||0).toLocaleString()} • ${l.userEmail||''}</div>
          <div>${(l.barrier||'')}${l.adjustment? ' → '+l.adjustment: ''} ${l.mins? ' • '+l.mins+'m':''}</div>
          <div class="small">${(l.notes||'').replace(/\n/g,'<br>')}</div>`;
        logPrev.appendChild(row);
      });
    }else{
      logPrev.innerHTML = '<div class="small muted">No logs yet.</div>';
    }

    if(window.lucide?.createIcons) lucide.createIcons();

    dlg.querySelector('#sumExport').onclick = async ()=>{
      const doc = new jspdf.jsPDF({ unit:'pt', format:'a4' });
      const name = s.name||'';
      doc.text(`Student report — ${name}`, 40, 64);
      let y = 92;
      const lines = [
        `Year: ${s.year||''}`,
        `Class: ${s.className||''}`,
        `NCCD Level: ${s.nccd?.level||''}`,
        `NCCD Category: ${s.nccd?.category||''}`,
        `Last reviewed: ${s.nccd?.lastReviewed ? new Date(s.nccd.lastReviewed).toLocaleDateString() : ''}`
      ];
      lines.forEach(L=>{ doc.text(L, 40, y); y += 16; });
      y += 8;
      doc.text('Barriers:', 40, y); y += 14;
      (s.barriers||['—']).forEach(b=>{ doc.text(`• ${b}`, 56, y); y += 14; });
      y += 6;
      doc.text('Adjustments:', 40, y); y += 14;
      (s.adjustments||['—']).forEach(b=>{ doc.text(`• ${b}`, 56, y); y += 14; });
      const ev2 = (s.nccd?.evidence)||[];
      if(doc.autoTable && ev2.length){
        doc.autoTable({ startY: y+10, head:[['Date','Type','By','Notes']],
          body: ev2.map(e=>[e.date||'', e.type||'', e.by||'', (e.notes||'').replace(/\n/g,' ') ]), styles:{ fontSize:9 } });
      }
      try{
        if(!logs.empty && doc.autoTable){
          const body = logs.docs.map(d=>{ const l=d.data(); return [ new Date(l.ts||0).toLocaleString(), l.userEmail||'', `${l.barrier||''}${l.adjustment? ' → '+l.adjustment:''}`, (l.mins||0)+'m', (l.notes||'').replace(/\n/g,' ') ]; });
          doc.autoTable({ startY: (doc.lastAutoTable?.finalY||y)+16, head:[['When','User','Barrier→Adjustment','Minutes','Notes']], body, styles:{ fontSize:9 } });
        }
      }catch(_){}
      doc.save(`student-report-${name||'student'}.pdf`);
    };

    dlg.showModal();
  }

  // Initial render
  render();
})();
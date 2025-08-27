(async function(){
  await TIPApp.guard(); if(!TIPApp.meDoc) return;
  const meSnap = await db.collection('users').doc(TIPApp.me.uid).get();
  const sid = (meSnap.data()||{}).schoolId;
  if(!sid){ document.getElementById('list').innerHTML = '<div class="small muted">Set a School ID first (Principal → School tab).</div>'; return; }

  const qEl = document.getElementById('q');
  const yearEl = document.getElementById('year');
  const list = document.getElementById('list');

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


  function mkDialog(){
    let dlg = document.getElementById('studentDlg');
    if(!dlg){
      dlg = document.createElement('dialog'); dlg.id='studentDlg';
      dlg.innerHTML = `<div class="modal">
        <button class="modal-close" aria-label="Close" title="Close">✕</button>
        <h3 id=\"dlgTitle\" style=\"margin:.2rem 0 8px\"></h3>
        <div id="dlgBody"></div>
      </div>`;
      document.body.appendChild(dlg);
      dlg.querySelector('.modal-close').addEventListener('click', ()=> dlg.close());
      dlg.addEventListener('click', (e)=>{ const box = dlg.querySelector('.modal'); if(box && !box.contains(e.target)) dlg.close(); });
      document.addEventListener('keydown', (e)=>{ if(e.key==='Escape') dlg.close(); });
    }
    return dlg;
  }

  function tableRow(st, id){
    const row = document.createElement('div'); row.className='t-row';
    row.innerHTML = `
      <div>${st.name||''}</div>
      <div>${st.year||''}</div>
      <div>${st.className||''}</div>
      <div>
        <button class="btn" data-view="${id}"><i data-lucide="eye"></i> View</button>
        <button class="btn" data-edit="${id}"><i data-lucide="edit-3"></i> Edit</button>
        <button class="btn btn--danger" data-arch="${id}"><i data-lucide="archive"></i> Archive</button>
      </div>`;
    return row;
  }

  async function render(){
    const q = (qEl.value||'').toLowerCase().trim();
    const yr = (yearEl.value||'').trim();
    const snap = await db.collection('schools').doc(sid).collection('students').orderBy('name').get();
    list.innerHTML='';
    snap.forEach(doc=>{
      const st = doc.data();
      if(st.archived) return;
      if(q && !(st.name||'').toLowerCase().includes(q)) return;
      if(yr && String(st.year||'') !== yr) return;
      list.appendChild(tableRow(st, doc.id));
    });
    if(window.lucide?.createIcons) lucide.createIcons();

    // Hook up actions
    list.querySelectorAll('button[data-view]').forEach(b=> b.onclick = ()=> openView(b.dataset.view));
    list.querySelectorAll('button[data-edit]').forEach(b=> b.onclick = ()=> openEdit(b.dataset.edit));
    list.querySelectorAll('button[data-arch]').forEach(b=> b.onclick = async ()=>{
      await db.collection('schools').doc(sid).collection('students').doc(b.dataset.arch).set({ archived:true }, { merge:true });
      TIP.toast('Archived'); render();
    });
  }

  async function openView(id){
    const dlg = mkDialog();
    const sRef = db.collection('schools').doc(sid).collection('students').doc(id);
    const s = (await sRef.get()).data()||{};
    const logs = await db.collection('schools').doc(sid).collection('logs')
      .where('studentId','==', id).orderBy('ts','desc').limit(20).get();
    const ev = (s.nccd?.evidence)||[];

    document.getElementById('dlgTitle').innerHTML = `<i data-lucide=\"user\"></i> ${s.name||''} — holistic view`;
    // add export button
    let act = document.querySelector('#studentDlg .modal-actions');
    // use existing dlg from mkDialog()
    if(!act){ act = document.createElement('div'); act.className='modal-actions'; act.style='margin-top:10px;display:flex;justify-content:flex-end'; dlg.querySelector('.modal').appendChild(act); }
    let ex = dlg.querySelector('#dlgExport'); if(!ex){ ex = document.createElement('button'); ex.id='dlgExport'; ex.className='btn'; ex.innerHTML='<i data-lucide=\"file-down\"></i> Export PDF'; act.appendChild(ex); }

    document.getElementById('dlgBody').innerHTML = `
      <div class="grid2">
        <div>
          <label>Basics</label>
          <div class="card"><div><b>Year:</b> ${s.year||''}</div><div><b>Class:</b> ${s.className||''}</div></div>
          <div style="height:6px"></div>
          <label>Barriers</label>
          <div class="pillset">${(s.barriers||[]).map(x=>`<span class="pill">${x}</span>`).join('')||'<span class="small muted">None</span>'}</div>
          <div style="height:6px"></div>
          <label>Adjustments</label>
          <div class="pillset">${(s.adjustments||[]).map(x=>`<span class="pill">${x}</span>`).join('')||'<span class="small muted">None</span>'}</div>
        </div>
        <div>
          <label>NCCD</label>
          <div class="card">
            <div><b>Category:</b> ${s.nccd?.category||''}</div>
            <div><b>Level:</b> ${s.nccd?.level||''}</div>
            <div><b>Last reviewed:</b> ${s.nccd?.lastReviewed ? new Date(s.nccd.lastReviewed).toLocaleDateString() : ''}</div>
          </div>
          <div style="height:6px"></div>
          <label>Evidence & consultations</label>
          <div>${ev.length? '' : '<div class="small muted">No evidence recorded.</div>'}</div>
          ${ev.map(e=>`<div class="card"><div class="small muted">${e.date} • ${e.type} • ${e.by||''}</div><div>${(e.notes||'').replace(/\\n/g,'<br>')}</div></div>`).join('')}
        </div>
      </div>
      <div style="height:10px"></div>
      <label>Recent teacher logs</label>
      <div>${logs.empty? '<div class="small muted">No logs yet.</div>' : ''}</div>
      ${logs.docs.map(d=>{
        const l=d.data();
        return `<div class="card"><div class="small muted">${new Date(l.ts||0).toLocaleString()} • ${l.userEmail||''}</div>
          <div style="font-weight:700">${(l.barrier||'')}${l.adjustment? ' → '+l.adjustment: ''} <span class="badge">${(l.mins||0)}m</span></div>
          <div>${(l.notes||'').replace(/\\n/g,'<br>')}</div></div>`;
      }).join('')}
    `;
    if(window.lucide?.createIcons) lucide.createIcons();
    // export handler
    document.getElementById('dlgExport').onclick = ()=>{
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
      const ev = (s.nccd?.evidence)||[];
      if(doc.autoTable && ev.length){
        doc.autoTable({ startY: y+10, head:[['Date','Type','By','Notes']],
          body: ev.map(e=>[e.date||'', e.type||'', e.by||'', (e.notes||'').replace(/\n/g,' ') ]), styles:{ fontSize:9 } });
      }
      // teacher logs
      try{
        if(!logs.empty && doc.autoTable){
          const body = logs.docs.map(d=>{ const l=d.data(); return [ new Date(l.ts||0).toLocaleString(), l.userEmail||'', `${l.barrier||''}${l.adjustment? ' → '+l.adjustment:''}`, (l.mins||0)+'m', (l.notes||'').replace(/\n/g,' ') ]; });
          doc.autoTable({ startY: (doc.lastAutoTable?.finalY||y)+16, head:[['When','User','Barrier→Adjustment','Minutes','Notes']], body, styles:{ fontSize:9 } });
        }
      }catch(_){}      
      doc.save(`student-report-${name||'student'}.pdf`);
    };
    dlg.querySelector('#dlgExport').onclick = ()=>{
  const modal = dlg.querySelector('.modal');
  TIP_printSummary(modal.innerHTML, `Student report — ${s.name||''}`);
};
dlg.showModal();
}
async function openEdit(id){
  const dlg = mkDialog();
  const sRef = db.collection('schools').doc(sid).collection('students').doc(id);
  const sSnap = await sRef.get(); const s = sSnap.data()||{};

  let barriersArr = Array.isArray(s.barriers)? s.barriers.slice(): [];
  let adjustArr   = Array.isArray(s.adjustments)? s.adjustments.slice(): [];

  document.getElementById('dlgTitle').innerHTML = `<i data-lucide="edit-3"></i> Edit ${s.name||''}`;
  document.getElementById('dlgBody').innerHTML = `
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

  document.getElementById('e_export').onclick = ()=>{
    const modal = dlg.querySelector('.modal');
    TIP_printSummary(modal.innerHTML, `Student report — ${s.name||''}`);
  };

  dlg.querySelector('#dlgExport').onclick = ()=>{
  const modal = dlg.querySelector('.modal');
  TIP_printSummary(modal.innerHTML, `Student report — ${s.name||''}`);
};
dlg.showModal();
}
qEl.addEventListener('input', render);
  yearEl.addEventListener('input', render);
  render();
})();
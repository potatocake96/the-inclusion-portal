(async function(){
  await TIPApp.guard(); if(!TIPApp.meDoc) return;
  const url = new URL(location.href); const sid = (await db.collection('users').doc(TIPApp.me.uid).get()).data().schoolId;
  const id = url.searchParams.get('id'); if(!id){ document.getElementById('fileApp').textContent='Missing student id'; return; }
  const root = document.getElementById('fileApp');
  const sRef = db.collection('schools').doc(sid).collection('students').doc(id);
  const sDoc = (await sRef.get()).data();
  root.innerHTML = `
    <div class="card centered">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
        <div>
          <h2 style="margin:.2rem 0">${sDoc.name||''}</h2>
          <div class="small muted">Year ${sDoc.year||''} • ${sDoc.className||''}</div>
        </div>
        <div class="print-hide">
          <button id="exportPdf" class="btn"><i data-lucide="file-down"></i> Export PDF</button>
        </div>
      </div>
      <div class="hr"></div>
      <div class="grid2">
        <div>
          <h3 style="margin:.2rem 0 6px">Barriers</h3>
          <div class="pillset">${(sDoc.barriers||[]).map(x=>`<span class="pill">${x}</span>`).join('')||'<span class="small muted">None</span>'}</div>
          <h3 style="margin:10px 0 6px">Adjustments</h3>
          <div class="pillset">${(sDoc.adjustments||[]).map(x=>`<span class="pill">${x}</span>`).join('')||'<span class="small muted">None</span>'}</div>
          <div class="hr"></div>
          <h3 style="margin:.2rem 0 6px">Leader notes</h3>
          <div class="small">${(sDoc.leaderNotes||'').replace(/\n/g,'<br>')||'<span class="muted">—</span>'}</div>
        </div>
        <div>
          <h3 style="margin:.2rem 0 6px">NCCD</h3>
          <div class="small">Level: <b>${sDoc.nccd?.level||'—'}</b></div>
          <div class="small">Category: <b>${sDoc.nccd?.category||'—'}</b></div>
          <div class="small">Last reviewed: <b>${sDoc.nccd?.lastReviewed? new Date(sDoc.nccd.lastReviewed).toLocaleDateString() : '—'}</b></div>
          <h4 style="margin:10px 0 6px">Evidence</h4>
          <div class="small">${(sDoc.nccd?.evidence||[]).map(e=> `${e.date||''}: <b>${e.type||''}</b> — ${(e.notes||'')}`).join('<br>') || '<span class="muted">—</span>'}</div>
        </div>
      </div>
      <div class="hr"></div>
      <h3 style="margin:.2rem 0 6px">Activity log</h3>
      <div id="logs"></div>
    </div>
  `;
  lucide?.createIcons?.();

  async function renderLogs(){
    const wrap = document.getElementById('logs'); wrap.innerHTML='Loading…';
    const snap = await db.collection('schools').doc(sid).collection('logs')
        .where('studentId','==', id).orderBy('ts','desc').limit(400).get();
    wrap.innerHTML='';
    const rows = [];
    snap.forEach(doc=>{
      const l = doc.data(); rows.push([new Date(l.ts).toLocaleString(), l.type||'', l.mins||0, (l.notes||'')]);
      const card = document.createElement('div'); card.className='card'; card.style.marginBottom='10px';
      card.innerHTML = `<div class="small muted">${new Date(l.ts).toLocaleString()} • ${l.userEmail||''}</div>
                        <div style="font-weight:700">${l.type||''} <span class="badge">${(l.mins||0)}m</span></div>
                        <div>${(l.notes||'').replace(/\n/g,'<br>')}</div>`;
      wrap.appendChild(card);
    });

    // PDF export
    document.getElementById('exportPdf').onclick = async ()=>{
      if(!window.jspdf){ TIP.toast('PDF library not loaded.'); return; }
      const { jsPDF } = window.jspdf;
      const docpdf = new jsPDF({ unit:'pt', format:'a4' });
      docpdf.setFontSize(14); docpdf.text('Student Support Report', 40, 40);
      docpdf.setFontSize(10);
      docpdf.text(`${sDoc.name||''} — Year ${sDoc.year||''} • ${sDoc.className||''}`, 40, 58);
      docpdf.text(`Generated: ${new Date().toLocaleString()}`, 40, 74);
      // NCCD
      let y=96;
      docpdf.text(`NCCD: Level ${sDoc.nccd?.level||'—'}, Category ${sDoc.nccd?.category||'—'}, Last reviewed ${sDoc.nccd?.lastReviewed? new Date(sDoc.nccd.lastReviewed).toLocaleDateString() : '—'}`, 40, y);
      y+=16;
      // Barriers/Adjustments
      docpdf.text(`Barriers: ${(sDoc.barriers||[]).join('; ')||'—'}`, 40, y); y+=16;
      docpdf.text(`Adjustments: ${(sDoc.adjustments||[]).join('; ')||'—'}`, 40, y); y+=16;
      // Evidence
      const ev = (sDoc.nccd?.evidence||[]).map(e=> [e.date||'', e.type||'', e.notes||'']);
      if(docpdf.autoTable && ev.length){
        docpdf.autoTable({ startY: y+8, head: [['Date','Type','Notes']], body: ev, styles:{ fontSize:9 } });
        y = docpdf.lastAutoTable.finalY + 12;
      }
      // Logs
      if(docpdf.autoTable){
        docpdf.autoTable({ startY: y, head: [['When','Type','Minutes','Notes']], body: rows, styles:{ fontSize:9 } });
      }
      docpdf.save(`student-${(sDoc.name||'file').toLowerCase().replace(/\s+/g,'-')}.pdf`);
    };
  }
  renderLogs();
})();

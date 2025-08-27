
(function(){
  async function init(){
    await TIPApp.guard(); if(!TIPApp.meDoc) return;
    if(window.lucide?.createIcons) lucide.createIcons();

    // Tabs
    function setTab(which){
      const tabs = ['school','users','nccd'];
      for(const t of tabs){
        const panel = document.getElementById('panel-'+t);
        const tab   = document.getElementById('tab-'+t);
        const on = (t===which);
        if(panel) panel.hidden = !on;
        if(tab) tab.setAttribute('aria-selected', on?'true':'false');
      }
    }
    ['school','users','nccd'].forEach(id=>{
      const el = document.getElementById('tab-'+id);
      if(el) el.addEventListener('click', ()=> setTab(id));
    });
    setTab('school');

    // Me
    const meRef = db.collection('users').doc(TIPApp.me.uid);
    const me = (await meRef.get()).data()||{};

    // School tab
    const schoolIdEl = document.getElementById('schoolId');
    const defaultRoleEl = document.getElementById('defaultRole');
    if(schoolIdEl) schoolIdEl.value = me.schoolId||'';
    if(defaultRoleEl) defaultRoleEl.value = me.defaultRole||'teacher';
    const saveSchool = document.getElementById('saveSchool');
    if(saveSchool) saveSchool.onclick = async ()=>{
      const schoolId = (schoolIdEl?.value||'').trim();
      const defaultRole = (defaultRoleEl?.value||'teacher');
      await meRef.set({ schoolId, defaultRole }, { merge:true });
      TIP.toast('Saved school settings');
      renderUsers(); renderNCCD();
    };

    // Users tab
    const uEmail = document.getElementById('uEmail');
    const uRole  = document.getElementById('uRole');
    const inviteUser = document.getElementById('inviteUser');
    const sendReset  = document.getElementById('sendReset');
    const userList   = document.getElementById('userList');

    if(inviteUser) inviteUser.onclick = async ()=>{
      const email = (uEmail?.value||'').trim();
      const role  = (uRole?.value||'teacher');
      const sid   = (schoolIdEl?.value||'').trim();
      if(!email || !sid) return TIP.toast('Email and School ID required.');
      try{
        TIP.setBtnLoading(inviteUser, true);
        if(window.func){
          const res = await func.httpsCallable('createUserWithRole')({ email, role, schoolId: sid });
          if(res?.data?.uid) await db.collection('users').doc(res.data.uid).set({ email, role, schoolId: sid }, { merge:true });
          else await db.collection('users').doc(email).set({ email, role, schoolId: sid }, { merge:true });
        } else {
          await db.collection('users').doc(email).set({ email, role, schoolId: sid }, { merge:true });
        }
        TIP.toast('User created/updated');
        if(uEmail) uEmail.value='';
        if(uRole) uRole.value='teacher';
        renderUsers();
      }catch(e){ TIP.toast(e.message||String(e)); }
      finally{ TIP.setBtnLoading(inviteUser, false); }
    };

    if(sendReset) sendReset.onclick = async ()=>{
      const email = (uEmail?.value||'').trim();
      if(!email) return TIP.toast('Enter an email first.');
      try{ await auth.sendPasswordResetEmail(email); TIP.toast('Reset link sent'); }
      catch(e){ TIP.toast(e.message||String(e)); }
    };

    async function renderUsers(){
      if(!userList) return;
      const sid = (schoolIdEl?.value||'').trim();
      userList.innerHTML = '';
      if(!sid){ userList.innerHTML = '<div class="small muted">Set a School ID to view users.</div>'; return; }
      const qs = await db.collection('users').where('schoolId','==', sid).get();
      qs.forEach(doc=>{
        const u = doc.data();
        const roles = Array.isArray(u.role) ? u.role : [u.role||'teacher'];
        const row = document.createElement('div'); row.className='t-row';
        row.innerHTML = `
          <div>${u.email||doc.id}</div>
          <div class="roles-wrap">
            <button class="btn ${roles.includes('teacher')?'btn--primary':''}" data-tgl-role="teacher" data-id="${doc.id}">Teacher</button>
            <button class="btn ${roles.includes('leader')?'btn--primary':''}" data-tgl-role="leader" data-id="${doc.id}">Leader</button>
            <button class="btn ${roles.includes('principal')?'btn--primary':''}" data-tgl-role="principal" data-id="${doc.id}">Principal</button>
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end">
            <button class="btn btn--danger" data-remove="${doc.id}"><i data-lucide="trash-2"></i> Remove</button>
          </div>`;
        userList.appendChild(row);
      });
      if(window.lucide?.createIcons) lucide.createIcons();

      // Toggle roles
      userList.querySelectorAll('[data-tgl-role]').forEach(b=> b.onclick = async ()=>{
        const uid = b.dataset.id, role = b.dataset.tglRole;
        const ref = db.collection('users').doc(uid);
        const snap = await ref.get();
        const cur = snap.exists ? snap.data().role : 'teacher';
        let arr = Array.isArray(cur) ? cur.slice() : [cur];
        if(arr.includes(role)) arr = arr.filter(x=> x!==role);
        else arr.push(role);
        await ref.set({ role: arr }, { merge:true });
        TIP.toast('Updated roles');
        renderUsers();
      });

      // Remove record (does not delete Auth user)
      userList.querySelectorAll('[data-remove]').forEach(b=> b.onclick = async ()=>{
        await db.collection('users').doc(b.dataset.remove).delete();
        TIP.toast('Removed');
        renderUsers();
      });
    }
    renderUsers();

    // NCCD tab
    const nccdTable = document.getElementById('nccdTable');
    const nccdSummary = document.getElementById('nccdSummary');
    const exportCsv = document.getElementById('exportNccdCsv');
    const exportPdf = document.getElementById('exportNccdPdf');

    async function renderNCCD(){
      if(!nccdTable) return;
      const sid = (schoolIdEl?.value||'').trim();
      nccdTable.innerHTML = ''; if(nccdSummary) nccdSummary.innerHTML = '';
      if(!sid){ nccdTable.innerHTML = '<div class="small muted">Set a School ID first.</div>'; return; }
      const snap = await db.collection('schools').doc(sid).collection('students').orderBy('name').get();

      const rowsForPdf = [];
      const byLevel = { QDTP:0, Supplementary:0, Substantial:0, Extensive:0 };
      const byCat   = { Physical:0, Cognitive:0, Sensory:0, "Social/Emotional":0 };

      snap.forEach(doc=>{
        const s = doc.data();
        const level = s?.nccd?.level || '';
        const cat   = s?.nccd?.category || '';
        if(byLevel[level]!==undefined) byLevel[level]++;
        if(byCat[cat]!==undefined) byCat[cat]++;
        const last = s.nccd?.lastReviewed ? new Date(s.nccd.lastReviewed).toLocaleDateString() : '';
        // table row
        const row = document.createElement('div'); row.className='t-row';
        row.innerHTML = `<div><button class="btn" data-open="${doc.id}">${s.name||''}</button></div>
                         <div>${s.year||''}</div><div>${s.className||''}</div>
                         <div>${cat}</div><div>${level}</div><div>${last}</div>`;
        nccdTable.appendChild(row);
        rowsForPdf.push([s.name||'', s.year||'', s.className||'', cat, level, last]);
      });
      nccdTable.querySelectorAll('button[data-open]').forEach(b=> b.onclick = ()=> openStudent(b.dataset.open));

      if(nccdSummary){
        nccdSummary.innerHTML = `
          <div class="grid2">
            <div class="card">
              <div><b>Level counts</b></div>
              <div class="small muted">QDTP ${byLevel.QDTP} • Supplementary ${byLevel.Supplementary} • Substantial ${byLevel.Substantial} • Extensive ${byLevel.Extensive}</div>
            </div>
            <div class="card">
              <div><b>Category counts</b></div>
              <div class="small muted">Physical ${byCat.Physical} • Cognitive ${byCat.Cognitive} • Sensory ${byCat.Sensory} • Social/Emotional ${byCat["Social/Emotional"]}</div>
            </div>
          </div>`;
      }

      // Exports
      if(exportCsv) exportCsv.onclick = ()=>{
        const header = ['Name','Year','Class','Category','Level','Last reviewed'];
        const lines = [header.join(',')].concat(rowsForPdf.map(r=> r.map(x=> `"${String(x).replace(/"/g,'""')}"`).join(',')));
        TIP.download('nccd-school-summary.csv', lines.join('\n'), 'text/csv');
      };
      if(exportPdf) exportPdf.onclick = ()=>{
        const docpdf = new jspdf.jsPDF({ unit:'pt', format:'a4' });
        docpdf.text('NCCD — whole-school summary', 40, 64);
        docpdf.text(`Levels — QDTP ${byLevel.QDTP}, Supplementary ${byLevel.Supplementary}, Substantial ${byLevel.Substantial}, Extensive ${byLevel.Extensive}`, 40, 96);
        docpdf.text(`Categories — Physical ${byCat.Physical}, Cognitive ${byCat.Cognitive}, Sensory ${byCat.Sensory}, Social/Emotional ${byCat["Social/Emotional"]}`, 40, 112);
        if(docpdf.autoTable){
          docpdf.autoTable({ startY: 140, head: [['Name','Year','Class','Category','Level','Last reviewed']], body: rowsForPdf, styles:{ fontSize:9 } });
        }
        docpdf.save('nccd-school-summary.pdf');
      };
    }
    renderNCCD();

    // Student popout
    function ensureDlg(){
      let dlg = document.getElementById('principalStudentDlg');
      if(!dlg){
        dlg = document.createElement('dialog'); dlg.id='principalStudentDlg';
        dlg.innerHTML = `<div class="modal">
          <button class="modal-close" aria-label="Close" title="Close">✕</button>
          <h3 id="pDlgTitle" style="margin:.2rem 0 8px"></h3>
          <div id="pDlgBody"></div>
        </div>`;
        document.body.appendChild(dlg);
        dlg.querySelector('.modal-close').addEventListener('click', ()=> dlg.close());
        dlg.addEventListener('click', (e)=>{
          const box = dlg.querySelector('.modal');
          if(box && !box.contains(e.target)) dlg.close();
        });
      }
      return dlg;
    }
    async function openStudent(stId){
      const dlg = ensureDlg();
      const titleEl = dlg.querySelector('#pDlgTitle');
      const bodyEl  = dlg.querySelector('#pDlgBody');
      const sid = (schoolIdEl?.value||'').trim();

      const sRef = db.collection('schools').doc(sid).collection('students').doc(stId);
      const s = (await sRef.get()).data()||{};
      const logs = await db.collection('schools').doc(sid).collection('logs')
        .where('studentId','==', stId).orderBy('ts','desc').limit(30).get();
      const ev = (s.nccd?.evidence)||[];

      if(titleEl) titleEl.innerHTML = `<i data-lucide="user"></i> ${s.name||''} — comprehensive report`;
      if(bodyEl){
        bodyEl.innerHTML = `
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
        // export
        let actions = dlg.querySelector('.modal-actions');
        if(!actions){ actions = document.createElement('div'); actions.className='modal-actions'; actions.style="margin-top:10px;display:flex;justify-content:flex-end"; dlg.querySelector('.modal').appendChild(actions); }
        let ex = dlg.querySelector('#pDlgExport');
        if(!ex){ ex = document.createElement('button'); ex.id='pDlgExport'; ex.className='btn btn--primary'; ex.innerHTML = '<i data-lucide="file-down"></i> Export PDF'; actions.appendChild(ex); }
        ex.onclick = ()=>{
          const doc = new jspdf.jsPDF({ unit:'pt', format:'a4' });
          const name = `${s.name||''}`;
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
              body: ev.map(e=>[e.date||'', e.type||'', e.by||'', (e.notes||'').replace(/\\n/g,' ') ]), styles:{ fontSize:9 } });
          }
          doc.save(`student-report-${name||'student'}.pdf`);
        };
      }
      if(window.lucide?.createIcons) lucide.createIcons();
      dlg.showModal();
    }
    window.openStudent = openStudent;
  }
  init();
})();

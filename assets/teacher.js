
(function(){
  function setTab(which){
    const tabs = ['log','mine'];
    for(const t of tabs){
      const panel = document.getElementById('panel-'+t);
      const tab   = document.getElementById('tab-'+t);
      const on = (t===which);
      panel.hidden = !on;
      tab.setAttribute('aria-selected', on?'true':'false');
    }
  }
  window.addEventListener('DOMContentLoaded', ()=>{
    document.getElementById('tab-log').addEventListener('click', ()=> setTab('log'));
    document.getElementById('tab-mine').addEventListener('click', ()=> setTab('mine'));
    setTab('log');
  });
})();

(async function(){
  await TIPApp.guard(); if(!TIPApp.meDoc) return;
  const meUid = TIPApp.me.uid;
  const meRef = db.collection('users').doc(meUid);
  const meSnap = await meRef.get();
  const sid = meSnap.data().schoolId;
  lucide?.createIcons?.();

  // ---------- LOG TAB ----------
  const root = document.getElementById('teacherApp');
  root.innerHTML = `
    <div class="card">
      <h3 style="margin:.2rem 0"><i data-lucide="pencil"></i> Log support</h3>
      <div class="grid3" style="grid-template-columns:1fr 1fr 1fr">
        <div class="full"><label>Student</label><select id="student"></select>
          <div class="small muted" id="studentHint" style="margin-top:4px"></div>
        </div>
        <div><label>Barrier</label><select id="barrier"><option value="">— choose —</option></select></div>
        <div><label>Adjustment</label><select id="adjust"><option value="">— choose —</option></select></div>
        <div><label>Minutes</label><input id="mins" type="number" min="0"/></div>
        <div class="full"><label>Notes</label><textarea id="notes" placeholder="What did you do? What changed?"></textarea></div>
        <div class="full"><button id="log" class="btn btn--primary"><i data-lucide="save"></i> Log</button>
        <button id="refresh" class="btn">Refresh</button></div>
      </div>
    </div>
    <div class="card" style="margin-top:12px">
      <h3 style="margin:.2rem 0"><i data-lucide="clock"></i> Recent logs</h3>
      <div id="logs"></div>
    </div>
  `;
  lucide?.createIcons?.();

  // Load "my students" list from users/{uid}.myStudents (array of studentIds)
  async function loadMyStudents(){
    const doc = (await meRef.get()).data()||{};
    return Array.isArray(doc.myStudents) ? doc.myStudents : [];
  }

  async function populateStudents(){
    const sel = document.getElementById('student');
    sel.innerHTML = '';
    const my = await loadMyStudents();
    if(my.length===0){
      document.getElementById('studentHint').innerHTML = `No students yet. Add some in <button class="btn" id="goMine">My students</button>.`;
      document.getElementById('goMine')?.addEventListener('click', ()=>{
        document.getElementById('tab-mine').click();
      });
      return;
    }
    const snaps = await Promise.all(my.map(id=> db.collection('schools').doc(sid).collection('students').doc(id).get()));
    snaps.filter(s=>s.exists && !s.data().archived).forEach(s=>{
      const o=document.createElement('option'); o.value=s.id; o.textContent=s.data().name; document.getElementById('student').appendChild(o);
    });
    document.getElementById('studentHint').textContent = 'List curated in My students tab.';
    if(sel.value) await loadBAForStudent(sel.value);
  }

  async function loadBAForStudent(stId){
    const snap = await db.collection('schools').doc(sid).collection('students').doc(stId).get();
    const s = snap.data()||{};
    const bSel = document.getElementById('barrier'), aSel = document.getElementById('adjust');
    bSel.innerHTML = '<option value="">— choose —</option>';
    aSel.innerHTML = '<option value="">— choose —</option>';
    (s.barriers||[]).forEach(x=>{ const o=document.createElement('option'); o.value=x; o.textContent=x; bSel.appendChild(o); });
    (s.adjustments||[]).forEach(x=>{ const o=document.createElement('option'); o.value=x; o.textContent=x; aSel.appendChild(o); });
  }

  document.getElementById('student').addEventListener('change', (e)=> loadBAForStudent(e.target.value));

  async function renderLogs(){
    const wrap = document.getElementById('logs'); wrap.innerHTML='Loading…';
    const snap = await db.collection('schools').doc(sid).collection('logs').orderBy('ts','desc').limit(50).get();
    wrap.innerHTML='';
    snap.forEach(doc=>{
      const l = doc.data();
      const card = document.createElement('div'); card.className='card'; card.style.marginBottom='10px';
      card.innerHTML = `<div class="small muted">${new Date(l.ts).toLocaleString()} • ${l.studentName||l.studentId} • ${l.userEmail||''}</div>
                        <div style="font-weight:700">${(l.barrier||'')}${(l.barrier&&l.adjustment)?' • ':''}${(l.adjustment||'')} <span class="badge">${(l.mins||0)}m</span></div>
                        <div>${(l.notes||'').replace(/\\n/g,'<br>')}</div>`;
      wrap.appendChild(card);
    });
  }

  document.getElementById('log').onclick = async ()=>{
    const stId = document.getElementById('student').value;
    if(!stId) return TIP.toast('Choose a student');
    const stSnap = await db.collection('schools').doc(sid).collection('students').doc(stId).get();
    const st = stSnap.data();
    const barrier = document.getElementById('barrier').value;
    const adjustment = document.getElementById('adjust').value;
    const mins = parseInt(document.getElementById('mins').value||'0',10);
    const notes= document.getElementById('notes').value.trim();
    await db.collection('schools').doc(sid).collection('logs').add({
      schoolId:sid, studentId:stId, studentName:st?.name||'', userId:TIPApp.me.uid, userEmail: TIPApp.me.email||TIPApp.meDoc?.email||'',
      barrier, adjustment, mins, notes, ts: Date.now()
    });
    TIP.toast('Logged.');
    document.getElementById('notes').value=''; document.getElementById('mins').value=''; document.getElementById('barrier').value=''; document.getElementById('adjust').value='';
    renderLogs();
  };
  document.getElementById('refresh').onclick = ()=>{ populateStudents(); renderLogs(); };

  await populateStudents();
  renderLogs();

  // ---------- MY STUDENTS TAB ----------
  const mineRoot = document.getElementById('myStudentsApp');
  mineRoot.innerHTML = `
    <div class="card">
      <h3 style="margin:.2rem 0">Manage my students</h3>
      <div class="grid2">
        <div><label>Search school students</label><input id="sQuery" placeholder="Type a name…"></div>
        <div style="align-self:end"><button id="addAll" class="btn"><i data-lucide='user-plus'></i> Add selected</button></div>
      </div>
      <div class="table-wrap" style="margin-top:10px">
        <div class="table" style="--cols: 1.6fr .6fr .6fr .6fr">
          <div class="t-head"><div>Name</div><div>Year</div><div>Class</div><div>Action</div></div>
          <div id="schoolList"></div>
        </div>
      </div>
    </div>

    <div class="card" style="margin-top:12px">
      <h3 style="margin:.2rem 0">My list</h3>
      <div class="table-wrap">
        <div class="table" style="--cols: 1.6fr .6fr .6fr .6fr">
          <div class="t-head"><div>Name</div><div>Year</div><div>Class</div><div>Action</div></div>
          <div id="myList"></div>
        </div>
      </div>
    </div>
  `;
  lucide?.createIcons?.();

  let schoolCache = [];

  async function renderSchoolList(){
    const q = (document.getElementById('sQuery').value||'').toLowerCase().trim();
    const list = document.getElementById('schoolList'); list.innerHTML='Loading…';
    if(schoolCache.length===0){
      const snap = await db.collection('schools').doc(sid).collection('students').orderBy('name').limit(300).get();
      schoolCache = snap.docs.filter(d=>!d.data().archived).map(d=> ({ id:d.id, ...d.data() }));
    }
    const mine = new Set(await loadMyStudents());
    list.innerHTML='';
    schoolCache.filter(s=> !q || s.name.toLowerCase().includes(q)).forEach(s=>{
      const row = document.createElement('div'); row.className='t-row';
      const added = mine.has(s.id);
      row.innerHTML = `<div>${s.name}</div><div>${s.year||''}</div><div>${s.className||''}</div>
                       <div>${added?'<span class="badge">Added</span>':`<button class="btn" data-add="${s.id}">Add</button>`}</div>`;
      list.appendChild(row);
    });
    list.querySelectorAll('button[data-add]').forEach(b=> b.onclick = async ()=>{
      const cur = await loadMyStudents();
      if(!cur.includes(b.dataset.add)){
        await meRef.set({ myStudents: cur.concat(b.dataset.add) }, { merge:true });
        TIP.toast('Added to your list');
        renderSchoolList(); renderMyList(); populateStudents();
      }
    });
  }

  async function renderMyList(){
    const list = document.getElementById('myList'); list.innerHTML='Loading…';
    const my = await loadMyStudents();
    if(my.length===0){ list.innerHTML='<div class="t-row"><div class="small muted">No students in your list yet.</div><div></div><div></div><div></div></div>'; return; }
    const snaps = await Promise.all(my.map(id=> db.collection('schools').doc(sid).collection('students').doc(id).get()));
    list.innerHTML='';
    snaps.filter(s=>s.exists && !s.data().archived).forEach(s=>{
      const st = s.data();
      const row = document.createElement('div'); row.className='t-row';
      row.innerHTML = `<div>${st.name}</div><div>${st.year||''}</div><div>${st.className||''}</div>
                       <div><button class="btn btn--danger" data-rem="${s.id}">Remove</button></div>`;
      list.appendChild(row);
    });
    list.querySelectorAll('button[data-rem]').forEach(b=> b.onclick = async ()=>{
      const cur = await loadMyStudents();
      await meRef.set({ myStudents: cur.filter(x=> x!==b.dataset.rem) }, { merge:true });
      TIP.toast('Removed from your list');
      renderMyList(); populateStudents();
    });
  }

  document.getElementById('sQuery').addEventListener('input', renderSchoolList);
  document.getElementById('addAll').addEventListener('click', ()=>{}); // reserved for future bulk add
  renderSchoolList(); renderMyList();
})();

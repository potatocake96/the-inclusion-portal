
// Global app helpers (login-time role selection; no header switcher)
const TIPApp = {
  me: null,
  meDoc: null,
  roles: [],
  activeRole: null,

  guard: async ()=> new Promise((resolve)=>{
    auth.onAuthStateChanged(async (u)=>{
      if(!u){
        if(location.pathname.endsWith('login.html')) return resolve(null);
        location.href='login.html';
        return;
      }
      const meDoc = await TIPApp._fetchUserDoc(u);
      TIPApp.me = u;
      TIPApp.meDoc = meDoc;
      const r = meDoc?.role ?? 'teacher';
      TIPApp.roles = Array.isArray(r) ? r.filter(Boolean) : [r].filter(Boolean);

      // whoami text if present
      const who = document.getElementById('whoami');
      if(who){
        const txt = Array.isArray(meDoc?.role) ? meDoc.role.join('/') : (meDoc?.role || 'teacher');
        who.textContent = txt;
      }

      // ensure role chosen now
      TIPApp.ensureRoleChoice();
      resolve(TIPApp.meDoc);
    });
  }),

  async _fetchUserDoc(u){
    // Try by uid
    try{
      let snap = await db.collection('users').doc(u.uid).get();
      if(snap.exists) return { uid: u.uid, email: u.email || '', ...snap.data() };
      // Try by email as doc id (older datasets)
      if(u.email){
        snap = await db.collection('users').doc(u.email).get();
        if(snap.exists) return { uid: u.uid, email: u.email || '', ...snap.data() };
        // Query by email field
        const q = await db.collection('users').where('email','==', u.email).limit(1).get();
        if(!q.empty){ return { uid: u.uid, email: u.email || '', ...q.docs[0].data() }; }
      }
    }catch(e){ console.warn('User doc fetch failed', e); }
    // Fallback
    return { uid: u.uid, email: u.email || '', role: 'teacher' };
  },

  ensureRoleChoice(){
    const roles = TIPApp.roles.length ? TIPApp.roles : ['teacher'];
    let chosen = sessionStorage.getItem('TIP.role');
    // If chosen role invalid or not set, choose now
    if(!chosen || !roles.includes(chosen)){
      if(roles.length === 1){
        TIPApp.activeRole = roles[0];
        sessionStorage.setItem('TIP.role', roles[0]);
        TIPApp.go(roles[0]);
      }else{
        TIPApp.activeRole = null;
        TIPApp.showRoleChooser();
      }
      return;
    }
    // Already chosen this session
    TIPApp.activeRole = chosen;
    // If we’re sitting on login.html, route to the chosen view
    if(location.pathname.endsWith('login.html')) TIPApp.go(chosen);
  },

  // Legacy shim used by older login.js
  routeByRole(){ this.ensureRoleChoice(); },

  go(role){
    TIPApp.activeRole = role;
    sessionStorage.setItem('TIP.role', role);
    if(role==='principal') location.href='principal.html';
    else if(role==='leader') location.href='leader.html';
    else location.href='teacher.html';
  },

  showRoleChooser(){
    // Use existing dialog if present, else create a minimal one
    let dlg = document.getElementById('roleChooser');
    if(!dlg){
      dlg = document.createElement('dialog'); dlg.id = 'roleChooser';
      dlg.innerHTML = `<div class="modal">
        <h3 style="margin:.2rem 0 6px"><i data-lucide="sliders-horizontal"></i> Choose your view</h3>
        <div id="roleChoices" style="display:flex;gap:8px;flex-wrap:wrap"></div>
      </div>`;
      document.body.appendChild(dlg);
      dlg.addEventListener('click', (e)=>{
        const box = dlg.querySelector('.modal');
        if(box && !box.contains(e.target)) dlg.close();
      });
    }
    const box = dlg.querySelector('#roleChoices');
    if(box){
      box.innerHTML = '';
      (TIPApp.roles.length ? TIPApp.roles : ['teacher']).forEach(r=>{
        const b = document.createElement('button');
        b.className = 'btn'; b.setAttribute('data-role', r);
        b.textContent = r[0].toUpperCase()+r.slice(1);
        b.addEventListener('click', ()=> TIPApp.go(r));
        box.appendChild(b);
      });
    }
    if(window.lucide?.createIcons) lucide.createIcons();
    if(typeof dlg.showModal === 'function') dlg.showModal();
  },

  signOut: async ()=>{
    try{ await auth.signOut(); } finally {
      sessionStorage.removeItem('TIP.role');
      location.href='login.html';
    }
  },

  // No-op (we don’t inject any header button)
  injectRoleSwitcher(){ /* intentionally empty */ }
};

// Basic boot hooks
window.addEventListener('DOMContentLoaded', ()=>{
  document.getElementById('signOutBtn')?.addEventListener('click', TIPApp.signOut);
  if(window.lucide?.createIcons) lucide.createIcons();
});

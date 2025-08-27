
// assets/login.js
window.addEventListener('DOMContentLoaded', ()=>{
  // Wait for Firebase SDKs to be ready
  const waitForAuth = ()=> new Promise((resolve, reject)=>{
    let tries = 0;
    const t = setInterval(()=>{
      tries++;
      if(window.auth && window.db){ clearInterval(t); resolve(); }
      if(tries>200){ clearInterval(t); reject(new Error("Firebase not initialized")); }
    }, 20);
  });

  waitForAuth().then(()=>{
    // Route if already signed in
    auth.onAuthStateChanged(async (u)=>{
      if(!u) return;
      // Let TIPApp decide based on user doc (supports uid/email doc ids)
      await TIPApp.guard(); // ensures roles are loaded
      TIPApp.routeByRole();
    });

    // Handle login form
    const form = document.getElementById('loginForm');
    const btn  = document.getElementById('loginBtn');
    form?.addEventListener('submit', async (e)=>{
      e.preventDefault();
      const email = document.getElementById('email')?.value.trim();
      const pass  = document.getElementById('password')?.value;
      if(!email || !pass) return TIP.toast('Enter email and password');
      try{
        btn?.setAttribute('disabled','disabled');
        await auth.signInWithEmailAndPassword(email, pass);
        // TIPApp.guard() will run via onAuthStateChanged and present role picker or route
      }catch(err){
        TIP.toast(err.message||String(err));
      }finally{
        btn?.removeAttribute('disabled');
      }
    });

    // Forgot password
    document.getElementById('forgotBtn')?.addEventListener('click', async ()=>{
      const email = document.getElementById('email')?.value.trim();
      if(!email) return TIP.toast('Enter your email first.');
      try{ await auth.sendPasswordResetEmail(email); TIP.toast('Password reset sent.'); }
      catch(err){ TIP.toast(err.message||String(err)); }
    });

    // Role chooser buttons (if the dialog exists in the HTML)
    document.getElementById('roleChooser')?.addEventListener('click', (e)=>{
      const btn = e.target.closest('button[data-role]'); if(!btn) return;
      TIPApp.go(btn.dataset.role);
    });
  }).catch(err=>{
    console.error(err);
    TIP.toast("Firebase not initialised — check assets/firebase-init.js & script order.");
  });
});

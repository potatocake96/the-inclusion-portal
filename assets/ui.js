const TIP = {};
TIP.toast = (msg, ms=3200)=>{
  let wrap = document.querySelector('.toasts');
  if(!wrap){ wrap = document.createElement('div'); wrap.className='toasts'; document.body.appendChild(wrap); }
  const el = document.createElement('div'); el.className='toast'; el.textContent = msg;
  wrap.appendChild(el); setTimeout(()=> el.remove(), ms);
};
TIP.setBtnLoading = (btn, on=true)=>{
  if(!btn) return; btn.disabled = on;
  if(on){ btn.dataset._txt = btn.textContent; btn.textContent = "Working…"; }
  else if(btn.dataset._txt){ btn.textContent = btn.dataset._txt; delete btn.dataset._txt; }
};
TIP.download = (filename, text, mime='text/csv')=>{
  const blob = new Blob([text], {type: mime});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(()=> URL.revokeObjectURL(a.href), 1000);
};

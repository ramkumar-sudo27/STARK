/* stay signed in: after reopening, show the lock screen until Sign out is used */
try {
  // one time after this update: forget the old remembered session, so STARK opens on Sign in (accounts and data are kept)
  if (!localStorage.getItem('starkSignInReset')) {
    ['starkKeep', 'starkKeepUser', 'starkLastUser'].forEach(x => localStorage.removeItem(x));
    ['starkSessionUser', 'starkLocked', 'starkSessionAt'].forEach(x => sessionStorage.removeItem(x));
    localStorage.setItem('starkSignInReset', '1');
  }
  const k = JSON.parse(localStorage.getItem('starkKeep') || 'null');
  if (k && !sessionStorage.getItem('starkSessionUser')) { sessionStorage.setItem('starkSessionUser', k.u); sessionStorage.setItem('starkSessionAt', k.at); sessionStorage.setItem('starkLocked', '1'); }
  const save = () => { const u = sessionStorage.getItem('starkSessionUser'); if (u) localStorage.setItem('starkKeep', JSON.stringify({ u, at: sessionStorage.getItem('starkSessionAt') || String(Date.now()) })); else localStorage.removeItem('starkKeep'); };
  setInterval(save, 1000); addEventListener('pagehide', save);
} catch (_) {}

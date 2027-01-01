/* stay signed in across restarts: reopen on the lock screen until Sign out */
(function () {
  try {
    const s = sessionStorage, l = localStorage, U = 'starkSessionUser', K = 'starkKeepUser';
    if (!s.getItem(U) && l.getItem(K)) { s.setItem(U, l.getItem(K)); s.setItem('starkLocked', '1'); }
    const save = () => { const u = s.getItem(U); if (u) l.setItem(K, u); };
    setInterval(save, 1000); addEventListener('pagehide', save);
  } catch (_) {}
})();

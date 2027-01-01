// Keys stay in this browser only. Save once by opening: https://YOUR-SITE/#groqKey=...&tavilyKey=...&geminiKey=...
(function () {
  let c = {};
  try { c = JSON.parse(localStorage.getItem('starkKeys') || '{}'); } catch (_) {}
  const h = new URLSearchParams(location.hash.slice(1)); let found = false;
  ['groqKey', 'tavilyKey', 'geminiKey'].forEach(k => { if (h.get(k)) { c[k] = h.get(k); found = true; } });
  if (found) { try { localStorage.setItem('starkKeys', JSON.stringify(c)); } catch (_) {} history.replaceState(null, '', location.pathname); }
  window.STARK_CONFIG = Object.assign({}, window.STARK_CONFIG, c);
})();

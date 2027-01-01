/* memory, system status, clap to wake, talk shortcut (original code) */
(function () {
  const get = k => { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  const memKey = () => 'starkFacts:' + (get('starkKeepUser') || 'guest');   // one memory per account on this device
  const facts = () => { try { return JSON.parse(get(memKey()) || '[]'); } catch (_) { return []; } };
  const input = () => document.getElementById('input');
  const talk = () => { window.focus(); input().focus(); const m = document.getElementById('micBtn'); if (m && m.getAttribute('aria-pressed') !== 'true') m.click(); };
  async function status() {
    const out = [navigator.onLine ? 'Online' : 'Offline', 'CPU threads: ' + navigator.hardwareConcurrency];
    if (navigator.deviceMemory) out.push('Memory: about ' + navigator.deviceMemory + ' GB or more');
    try { const b = await navigator.getBattery(); out.push('Battery: ' + Math.round(b.level * 100) + '%' + (b.charging ? ', charging' : '')); } catch (_) {}
    return out.join(' · ');
  }
  const send = window.sendMessage;
  window.sendMessage = function () {
    const t = input().value.trim(); let m, reply;
    if ((m = t.match(/^remember (?:that )?(.+)/i))) reply = () => { set(memKey(), JSON.stringify(facts().concat(m[1]).slice(-50))); return 'I will remember that.'; };
    else if (/^what do you remember\??$/i.test(t)) reply = () => facts().join('\n') || 'Nothing saved yet.';
    else if (/^forget (everything|all)$/i.test(t)) reply = () => { set(memKey(), '[]'); return 'Saved facts cleared.'; };
    else if (/^system status$/i.test(t)) reply = status;
    if (!reply) return send.apply(this, arguments);
    input().value = ''; window.addMsg(t, 'user'); Promise.resolve(reply()).then(r => window.addMsg(r));
  };
  // share saved facts with the online AI
  const real = window.fetch;
  window.fetch = function (url, opt) {
    const f = facts(), u = String((url && url.url) || url);
    if (f.length && opt && typeof opt.body === 'string' && /api\.groq\.com.*chat/i.test(u)) {
      try { const b = JSON.parse(opt.body); if (b.messages) { b.messages.unshift({ role: 'system', content: 'Facts the user asked you to remember: ' + f.join('; ') }); opt = Object.assign({}, opt, { body: JSON.stringify(b) }); } } catch (_) {}
    }
    return real.call(this, url, opt);
  };
  addEventListener('keydown', e => { if (e.ctrlKey && e.code === 'Space') { e.preventDefault(); talk(); } });
  // double clap turns voice mode on or off: two sharp peaks 0.15 to 0.7 s apart, then a 1.5 s pause
  let stream, ctx, timer;
  async function clap(on) {
    clearInterval(timer); if (stream) stream.getTracks().forEach(t => t.stop()); if (ctx) ctx.close(); stream = ctx = null;
    if (!on) return true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: false, autoGainControl: false } });
      ctx = new AudioContext(); const a = ctx.createAnalyser(); ctx.createMediaStreamSource(stream).connect(a);
      const d = new Float32Array(a.fftSize = 2048); let last = 0, loud = false, ready = 0;
      timer = setInterval(() => {
        a.getFloatTimeDomainData(d); const hit = d.some(v => Math.abs(v) > 0.6), now = Date.now();
        if (hit && !loud) { const gap = now - last; if (gap > 150 && gap < 700) { last = 0; if (now > ready) { ready = now + 1500; window.toggleVoice(); } } else last = now; }
        loud = hit;
      }, 40);
      return true;
    } catch (_) { return false; }
  }
  const box = document.getElementById('settingsBox');
  if (box) {
    const l = box.appendChild(Object.assign(document.createElement('label'), { textContent: 'Double clap to turn voice mode on/off ', style: 'display:block;margin:12px 0' }));
    const cb = l.appendChild(Object.assign(document.createElement('input'), { type: 'checkbox', checked: get('clapOn') === '1' }));
    cb.onchange = async () => { cb.checked = await clap(cb.checked) && cb.checked; set('clapOn', cb.checked ? '1' : ''); };
    if (cb.checked) clap(true);
  }
})();

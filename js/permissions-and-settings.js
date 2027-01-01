/* permissions tab, AI language, notifications, device count */
(function () {
  const get = k => { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  const mk = (t, p, o) => p.appendChild(Object.assign(document.createElement(t), o || {}));
  const media = c => navigator.mediaDevices.getUserMedia(c).then(s => s.getTracks().forEach(t => t.stop()));
  const PERMS = {
    microphone: ['Microphone', () => media({ audio: true })], camera: ['Camera', () => media({ video: true })],
    geolocation: ['Location', () => new Promise((a, b) => navigator.geolocation.getCurrentPosition(a, b))],
    notifications: ['Notifications', async () => { if (await Notification.requestPermission() !== 'granted') throw 0; }]
  };
  const box = 'background:#07111c;color:#cfefff;border:1px solid #28d;border-radius:10px;padding:10px;';
  const nav = [...document.querySelectorAll('.nav')].find(x => /^settings$/i.test(x.dataset.nav || '') || /settings/i.test(x.textContent));
  const tab = document.createElement('div'); tab.className = 'nav'; tab.dataset.nav = 'Permissions'; tab.tabIndex = 0;
  mk('i', tab, { textContent: '◈' }); mk('span', tab, { textContent: 'Permissions' });
  if (nav) nav.before(tab); else document.body.appendChild(tab);
  const panel = mk('div', document.body, { hidden: true, style: 'position:fixed;left:16px;bottom:16px;z-index:9000;min-width:220px;' + box });
  mk('b', panel, { textContent: 'Permissions' });
  const PAGE = { microphone: 'privacy-microphone', camera: 'privacy-webcam', geolocation: 'privacy-location', notifications: 'notifications' };
  const desktop = /Electron/.test(navigator.userAgent);
  let help;
  const blocked = name => {
    help.textContent = PERMS[name][0] + ' is blocked or unavailable. ' + (desktop ? 'Allow it in Windows settings, then switch it on again. ' : 'Click the icon beside the web address, set ' + PERMS[name][0] + ' to Allow (also check your device settings), reload, then switch it on again.');
    if (desktop) mk('button', help, { type: 'button', textContent: 'Open Windows settings', onclick: e => { e.stopPropagation(); window.open('ms-settings:' + PAGE[name]); } });
  };
  Object.keys(PERMS).forEach(name => {
    const row = mk('label', panel, { textContent: PERMS[name][0], style: 'display:flex;justify-content:space-between;gap:16px;margin-top:8px' });
    const sw = mk('input', row, { type: 'checkbox', role: 'switch' });
    const show = async () => { let ok = get('perm.' + name) === '1'; try { const s = (await navigator.permissions.query({ name })).state; if (s === 'denied') ok = false; } catch (_) {} sw.checked = ok; };
    sw.onchange = async () => { if (sw.checked) { try { await PERMS[name][1](); set('perm.' + name, '1'); if (name === 'notifications') { set('notifyOn', '1'); notify('Notifications are on.'); } } catch (_) { set('perm.' + name, ''); blocked(name); } } else set('perm.' + name, ''); if (name === 'notifications' && !sw.checked) set('notifyOn', ''); show(); };
    show(); addEventListener('focus', show);
  });
  help = mk('small', panel, { style: 'display:block;max-width:220px;margin-top:8px' });
  mk('small', panel, { textContent: 'Off stops STARK extras; revoke fully in system settings.', style: 'display:block;max-width:220px;margin-top:8px' });
  tab.onclick = () => panel.hidden = !panel.hidden;
  tab.onkeydown = e => { if (e.key === 'Enter') tab.click(); };
  addEventListener('click', e => { if (!panel.contains(e.target) && !tab.contains(e.target)) panel.hidden = true; });

  function notify(body) {
    if (get('notifyOn') !== '1' || !window.Notification || Notification.permission !== 'granted') return;
    const plain = () => { try { new Notification('STARK AI', { body }); } catch (_) {} };
    if (navigator.serviceWorker) navigator.serviceWorker.getRegistration().then(r => r ? r.showNotification('STARK AI', { body }) : plain(), plain); else plain();
  }
  const dev = document.getElementById('devList');
  if (dev) { const count = document.createElement('b'); dev.before(count); const upd = () => count.textContent = 'Devices listed: ' + dev.children.length; new MutationObserver(upd).observe(dev, { childList: true }); upd(); }

  // language: add an instruction to AI requests
  const real = window.fetch;
  window.fetch = function (url, opt) {
    const lang = starkReplyInfo().name, u = String((url && url.url) || url);
    if (lang && opt && typeof opt.body === 'string' && /api\.groq\.com.*chat|generativelanguage.*generateContent/i.test(u)) {
      try {
        const b = JSON.parse(opt.body), say = 'Always reply in ' + lang + '.';
        if (b.messages) b.messages.push({ role: 'system', content: say });
        else if (b.contents) { const k = b.system_instruction ? 'system_instruction' : 'systemInstruction'; b[k] = b[k] || { parts: [] }; b[k].parts.push({ text: say }); }
        opt = Object.assign({}, opt, { body: JSON.stringify(b) });
      } catch (_) {}
    }
    return real.call(this, url, opt);
  };
  // notify for replies that arrive while the window is hidden, and for reminders
  const msgs = document.getElementById('messages');
  if (msgs) new MutationObserver(m => { if (document.hidden && m.some(x => [...x.addedNodes].some(e => e.classList && e.classList.contains('ai')))) notify('You have a new reply.'); }).observe(msgs, { childList: true });
  const list = () => { try { return JSON.parse(get('reminders') || '[]'); } catch (_) { return []; } };
  const send = window.sendMessage;
  window.sendMessage = function () {
    const i = document.getElementById('input'), m = i.value.trim().match(/^remind me in (\d+)\s*(min|minute|hour)s?\s*(?:to\s+)?(.*)$/i);
    if (!m) return send.apply(this, arguments);
    window.addMsg(i.value.trim(), 'user'); i.value = '';
    set('reminders', JSON.stringify(list().concat({ at: Date.now() + m[1] * (/h/i.test(m[2]) ? 36e5 : 6e4), text: m[3] || 'Reminder' })));
    window.addMsg(get('notifyOn') === '1' ? 'Reminder set.' : 'Reminder set. Turn on Notifications in Permissions to get a device alert.');
  };
  setInterval(() => { const all = list(), due = all.filter(r => r.at <= Date.now()); if (!due.length) return; set('reminders', JSON.stringify(all.filter(r => r.at > Date.now()))); due.forEach(r => { notify(r.text); window.addMsg('Reminder: ' + r.text); }); }, 5000);
})();

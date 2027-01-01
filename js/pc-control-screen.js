/* =====================================================================
   STARK — SYSTEM & APPLICATION INTEGRATION
   Talks to the STARK PC helper (pc-helper/stark-pc.js) to open any installed app and control the computer:
   volume · brightness · Wi-Fi · battery · lock · sleep · restart · shut down · find and open files and folders.
   Works from the computer itself and, once paired, from a phone or tablet on the same Wi-Fi (it then controls the PC).
   Without a helper, phones and tablets get what a web page is allowed to do: battery level, shortcuts to the
   device's own settings screens (Android) and a file picker.
   Loaded after stark.js: wraps controlDashboard(), the one place chat, task mode and voice commands pass through.
   ===================================================================== */
(function () {
  'use strict';
  const ls = REAL_LS;
  const URL_KEY = 'starkPcUrl', TOK_KEY = 'starkPcToken', HOST_KEY = 'starkPcHost', DEF_URL = 'http://localhost:48766';
  const S = { status: 'off', caps: null };
  const UA = navigator.userAgent || '';
  const isAndroid = /Android/i.test(UA), isIOS = /iPhone|iPad|iPod/i.test(UA) || (/Macintosh/i.test(UA) && navigator.maxTouchPoints > 1);
  const isPhoneLike = isAndroid || isIOS;
  const isDesktopApp = /Electron/i.test(UA);
  const NOAUTO_KEY = 'starkPcNoAuto';
  const base = () => { let u = ''; try { u = (ls.getItem(URL_KEY) || '').trim(); } catch (_) {} return u.replace(/\/+$/, ''); };
  const token = () => { try { return ls.getItem(TOK_KEY) || ''; } catch (_) { return ''; } };
  const paired = () => !!(base() && token());
  const hostName = () => { try { return ls.getItem(HOST_KEY) || 'your PC'; } catch (_) { return 'your PC'; } };
  const remote = () => { try { const h = new URL(base()).hostname; return !(h === 'localhost' || h === '127.0.0.1' || h === '[::1]'); } catch (_) { return false; } };
  const onPc = () => (remote() ? ' on ' + hostName() : '');
  const the = () => (remote() ? hostName() : 'this computer');

  /* ---------- talking to the helper ---------- */
  async function call(path, body) {
    const u = base(); if (!u) throw { reason: 'off' };
    const h = { 'Content-Type': 'application/json' }, t = token(); if (t) h.Authorization = 'Bearer ' + t;
    let r;
    try { r = await fetch(u + '/api/' + path, { method: body === undefined ? 'GET' : 'POST', headers: h, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store', signal: (window.AbortSignal && AbortSignal.timeout) ? AbortSignal.timeout(40000) : undefined }); }
    catch (_) { throw { reason: 'unreachable' }; }
    let j = {}; try { j = await r.json(); } catch (_) {}
    if (r.status === 401 && path !== 'pair') { try { ls.removeItem(TOK_KEY); } catch (_) {} S.status = 'unpaired'; render(); throw { reason: 'unpaired' }; }
    if (!r.ok) throw { reason: j.error || ('http-' + r.status), data: j };
    return j;
  }
  const tag = () => { try { const d = window.StarkAcct && window.StarkAcct.device(); if (d) window.__dvTag = { id: d.id, label: d.text }; } catch (_) {} };
  const say = t => { tag(); try { addMsg(t); } catch (_) {} try { speakText(t); } catch (_) {} };
  const errText = e => {
    if (e && e.reason === 'unpaired') return 'STARK is not paired with your PC any more. Open Settings → System & app integration and pair again.';
    if (e && e.reason === 'unreachable') return 'I can’t reach the STARK PC helper. Make sure it is running on the computer' + (remote() || isPhoneLike ? ' (started with --lan) and that this device is on the same Wi-Fi.' : '.');
    return 'That didn’t work' + (e && e.data && e.data.message ? ': ' + e.data.message : '.');
  };
  const later = (p, fmt) => { p.then(r => say(r && r.ok === false ? (r.message || 'That didn’t work.') : fmt(r))).catch(e => say(errText(e))); };

  /* ---------- the desktop app pairs with its own helper (one "Allow" prompt on this PC) ---------- */
  let pairing = null;
  function autoPair() {
    if (!isDesktopApp || paired() || ls.getItem(NOAUTO_KEY)) return Promise.resolve();
    if (!pairing) pairing = (async () => {
      for (let i = 0; i < 5; i++) {
        try {
          const f = await fetch(DEF_URL + '/api/request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ label: 'STARK desktop app' }) });
          const j = await f.json();
          if (f.status === 403) ls.setItem(NOAUTO_KEY, '1');
          if (f.ok) { ls.setItem(URL_KEY, DEF_URL); ls.setItem(TOK_KEY, j.token); ls.setItem(HOST_KEY, j.host || 'your PC'); S.caps = j.caps || null; S.status = 'ok'; render(); }
          return;
        } catch (_) { await new Promise(r => setTimeout(r, 600)); }   // helper still starting
      }
    })().finally(() => { pairing = null; });
    return pairing;
  }

  /* ---------- little UI pieces inside the chat ---------- */
  function bubbleBase() { const d = document.createElement('div'); d.className = 'msg ai sysBubble'; d.style.whiteSpace = 'pre-wrap'; return d; }
  function putBubble(d) { const m = document.getElementById('messages'); if (!m) return; m.appendChild(d); m.scrollTop = m.scrollHeight; }
  function btn(label, fn, cls) { const b = document.createElement('button'); b.type = 'button'; b.className = 'actionBtn sysBtn' + (cls ? ' ' + cls : ''); b.textContent = label; b.addEventListener('click', fn); return b; }
  function buttonsBubble(text, buttons) {
    const d = bubbleBase(); d.appendChild(document.createTextNode(text)); const row = document.createElement('div'); row.className = 'sysRowBtns';
    buttons.forEach(b => row.appendChild(b)); d.appendChild(row); putBubble(d); return d;
  }
  function fileList(title, results) {
    const d = bubbleBase(); d.appendChild(document.createTextNode(title));
    results.forEach(r => {
      const row = document.createElement('div'); row.className = 'sysRow';
      const t = document.createElement('div'); t.className = 'sysRowText';
      const n = document.createElement('strong'); n.textContent = (r.kind === 'folder' ? '📁 ' : '📄 ') + r.name; const w = document.createElement('small'); w.textContent = r.where;
      t.appendChild(n); t.appendChild(document.createElement('br')); t.appendChild(w); row.appendChild(t);
      row.appendChild(btn('Open', () => { later(call('files/open', { id: r.id }), x => 'Opening ' + (x.name || r.name) + onPc() + '.'); }));
      d.appendChild(row);
    });
    putBubble(d);
  }
  const afterReply = fn => setTimeout(fn, 60);   // the caller prints the reply first, then we add buttons under it

  /* ---------- what a phone / tablet can do without a helper ---------- */
  const android = a => 'intent:#Intent;action=' + a + ';end';
  function settingsLink(label, action) {
    afterReply(() => { const d = bubbleBase(); const a = document.createElement('a'); a.className = 'appLink'; a.href = android(action); a.textContent = label; d.appendChild(a); putBubble(d); });
  }
  function pickFile() {
    const i = document.createElement('input'); i.type = 'file'; i.style.display = 'none'; document.body.appendChild(i);
    i.addEventListener('change', () => { const f = i.files && i.files[0]; if (f) { const u = URL.createObjectURL(f); const w = window.open(u, '_blank'); if (!w) putBubble((() => { const d = bubbleBase(); const a = document.createElement('a'); a.className = 'appLink'; a.href = u; a.target = '_blank'; a.textContent = 'Open ' + f.name; d.appendChild(a); return d; })()); } i.remove(); });
    i.click();
  }
  function batteryLocal() {
    if (!navigator.getBattery) { say('This browser does not share the battery level with web pages' + (isIOS ? ' (iPhone and iPad never do)' : '') + '. Pair STARK with your PC to read its battery.'); return; }
    navigator.getBattery().then(b => { const p = Math.round(b.level * 100); say('This device’s battery is at ' + p + '%' + (b.charging ? ' and charging.' : '.')); }).catch(() => say('I could not read the battery.'));
  }
  function noHelper(what) {
    const pair = ' To control a computer, run the STARK PC helper on it and pair it in Settings → System & app integration.';
    if (what === 'power') return 'A web page can’t lock, sleep, restart or shut down this device.' + pair;
    if (what === 'files') { afterReply(() => buttonsBubble('Pick a file from this device:', [btn('Choose file…', pickFile)])); return 'A web page can’t search this device’s storage, but you can pick a file and I’ll open it.' + pair; }
    if (what === 'apps') return null;
    const map = { volume: ['sound', 'android.settings.SOUND_SETTINGS', 'volume'], brightness: ['display', 'android.settings.DISPLAY_SETTINGS', 'brightness'], wifi: ['Wi-Fi', 'android.settings.WIFI_SETTINGS', 'Wi-Fi'] }[what];
    if (isAndroid) { settingsLink('Open ' + map[0] + ' settings', map[1]); return 'A web page can’t change the ' + map[2] + ' itself, but this opens the screen where you can.' + pair; }
    if (isIOS) return 'iPhone and iPad don’t let web pages change the ' + map[2] + ' — use Control Center.' + pair;
    return 'STARK isn’t connected to a PC helper, so I can’t change the ' + map[2] + '.' + ' Start the helper (pc-helper folder) and pair it in Settings → System & app integration.';
  }
  const needHelper = what => {
    if (paired()) return null;
    if (what === 'battery') { batteryLocal(); return 'Checking the battery…'; }
    return noHelper(what);
  };

  /* ---------- command grammar ---------- */
  let pendingPower = null;
  const num = s => { const n = parseInt(s, 10); return isNaN(n) ? null : Math.min(100, Math.max(0, n)); };
  const PCNOUN = '(?:pc|computer|laptop|system|windows|machine|desktop)';
  const volumeText = r => r.level == null ? 'Volume changed' + onPc() + '.' : (r.muted ? 'Volume muted' + onPc() + ' (level ' + r.level + '%).' : 'Volume is now ' + r.level + '%' + onPc() + '.');

  function handle(text, src) {
    const raw = String(text || '').trim(); if (!raw) return null;
    const q = raw.toLowerCase().replace(/[.!?]+$/, '').replace(/^(?:hey |ok |okay )?(?:stark|jarvis)[,\s]+/, '').replace(/^(?:please|can you|could you|will you)\s+/, '').replace(/\s+please$/, '').replace(/\s+now$/, '').trim();
    let m;

    /* power confirmation / cancel */
    if (pendingPower && Date.now() > pendingPower.until) pendingPower = null;
    m = q.match(/^(?:yes[, ]*)?(?:confirm|do it|go ahead|proceed)(?: (?:the )?(restart|reboot|shut ?down|power off))?$|^yes[, ]*(restart|reboot|shut ?down)$|^(?:yes|yep|yeah|sure)$/);
    if (m && pendingPower) return doPower(pendingPower.action);
    if (/^(?:cancel|stop|abort|never ?mind|no)(?: (?:the )?(?:restart|reboot|shut ?down|shutdown|power off))?$/.test(q) && pendingPower) { pendingPower = null; return 'Okay, cancelled — nothing will be restarted or shut down.'; }
    m = q.match(/^(?:cancel|stop|abort)\s+(?:the\s+)?(?:restart|reboot|shut ?down|shutdown|power off)$/);
    if (m) { if (!paired()) return null; later(call('power/cancel', {}), r => r.cancelled ? 'Cancelled — ' + the() + ' will not ' + (r.cancelled === 'restart' ? 'restart' : 'shut down') + '.' : 'Nothing was scheduled.'); return 'Cancelling…'; }

    /* volume */
    let vol = null;
    if ((m = q.match(/^(?:set |turn |change |make )?(?:the |my )?(?:volume|sound)(?: level)?\s*(?:to|at)?\s*(\d{1,3})\s*(?:%|percent)?$/))) vol = { action: 'set', value: num(m[1]) };
    else if ((m = q.match(/^(?:turn |pump |crank )?(?:the |my )?(?:volume|sound)\s+(up|down)(?:\s+(?:by\s+)?(\d{1,3})\s*(?:%|percent)?)?$/))) vol = { action: m[1], value: m[2] ? num(m[2]) : 10 };
    else if ((m = q.match(/^(increase|raise|lower|decrease|reduce)\s+(?:the |my )?(?:volume|sound)(?:\s+(?:by\s+)?(\d{1,3})\s*(?:%|percent)?)?$/))) vol = { action: /^(?:increase|raise)$/.test(m[1]) ? 'up' : 'down', value: m[2] ? num(m[2]) : 10 };
    else if (/^(?:louder|make it louder)$/.test(q)) vol = { action: 'up', value: 10 };
    else if (/^(?:quieter|softer|make it quieter)$/.test(q)) vol = { action: 'down', value: 10 };
    else if ((m = q.match(/^(mute|unmute)(?: (?:the |my )?(?:volume|sound|audio|speakers?|pc|computer|laptop))?$/))) vol = { action: m[1] };
    else if (/^(?:what(?:'s| is) )?(?:the |my )?(?:current )?(?:volume|sound)(?: level)?\??$/.test(q)) vol = { action: 'get' };
    if (vol) {
      const h = needHelper('volume'); if (h !== null) return h;
      later(call('volume', vol), r => vol.action === 'get' ? 'Volume is ' + r.level + '%' + (r.muted ? ' (muted)' : '') + onPc() + '.' : volumeText(r));
      return vol.action === 'get' ? 'Checking the volume…' : 'Adjusting the volume…';
    }

    /* brightness */
    let bri = null;
    if ((m = q.match(/^(?:set |change |make )?(?:the )?(?:screen |display )?brightness\s*(?:to|at)\s*(\d{1,3})\s*(?:%|percent)?$|^(?:set |change )?(?:the )?(?:screen |display )?brightness\s+(\d{1,3})\s*(?:%|percent)?$/))) bri = { action: 'set', value: num(m[1] || m[2]) };
    else if ((m = q.match(/^(?:turn |put )?(?:the )?(?:screen |display )?brightness\s+(up|down)(?:\s+(?:by\s+)?(\d{1,3})\s*(?:%|percent)?)?$/))) bri = { action: m[1], value: m[2] ? num(m[2]) : 10 };
    else if ((m = q.match(/^(increase|raise|lower|decrease|reduce)\s+(?:the )?(?:screen |display )?brightness(?:\s+(?:by\s+)?(\d{1,3})\s*(?:%|percent)?)?$/))) bri = { action: /^(?:increase|raise)$/.test(m[1]) ? 'up' : 'down', value: m[2] ? num(m[2]) : 10 };
    else if ((m = q.match(/^(dim|brighten)(?: the)?(?: screen| display)?$/))) bri = { action: m[1] === 'dim' ? 'down' : 'up', value: 20 };
    else if (/^(?:what(?:'s| is) )?(?:the |my )?(?:current )?(?:screen |display )?brightness(?: level)?\??$/.test(q)) bri = { action: 'get' };
    if (bri) {
      const h = needHelper('brightness'); if (h !== null) return h;
      later(call('brightness', bri), r => 'Brightness is ' + (bri.action === 'get' ? '' : 'now ') + r.level + '%' + onPc() + '.');
      return 'Adjusting the brightness…';
    }

    /* Wi-Fi */
    let wf = null;
    if ((m = q.match(/^turn (on|off) (?:the |my )?(?:wi-?fi|wifi|wireless)(?: (?:on|off))?$/))) wf = { set: m[1] === 'on' };
    else if ((m = q.match(/^(enable|disable|switch on|switch off) (?:the |my )?(?:wi-?fi|wifi|wireless)$/))) wf = { set: /^(?:enable|switch on)$/.test(m[1]) };
    else if ((m = q.match(/^(?:wi-?fi|wifi) (on|off)$/))) wf = { set: m[1] === 'on' };
    else if (/^(?:wi-?fi|wifi)(?: status)?\??$|^(?:am i|are we) connected to (?:the )?(?:wi-?fi|wifi|internet)\??$|^is (?:the )?(?:wi-?fi|wifi) (?:on|connected)\??$|^which (?:wi-?fi|wifi)(?: network)?(?: am i on)?\??$/.test(q)) wf = { get: true };
    if (wf) {
      const h = needHelper('wifi'); if (h !== null) return h;
      const fmt = r => !r.available ? 'This computer has no Wi-Fi adapter.' : (!r.enabled ? 'Wi-Fi is off' + onPc() + '.' : (r.connected ? 'Wi-Fi is on' + onPc() + ', connected to ' + r.ssid + '.' : 'Wi-Fi is on' + onPc() + ' but not connected to a network.'));
      later(wf.get ? call('wifi') : call('wifi', { enabled: wf.set }), fmt);
      return wf.get ? 'Checking Wi-Fi…' : 'Turning Wi-Fi ' + (wf.set ? 'on' : 'off') + '…';
    }

    /* battery */
    if (/^(?:what(?:'s| is) )?(?:the |my )?(?:pc |computer |laptop |phone )?battery(?: level| status| percentage| percent| life)?\??$|^how much battery(?: (?:do i have|is left|left|power))?\??$|^is (?:the |my )?(?:pc|laptop|computer|phone|battery)? ?(?:charging|plugged in)\??$|^battery$/.test(q)) {
      const h = needHelper('battery'); if (h !== null) return h;
      later(call('battery'), r => !r.present ? 'No battery found' + onPc() + ' — it runs on mains power.' : 'Battery' + onPc() + ' is at ' + r.percent + '%' + (r.charging ? ' and charging' : (r.pluggedIn ? ' and plugged in' : ' on battery')) + (r.minutes && !r.pluggedIn ? ' (about ' + r.minutes + ' min left)' : '') + '.');
      return 'Checking the battery…';
    }

    /* lock / sleep */
    if (new RegExp('^lock (?:the |my )?(?:' + PCNOUN.slice(3, -1) + '|screen|device)$').test(q)) {
      const h = needHelper('power'); if (h !== null) return h;
      later(call('power', { action: 'lock' }), () => 'Locked ' + the() + '.'); return 'Locking ' + the() + '…';
    }
    if (new RegExp('^(?:put (?:the |my )?' + PCNOUN + ' (?:to )?sleep|sleep (?:the |my )?' + PCNOUN + '|sleep mode)$').test(q)) {
      const h = needHelper('power'); if (h !== null) return h;
      later(call('power', { action: 'sleep' }), () => 'Putting ' + the() + ' to sleep.'); return 'Putting ' + the() + ' to sleep…';
    }

    /* restart / shut down: always asks first */
    const NOUN = '(?:the |my )?' + PCNOUN;
    const rm = q.match(new RegExp('^(?:restart|reboot)(?: ' + NOUN + ')?$')), sm = q.match(new RegExp('^(?:shut ?down|power off|turn off) ' + NOUN + '$'));
    if ((rm && (q === 'reboot' || / (?:pc|computer|laptop|system|windows|machine|desktop)$/.test(q))) || sm) {
      const act = sm ? 'shutdown' : 'restart';
      const h = needHelper('power'); if (h !== null) return h;
      pendingPower = { action: act, until: Date.now() + 45000 };
      afterReply(() => buttonsBubble('Please confirm:', [btn(act === 'restart' ? 'Restart now' : 'Shut down now', () => { say(doPower(act)); }, 'delete'), btn('Cancel', () => { pendingPower = null; say('Okay, cancelled.'); })]));
      return 'Do you really want to ' + (act === 'restart' ? 'restart' : 'shut down') + ' ' + the() + '? It happens after 30 seconds and you can still cancel. Say “confirm” or tap the button.';
    }

    /* folders, file search, open file */
    if ((m = q.match(/^(?:open|show|go to)\s+(?:my |the )?(desktop|documents|downloads|pictures|videos|music)(\s+folder)?$/)) && (m[2] || m[1] !== 'music') && true) {
      if (!paired()) return needHelper('files') || null;
      later(call('files/open', { place: m[1] }), () => 'Opening your ' + m[1] + ' folder' + onPc() + '.'); return 'Opening your ' + m[1] + ' folder…';
    }
    const fileQ = (m = q.match(/^(?:find|search(?: for)?|look for|locate)\s+(?:my |the |a |an )?(?:(file|files|document|documents|folder|folders)\s+)?(?:named |called )?(.+?)(?:\s+(?:on|in)\s+(?:my |the )?(?:pc|computer|laptop|files|disk|drive))?$/)) && (m[1] || /\s(?:on|in)\s+(?:my |the )?(?:pc|computer|laptop|files|disk|drive)$/.test(q)) ? { kind: /folder/.test(m[1] || '') ? 'folder' : (m[1] ? 'file' : 'any'), name: m[2].replace(/^(?:named |called )/, '').trim(), open: false } : null;
    const openQ = (m = q.match(/^(?:open|launch)\s+(?:my |the )?(file|document|folder)\s+(?:named |called )?(.+)$/)) ? { kind: m[1] === 'folder' ? 'folder' : 'file', name: m[2].trim(), open: true } : null;
    const fq = fileQ || openQ;
    if (fq && fq.name && !/^(?:on|in|at|using|with)\s/.test(fq.name)) {
      const h = needHelper('files'); if (h !== null) return h;
      call('files/search?q=' + encodeURIComponent(fq.name) + '&kind=' + fq.kind).then(r => {
        const list = r.results || [];
        if (!list.length) { say('I couldn’t find “' + fq.name + '” in your Desktop, Documents, Downloads, Pictures, Music or Videos' + onPc() + '.'); return; }
        const exact = list.filter(x => x.name.toLowerCase().replace(/\.[^.]+$/, '') === fq.name.toLowerCase());
        if (fq.open && (list.length === 1 || exact.length === 1)) { const one = exact.length === 1 ? exact[0] : list[0]; later(call('files/open', { id: one.id }), x => 'Opening ' + (x.name || one.name) + onPc() + '.'); return; }
        say('I found ' + list.length + (list.length === 1 ? ' match' : ' matches') + onPc() + ' — tap Open on the one you want.'); fileList('', list);
      }).catch(e => say(errText(e)));
      return 'Searching your files…';
    }

    /* open an app: try the installed one first, fall back to the website */
    m = q.match(/^(?:open|launch|start|run)\s+(.+)$/);
    if (m && (paired() || isDesktopApp)) {
      let target = m[1].trim();
      if (/\s(?:on|in)\s+(?:my |the )?(?:browser|chrome|web)$/.test(target)) return null;
      const forced = /\s(?:on|in)\s+(?:my |the )?(?:pc|computer|laptop|windows)$/.test(target) || /\b(?:desktop|native|installed)\s+(?:app|version)$/.test(target);
      target = target.replace(/\s+(?:on|in)\s+(?:my |the )?(?:pc|computer|laptop|windows)$/, '').replace(/\s+(?:desktop|native|installed)(?:\s+(?:app|version))?$/, '').trim();
      const key = target.replace(/^(?:the|my)\s+/, '').replace(/\s+(?:panel|section|tab|page|mode)$/, '');
      const internal = typeof STARK_INTERNAL !== 'undefined' && STARK_INTERNAL[key];
      const domain = /^(?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/\S*)?$/i.test(target.replace(/\s+dot\s+/g, '.').replace(/\s+/g, ''));
      const hit = typeof starkFindApp === 'function' ? starkFindApp(target) : null;
      // a paired phone keeps opening well-known apps on itself unless you say "on my pc"
      if (target && (forced || (!internal && !domain && !(hit && isPhoneLike)))) {
        openOnPc(target, hit && hit.app);
        return 'Opening ' + (hit ? hit.app.n : target) + '…';
      }
    }
    return null;
  }

  async function openOnPc(target, app) {
    const fallback = () => {
      if (app) starkLaunch(app.web || app.native, app.n, !app.web);
      else say('I couldn’t find an app called “' + target + '” on ' + the() + '.');
    };
    await autoPair();
    if (!paired()) { fallback(); return; }
    const body = app ? { name: app.n, names: [app.n].concat(app.alias), strict: true } : { name: target };
    try {
      let r;
      try { r = await call('apps/open', body); }
      catch (e) { if (e.reason !== 'unpaired' || !isDesktopApp) throw e; await autoPair(); r = await call('apps/open', body); }
      if (r.ok) say('Opened ' + r.app + onPc() + '.'); else fallback();
    } catch (e) { say(errText(e)); if (app) fallback(); }
  }

  function doPower(act) {
    pendingPower = null;
    later(call('power', { action: act, confirm: true }), r => {
      afterReply(() => buttonsBubble('', [btn('Cancel ' + (act === 'restart' ? 'restart' : 'shut down'), () => { later(call('power/cancel', {}), () => 'Cancelled.'); }, 'delete')]));
      return (act === 'restart' ? 'Restarting ' : 'Shutting down ') + the() + ' in ' + (r.in || 30) + ' seconds. Say “cancel ' + (act === 'restart' ? 'restart' : 'shutdown') + '” or tap Cancel to stop it.';
    });
    return 'Okay…';
  }
  S.handle = handle; S.paired = paired;

  /* the single place chat, task mode and voice commands pass through */
  if (typeof controlDashboard === 'function') {
    const prev = controlDashboard;
    controlDashboard = function (command, source) {
      let r = null; try { r = handle(command, source); } catch (e) { console.warn('system command', e); }
      if (r !== null) { tag(); return r; }
      r = prev.apply(this, arguments);
      if (typeof r === 'string' && /^Opening\b/.test(r)) tag();     // opening an app is something this device did
      return r;
    };
  }

  /* ---------- Settings: pair with the helper ---------- */
  const el = id => document.getElementById(id);
  const CAPS = [['apps', 'Apps'], ['volume', 'Volume'], ['brightness', 'Brightness'], ['wifi', 'Wi-Fi'], ['battery', 'Battery'], ['lock', 'Lock'], ['sleep', 'Sleep'], ['restart', 'Restart'], ['shutdown', 'Shut down'], ['files', 'Files']];
  function render() {
    const st = el('pcStatus'), row = el('pcRow'), cp = el('pcCaps'); if (!st) return;
    const u = el('pcUrl'); if (u && document.activeElement !== u) u.value = base();
    let ok = false;
    st.textContent = ''; const host = el('pcHost'); if (host) host.textContent = '';
    if (paired() && S.status !== 'unpaired') {
      if (S.status === 'offline') st.textContent = 'Paired, but the helper is not reachable right now';
      else { st.textContent = 'Connected to'; ok = true; if (host) host.textContent = hostName(); }
    } else if (S.status === 'unpaired') st.textContent = 'Pairing was removed. Pair again with a new code.';
    else st.textContent = 'Not connected';
    if (row) row.className = 'acctMsg' + (ok ? ' ok' : '');
    if (cp) {
      cp.textContent = '';
      if (ok && S.caps) CAPS.forEach(([k, label]) => { const c = document.createElement('span'); c.className = 'capChip' + (S.caps.can && S.caps.can[k] ? ' on' : ''); c.textContent = label; cp.appendChild(c); });
    }
  }
  const msg = t => { const st = el('pcStatus'); if (st) st.textContent = t; const h = el('pcHost'); if (h) h.textContent = ''; const row = el('pcRow'); if (row) row.className = 'acctMsg'; };
  async function check() {
    if (!paired()) { S.status = 'off'; render(); return; }
    try { const c = await call('capabilities'); S.caps = c; S.status = 'ok'; if (c.host) ls.setItem(HOST_KEY, c.host); }
    catch (e) { if (e.reason === 'unreachable') S.status = 'offline'; }
    render();
  }
  window.starkPcConnect = async function () {
    let url = ((el('pcUrl') || {}).value || '').trim() || DEF_URL; const code = ((el('pcCode') || {}).value || '').trim();
    if (!/^https?:\/\//i.test(url)) url = 'http://' + url; url = url.replace(/\/+$/, '');
    
    msg('Connecting…');
    let ping; try { const f = await fetch(url + '/api/ping', { cache: 'no-store', signal: (window.AbortSignal && AbortSignal.timeout) ? AbortSignal.timeout(8000) : undefined }); ping = await f.json(); } catch (_) { msg('Could not reach the helper. Is it running? From a phone, start it with --lan and use the PC’s address.'); return; }
    if (!ping || ping.name !== 'STARK PC helper') { msg('That address is not a STARK PC helper.'); return; }
    let label = 'This device'; try { label = (window.StarkAcct && window.StarkAcct.device) ? (window.StarkAcct.device().kind + ' · ' + window.StarkAcct.device().text) : label; } catch (_) {}
    try {
      const r = await (async () => { const f = await fetch(url + '/api/request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ label }), cache: 'no-store' }); const j = await f.json(); if (!f.ok) throw { reason: j.error, data: j }; return j; })();
      ls.removeItem(NOAUTO_KEY); ls.setItem(URL_KEY, url); ls.setItem(TOK_KEY, r.token); ls.setItem(HOST_KEY, r.host || ping.host || 'your PC');
      S.caps = r.caps || null; S.status = 'ok'; if (el('pcCode')) el('pcCode').value = ''; render();
    } catch (e) { msg(e.reason === 'too-many' ? 'Too many wrong codes. Wait a minute and try again.' : (e.reason === 'wrong-code' ? 'That pairing code is wrong. Use the newest code shown on the PC.' : 'Pairing failed.')); }
  };
  window.starkPcDisconnect = async function () {
    try { if (paired()) await call('unpair', {}); } catch (_) {}
    try { ls.removeItem(TOK_KEY); ls.setItem(NOAUTO_KEY, '1'); } catch (_) {} S.status = 'off'; S.caps = null; render();
  };
  window.starkPcRescan = async function () { if (!paired()) return; msg('Scanning installed apps…'); try { const r = await call('apps/refresh', {}); S.status = 'ok'; render(); const st = el('pcStatus'); if (st) st.textContent = 'Found ' + r.count + ' apps'; } catch (e) { msg(errText(e)); } };
  S.render = render; S.check = check;
  window.StarkSystem = S;
  const start = () => { render(); autoPair().then(check); };
  if (document.readyState !== 'loading') start(); else document.addEventListener('DOMContentLoaded', start);
})();

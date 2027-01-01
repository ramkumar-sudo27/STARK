/* =====================================================================
   STARK — SYNC ACROSS DEVICES (client)
   Talks to sync-server/stark-sync.js. When a sync server address is set (Settings → Sync across devices):
   * the account (user ID + password) can be used on any device: a new device signs in against the server
   * tasks, schedule, notes, chats and memory are kept the same on every device (offline edits are sent when back online)
   * the list of signed-in devices is live; "Remove" signs that device out within seconds
   Passwords never leave the device: only a one-way proof (hash of the password hash) is sent.
   Loaded after stark.js (uses REAL_LS, REAL_SS, userKey, ACTIVE_USER, authHash, starkSha256 and window.StarkAcct).
   ===================================================================== */
(function () {
  'use strict';
  /* ACCOUNT data and options: the same on every device you sign in on.
       per-account keys (stored under the user ID): tasks, schedule, notes, chats, memory, names, chat language, voice, reminders
       account-wide options (stored once per browser, but they belong to the person): screen language, calculator
       preferences and history, AI provider / model / address, and (optional) the API keys.
     DEVICE-ONLY, never synced: display size, offline/online mode, location and microphone choices, window positions,
       the calculator's open tab/size, the PC helper pairing, voice print, caches, this device's sign-in. */
  const UKEYS = ['starkTasks', 'starkSchedule', 'starkChats', 'starkChatLog', 'starkHistory', 'starkMemory', 'starkQuickNotes', 'starkUser', 'starkName', 'starkLang', 'starkChatLang', 'starkChatLink', 'starkLangLink', 'starkVoiceGender', 'starkReminded', 'starkFeedback'];
  const GKEYS = ['starkUiLang', 'starkCalcAngle', 'starkCalcGrouping', 'starkCalcHistory', 'starkFxFrom', 'starkFxTo', 'starkProvider', 'starkModel', 'starkApiBaseUrl'];
  const SECRET = ['starkApiKey', 'starkTavilyKey'];
  const SECRETS_KEY = 'starkSyncSecrets';                      // device choice: also sync the API keys (default yes)
  const secretsOn = () => { try { return ls.getItem(SECRETS_KEY) !== '0'; } catch (_) { return true; } };
  const KEYS = UKEYS.concat(GKEYS, SECRET);
  const SET = new Set(KEYS), GSET = new Set(GKEYS.concat(SECRET));
  const synced = k => SET.has(k) && (!SECRET.includes(k) || secretsOn());
  const lk = k => (GSET.has(k) ? k : userKey(ACTIVE_USER, k));   // where the value lives in this browser
  const URL_KEY = 'starkSyncUrl', TOKEN_KEY = 'starkSyncToken', META_KEY = 'starkSyncMeta';
  const ls = REAL_LS, ss = REAL_SS;
  const S = { status: 'off', lastOk: 0, error: '', list: [], you: '', skew: 0 };
  const listeners = [];
  let tracking = false, snap = {}, meta = null, token = null, busy = false, again = false, timer = 0, poll = 0, started = '', relogged = 0, watch = 0;

  const now = () => Date.now() + S.skew;
  const emit = () => { listeners.forEach(f => { try { f(); } catch (_) {} }); renderStatus(); };
  const AC = () => window.StarkAcct;

  /* ---------- server address ---------- */
  function baseUrl() {
    let u = ''; try { u = (ls.getItem(URL_KEY) || '').trim(); } catch (_) {}
    if (u === '-') return '';                                                  // switched off on this device
    if (!u && window.STARK_CONFIG && window.STARK_CONFIG.syncUrl) u = String(window.STARK_CONFIG.syncUrl).trim();   // built into this copy of STARK
    return u.replace(/\/+$/, '');
  }
  function normalizeUrl(u) {
    u = String(u || '').trim(); if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'http://' + u;
    try { const x = new URL(u); return x.origin + x.pathname.replace(/\/+$/, ''); } catch (_) { return ''; }
  }
  const enabled = () => !!(baseUrl() && ACTIVE_USER && AC() && AC().active() && !AC().isMaster());

  /* ---------- low-level call ---------- */
  async function call(path, body, auth) {
    const u = baseUrl(); if (!u) throw { reason: 'off' };
    const h = { 'Content-Type': 'application/json' };
    if (auth) { if (!token) throw { reason: 'bad-token' }; h.Authorization = 'Bearer ' + token.token; h['X-Stark-Key'] = token.key; }
    let r;
    try { r = await fetch(u + path, { method: body === undefined ? 'GET' : 'POST', headers: h, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store', signal: (window.AbortSignal && AbortSignal.timeout) ? AbortSignal.timeout(15000) : undefined }); }
    catch (_) { throw { reason: 'unreachable' }; }
    let j = {}; try { j = await r.json(); } catch (_) {}
    if (!r.ok) throw { reason: j.error || ('http-' + r.status), status: r.status, data: j };
    return j;
  }

  /* ---------- session token (this tab / browser session) ---------- */
  function loadToken() {
    try { const t = JSON.parse(ss.getItem(TOKEN_KEY) || 'null'); if (t && t.token && t.key === ACTIVE_USER && t.url === baseUrl()) return t; } catch (_) {}
    return null;
  }
  function saveToken(tok, key) { token = { token: tok, key: key || ACTIVE_USER, url: baseUrl() }; try { ss.setItem(TOKEN_KEY, JSON.stringify(token)); } catch (_) {} }
  function dropToken() { token = null; try { ss.removeItem(TOKEN_KEY); } catch (_) {} }

  /* ---------- per-account bookkeeping (not synced, not exported) ---------- */
  function metaLoad() {
    let m = null; try { m = JSON.parse(ls.getItem(userKey(ACTIVE_USER, META_KEY)) || 'null'); } catch (_) {}
    if (!m || typeof m !== 'object') m = {};
    if (m.url !== baseUrl()) m = { url: baseUrl(), rev: 0, linked: false, dirty: {} };   // a different server: link again
    if (!m.dirty || typeof m.dirty !== 'object') m.dirty = {};
    return m;
  }
  function metaSave() { try { ls.setItem(userKey(ACTIVE_USER, META_KEY), JSON.stringify(meta)); } catch (_) {} }
  const snapAll = () => { KEYS.forEach(k => { snap[k] = ls.getItem(lk(k)); }); };

  /* ---------- local writes (called by STORE.setItem / removeItem in stark.js) ---------- */
  function detectOptions() {                                   // account-wide options are written in many places: notice changes by looking
    if (!meta) return;
    let any = false;
    KEYS.forEach(k => {
      if (!synced(k)) return;
      const cur = ls.getItem(lk(k)); if (cur === snap[k]) return;
      snap[k] = cur; if (tracking) { meta.dirty[k] = now(); any = true; }
    });
    if (any) { metaSave(); schedule(1500); }
  }
  S.onWrite = function (k, v) {
    if (!SET.has(k) || GSET.has(k) || !ACTIVE_USER) return;
    const nv = v == null ? null : String(v);
    if (snap[k] === nv) return;                          // nothing really changed (start-up normalisation, echoes)
    snap[k] = nv;
    if (!tracking || !meta) return;
    meta.dirty[k] = now(); metaSave(); schedule(1500);
  };
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(() => syncNow(), ms); }

  /* ---------- sign in to the sync server for this device ---------- */
  async function ensureToken() {
    if (token) return true;
    token = loadToken(); if (token) return true;
    const acc = AC().active(); if (!acc) return false;
    const d = AC().device();
    try {
      if (!meta) meta = metaLoad();
      const r = await call('/api/login', { key: ACTIVE_USER, auth: starkSha256(acc.hash + '|stark-sync'), where: window.starkWhere || '', create: !meta.linked, id: acc.id || acc.name, name: acc.name, salt: acc.salt, hash: acc.hash, deviceId: d.id, where: window.starkWhere || '', label: d.text, kind: d.kind });
      saveToken(r.token); S.list = r.devices || []; S.you = d.id; return true;
    } catch (e) {
      if (e.reason === 'no-account') { meta.linked = false; metaSave(); AC().forceSignOut('This user ID no longer exists on the sync server (it may have been renamed on another device). Sign in again — with the new ID if you changed it.'); return false; }
      if (e.reason === 'wrong-password') { AC().forceSignOut('The password of this user ID was changed on another device (or the ID already exists on the sync server with a different password). Sign in again with the current password.'); return false; }
      throw e;
    }
  }

  /* ---------- one round: send my changes, receive everyone else's ---------- */
  async function syncNow(first) {
    if (!enabled()) return;
    if (busy) { again = true; return; }
    busy = true; clearTimeout(timer);
    try {
      if (!meta) { meta = metaLoad(); snapAll(); }
      if (!(await ensureToken())) { busy = false; emit(); return; }
      if (meta.pendingCred) {                                // a password change that could not be sent yet
        try { await call('/api/password', meta.pendingCred, true); delete meta.pendingCred; metaSave(); } catch (e) { if (e.reason !== 'unreachable') throw e; }
      }
      const ek = await window.StarkE2E.key(AC().active().hash);
      if (!ek) { S.status = 'error'; S.error = 'no-encryption-key'; return; }   // never upload unencrypted
      detectOptions();
      const changes = {}, sentT = {};
      Object.entries(meta.dirty).forEach(([k, t]) => { sentT[k] = t; });
      for (const [k, t] of Object.entries(sentT)) { const v = snap[k]; changes[k] = v == null ? { del: true, t } : { v: await window.StarkE2E.seal(ek, k, v), t }; }
      const wasLinked = meta.linked;
      const r = await call('/api/sync', { since: wasLinked ? meta.rev : 0, changes }, true);
      Object.keys(sentT).forEach(k => { if (meta.dirty[k] === sentT[k]) delete meta.dirty[k]; });
      if (r.time) S.skew = r.time - Date.now();
      S.list = r.devices || S.list; S.you = r.you || S.you;
      const plain = [];
      for (const [k, e] of Object.entries(r.changes || {})) {
        if (e.del || typeof e.v !== 'string') continue;
        if (!e.v.startsWith('e2e1:')) { plain.push(k); continue; }
        try { e.v = await window.StarkE2E.open(ek, k, e.v); } catch (_) { delete r.changes[k]; }
      }
      const touched = applyRemote(r.changes || {});
      plain.forEach(k => { if (synced(k)) { meta.dirty[k] = meta.dirty[k] || now(); again = true; } });   // re-upload old readable data encrypted
      if (!wasLinked) {                                      // first contact with this server: upload what only this device has
        KEYS.forEach(k => { if (synced(k) && snap[k] != null && !(k in (r.changes || {})) && !meta.dirty[k] && !(k in changes)) meta.dirty[k] = now(); });
        meta.linked = true;
        if (Object.keys(meta.dirty).length) again = true;
      }
      meta.rev = r.rev; metaSave();
      S.status = 'ok'; S.lastOk = Date.now(); S.error = ''; relogged = 0;
      if (touched.length && window.__starkApplyRemote) window.__starkApplyRemote(touched);
    } catch (e) { fail(e); }
    finally { busy = false; emit(); }
    if (again) { again = false; schedule(300); }
  }
  function fail(e) {
    const r = e && e.reason;
    if (r === 'revoked') { dropToken(); AC().forceSignOut('This device was removed from your account on another device (or the password was changed). Sign in again to keep using it here.'); return; }
    if (r === 'bad-token') { dropToken(); S.status = 'connecting'; if (relogged++ < 2) schedule(500); else { S.status = 'error'; S.error = 'login'; } return; }
    if (r === 'unreachable' || r === 'off') { S.status = r === 'off' ? 'off' : 'offline'; return; }
    S.status = 'error'; S.error = r || 'error';
  }

  /* ---------- apply what other devices changed ---------- */
  const chatsNorm = s => { try { const o = JSON.parse(s); delete o.current; return JSON.stringify(o); } catch (_) { return String(s); } };
  function applyRemote(ch) {
    const touched = [];
    Object.entries(ch).forEach(([k, e]) => {
      if (!synced(k) || !e) return;
      const uk = lk(k);
      if (k === 'starkChats' && !e.del && window.__starkMergeChats) {         // chats are merged, never overwritten
        const merged = window.__starkMergeChats(snap[k], e.v);
        ls.setItem(uk, merged); snap[k] = merged;
        if (chatsNorm(merged) !== chatsNorm(e.v)) meta.dirty[k] = now(); else delete meta.dirty[k];
        touched.push(k); return;
      }
      const dt = meta.dirty[k];
      if (dt && dt > e.t) return;                                              // my edit is newer: it is on its way to the server
      if (e.del) { ls.removeItem(uk); snap[k] = null; } else { ls.setItem(uk, e.v); snap[k] = e.v; }
      delete meta.dirty[k]; touched.push(k);
    });
    return touched;
  }

  /* ---------- start / stop ---------- */
  S.start = function () {
    if (!enabled()) { S.status = baseUrl() ? 'off' : 'off'; emit(); return; }
    if (started === ACTIVE_USER + '|' + baseUrl()) { syncNow(); return; }
    started = ACTIVE_USER + '|' + baseUrl();
    meta = metaLoad(); snapAll(); token = loadToken();
    S.status = 'connecting'; emit();
    setTimeout(() => { tracking = true; }, 2500);                // writes made while the page starts up are not user edits
    clearInterval(poll); poll = setInterval(() => { if (!document.hidden) syncNow(); }, 15000);
    clearInterval(watch); watch = setInterval(detectOptions, 2500);
    syncNow(true);
  };
  window.addEventListener('online', () => { if (started) schedule(800); });
  window.addEventListener('focus', () => { if (started) schedule(300); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && started) schedule(300); });

  /* ---------- API used by the sign-in screen, Settings and stark.js ---------- */
  S.enabledUrl = () => !!baseUrl();
  S.active = () => !!(enabled() && started && (token || loadToken()) && S.status !== 'error');
  S.devices = () => S.list.slice();
  S.onChange = f => listeners.push(f);
  S.syncNow = () => { schedule(0); };
  S.keyExists = async key => { try { return !!(await call('/api/salt?key=' + encodeURIComponent(key))).exists; } catch (_) { return null; } };
  S.remoteLogin = async function (id, key, pw) {                // a new device (or a changed password): prove the password to the server
    try {
      const s = await call('/api/salt?key=' + encodeURIComponent(key));
      if (!s.exists) return { ok: false, reason: 'no-account' };
      const hash = authHash(pw, s.salt), d = AC().device();
      const r = await call('/api/login', { key, auth: starkSha256(hash + '|stark-sync'), deviceId: d.id, label: d.text, kind: d.kind });
      token = { token: r.token, key, url: baseUrl() }; try { ss.setItem(TOKEN_KEY, JSON.stringify(token)); } catch (_) {}
      return { ok: true, account: r.account };
    } catch (e) { return { ok: false, reason: e.reason === 'wrong-password' ? 'wrong' : (e.reason || 'error'), wait: e.data && e.data.wait }; }
  };
  S.changePassword = async function (salt, hash) {
    const cred = { auth: starkSha256(hash + '|stark-sync'), hash, salt };
    if (!baseUrl() || !AC().active()) return;
    if (!meta) meta = metaLoad();
    KEYS.forEach(k => { if (synced(k) && ls.getItem(lk(k)) != null) meta.dirty[k] = now(); }); metaSave();   // re-encrypt with the new password
    try { token = token || loadToken(); await call('/api/password', cred, true); }
    catch (e) { if (e.reason === 'unreachable') { meta.pendingCred = cred; metaSave(); } }
  };
  S.rename = async function (newKey, newId) {
    try { token = token || loadToken(); await call('/api/rename', { newKey, newId }, true); saveToken(token.token, newKey); started = ''; return { ok: true }; }
    catch (e) { return { ok: false, reason: e.reason === 'taken' ? 'taken' : (e.reason || 'error') }; }
  };
  S.removeDevice = async function (id) {
    try { const r = await call('/api/devices/remove', { deviceId: id }, true); S.list = r.devices || S.list; emit(); return true; }
    catch (e) { fail(e); return false; }
  };
  S.logout = function () {
    try {
      const t = token || loadToken(), u = baseUrl();
      if (t && u) fetch(u + '/api/logout', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t.token, 'X-Stark-Key': t.key }, body: '{}' }).catch(() => {});
    } catch (_) {}
    dropToken();
  };
  S.setUrl = async function (raw) {
    const u = normalizeUrl(raw); if (!u) return { ok: false, reason: 'bad-url' };
    try {
      const prev = baseUrl();
      const r = await (async () => { const f = await fetch(u + '/api/ping', { cache: 'no-store', signal: (window.AbortSignal && AbortSignal.timeout) ? AbortSignal.timeout(8000) : undefined }); return f.json(); })();
      if (!r || !r.ok) return { ok: false, reason: 'not-stark' };
      ls.setItem(URL_KEY, u);
      if (prev !== u) { dropToken(); started = ''; meta = null; }
      return { ok: true, url: u };
    } catch (_) { return { ok: false, reason: 'unreachable' }; }
  };
  S.disconnect = function () {
    S.logout(); try { ls.setItem(URL_KEY, window.STARK_CONFIG && window.STARK_CONFIG.syncUrl ? '-' : ''); if (!(window.STARK_CONFIG && window.STARK_CONFIG.syncUrl)) ls.removeItem(URL_KEY); } catch (_) {}
    clearInterval(poll); clearInterval(watch); started = ''; meta = null; tracking = false; S.status = 'off'; S.list = []; emit();
  };
  window.StarkSync = S;

  /* ---------- Settings UI ---------- */
  const el = id => document.getElementById(id);
  const when = t => (typeof ago === 'function' ? ago(t) : '');
  function renderStatus() {
    const st = el('syncStatus'), wh = el('syncWhen'); if (!st) return;
    const u = el('syncUrl'); if (u && document.activeElement !== u) u.value = baseUrl();
    let text = 'Not set up', ok = false, w = 0;
    if (baseUrl()) {
      if (S.status === 'ok') { text = 'Synced'; ok = true; w = 1; }
      else if (S.status === 'offline') { text = 'Offline — changes are kept on this device and sync later'; if (S.lastOk) w = 1; }
      else if (S.status === 'error') text = S.error === 'no-encryption-key' ? 'Sync paused: sign out and in again (needs https, localhost or the desktop app)' : 'Could not sign in to the sync server';
      else text = (ACTIVE_USER && AC() && AC().isMaster && AC().isMaster()) ? 'The master account is not synced' : 'Connecting…';
    }
    st.textContent = text;
    if (wh) { wh.textContent = ''; if (w) { const a = document.createElement('span'), b = document.createElement('span'); a.textContent = 'last sync'; b.textContent = when(S.lastOk); wh.appendChild(a); wh.appendChild(document.createTextNode(' ')); wh.appendChild(b); } }
    const row = el('syncRow'); if (row) row.className = 'acctMsg' + (ok ? ' ok' : '');
  }
  S.onChange(() => { const d = el('detDevices'); if (d && d.open && window.starkRenderDevices) window.starkRenderDevices(); });
  window.starkSyncConnect = async function () {
    const st = el('syncStatus'), row = el('syncRow'), raw = (el('syncUrl') || {}).value || '';
    if (!raw.trim()) { if (st) st.textContent = 'Enter the sync server address first.'; return; }
    if (st) st.textContent = 'Connecting…'; if (el('syncWhen')) el('syncWhen').textContent = '';
    const r = await S.setUrl(raw);
    if (!r.ok) { if (row) row.className = 'acctMsg'; if (st) st.textContent = r.reason === 'bad-url' ? 'That address is not valid.' : (r.reason === 'not-stark' ? 'That address is not a STARK sync server.' : 'Could not reach that address. Check that the sync server is running and reachable from this device.'); return; }
    S.start(); renderStatus();
  };
  window.starkSyncNow = function () { if (!baseUrl()) { renderStatus(); return; } if (!started) S.start(); else { S.status = S.status === 'ok' ? 'ok' : 'connecting'; S.syncNow(); } };
  window.starkSyncDisconnect = function () { S.disconnect(); };
  { const cb = el('syncSecrets'); if (cb) { cb.checked = secretsOn(); cb.addEventListener('change', () => { try { ls.setItem(SECRETS_KEY, cb.checked ? '1' : '0'); } catch (_) {} if (cb.checked && meta) { SECRET.forEach(k => { if (ls.getItem(k) != null) meta.dirty[k] = now(); }); metaSave(); schedule(500); } }); } }
  renderStatus();
  if (enabled()) S.start();                 // the app opened already signed in (page reload): this script loads after stark.js has shown it

  /* ---------- opened from the sync server itself? then connect by itself ---------- */
  (async function auto() {
    try {
      if (baseUrl() || ls.getItem(URL_KEY) === '-' || !/^https?:$/.test(location.protocol)) return;
      const f = await fetch('/api/ping', { cache: 'no-store' }); if (!f.ok) return;
      const j = await f.json(); if (!j || !j.ok || j.name !== 'STARK sync') return;
      ls.setItem(URL_KEY, location.origin); renderStatus(); if (enabled()) S.start();
    } catch (_) {}
  })();
})();

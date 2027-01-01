/* =====================================================================
   STARK AI — INTERFACE LANGUAGE
   Settings → "Interface language (whole screen)":
   - every label, button, heading, placeholder and message is shown in that language
     (Tamil and Hindi are built in and work offline at once; any other language is
      translated the first time you pick it and then saved on this device for offline use)
   - what you type in Tasks / Schedule / Notes (or ask STARK to store) is translated
     into that language and shown on screen; the original text is kept
   Loaded after i18n-data.js and stark.js.
   ===================================================================== */
const I18N_KEY = 'starkUiLang';
const I18N_CACHE_KEY = 'starkI18nCache';      // { "ta-IN": { "English text": "translation" } }
const I18N_UCACHE_KEY = 'starkUserTrCache';   // { "ta-IN": { "typed text": "translation" } }
const I18N_ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
const i18nNorm = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

/* ---------- language state ---------- */
function uiLang() { let c = ''; try { c = REAL_LS.getItem(I18N_KEY) || ''; } catch (_) {} return STARK_LANGS.some(l => l.code === c) ? c : 'en-IN'; }
function uiBase(c) { return String(c || uiLang()).split('-')[0].toLowerCase(); }
function uiLangName(c) { const code = c || uiLang(); return (STARK_LANGS.find(l => l.code === code) || STARK_LANGS[0]).name; }
function uiLocale() { return uiLang(); }
const uiIsEnglish = c => uiBase(c) === 'en';

/* ---------- caches ---------- */
let __ic = null, __uc = null;
function icLoad() { if (!__ic) { try { __ic = JSON.parse(REAL_LS.getItem(I18N_CACHE_KEY) || '{}') || {}; } catch (_) { __ic = {}; } } return __ic; }
function icSave() { try { REAL_LS.setItem(I18N_CACHE_KEY, JSON.stringify(__ic)); } catch (_) {} }
function ucLoad() { if (!__uc) { try { __uc = JSON.parse(REAL_LS.getItem(I18N_UCACHE_KEY) || '{}') || {}; } catch (_) { __uc = {}; } } return __uc; }
function ucSave() {
  try { REAL_LS.setItem(I18N_UCACHE_KEY, JSON.stringify(__uc)); }
  catch (_) { Object.keys(__uc).forEach(k => { const e = Object.keys(__uc[k]); e.slice(0, Math.ceil(e.length / 2)).forEach(x => delete __uc[k][x]); }); try { REAL_LS.setItem(I18N_UCACHE_KEY, JSON.stringify(__uc)); } catch (_) {} }
}

/* ---------- lookup: built-in table, saved translations, and "… {0} …" templates ---------- */
const I18N_PATS = [];
(function () {
  Object.keys(I18N_STATIC.ta).forEach(k => {
    if (!/\{\d\}/.test(k)) return;
    I18N_PATS.push({ key: k, re: new RegExp('^' + k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.+?)') + '$') });
  });
})();
function i18nGet(src, lang) {
  const b = uiBase(lang); if (b === 'en') return null;
  const st = I18N_STATIC[b], c = icLoad()[lang || uiLang()];
  if (st && st[src] !== undefined) return st[src];
  if (c && c[src] !== undefined) return c[src];
  for (const p of I18N_PATS) {
    const m = p.re.exec(src); if (!m) continue;
    const tpl = (st && st[p.key]) || (c && c[p.key]); if (!tpl) continue;
    return tpl.replace(/\{(\d)\}/g, (_, i) => m[+i + 1]);
  }
  return null;
}

/* ---------- the screen: translate text and attributes, keep the English original ---------- */
const I18N_TEXT = new WeakMap(), I18N_ATT = new WeakMap();
let I18N_MO = null;
const i18nSkip = el => !el || !!el.closest('script,style,textarea,.msg,#toast,#langSelect,#uiLangSelect,#chatLangSelect,[data-no-i18n]');
function i18nTextNode(n) {
  const lang = uiLang();
  let rec = I18N_TEXT.get(n); const cur = n.nodeValue;
  if (rec && cur !== rec.shown) rec = null;                    // the app wrote new text: that is the new original
  if (!rec && uiIsEnglish(lang)) return;
  if (i18nSkip(n.parentElement)) return;
  const orig = rec ? rec.orig : cur, core = i18nNorm(orig);
  if (!core) return;
  let out = orig;
  if (!uiIsEnglish(lang)) {
    const t = i18nGet(core, lang);
    if (t != null) out = (orig.match(/^\s*/)[0]) + t + (orig.match(/\s*$/)[0]);
  }
  if (out !== cur) n.nodeValue = out;
  I18N_TEXT.set(n, { orig, shown: out });
}
function i18nAttrs(el) {
  if (!el.getAttribute) return;
  const lang = uiLang();
  let rec = I18N_ATT.get(el);
  for (const a of I18N_ATTRS) {
    const cur = el.getAttribute(a); if (cur == null) continue;
    let r = rec && rec[a]; if (r && cur !== r.shown) r = null;
    if (!r && uiIsEnglish(lang)) continue;
    if (i18nSkip(el)) continue;
    const orig = r ? r.orig : cur, core = i18nNorm(orig);
    let out = orig;
    if (!uiIsEnglish(lang) && core) { const t = i18nGet(core, lang); if (t != null) out = t; }
    if (out !== cur) el.setAttribute(a, out);
    (rec = rec || {})[a] = { orig, shown: out };
  }
  if (rec) I18N_ATT.set(el, rec);
}
function i18nWalk(root) {
  if (!root) return;
  if (root.nodeType === 3) { i18nTextNode(root); return; }
  if (root.nodeType !== 1) return;
  i18nAttrs(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let n; while ((n = w.nextNode())) { if (n.nodeType === 3) i18nTextNode(n); else i18nAttrs(n); }
}
function i18nApplyAll() {
  if (I18N_MO) I18N_MO.disconnect();
  try { i18nWalk(document.body); } finally { i18nObserve(); }
  document.documentElement.lang = uiBase();
  i18nLayout();
  try { if (window.starkCalcRelang) window.starkCalcRelang(); } catch (_) {}
}
/* ---------- left panel + screen layout for every language ---------- */
const I18N_RTL = new Set(['ar', 'he', 'fa', 'ur', 'ps', 'sd', 'ug', 'yi', 'dv', 'ckb']);
function i18nLayout() {
  try { document.documentElement.dir = I18N_RTL.has(uiBase()) ? 'rtl' : 'ltr'; } catch (_) {}
  try {                                                                  // tooltip = translated label (the panel shows icons only on narrow screens)
    document.querySelectorAll('aside.left .nav').forEach(n => {
      const sp = n.querySelector('span'), txt = sp ? i18nNorm(sp.textContent) : '';
      if (txt && n.getAttribute('title') !== txt) n.setAttribute('title', txt);
    });
  } catch (_) {}
}
(function () {
  const left = document.querySelector('aside.left'); if (!left) return;
  new MutationObserver(() => i18nLayout()).observe(left, { childList: true, subtree: true, characterData: true });
})();
function i18nObserve() {
  if (!I18N_MO) {
    I18N_MO = new MutationObserver(muts => {
      I18N_MO.disconnect();
      try {
        muts.forEach(m => {
          if (m.type === 'childList') m.addedNodes.forEach(i18nWalk);
          else if (m.type === 'characterData') i18nTextNode(m.target);
          else if (m.type === 'attributes') i18nAttrs(m.target);
        });
      } finally { I18N_MO.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: I18N_ATTRS }); }
    });
  }
  I18N_MO.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: I18N_ATTRS });
}

/* ---------- getting translations from the internet (only when a language is not built in) ---------- */
async function i18nChat(system, user) {
  const key = STORE.getItem('starkApiKey') || '';
  if (!key) throw new Error('no key');
  const provider = STORE.getItem('starkProvider') || 'openai';
  const defaults = providerDefaults[provider] || providerDefaults.openai;
  const model = STORE.getItem('starkModel') || defaults.model;
  let url, headers, body;
  if (provider === 'gemini') {
    url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key);
    headers = { 'Content-Type': 'application/json' };
    body = { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { temperature: 0 } };
  } else if (provider === 'anthropic') {
    url = 'https://api.anthropic.com/v1/messages';
    headers = { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' };
    body = { model, max_tokens: 4000, temperature: 0, system, messages: [{ role: 'user', content: user }] };
  } else {
    const base = (STORE.getItem('starkApiBaseUrl') || defaults.baseUrl || '').replace(/\/+$/, '');
    if (!base) throw new Error('no base url');
    url = base.endsWith('/chat/completions') ? base : base + '/chat/completions';
    headers = { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key };
    body = { model, temperature: 0, max_tokens: 4000, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] };
  }
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 45000);
  try {
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: ctl.signal });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((d.error && d.error.message) || ('HTTP ' + res.status));
    const out = provider === 'gemini' ? ((d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || []).map(p => p.text || '').join('')
      : provider === 'anthropic' ? (d.content || []).filter(b => b.type === 'text').map(b => b.text).join('')
      : (d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '';
    if (!out) throw new Error('empty');
    return out;
  } finally { clearTimeout(to); }
}
function i18nParseArray(raw) {
  let t = String(raw || '').replace(/```(?:json)?/gi, '');
  const a = t.indexOf('['), b = t.lastIndexOf(']'); if (a < 0 || b <= a) return null;
  try { const v = JSON.parse(t.slice(a, b + 1)); return Array.isArray(v) ? v : null; } catch (_) { return null; }
}
async function i18nLLMBatch(texts, lang, mode) {
  const name = uiLangName(lang);
  const sys = mode === 'ui'
    ? 'You translate the user-interface strings of a personal-assistant app from English to ' + name + '. Keep emoji, symbols, numbers and placeholders such as {0} and {1} exactly as they are. Use natural, short wording. Reply with ONLY a JSON array of ' + texts.length + ' strings in the same order — no explanations.'
    : 'Translate each text into ' + name + '. If a text is already written in ' + name + ', return it unchanged. Keep names, numbers and times (for example 7:30 AM) as they are. Reply with ONLY a JSON array of ' + texts.length + ' strings in the same order — no explanations.';
  const arr = i18nParseArray(await i18nChat(sys, JSON.stringify(texts)));
  if (!arr || arr.length !== texts.length) throw new Error('bad format');
  return arr.map(x => String(x == null ? '' : x));
}
async function i18nMyMemory(text, lang, src) {
  const b = uiBase(lang), tgt = ({ zh: 'zh-CN', pt: 'pt-BR' })[b] || b;
  const r = await fetch('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text.slice(0, 450)) + '&langpair=' + encodeURIComponent((src || 'en') + '|' + tgt));
  const j = await r.json(), t = j && j.responseData && j.responseData.translatedText;
  if (!t || Number(j.responseStatus) !== 200 || /MYMEMORY WARNING|INVALID|PLEASE SELECT/i.test(t)) throw new Error('mymemory');
  return t;
}
async function i18nTranslateBatch(texts, lang, mode) {
  try { return await i18nLLMBatch(texts, lang, mode); }
  catch (_) {
    const out = [];
    for (const t of texts) { try { out.push(await i18nMyMemory(t, lang, mode === 'ui' ? 'en' : 'Autodetect')); } catch (e) { out.push(''); } }
    return out;
  }
}

/* ---------- translate the interface for a language that is not built in ---------- */
function i18nCollect() {
  // fixed lists only (page text, app messages, built-in table) — never live values such as the clock, names or your own data
  const set = new Set();
  [].concat(I18N_HTML, I18N_DYNAMIC, Object.keys(I18N_STATIC.ta)).forEach(x => { const t = i18nNorm(x); if (t.length >= 2 && /\p{L}/u.test(t)) set.add(t); });
  return Array.from(set);
}
const __uiBusy = {};
async function i18nEnsureUI(lang) {
  lang = lang || uiLang();
  if (uiIsEnglish(lang) || __uiBusy[lang]) return;
  const miss = i18nCollect().filter(s => i18nGet(s, lang) === null);
  if (!miss.length) return;
  if (!starkIsOnline()) { try { showToast('Offline — this language will appear as soon as you are online'); } catch (_) {} return; }
  __uiBusy[lang] = true;
  try {
    const cache = icLoad(); cache[lang] = cache[lang] || {};
    for (let i = 0; i < miss.length; i += 30) {
      const chunk = miss.slice(i, i + 30);
      const out = await i18nTranslateBatch(chunk, lang, 'ui');
      chunk.forEach((s, k) => { if (out[k]) cache[lang][s] = out[k]; });
      icSave();
      if (uiLang() === lang) i18nApplyAll(); else break;
    }
  } finally { __uiBusy[lang] = false; }
}
(function () {   // toasts / messages: translate from the dictionary before they are shown
  const _st = showToast;
  showToast = function (t) {
    try { if (!uiIsEnglish()) { const x = i18nGet(i18nNorm(t), uiLang()); if (x != null) t = x; } } catch (_) {}
    return _st.call(this, t);
  };
})();

/* ---------- what you type: translate it into the interface language ---------- */
const I18N_SCRIPTS = { ta: /[\u0B80-\u0BFF]/g, hi: /[\u0900-\u097F]/g, mr: /[\u0900-\u097F]/g, ml: /[\u0D00-\u0D7F]/g, te: /[\u0C00-\u0C7F]/g, kn: /[\u0C80-\u0CFF]/g, bn: /[\u0980-\u09FF]/g, gu: /[\u0A80-\u0AFF]/g, pa: /[\u0A00-\u0A7F]/g, ur: /[\u0600-\u06FF]/g, ar: /[\u0600-\u06FF]/g, ru: /[\u0400-\u04FF]/g, zh: /[\u4E00-\u9FFF]/g, ja: /[\u3040-\u30FF\u4E00-\u9FFF]/g, ko: /[\uAC00-\uD7AF]/g, th: /[\u0E00-\u0E7F]/g };
function i18nNeeds(text, base) {
  text = String(text || '').trim();
  if (!text || !/\p{L}/u.test(text)) return false;
  const re = I18N_SCRIPTS[base];
  if (re) { const letters = (text.match(/\p{L}/gu) || []).length, hits = (text.match(re) || []).length; return hits / Math.max(1, letters) < 0.5; }
  if (base === 'en') return /[^\u0000-\u024F\s\d\p{P}\p{S}]/u.test(text);     // English screen: translate text typed in another script
  return true;
}
function ucGet(lang, text) { const c = ucLoad()[lang]; return c && c[text] !== undefined ? c[text] : null; }
function ucPut(lang, text, tr) { const u = ucLoad(); (u[lang] = u[lang] || {})[text] = tr; }
let __usTimer = null, __usBusy = false, __usAgain = false, __usApplying = false;
function i18nScheduleSync(ms) { clearTimeout(__usTimer); __usTimer = setTimeout(i18nSyncUserData, ms || 1200); }
async function i18nSyncUserData() {
  if (__usBusy) { __usAgain = true; return; }
  if (typeof tasks === 'undefined' || typeof schedule === 'undefined' || typeof quickNotes === 'undefined') return;
  __usBusy = true;
  try {
    const lang = uiLang(), base = uiBase(lang);
    const busyEditing = (typeof editingTask !== 'undefined' && editingTask >= 0) || (document.activeElement && document.activeElement.closest && document.activeElement.closest('.noteItem,#schedText,#modal'));
    if (busyEditing) { i18nScheduleSync(2500); return; }
    let changed = false; const jobs = [];
    const add = (item, f) => {
      if (!item) return;
      const cur = String(item[f] == null ? '' : item[f]); if (!cur.trim()) return;
      let m = item.i18n && item.i18n[f];
      if (!m && !i18nNeeds(cur, base)) return;                           // nothing to do: leave the item untouched
      if (!m) { item.i18n = item.i18n || {}; m = item.i18n[f] = { o: cur, s: cur, l: '' }; }
      if (cur !== m.s) { m.o = cur; m.s = cur; m.l = ''; }               // you typed / edited it: remember what you typed
      if (m.l === lang) return;
      if (!i18nNeeds(m.o, base)) { if (cur !== m.o) item[f] = m.o; m.s = m.o; m.l = lang; changed = true; return; }
      const sd = (I18N_STATIC[base] || {})[i18nNorm(m.o)];
      if (sd) { item[f] = sd; m.s = sd; m.l = lang; changed = true; return; }
      const c = ucGet(lang, m.o);
      if (c) { item[f] = c; m.s = c; m.l = lang; changed = true; return; }
      jobs.push({ item, f, m });
    };
    tasks.forEach(t => add(t, 'text'));
    schedule.forEach(s => add(s, 'text'));
    quickNotes.forEach(n => { add(n, 'title'); add(n, 'body'); });
    if (jobs.length && starkIsOnline()) {
      const uniq = Array.from(new Set(jobs.map(j => j.m.o)));
      const short = uniq.filter(t => t.length <= 1200), long = uniq.filter(t => t.length > 1200);
      const results = {};
      for (let i = 0; i < short.length; i += 20) {
        const chunk = short.slice(i, i + 20), out = await i18nTranslateBatch(chunk, lang, 'user');
        chunk.forEach((t, k) => { if (out[k]) results[t] = out[k]; });
      }
      for (const t of long) { const out = await i18nTranslateBatch([t], lang, 'user'); if (out[0]) results[t] = out[0]; }
      if (uiLang() !== lang) return;                                      // language changed meanwhile: a new pass will run
      jobs.forEach(j => {
        const tr = results[j.m.o]; if (!tr) return;
        if (String(j.item[j.f] == null ? '' : j.item[j.f]) !== j.m.s) return;   // edited while translating
        j.item[j.f] = tr; j.m.s = tr; j.m.l = lang; ucPut(lang, j.m.o, tr); changed = true;
      });
      ucSave();
    }
    if (changed) {
      try { STORE.setItem('starkTasks', JSON.stringify(tasks)); } catch (_) {}
      try { STORE.setItem('starkSchedule', JSON.stringify(schedule)); } catch (_) {}
      try { persistQuickNotes(); } catch (_) {}
      __usApplying = true;
      try { renderTasks(); renderSchedule(); renderQuickNotes(); } finally { __usApplying = false; }
    }
  } catch (_) { /* offline or service busy: tried again later */ }
  finally { __usBusy = false; if (__usAgain) { __usAgain = false; i18nScheduleSync(600); } }
}
['renderTasks', 'renderSchedule', 'renderQuickNotes'].forEach(nm => {
  const f = window[nm]; if (typeof f !== 'function') return;
  window[nm] = function () { const r = f.apply(this, arguments); if (!__usApplying) i18nScheduleSync(1500); return r; };
});
window.addEventListener('online', () => { setTimeout(() => { i18nEnsureUI(); i18nScheduleSync(300); }, 1500); });

/* ---------- Settings box + switching ---------- */
function i18nSetLang(code) {
  if (!STARK_LANGS.some(l => l.code === code)) return false;
  try { starkChatLang(); } catch (_) {}   // pin the chat language before the screen language changes
  try { REAL_LS.setItem(I18N_KEY, code); } catch (_) {}
  const sel = document.getElementById('uiLangSelect'); if (sel) sel.value = code;
  try { if (typeof starkLangSummary === 'function') starkLangSummary(); } catch (_) {}
  try { starkShowChatLang(); } catch (_) {}
  i18nApplyAll();
  try { updateClock(); } catch (_) {}
  i18nEnsureUI(code);
  i18nScheduleSync(150);
  try { showToast('Interface language: ' + uiLangName(code)); } catch (_) {}
  return true;
}
(function initI18n() {
  const sel = document.getElementById('uiLangSelect');
  if (sel) {
    sel.innerHTML = STARK_LANGS.map(l => '<option value="' + l.code + '">' + (typeof starkLangLabel === 'function' ? starkLangLabel(l) : l.name) + '</option>').join('');
    sel.value = uiLang();
    sel.addEventListener('change', e => i18nSetLang(e.target.value));
  }
  i18nApplyAll();
  try { updateClock(); } catch (_) {}
  setTimeout(() => { i18nEnsureUI(); i18nScheduleSync(800); }, 1200);
})();

/* dialogs (confirm / alert) speak the screen language too */
(function () {
  const oc = window.confirm.bind(window), oa = window.alert.bind(window);
  const tr = m => { try { const l = uiLang(); if (uiBase(l) === 'en') return m; const r = i18nGet(String(m), l); return r || m; } catch (_) { return m; } };
  window.confirm = m => oc(tr(m)); window.alert = m => oa(tr(m));
})();

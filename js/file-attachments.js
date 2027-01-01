/* =====================================================================
   STARK AI — ATTACHMENTS · CAMERA · PHOTO EDITOR
   - "+" button (left of the chat bar): photos / videos / documents / camera
   - Camera: take photos or record videos and feed them straight to the chat
   - Photo editor: rotate, flip, crop, brightness, contrast, filters
   - Files are read in the browser. Photos and video frames are sent to the
     AI as images, documents are sent as text (PDF natively for Gemini/Claude).
   Loaded after stark.js (uses its STORE, history, systemPrompt, addMsg ...).
   ===================================================================== */
const ATT = { list: [], seq: 0 };
const ATT_MAX_FILES = 10;
const ATT_TEXT_EXT = new Set(['txt','md','markdown','csv','tsv','json','xml','html','htm','css','js','mjs','ts','tsx','jsx','py','java','c','cpp','h','cs','go','rs','rb','php','sh','bat','ps1','sql','yaml','yml','ini','log','vb','kt','swift','tex']);
const attById = id => document.getElementById(id);
const attEsc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function attToast(m) { try { showToast(m); } catch (_) { console.log(m); } }
function attFind(id) { return ATT.list.find(a => a.id === Number(id)); }
window.attPending = function () { return ATT.list.length > 0; };

/* ---------- permission help (used by the voice code too) ---------- */
function permHelp(what) {
  if (location.protocol === 'chrome-extension:') {
    try { chrome.tabs.create({ url: chrome.runtime.getURL('permissions.html') }); } catch (_) {}
    return 'The ' + what + ' is blocked. I opened the STARK permissions page — click Allow there, then come back.';
  }
  return 'The ' + what + ' is blocked for this app. Open the window menu (⋮ or ⓘ in the title bar) → Site settings → set ' + what + ' to Allow, then try again.';
}
window.permHelp = permHelp;

/* ---------- menu ---------- */
function attToggleMenu() { const m = attById('attachMenu'); if (m) m.hidden = !m.hidden; }
function attPick(kind) {
  const m = attById('attachMenu'); if (m) m.hidden = true;
  if (kind === 'media') attById('fileMedia').click();
  else if (kind === 'doc') attById('fileDoc').click();
  else if (kind === 'photo') camOpen('photo');
  else if (kind === 'video') camOpen('video');
}
function attFilesChosen(el) { const files = Array.from(el.files || []); el.value = ''; attAddFiles(files); }
document.addEventListener('click', e => {
  const m = attById('attachMenu');
  if (m && !m.hidden && !(e.target.closest && e.target.closest('#attachMenu,#attachBtn'))) m.hidden = true;
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const m = attById('attachMenu'); if (m) m.hidden = true;
  if (attById('camModal') && !attById('camModal').hidden) camClose();
  if (attById('iedModal') && !attById('iedModal').hidden) iedClose();
});
/* paste a picture / drop files on the chat */
document.addEventListener('paste', e => {
  const files = Array.from((e.clipboardData && e.clipboardData.files) || []);
  if (files.length && e.target.closest && e.target.closest('.chat')) { e.preventDefault(); attAddFiles(files); }
});
(function () {
  const chat = document.querySelector('.chat'); if (!chat) return;
  chat.addEventListener('dragover', e => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault(); });
  chat.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); attAddFiles(Array.from(e.dataTransfer.files)); } });
})();

/* ---------- file intake ---------- */
function attKind(f) {
  const t = f.type || '', n = (f.name || '').toLowerCase();
  if (t.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|heic|avif)$/.test(n)) return 'image';
  if (t.startsWith('video/') || /\.(mp4|mov|webm|mkv|avi|m4v)$/.test(n)) return 'video';
  return 'doc';
}
async function attAddFiles(files) {
  for (const f of files) {
    if (ATT.list.length >= ATT_MAX_FILES) { attToast('Up to ' + ATT_MAX_FILES + ' attachments per message.'); break; }
    const kind = attKind(f);
    if (f.size > (kind === 'video' ? 600e6 : 30e6)) { attToast((f.name || 'File') + ' is too large.'); continue; }
    const a = { id: ++ATT.seq, kind, name: f.name || ('file-' + ATT.seq), size: f.size, mime: f.type || '', blob: f, ready: false, thumb: '', dataUrl: '', frames: [], text: '' };
    ATT.list.push(a);
    attRender();
    attProcess(a).then(() => { a.ready = true; attRender(); })
      .catch(err => { ATT.list = ATT.list.filter(x => x !== a); attRender(); attToast(a.name + ': ' + ((err && err.message) || 'could not be read')); });
  }
}
async function attProcess(a) {
  if (a.kind === 'image') {
    const img = await attLoadImage(a.blob);
    a.dataUrl = attScale(img, 1568, 0.85);
    a.thumb = attScale(img, 120, 0.7);
  } else if (a.kind === 'video') {
    const r = await attVideoFrames(a.blob, 6, 768, a.blob.__dur);
    a.frames = r.frames; a.duration = r.dur;
    a.thumb = await attThumb(r.frames[0], 120);
  } else {
    await attReadDoc(a);
  }
}
async function attLoadImage(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image(); img.src = url;
    try { await img.decode(); } catch (_) { throw new Error('This image format cannot be opened (try JPG or PNG).'); }
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}
function attScale(img, max, q) {
  const w0 = img.naturalWidth || img.width, h0 = img.naturalHeight || img.height;
  const r = Math.min(1, max / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * r)), h = Math.max(1, Math.round(h0 * r));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
  return c.toDataURL('image/jpeg', q);
}
async function attThumb(dataUrl, max) { const img = new Image(); img.src = dataUrl; await img.decode(); return attScale(img, max, 0.7); }

/* ---------- video -> evenly spaced frames ---------- */
function attOnce(el, ev, ms) {
  return new Promise((res, rej) => {
    const h = () => { clearTimeout(t); el.removeEventListener(ev, h); res(); };
    const t = setTimeout(() => { el.removeEventListener(ev, h); rej(new Error('timeout')); }, ms || 8000);
    el.addEventListener(ev, h);
  });
}
async function attVideoFrames(blob, n, maxW, hintDur) {
  const url = URL.createObjectURL(blob);
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
  try {
    await new Promise((res, rej) => {
      v.onloadedmetadata = res;
      v.onerror = () => rej(new Error('This video format cannot be read by the browser (try MP4 or WebM).'));
      setTimeout(() => rej(new Error('The video took too long to load.')), 20000);
    });
    let dur = v.duration;
    if (!isFinite(dur) || dur <= 0) {                       // MediaRecorder files report Infinity
      if (hintDur) dur = hintDur;
      else { v.currentTime = 1e7; try { await attOnce(v, 'seeked', 8000); } catch (_) {} dur = isFinite(v.duration) ? v.duration : 0; }
    }
    if (!dur) throw new Error('Could not read the video length.');
    const vw = v.videoWidth || 640, vh = v.videoHeight || 360, r = Math.min(1, maxW / vw);
    const c = document.createElement('canvas'); c.width = Math.round(vw * r); c.height = Math.round(vh * r);
    const x = c.getContext('2d'), frames = [];
    for (let i = 0; i < n; i++) {
      v.currentTime = Math.min(Math.max(0, dur - 0.05), Math.max(0, (i + 0.5) / n * dur));
      await attOnce(v, 'seeked', 10000);
      x.drawImage(v, 0, 0, c.width, c.height);
      frames.push(c.toDataURL('image/jpeg', 0.75));
    }
    return { frames, dur };
  } finally { URL.revokeObjectURL(url); }
}

/* ---------- documents ---------- */
async function attReadDoc(a) {
  const ext = (a.name.toLowerCase().split('.').pop() || '');
  if (ext === 'pdf' || a.mime === 'application/pdf') {
    a.pdf = true;
    try { a.text = await attPdfText(await a.blob.arrayBuffer()); } catch (_) { a.text = ''; }
    return;
  }
  if (ext === 'docx') {
    a.text = await attDocxText(await a.blob.arrayBuffer());
    if (!a.text.trim()) throw new Error('No text found in this document.');
    return;
  }
  if (ATT_TEXT_EXT.has(ext) || a.mime.startsWith('text/') || a.mime === 'application/json') {
    a.text = await a.blob.text();
    if (!a.text.trim()) throw new Error('This file is empty.');
    return;
  }
  throw new Error('"' + (ext ? '.' + ext : 'this type') + '" is not supported. Use a photo, video, PDF, DOCX, TXT, CSV, JSON or a code file (export Excel/PowerPoint as CSV/PDF).');
}
async function attInflate(u8, fmt) {
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream(fmt));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
function attLatin(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return s; }
function attA85(u8) {
  const s = attLatin(u8).replace(/^\s*<~/, '').replace(/~>[\s\S]*$/, '').replace(/\s+/g, '');
  const out = []; let g = [];
  const push = (v, n) => { const b = [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]; for (let i = 0; i < n; i++) out.push(b[i]); };
  for (const ch of s) {
    if (ch === 'z' && !g.length) { out.push(0, 0, 0, 0); continue; }
    const c = ch.charCodeAt(0) - 33; if (c < 0 || c > 84) continue;
    g.push(c);
    if (g.length === 5) { let v = 0; for (const x of g) v = v * 85 + x; push(v, 4); g = []; }
  }
  if (g.length > 1) { const n = g.length; while (g.length < 5) g.push(84); let v = 0; for (const x of g) v = v * 85 + x; push(v, n - 1); }
  return new Uint8Array(out);
}
function attPdfStr(s) {
  return s.replace(/\\([nrtbf()\\]|[0-7]{1,3}|\r?\n)/g, (m, c) => {
    if (c === 'n') return '\n'; if (c === 'r') return '\r'; if (c === 't') return '\t';
    if (c === 'b' || c === 'f') return ''; if (c === '(' || c === ')' || c === '\\') return c;
    if (/^[0-7]+$/.test(c)) return String.fromCharCode(parseInt(c, 8));
    return '';
  });
}
function attPdfContentText(t) {
  const re = /\[((?:\\.|[^\]\\])*)\]\s*TJ|\(((?:\\.|[^()\\])*)\)\s*(?:Tj|'|")|(-?\d*\.?\d+)\s+(-?\d*\.?\d+)\s+T[dD]|(?:-?\d*\.?\d+\s+){4}-?\d*\.?\d+\s+(-?\d*\.?\d+)\s+Tm|(T\*|ET)/g;
  let m, out = '', lastY = null;
  while ((m = re.exec(t))) {
    if (m[1] !== undefined) {
      const parts = /\(((?:\\.|[^()\\])*)\)|(-?\d+\.?\d*)/g; let p;
      while ((p = parts.exec(m[1]))) { if (p[1] !== undefined) out += attPdfStr(p[1]); else if (parseFloat(p[2]) < -250) out += ' '; }
    } else if (m[2] !== undefined) out += attPdfStr(m[2]);
    else if (m[4] !== undefined) out += Math.abs(parseFloat(m[4])) > 0.1 ? '\n' : ' ';
    else if (m[5] !== undefined) { const y = parseFloat(m[5]); out += (lastY !== null && Math.abs(y - lastY) > 0.1) ? '\n' : (lastY === null ? '' : ' '); lastY = y; }
    else out += '\n';
  }
  return out;
}
async function attPdfText(buf) {
  const u8 = new Uint8Array(buf), s = attLatin(u8), pages = [];
  let pos = 0;
  while (true) {
    const idx = s.indexOf('stream', pos); if (idx < 0) break;
    pos = idx + 6;
    if (s.slice(idx - 3, idx) === 'end') continue;
    let ds = idx + 6; if (s[ds] === '\r') ds++; if (s[ds] === '\n') ds++;
    const head = s.slice(Math.max(0, idx - 500), idx), dict = head.slice(Math.max(0, head.lastIndexOf('obj')));
    let end = s.indexOf('endstream', ds); if (end < 0) break;
    const lm = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(dict);
    let e2 = lm ? ds + parseInt(lm[1], 10) : end;
    if (!lm) { while (e2 > ds && (u8[e2 - 1] === 10 || u8[e2 - 1] === 13)) e2--; }
    let data = u8.subarray(ds, Math.min(e2, end));
    try {
      const fm = /\/Filter\s*(\[[^\]]*\]|\/\w+)/.exec(dict), filters = fm ? (fm[1].match(/\/\w+/g) || []) : [];
      for (const f of filters) {
        if (f === '/FlateDecode' || f === '/Fl') data = await attInflate(data, 'deflate');
        else if (f === '/ASCII85Decode' || f === '/A85') data = attA85(data);
        else throw new Error('unsupported filter');
      }
    } catch (_) { pos = end + 9; continue; }
    const t = attLatin(data);
    if (t.indexOf('BT') >= 0 && t.indexOf('ET') >= 0) pages.push(attPdfContentText(t));
    pos = end + 9;
  }
  return pages.join('\n\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
async function attDocxText(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65558); i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; } }
  if (eocd < 0) throw new Error('This is not a valid .docx file.');
  const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + el + cl;
    if (name === 'word/document.xml') {
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
      const data = u8.subarray(start, start + csize);
      const xml = new TextDecoder().decode(method === 0 ? data : await attInflate(data, 'deflate-raw'));
      return xml.replace(/<w:tab\/>/g, '\t').replace(/<w:br[^>]*\/>/g, '\n').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '')
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim();
    }
  }
  throw new Error('Could not find the text inside this .docx file.');
}

/* ---------- tray ---------- */
function attRender() {
  const tray = attById('attachTray'); if (!tray) return;
  if (!ATT.list.length) { tray.hidden = true; tray.innerHTML = ''; return; }
  tray.hidden = false;
  tray.innerHTML = ATT.list.map(a =>
    '<div class="attChip' + (a.ready ? '' : ' busy') + '" title="' + attEsc(a.name) + '">' +
    (a.thumb ? '<img src="' + a.thumb + '" alt="">' : '<span class="attIcon">' + (a.kind === 'doc' ? '📄' : '🎞') + '</span>') +
    (a.kind === 'video' && a.ready ? '<span class="attPlay">▶</span>' : '') +
    '<span class="attName">' + attEsc(a.name) + (a.ready ? '' : ' …') + '</span>' +
    (a.kind === 'image' && a.ready ? '<button type="button" data-on-click="iedOpen(' + a.id + ')" title="Edit photo">✎</button>' : '') +
    (a.ready ? '<button type="button" data-on-click="attSave(' + a.id + ')" title="Save a copy">⬇</button>' : '') +
    '<button type="button" data-on-click="attRemove(' + a.id + ')" title="Remove">✕</button></div>').join('');
}
function attRemove(id) { ATT.list = ATT.list.filter(a => a.id !== Number(id)); attRender(); }
function attDownload(blob, name) {
  const u = URL.createObjectURL(blob), l = document.createElement('a');
  l.href = u; l.download = name; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
}
async function attSave(id) {
  const a = attFind(id); if (!a) return;
  if (a.kind === 'image' && a.edited) attDownload(await (await fetch(a.dataUrl)).blob(), a.name);
  else attDownload(a.blob, a.name);
}
function attSaveReply(el) { attDownload(new Blob([el._text || ''], { type: 'text/plain' }), 'stark-reply.txt'); }

/* ---------- sending ---------- */
async function attSend(text) {
  if (ATT.list.some(a => !a.ready)) { attToast('Still preparing your files…'); return; }
  const atts = ATT.list.slice(); ATT.list = []; attRender();
  const names = atts.map(a => a.name).join(', ');
  addMsg((text ? text + '\n' : '') + '📎 ' + names, 'user');
  const bubble = document.getElementById('messages').lastElementChild;
  if (bubble) {
    const row = document.createElement('div'); row.className = 'msgThumbs';
    atts.forEach(a => { if (a.thumb) { const im = new Image(); im.src = a.thumb; im.alt = a.name; row.appendChild(im); } });
    if (row.childNodes.length) bubble.insertBefore(row, bubble.firstChild);
  }
  const st = document.getElementById('status'); if (st) st.textContent = 'ANALYSING ATTACHMENTS…';
  let reply;
  try { reply = await attAsk(text, atts); }
  catch (err) { reply = 'AI core error: ' + ((err && err.message) || err); attToast('Could not analyse the files'); }
  addMsg(reply);
  const rb = document.getElementById('messages').lastElementChild;
  if (rb && !/^AI core error/.test(reply)) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'attSaveReply'; b.textContent = '⬇ Save reply';
    b._text = reply; b.setAttribute('data-on-click', 'attSaveReply(this)'); rb.appendChild(b);
  }
  if (st) st.textContent = 'SYSTEM READY · AWAITING COMMAND';
  try { speakText(reply); } catch (_) {}
}
function attSubsample(arr, n) {
  if (arr.length <= n) return arr;
  const out = []; for (let i = 0; i < n; i++) out.push(arr[Math.round(i * (arr.length - 1) / (n - 1))]);
  return out;
}
async function attB64(blob) {
  return await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
}
async function attAsk(text, atts) {
  const key = STORE.getItem('starkApiKey') || '';
  if (!key) throw new Error('Add your API key in Settings so STARK can analyse files.');
  const provider = STORE.getItem('starkProvider') || 'openai';
  const defaults = providerDefaults[provider] || providerDefaults.openai;
  let model = STORE.getItem('starkModel') || defaults.model;
  const baseUrl = (STORE.getItem('starkApiBaseUrl') || defaults.baseUrl || '').replace(/\/+$/, '');
  const isGroq = provider !== 'gemini' && provider !== 'anthropic' && /groq\.com/.test(baseUrl);
  const nativePdf = provider === 'gemini' || provider === 'anthropic';
  if (isGroq && !/llama-4|scout|maverick|vision/i.test(model)) model = STORE.getItem('starkVisionModel') || 'meta-llama/llama-4-scout-17b-16e-instruct';
  const budget = isGroq ? 5 : (provider === 'anthropic' ? 12 : 16);

  let images = [], notes = [], pdfs = [], unreadable = [], hasVideo = false, hasImage = false, hasDoc = false;
  for (const a of atts) {
    if (a.kind === 'image') { hasImage = true; images.push({ label: a.name, url: a.dataUrl }); }
    else if (a.kind === 'video') {
      hasVideo = true;
      a.frames.forEach((f, i) => images.push({ label: a.name + ' · frame ' + (i + 1) + '/' + a.frames.length, url: f }));
      notes.push('Video "' + a.name + '" (' + Math.round(a.duration || 0) + 's): the images labelled with its name are frames sampled evenly in time order. Audio is not available.');
    } else {
      hasDoc = true;
      if (a.pdf && nativePdf && a.size <= 15e6) pdfs.push({ name: a.name, b64: await attB64(a.blob) });
      else if (a.text && a.text.length >= 20) {
        const t = a.text.length > 80000 ? a.text.slice(0, 80000) + '\n[…truncated]' : a.text;
        notes.push('--- FILE: ' + a.name + ' ---\n' + t + '\n--- END OF FILE ---');
      } else if (a.pdf) unreadable.push(a.name);
    }
  }
  if (unreadable.length) {
    if (!images.length && !pdfs.length && !notes.length) throw new Error('I could not read text from ' + unreadable.map(n => '"' + n + '"').join(', ') + ' (scanned, or uses custom fonts). Use a Gemini or Claude key to read PDFs directly, or photograph the pages.');
    notes.push('(The text of ' + unreadable.join(', ') + ' could not be extracted — tell the user to paste it, photograph the pages, or use a Gemini/Claude key.)');
  }
  if (images.length > budget) { notes.push('(Only ' + budget + ' of ' + images.length + ' images/frames fit in one request.)'); images = attSubsample(images, budget); }
  const defPrompt = hasDoc && !hasImage && !hasVideo ? 'Summarize this document.' : (hasVideo ? 'Describe what happens in this video.' : 'Describe this in detail.');
  let prompt = (text || defPrompt);
  if (images.length) prompt += '\n\nAttached images in order: ' + images.map((im, i) => (i + 1) + ') ' + im.label).join('; ') + '.';
  if (notes.length) prompt += '\n\n' + notes.join('\n\n');

  let url, headers, body;
  if (provider === 'gemini') {
    url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key);
    headers = { 'Content-Type': 'application/json' };
    const parts = [{ text: prompt }];
    images.forEach(im => parts.push({ inlineData: { mimeType: 'image/jpeg', data: im.url.split(',')[1] } }));
    pdfs.forEach(p => parts.push({ inlineData: { mimeType: 'application/pdf', data: p.b64 } }));
    const contents = history.slice(-19).map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
    contents.push({ role: 'user', parts });
    body = { systemInstruction: { parts: [{ text: systemPrompt() }] }, contents };
  } else if (provider === 'anthropic') {
    url = 'https://api.anthropic.com/v1/messages';
    headers = { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' };
    const content = [];
    images.forEach(im => content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: im.url.split(',')[1] } }));
    pdfs.forEach(p => content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: p.b64 } }));
    content.push({ type: 'text', text: prompt });
    body = { model, max_tokens: 1500, system: systemPrompt(), messages: [...history.slice(-19), { role: 'user', content }] };
  } else {
    if (!baseUrl) throw new Error('Enter an API base URL in Settings.');
    url = baseUrl.endsWith('/chat/completions') ? baseUrl : baseUrl + '/chat/completions';
    headers = { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key };
    const content = [{ type: 'text', text: prompt }];
    images.forEach(im => content.push({ type: 'image_url', image_url: { url: im.url } }));
    body = { model, messages: [{ role: 'system', content: systemPrompt() }, ...history.slice(-19), { role: 'user', content: images.length ? content : prompt }] };
  }
  let res, data;
  try {
    res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    data = await res.json().catch(() => ({}));
  } catch (e) { throw new Error('Network request failed. Check your internet connection and API settings.'); }
  if (!res.ok) {
    let msg = (data.error && data.error.message) || data.message || ('HTTP ' + res.status);
    if (/image|vision|multimodal|modal/i.test(msg)) msg += ' — pick a vision-capable model in Settings (e.g. a Llama 4, GPT-4o, Gemini or Claude model).';
    throw new Error(msg);
  }
  const reply = provider === 'gemini' ? (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts || []).map(p => p.text || '').join('')
    : provider === 'anthropic' ? (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('')
    : (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content);
  if (typeof reply !== 'string' || !reply.trim()) throw new Error('The AI returned no text. Check the model in Settings.');
  history.push({ role: 'user', content: '[Attached: ' + atts.map(a => a.name).join(', ') + '] ' + (text || defPrompt) }, { role: 'assistant', content: reply.trim() });
  history = history.slice(-60);
  try { STORE.setItem('starkHistory', JSON.stringify(history)); } catch (_) {}
  return reply.trim();
}

/* =====================================================================
   CAMERA
   ===================================================================== */
const CAM = { stream: null, rec: null, chunks: [], timer: null, t0: 0, devs: [], devId: '', facing: 'environment', recording: false, discard: false, shots: 0 };
function attBuildModals() {
  if (attById('camModal')) return;
  document.body.insertAdjacentHTML('beforeend',
    '<div class="sxModal" id="camModal" hidden><div class="sxBox camBox">' +
    '<div class="sxHead"><b>CAMERA</b><button type="button" data-on-click="camClose()" aria-label="Close">✕</button></div>' +
    '<div class="camStage"><video id="camVideo" autoplay muted playsinline></video><div id="camRec" class="camRec" hidden>● <span id="camTime">00:00</span></div><div id="camFlash" class="camFlash"></div></div>' +
    '<div id="camMsg" class="camMsg"></div>' +
    '<div class="camBtns"><button type="button" id="camSwitchBtn" data-on-click="camSwitch()" title="Switch camera">⟲</button>' +
    '<button type="button" id="camShotBtn" class="camShot" data-on-click="camShot()" title="Take photo" aria-label="Take photo"></button>' +
    '<button type="button" id="camRecBtn" class="camRecBtn" data-on-click="camRecToggle()" title="Record video" aria-label="Record video"><i></i></button>' +
    '<button type="button" class="camDone" data-on-click="camClose()">Done</button></div></div></div>' +
    '<div class="sxModal" id="iedModal" hidden><div class="sxBox iedBox">' +
    '<div class="sxHead"><b>EDIT PHOTO</b><button type="button" data-on-click="iedClose()" aria-label="Close">✕</button></div>' +
    '<div class="iedStage"><canvas id="iedCanvas"></canvas></div>' +
    '<div class="iedTools">' +
    '<div class="iedRow"><button type="button" data-on-click="iedRot(-1)">⟲ Rotate</button><button type="button" data-on-click="iedRot(1)">⟳ Rotate</button><button type="button" data-on-click="iedFlip(\'h\')">↔ Flip</button><button type="button" data-on-click="iedFlip(\'v\')">↕ Flip</button>' +
    '<select id="iedCrop" data-on-change="iedCrop(this.value)"><option value="free">Crop: none</option><option value="1:1">1 : 1</option><option value="4:3">4 : 3</option><option value="3:4">3 : 4</option><option value="16:9">16 : 9</option><option value="9:16">9 : 16</option></select></div>' +
    '<div class="iedRow"><label>Brightness <input type="range" id="iedB" min="40" max="180" value="100" data-on-input="iedSet(\'b\',this.value)"></label>' +
    '<label>Contrast <input type="range" id="iedC" min="40" max="180" value="100" data-on-input="iedSet(\'c\',this.value)"></label>' +
    '<label>Colour <input type="range" id="iedS" min="0" max="200" value="100" data-on-input="iedSet(\'s\',this.value)"></label></div>' +
    '<div class="iedRow"><button type="button" id="iedG" data-on-click="iedToggle(\'g\')">Black &amp; white</button><button type="button" id="iedSe" data-on-click="iedToggle(\'se\')">Sepia</button><button type="button" id="iedInv" data-on-click="iedToggle(\'inv\')">Invert</button><button type="button" data-on-click="iedReset()">Reset</button></div></div>' +
    '<div class="camBtns"><button type="button" class="camDone" data-on-click="iedDownload()">⬇ Download</button><button type="button" class="camDone" data-on-click="iedClose()">Cancel</button><button type="button" class="camDone primary" data-on-click="iedApply()">Use this photo</button></div></div></div>');
}
async function camOpen(mode) {
  attBuildModals();
  attById('camModal').hidden = false;
  attById('camMsg').textContent = mode === 'video' ? 'Tap the red button to record, tap again to stop.' : 'Tap the white button to take a photo.';
  CAM.shots = 0;
  await camStart();
}
async function camStart() {
  camStopTracks();
  const msg = attById('camMsg');
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg.textContent = 'This browser cannot access a camera here (it needs https or localhost).'; return; }
  try {
    const video = CAM.devId ? { deviceId: { exact: CAM.devId } } : { facingMode: CAM.facing, width: { ideal: 1280 }, height: { ideal: 720 } };
    CAM.stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
    const v = attById('camVideo'); v.srcObject = CAM.stream; try { await v.play(); } catch (_) {}
    try { CAM.devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); } catch (_) {}
  } catch (err) {
    if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) msg.textContent = permHelp('camera');
    else if (err && err.name === 'NotFoundError') msg.textContent = 'No camera was found on this device.';
    else msg.textContent = 'Could not start the camera: ' + ((err && err.message) || err);
  }
}
function camStopTracks() { if (CAM.stream) { CAM.stream.getTracks().forEach(t => t.stop()); CAM.stream = null; } }
function camSwitch() {
  if (CAM.recording) return;
  if (CAM.devs.length > 1) {
    const cur = CAM.stream && CAM.stream.getVideoTracks()[0] && CAM.stream.getVideoTracks()[0].getSettings().deviceId;
    let i = CAM.devs.findIndex(d => d.deviceId === cur); i = (i + 1) % CAM.devs.length; CAM.devId = CAM.devs[i].deviceId;
  } else { CAM.devId = ''; CAM.facing = CAM.facing === 'user' ? 'environment' : 'user'; }
  camStart();
}
function camShot() {
  const v = attById('camVideo');
  if (!CAM.stream || !v.videoWidth) { attById('camMsg').textContent = 'The camera is not ready yet.'; return; }
  const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
  const f = attById('camFlash'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 160);
  c.toBlob(b => {
    if (!b) return;
    const file = new File([b], 'photo-' + attStamp() + '.jpg', { type: 'image/jpeg' });
    attAddFiles([file]); CAM.shots++;
    attById('camMsg').textContent = '✓ Photo added (' + CAM.shots + '). Take another or tap Done.';
  }, 'image/jpeg', 0.92);
}
function attStamp() { const d = new Date(), p = n => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); }
async function camRecToggle() {
  if (CAM.recording) { CAM.rec && CAM.rec.state !== 'inactive' && CAM.rec.stop(); return; }
  if (!CAM.stream) { attById('camMsg').textContent = 'The camera is not ready yet.'; return; }
  if (!window.MediaRecorder) { attById('camMsg').textContent = 'Video recording is not supported in this browser.'; return; }
  const tracks = CAM.stream.getVideoTracks().slice();
  let micShared = false;
  try {
    if (window.starkMicAcquire) { const st = await window.starkMicAcquire(); micShared = true; st.getAudioTracks().forEach(t => tracks.push(t.clone())); }   // shared mic: no second question
    else { const a2 = await navigator.mediaDevices.getUserMedia({ audio: true }); a2.getAudioTracks().forEach(t => tracks.push(t)); }
  } catch (_) { attById('camMsg').textContent = 'Recording without sound (microphone not allowed).'; }
  const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t)) || '';
  const rec = new MediaRecorder(new MediaStream(tracks), type ? { mimeType: type } : undefined);
  CAM.rec = rec; CAM.chunks = []; CAM.discard = false;
  rec.ondataavailable = e => { if (e.data && e.data.size) CAM.chunks.push(e.data); };
  rec.onstop = () => {
    clearInterval(CAM.timer); CAM.recording = false;
    tracks.filter(t => t.kind === 'audio').forEach(t => t.stop());
    if (micShared && window.starkMicRelease) window.starkMicRelease();
    attById('camRec').hidden = true; attById('camRecBtn').classList.remove('on');
    if (CAM.discard || !CAM.chunks.length) return;
    const mime = (rec.mimeType || 'video/webm').split(';')[0], ext = mime.includes('mp4') ? 'mp4' : 'webm';
    const file = new File([new Blob(CAM.chunks, { type: mime })], 'video-' + attStamp() + '.' + ext, { type: mime });
    file.__dur = (Date.now() - CAM.t0) / 1000;
    attAddFiles([file]);
    attById('camMsg').textContent = '✓ Video added. Record another or tap Done.';
  };
  rec.start(1000);
  CAM.recording = true; CAM.t0 = Date.now();
  attById('camRec').hidden = false; attById('camRecBtn').classList.add('on'); attById('camMsg').textContent = 'Recording… tap the red button to stop.';
  CAM.timer = setInterval(() => {
    const s = Math.floor((Date.now() - CAM.t0) / 1000);
    attById('camTime').textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    if (s >= 180) camRecToggle();
  }, 250);
}
function camClose() {
  if (CAM.recording && CAM.rec) { CAM.discard = true; try { CAM.rec.stop(); } catch (_) {} }
  clearInterval(CAM.timer); camStopTracks();
  const m = attById('camModal'); if (m) m.hidden = true;
}

/* =====================================================================
   PHOTO EDITOR
   ===================================================================== */
let IED = null;
const iedDefaults = () => ({ id: 0, img: null, rot: 0, fh: false, fv: false, b: 100, c: 100, s: 100, g: 0, se: 0, inv: 0, crop: 'free' });
async function iedOpen(id) {
  const a = attFind(id); if (!a || a.kind !== 'image') return;
  attBuildModals();
  const img = new Image(); img.src = a.dataUrl; await img.decode();
  IED = Object.assign(iedDefaults(), { id: a.id, img });
  iedSyncControls(); attById('iedModal').hidden = false; iedDraw();
}
function iedSyncControls() {
  attById('iedB').value = IED.b; attById('iedC').value = IED.c; attById('iedS').value = IED.s; attById('iedCrop').value = IED.crop;
  [['iedG', 'g'], ['iedSe', 'se'], ['iedInv', 'inv']].forEach(p => attById(p[0]).classList.toggle('on', IED[p[1]] > 0));
}
function iedRender() {
  const w = IED.img.naturalWidth, h = IED.img.naturalHeight, odd = IED.rot % 2 !== 0, cw = odd ? h : w, ch = odd ? w : h;
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const x = c.getContext('2d');
  x.filter = 'brightness(' + IED.b + '%) contrast(' + IED.c + '%) saturate(' + IED.s + '%) grayscale(' + IED.g + '%) sepia(' + IED.se + '%) invert(' + IED.inv + '%)';
  x.translate(cw / 2, ch / 2); x.rotate(IED.rot * Math.PI / 2); x.scale(IED.fh ? -1 : 1, IED.fv ? -1 : 1); x.drawImage(IED.img, -w / 2, -h / 2);
  if (IED.crop === 'free') return c;
  const pr = IED.crop.split(':').map(Number), ar = pr[0] / pr[1];
  let tw = cw, th = Math.round(cw / ar); if (th > ch) { th = ch; tw = Math.round(ch * ar); }
  const o = document.createElement('canvas'); o.width = tw; o.height = th;
  o.getContext('2d').drawImage(c, (cw - tw) / 2, (ch - th) / 2, tw, th, 0, 0, tw, th);
  return o;
}
function iedDraw() { if (!IED) return; const r = iedRender(), cv = attById('iedCanvas'); cv.width = r.width; cv.height = r.height; cv.getContext('2d').drawImage(r, 0, 0); }
function iedSet(k, v) { if (!IED) return; IED[k] = Number(v); iedDraw(); }
function iedToggle(k) { if (!IED) return; IED[k] = IED[k] > 0 ? 0 : 100; iedSyncControls(); iedDraw(); }
function iedRot(d) { if (!IED) return; IED.rot = (IED.rot + d + 4) % 4; iedDraw(); }
function iedFlip(a) { if (!IED) return; if (a === 'h') IED.fh = !IED.fh; else IED.fv = !IED.fv; iedDraw(); }
function iedCrop(v) { if (!IED) return; IED.crop = v; iedDraw(); }
function iedReset() { if (!IED) return; IED = Object.assign(iedDefaults(), { id: IED.id, img: IED.img }); iedSyncControls(); iedDraw(); }
function iedClose() { const m = attById('iedModal'); if (m) m.hidden = true; IED = null; }
async function iedApply() {
  if (!IED) return; const a = attFind(IED.id); if (!a) { iedClose(); return; }
  const r = iedRender();
  a.dataUrl = attScale(r, 1568, 0.9); a.thumb = attScale(r, 120, 0.7); a.edited = true;
  a.name = a.name.replace(/\.[^.]+$/, '') + '.jpg';
  iedClose(); attRender(); attToast('Photo updated');
}
function iedDownload() {
  if (!IED) return;
  iedRender().toBlob(b => { if (b) attDownload(b, 'edited-photo.png'); }, 'image/png');
}

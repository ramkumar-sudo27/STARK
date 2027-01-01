// GIF89a encoder: fixed 256-colour palette, 9-bit codes with frequent clears (simple, no compression)
function gif(w, h, frames, delay) {
  const o = [], s = t => [...t].forEach(c => o.push(c.charCodeAt(0))), n = v => o.push(v & 255, v >> 8);
  s('GIF89a'); n(w); n(h); o.push(0xF7, 0, 0);
  for (let i = 0; i < 256; i++) o.push((i >> 5) * 255 / 7 | 0, (i >> 2 & 7) * 255 / 7 | 0, (i & 3) * 85);
  o.push(33, 255, 11); s('NETSCAPE2.0'); o.push(3, 1, 0, 0, 0);
  for (const px of frames) {
    o.push(33, 249, 4, 0); n(delay); o.push(0, 0, 44); n(0); n(0); n(w); n(h); o.push(0, 8);
    const d = []; let bits = 0, len = 0;
    const put = c => { bits |= c << len; len += 9; while (len >= 8) { d.push(bits & 255); bits >>= 8; len -= 8; } };
    for (let i = 0; i < w * h; i++) { if (i % 250 === 0) put(256); const p = i * 4; put((px[p] & 224) | (px[p + 1] >> 3 & 28) | px[p + 2] >> 6); }
    put(257); if (len) d.push(bits & 255);
    for (let i = 0; i < d.length; i += 255) { const k = d.slice(i, i + 255); o.push(k.length); for (const x of k) o.push(x); }
    o.push(0);
  }
  o.push(59); return new Uint8Array(o);
}

/* media tasks and permission questions, all inside the chat */
(function () {
  const mk = (t, p, props) => p.appendChild(Object.assign(document.createElement(t), props || {}));
  const bubble = text => { const d = mk('div', document.getElementById('messages'), { className: 'msg ai' }); mk('div', d, { textContent: text }); d.scrollIntoView(); return d; };
  const link = (d, blob, name) => { const u = URL.createObjectURL(blob); mk(name.endsWith('gif') ? 'img' : 'video', d, { src: u, controls: true, style: 'max-width:100%' }); mk('a', d, { href: u, download: name, textContent: '⬇ Download', style: 'display:block' }); };
  const ask = (q, yes, no) => { const d = bubble(q); ['Allow', 'Not now'].forEach((t, i) => mk('button', d, { type: 'button', textContent: t, onclick: () => { d.querySelectorAll('button').forEach(b => b.remove()); const f = i ? no : yes; if (f) f(d); } })); };
  async function image(p) {
    const d = bubble('Generating image…'), url = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(p) + '?seed=' + Date.now() % 1e6;
    try { const r = await fetch(url); if (!r.ok) throw 0; const u = URL.createObjectURL(await r.blob()); d.firstChild.textContent = p; mk('img', d, { src: u, style: 'max-width:100%' }); mk('a', d, { href: u, download: 'stark.jpg', textContent: '⬇ Download', style: 'display:block' }); }
    catch (_) { d.firstChild.textContent = 'The image service is unavailable.'; }
  }
  const frameCtx = (w, h, max) => { const c = document.createElement('canvas'), k = Math.min(1, max / w); c.width = w * k; c.height = h * k; return c.getContext('2d', { willReadFrequently: true }); };
  const grab = (x, src) => { x.drawImage(src, 0, 0, x.canvas.width, x.canvas.height); return x.getImageData(0, 0, x.canvas.width, x.canvas.height).data; };
  const makeGif = (d, x, frames) => link(d, new Blob([gif(x.canvas.width, x.canvas.height, frames, 20)], { type: 'image/gif' }), 'stark.gif');
  function pick(text) {
    const wantGif = /gif/i.test(text), range = text.match(/(\d+(?:\.\d+)?)\s*(?:s|sec|seconds)?\s*(?:to|-)\s*(\d+(?:\.\d+)?)/i);
    const fx = /black|gr[ae]y/i.test(text) ? 'grayscale(1)' : /sepia/i.test(text) ? 'sepia(1)' : /bright/i.test(text) ? 'brightness(1.3)' : 'none';
    const d = bubble(wantGif ? 'Choose a video, or several pictures.' : 'Choose the video.');
    mk('input', d, { type: 'file', multiple: true, accept: wantGif ? 'video/*,image/*' : 'video/*', onchange: async e => {
      const files = [...e.target.files]; if (!files.length) return; const out = bubble('Working…');
      try {
        if (files[0].type.startsWith('image/')) {
          let x; const fr = []; for (const f of files) { const i = await createImageBitmap(f); x = x || frameCtx(i.width, i.height, 480); x.filter = fx; fr.push(grab(x, i)); } makeGif(out, x, fr);
        } else {
          const v = document.createElement('video'); v.src = URL.createObjectURL(files[0]); v.playsInline = true;
          await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; });
          const a = range ? +range[1] : 0, b = Math.min(range ? +range[2] : wantGif ? 5 : v.duration, v.duration);
          const seek = t => new Promise(r => { v.onseeked = r; v.currentTime = t; });
          const x = frameCtx(v.videoWidth, v.videoHeight, wantGif ? 320 : 1280); x.filter = fx;
          if (wantGif) { const fr = []; for (let t = a; t < Math.min(b, a + 8); t += 0.2) { await seek(t); fr.push(grab(x, v)); } makeGif(out, x, fr); }
          else {
            await seek(a); const s = x.canvas.captureStream(30); await v.play();
            if (v.captureStream) v.captureStream().getAudioTracks().forEach(t => s.addTrack(t));
            const r = new MediaRecorder(s), parts = []; r.ondataavailable = ev => parts.push(ev.data);
            r.onstop = () => link(out, new Blob(parts, { type: r.mimeType }), r.mimeType.includes('mp4') ? 'stark.mp4' : 'stark.webm');
            r.start(); (function step() { if (v.currentTime < b && !v.ended) { x.drawImage(v, 0, 0, x.canvas.width, x.canvas.height); requestAnimationFrame(step); } else { v.pause(); r.stop(); } })();
          }
        }
        out.firstChild.textContent = 'Result (video is recorded in real time):';
      } catch (_) { out.firstChild.textContent = 'I could not process that file.'; }
    } });
  }
  const askSync = () => ask('Allow syncing your chats and data through this server?', () => { const u = document.getElementById('syncUrl'); u.value = location.origin; window.starkSyncConnect(); bubble('Sync requested.'); }, () => window.starkSyncDisconnect());
  const askPc = () => ask('Allow STARK to control the computer running the server? Approve the question on that computer too.', async () => { const u = document.getElementById('pcUrl'); u.value = 'http://' + (location.hostname || 'localhost') + ':48766'; await window.starkPcConnect(); bubble(localStorageNote()); });
  const localStorageNote = () => 'Request finished. If you approved it on the computer, control is on.';
  const askDevices = () => ask('Allow showing the devices signed in to this account?', d => { const l = document.getElementById('devList'); if (l && l.children.length) d.appendChild(l); else mk('div', d, { textContent: 'No device list yet. Allow sync first.' }); });
  const locate = () => ask('Allow STARK to read your location? It is sent to OpenStreetMap to get the place name.', () => {
    if (!navigator.geolocation) return window.addMsg('Location is not available here.');
    navigator.geolocation.getCurrentPosition(async p => {
      const { latitude: a, longitude: o } = p.coords; let place = a.toFixed(4) + ', ' + o.toFixed(4);
      try { const j = await (await fetch('https://nominatim.openstreetmap.org/reverse?format=json&lat=' + a + '&lon=' + o)).json(); place = j.display_name || place; } catch (_) {}
      window.addMsg('You are near ' + place + '.');
    }, () => window.addMsg('I could not get your location. Check the permission, and use localhost or HTTPS.'));
  });
  const send = window.sendMessage;
  window.sendMessage = function () {
    const i = document.getElementById('input'), t = i.value.trim(); let m, run;
    if ((m = t.match(/^(?:generate|create|make|draw)\s+(?:an?\s+)?(?:image|picture|photo)\s+(?:of\s+)?(.+)/i))) run = () => image(m[1]);
    else if (/^(make|create|trim|cut|edit|convert)\b.*\b(gif|video)\b/i.test(t)) run = () => pick(t);
    else if (/\b(logged|signed)[ -]?in devices\b/i.test(t)) run = askDevices;
    else if (/^(sync|connect sync)\b/i.test(t)) run = askSync;
    else if (/^(connect|pair|control)\b.*\b(pc|computer|system)\b/i.test(t)) run = askPc;
    if (/^(where am i|what(?:'s| is) my location|my (current )?location)\??$/i.test(t)) run = locate;
    const sum = !run && !(window.attPending && window.attPending()) && window.starkCalcChat && window.starkCalcChat(t);
    if (typeof sum === 'string' && sum) run = () => window.addMsg(sum);
    if (!run) return send.apply(this, arguments);
    i.value = ''; window.addMsg(t, 'user'); run();
  };
  // ask once after sign-in, only when STARK was opened from its server
  let done = false; try { done = !!localStorage.getItem('starkAsked'); } catch (_) {}
  if (!done && location.port === '8787') { const timer = setInterval(() => { if (!window.starkIsUnlocked || !window.starkIsUnlocked()) return; clearInterval(timer); try { localStorage.setItem('starkAsked', '1'); } catch (_) {} askSync(); askPc(); }, 1500); }
})();

/* End-to-end encryption for synced data: the key comes from the password and never leaves the device. */
(function () {
  const seen = new Map(), real = window.authHash, te = new TextEncoder(), td = new TextDecoder();
  window.authHash = function (pw, salt) {
    const h = real(pw, salt);
    if (!seen.has(h)) seen.set(h, real(pw, 'stark-e2e|' + salt));
    return h;
  };
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
  const un = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function key(hash) {
    if (!window.crypto || !crypto.subtle) return null;          // needs https, localhost or the desktop app
    const id = 'starkE2E:' + hash.slice(0, 24);
    let k = seen.get(hash);
    if (k) REAL_LS.setItem(id, k); else k = REAL_LS.getItem(id);
    if (!k) return null;
    return crypto.subtle.importKey('raw', Uint8Array.from(k.match(/../g), x => parseInt(x, 16)), 'AES-GCM', false, ['encrypt', 'decrypt']);
  }
  window.StarkE2E = {
    key,
    async seal(k, name, text) { const iv = crypto.getRandomValues(new Uint8Array(12)); return 'e2e1:' + b64(iv) + ':' + b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(name) }, k, te.encode(text)))); },
    async open(k, name, v) { const p = v.split(':'); return td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un(p[1]), additionalData: te.encode(name) }, k, un(p[2]))); }
  };
})();

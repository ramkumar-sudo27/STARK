/* API keys per provider. Loaded before the assistant so it picks them up. */
(function () {
  const P = { groq: ['Groq'], openai: ['OpenAI', 'https://api.openai.com/v1'], anthropic: ['Anthropic', 'https://api.anthropic.com/v1'],
    google: ['Google AI Studio', 'https://generativelanguage.googleapis.com/v1beta/openai'], azure: ['Azure OpenAI', ''],
    huggingface: ['Hugging Face', 'https://router.huggingface.co/v1'], meta: ['Meta', 'https://api.meta.ai/v1'], deepseek: ['DeepSeek', 'https://api.deepseek.com'] };
  // exactly one chat key and one search key are kept
  const read = () => {
    let s = {}; try { s = JSON.parse(localStorage.getItem('starkApi') || '{}'); } catch (_) {}
    if (s.p || s.groqKey || s.tavilyKey || s.geminiKey) {   // convert the older many-keys format
      const c = s.use && s.p && s.p[s.use] ? Object.assign({ id: s.use }, s.p[s.use]) : s.groqKey ? { id: 'groq', key: s.groqKey } : null;
      s = { chat: c, search: s.tavilyKey || '' };
      try { localStorage.setItem('starkApi', JSON.stringify(s)); } catch (_) {}
    }
    return s;
  };
  const saved = read(), cfg = window.STARK_CONFIG = Object.assign({}, window.STARK_CONFIG);
  const c = saved.chat, id = c && c.id;
  if (saved.search) cfg.tavilyKey = saved.search;
  if (id === 'groq') cfg.groqKey = c.key;
  if (id === 'google') cfg.geminiKey = c.key;
  if (c && id !== 'groq' && P[id]) {
    cfg.groqKey = c.key;   // the assistant builds Groq-style requests; they are redirected below
    const real = window.fetch.bind(window);
    window.fetch = async function (url, opt) {
      const u = String((url && url.url) || url);
      if (!u.startsWith('https://api.groq.com/')) return real(url, opt);
      // never send another provider's key to Groq
      if (!u.includes('/chat/completions') || !opt || typeof opt.body !== 'string') throw new Error('Not available with ' + P[id][0]);
      const b = JSON.parse(opt.body); b.model = c.model;
      const post = (to, headers, body) => real(to, { method: 'POST', signal: opt.signal, headers: Object.assign({ 'Content-Type': 'application/json' }, headers), body: JSON.stringify(body) });
      if (id === 'azure') return post(c.base + '/openai/v1/chat/completions', { 'api-key': c.key }, b);
      if (id !== 'anthropic') return post(c.base + '/chat/completions', { Authorization: 'Bearer ' + c.key }, b);
      const text = m => typeof m.content === 'string' ? m.content : (m.content || []).map(x => x.text || '').join('\n');
      const r = await post(c.base + '/messages', { 'x-api-key': c.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        { model: c.model, max_tokens: b.max_tokens || b.max_completion_tokens || 2048, system: b.messages.filter(m => m.role === 'system').map(text).join('\n') || undefined,
          messages: b.messages.filter(m => m.role === 'user' || m.role === 'assistant').map(m => ({ role: m.role, content: text(m) })) });
      if (!r.ok) return r;
      const j = await r.json();
      return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: j.content.map(x => x.text || '').join('') }, finish_reason: 'stop' }] }), { headers: { 'Content-Type': 'application/json' } });
    };
  }
  addEventListener('DOMContentLoaded', () => {
    const box = document.getElementById('settingsBox'); if (!box) return;
    const mk = (t, p, o) => p.appendChild(Object.assign(document.createElement(t), o || {}));
    const wrap = mk('div', box, { id: 'apiKeys' });
    const line = () => mk('small', wrap, { style: 'display:block;margin:4px 0 10px' });
    const field = (hint, type) => mk('input', wrap, { type: type || 'text', placeholder: hint, autocomplete: 'off' });
    const row = (save, remove) => { const r = mk('div', wrap, { style: 'display:flex;gap:8px;margin:8px 0' }); mk('button', r, { type: 'button', className: 'actionBtn', textContent: 'Save and use', onclick: save }); mk('button', r, { type: 'button', className: 'actionBtn delete', textContent: 'Remove', onclick: remove }); };
    const tail = k => '••••' + String(k).slice(-4);
    const keep = (s, note) => { try { localStorage.setItem('starkApi', JSON.stringify(s)); location.reload(); } catch (_) { note.textContent = 'Could not save on this device.'; } };

    mk('label', wrap, { textContent: 'Chat' });
    const now = line(), s0 = read(), env = window.STARK_CONFIG;
    now.textContent = s0.chat && P[s0.chat.id] ? 'In use: ' + P[s0.chat.id][0] + (s0.chat.model ? ', ' + s0.chat.model : '') + ', key ' + tail(s0.chat.key) : env.groqKey ? 'In use: Groq key from the setup file' : 'No chat key in use.';
    const sel = mk('select', wrap); Object.keys(P).forEach(k => mk('option', sel, { value: k, textContent: P[k][0] })); sel.value = (s0.chat && s0.chat.id) || 'groq';
    const key = field('New API key', 'password'), base = field('Endpoint, e.g. https://NAME.openai.azure.com'), model = field('Model name from your provider');
    const note = line();
    sel.onchange = () => { base.hidden = sel.value !== 'azure'; model.hidden = sel.value === 'groq'; }; sel.onchange();
    row(() => {
      const k = sel.value, n = { id: k, key: key.value.trim(), model: k === 'groq' ? '' : model.value.trim(), base: k === 'azure' ? base.value.trim().replace(/\/+$/, '') : P[k][1] || '' };
      if (!n.key || (k !== 'groq' && (!n.model || !/^https:\/\//.test(n.base)))) return note.textContent = 'Enter the key' + (k === 'groq' ? '.' : ', model name' + (k === 'azure' ? ' and https endpoint.' : '.'));
      const s = read(); s.chat = n; keep(s, note);
    }, () => { const s = read(); delete s.chat; keep(s, note); });

    mk('label', wrap, { textContent: 'Live search (Tavily)' });
    const st = line(); st.textContent = s0.search ? 'In use: Tavily, key ' + tail(s0.search) : env.tavilyKey ? 'In use: Tavily key from the setup file' : 'No search key in use.';
    const tav = field('New Tavily key', 'password'), tnote = line();
    row(() => { const v = tav.value.trim(); if (!v) return tnote.textContent = 'Enter the key.'; const s = read(); s.search = v; keep(s, tnote); }, () => { const s = read(); s.search = ''; keep(s, tnote); });
  });
})();

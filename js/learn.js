/* Learning from feedback: thumbs up / down on replies guide later answers. Saved with the account. */
(function () {
  const box = document.getElementById('messages'); if (!box) return;
  const load = () => { try { return JSON.parse(STORE.getItem('starkFeedback') || '[]'); } catch (_) { return []; } };
  new MutationObserver(list => list.forEach(m => m.addedNodes.forEach(n => {
    if (!n.classList || !n.classList.contains('ai')) return;
    const bar = document.createElement('div'); bar.style.cssText = 'display:flex;gap:6px;margin:2px 0 8px';
    [['👍', 1, 'Good reply'], ['👎', -1, 'Bad reply']].forEach(([icon, score, title]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'actionBtn'; b.textContent = icon; b.title = title;
      b.onclick = () => {
        const why = score < 0 ? (prompt('What should be different next time? (optional)') || '') : '';
        STORE.setItem('starkFeedback', JSON.stringify(load().concat({ score, why: why.slice(0, 200), reply: n.textContent.slice(0, 200) }).slice(-30)));
        bar.textContent = 'Feedback saved';
      };
      bar.appendChild(b);
    });
    n.after(bar);
  }))).observe(box, { childList: true });
  const real = window.fetch;
  window.fetch = function (url, opt) {
    const f = load(), u = String((url && url.url) || url);
    if (f.length && opt && typeof opt.body === 'string' && /api\.groq\.com.*chat/i.test(u)) {
      try {
        const body = JSON.parse(opt.body);
        if (body.messages) {
          body.messages.unshift({ role: 'system', content: 'Style feedback from this user on earlier replies. Prefer what was liked, avoid what was disliked, but stay accurate and honest:\n' + f.slice(-12).map(x => (x.score > 0 ? 'Liked: ' : 'Disliked: ') + (x.why ? x.why + ' | ' : '') + x.reply).join('\n') });
          opt = Object.assign({}, opt, { body: JSON.stringify(body) });
        }
      } catch (_) {}
    }
    return real.call(this, url, opt);
  };
})();

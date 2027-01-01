/* =====================================================================
   STARK — IN-APP DIALOGS
   Replaces the browser's confirm() / prompt() pop-ups with STARK's own themed dialog:
     starkAsk(message, { title, ok, cancel, danger })   -> Promise<boolean>
     starkPrompt(message, { value, placeholder, ok })   -> Promise<string | null>
   Works with mouse, finger and keyboard (Enter = OK, Esc = Cancel, Tab stays inside), speaks the screen language, and
   never leaves the page (so it also works in the desktop app, the extension and kiosk browsers that block pop-ups).
   ===================================================================== */
(function () {
  'use strict';
  const queue = []; let open = false;
  function show(kind, message, o) {
    return new Promise(resolve => { queue.push({ kind, message, o: o || {}, resolve }); if (!open) next(); });
  }
  function next() {
    const job = queue.shift(); if (!job) { open = false; return; }
    open = true;
    const prev = document.activeElement, o = job.o, prompt = job.kind === 'prompt';
    const wrap = document.createElement('div');
    wrap.className = 'modal show askModal'; wrap.setAttribute('role', 'alertdialog'); wrap.setAttribute('aria-modal', 'true');
    wrap.innerHTML = '<div class="modalBox askBox"><h3 class="askTitle"></h3><div class="askMsg"></div><input class="askInput" type="text" autocomplete="off" spellcheck="false" hidden><div class="askBtns"><button type="button" class="actionBtn askCancel"></button><button type="button" class="actionBtn askOk"></button></div></div>';
    const q = s => wrap.querySelector(s), title = q('.askTitle'), msg = q('.askMsg'), inp = q('.askInput'), cancel = q('.askCancel'), ok = q('.askOk');
    title.textContent = o.title || (prompt ? 'Enter a value' : (o.danger ? 'Please confirm' : 'Confirm'));
    msg.textContent = job.message;
    cancel.textContent = o.cancel || 'Cancel'; ok.textContent = o.ok || (o.danger ? 'Delete' : 'OK');
    if (o.danger) ok.classList.add('delete');
    if (prompt) { inp.hidden = false; inp.value = o.value || ''; if (o.placeholder) inp.placeholder = o.placeholder; }
    let done = false;
    function close(result) {
      if (done) return; done = true;
      document.removeEventListener('keydown', onKey, true);
      wrap.remove();
      try { if (prev && prev.focus && document.contains(prev)) prev.focus({ preventScroll: true }); } catch (_) {}
      job.resolve(result); setTimeout(next, 0);
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(prompt ? null : false); return; }
      if (e.key === 'Enter' && (prompt ? document.activeElement === inp : document.activeElement === ok)) { e.preventDefault(); e.stopPropagation(); close(prompt ? inp.value : true); return; }
      if (e.key === 'Tab') {                                                   // keep the focus inside the dialog
        const f = [inp.hidden ? null : inp, cancel, ok].filter(Boolean), i = f.indexOf(document.activeElement);
        e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
      }
    }
    cancel.addEventListener('click', () => close(prompt ? null : false));
    ok.addEventListener('click', () => close(prompt ? inp.value : true));
    wrap.addEventListener('mousedown', e => { if (e.target === wrap) close(prompt ? null : false); });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(wrap);
    // safest default focus: Cancel for deletions, the box for questions, OK otherwise
    setTimeout(() => { (prompt ? inp : (o.danger ? cancel : ok)).focus(); if (prompt) inp.select(); }, 30);
  }
  window.starkAsk = (message, o) => show('confirm', message, o);
  window.starkPrompt = (message, o) => show('prompt', message, o);
})();

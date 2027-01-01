/* On-screen problem reporter: a phone has no console, so if anything fails to start the person sees what and why. */
(function(){
  var shown=0;
  function show(msg){
    if(shown>2)return;shown++;
    try{
      var d=document.createElement('div');
      d.setAttribute('role','alert');
      d.style.cssText='position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483647;background:#3a0d12;color:#ffd7db;border:1px solid #ff6b7a;border-radius:12px;padding:10px 12px;font:12px/1.4 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.6)';
      d.textContent='STARK hit a problem: '+msg+'  — Update your browser (Chrome, Edge, Safari 16+ or Firefox) and reload. Tap to hide.';
      d.onclick=function(){d.remove();};
      (document.body||document.documentElement).appendChild(d);
    }catch(_){}
  }
  window.addEventListener('error',function(e){
    if(e&&e.target&&e.target!==window)return;   // resource errors (images) are not script problems
    show(((e&&e.message)||'unknown error')+(e&&e.lineno?' (line '+e.lineno+')':''));
  });
  window.addEventListener('unhandledrejection',function(e){var r=e&&e.reason;if(r&&/NotAllowed|Abort|permission/i.test(String(r.name||r)))return;show(String((r&&r.message)||r||'promise error'));});
  window.__starkShowProblem=show;
})();
/* STARK AI — event dispatcher.
   Replaces inline onclick/onchange/oninput/onkeydown attributes (data-on-*) so the app also runs under
   strict Content-Security-Policy (browser extension). No eval / new Function is used. */
(function () {
  'use strict';
  var CUSTOM = {
    enterEsc: function (el, e, onEnter, onEsc, arg) {
      if (e.key === 'Enter') { arg === undefined ? onEnter() : onEnter(arg); }
      if (e.key === 'Escape') { onEsc(); }
    },
    importFileThenClear: function (el) { window.starkImportFile(el.files[0], false); el.value = ''; },
    clickById: function (el, e, id) { var t = document.getElementById(id); if (t) t.click(); },
    removeClassById: function (el, e, id, cls) { var t = document.getElementById(id); if (t) t.classList.remove(cls); }
  };

  function splitArgs(str) {
    var out = [], cur = '', q = null, i, c;
    for (i = 0; i < str.length; i++) {
      c = str[i];
      if (q) { cur += c; if (c === '\\') { cur += str[++i] || ''; } else if (c === q) { q = null; } }
      else if (c === '"' || c === "'") { q = c; cur += c; }
      else if (c === ',') { out.push(cur.trim()); cur = ''; }
      else { cur += c; }
    }
    if (cur.trim() !== '' || out.length) out.push(cur.trim());
    return out;
  }
  function resolve(tok, el) {
    if (/^-?\d+(\.\d+)?$/.test(tok)) return Number(tok);
    if (tok === 'true') return true;
    if (tok === 'false') return false;
    if (tok === 'null') return null;
    if (tok === 'undefined') return undefined;
    if (tok === 'this') return el;
    if (tok === 'this.value') return el.value;
    if (tok === 'this.checked') return el.checked;
    if (tok === 'this.files[0]') return el.files && el.files[0];
    if ((tok[0] === "'" || tok[0] === '"') && tok[tok.length - 1] === tok[0])
      return tok.slice(1, -1).replace(/\\(.)/g, '$1');
    return window[tok];
  }
  function run(code, el, e) {
    var m = /^([A-Za-z_$][\w$]*)\(([\s\S]*)\)$/.exec(code.trim());
    if (!m) { console.warn('STARK: unsupported handler', code); return; }
    var args = splitArgs(m[2]).map(function (t) { return resolve(t, el); });
    if (CUSTOM[m[1]]) return CUSTOM[m[1]].apply(null, [el, e].concat(args));
    var fn = window[m[1]];
    if (typeof fn !== 'function') { console.warn('STARK: unknown handler', m[1]); return; }
    return fn.apply(el, args);
  }
  ['click', 'change', 'input', 'keydown'].forEach(function (type) {
    var attr = 'data-on-' + type;
    document.addEventListener(type, function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[' + attr + ']') : null;
      if (el) run(el.getAttribute(attr), el, e);
    });
  });
})();

/* On-screen keyboard avoidance (phones / tablets).
   When the keyboard opens it must never cover the box being typed in (password, user ID, chat bar, settings ...).
   1) --kb  = height of the keyboard (from the visual viewport), used as bottom padding of the sign-in screen and of dialogs
   2) the focused box is scrolled into the middle of what is still visible
   3) html.kbOpen is set while the keyboard is up (the bottom menu bar hides so it cannot sit on top of the keyboard) */
(function () {
  var vv = window.visualViewport, root = document.documentElement, baseH = 0, baseW = 0;
  function update() {
    var h = vv ? vv.height : window.innerHeight, w = window.innerWidth;
    if (w !== baseW) { baseW = w; baseH = h; }                       // rotated / resized: new reference height
    if (h > baseH) baseH = h;
    var kb = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
    root.style.setProperty('--kb', kb + 'px');
    root.classList.toggle('kbOpen', baseH - h > 120);
  }
  var FIELD = 'input,textarea,select,[contenteditable="true"]';
  function isText(el) {
    if (!el || !el.matches || !el.matches(FIELD)) return false;
    var t = (el.type || '').toLowerCase();
    return !(t === 'checkbox' || t === 'radio' || t === 'range' || t === 'file' || t === 'button' || t === 'submit' || t === 'color');
  }
  function reveal(el) {                                              // 'nearest' respects scroll-padding-bottom = keyboard height
    [0, 180, 420, 800].forEach(function (ms) {                       // the keyboard animates in; keep correcting until it settles
      setTimeout(function () {
        if (document.activeElement !== el) return;
        try { el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' }); } catch (_) {}
      }, ms);
    });
  }
  if (vv) { vv.addEventListener('resize', function () { update(); var a = document.activeElement; if (isText(a)) reveal(a); }); vv.addEventListener('scroll', update); }
  window.addEventListener('resize', update); window.addEventListener('orientationchange', function () { setTimeout(update, 300); });
  document.addEventListener('focusin', function (e) { if (isText(e.target)) { update(); reveal(e.target); } });
  document.addEventListener('focusout', function () { setTimeout(update, 150); });
  update();
})();

/* Tap safety net (touch screens).
   Some browsers / WebViews / touch panels deliver a finger tap (touchstart + touchend) but never turn it into a "click"
   (overlays, odd compositing layers, locked-down kiosk browsers ...). When a quick, still tap lands on a button / menu item /
   checkbox / link and no click arrives, the click is sent for it here, once. Normal browsers are unaffected: the real click
   cancels this, and a real click that arrives late is swallowed so nothing ever fires twice. */
(function () {
  var start = null, gotClick = false, synth = { el: null, t: 0 };
  var SEL = 'button,a[href],summary,label,input[type=checkbox],input[type=radio],input[type=button],input[type=submit],[data-on-click],[role=button],.nav,.tableBtn,.key,.calcTab,.chip,.send,.orb,.core';
  document.addEventListener('click', function (e) {
    if (e.isTrusted && synth.el && Date.now() - synth.t < 900 && (e.target === synth.el || synth.el.contains(e.target) || (e.target.contains && e.target.contains(synth.el)))) {
      e.stopImmediatePropagation(); e.preventDefault(); return;                 // the real click came late: we already sent one
    }
    gotClick = true;
  }, true);
  document.addEventListener('touchstart', function (e) {
    if (!e.touches || e.touches.length !== 1) { start = null; return; }
    var t = e.touches[0]; start = { x: t.clientX, y: t.clientY, at: Date.now() }; gotClick = false;
  }, { passive: true, capture: true });
  document.addEventListener('touchend', function (e) {
    var s = start; start = null; if (!s) return;
    var c = e.changedTouches && e.changedTouches[0]; if (!c) return;
    if (Math.abs(c.clientX - s.x) > 12 || Math.abs(c.clientY - s.y) > 12 || Date.now() - s.at > 600) return;   // a swipe / long press, not a tap
    var hit = document.elementFromPoint(c.clientX, c.clientY), tgt = hit && hit.closest ? hit.closest(SEL) : null;
    if (!tgt || tgt.disabled) return;
    setTimeout(function () {
      if (gotClick || !tgt.isConnected) return;
      synth = { el: tgt, t: Date.now() };
      try { tgt.click(); } catch (_) {}
    }, 400);
  }, { passive: true, capture: true });
})();

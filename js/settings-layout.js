/* arrange the Settings panel into titled sections */
addEventListener('load', () => {
  const box = document.getElementById('settingsBox'); if (!box) return;
  const head = box.querySelector(':scope > .cfgHead'), actions = box.querySelector(':scope > .modalActions');
  const blocks = [];
  [...box.children].filter(n => n !== head && n !== actions).forEach(n => {
    const starts = n.tagName === 'DETAILS' || n.id === 'apiKeys' || (n.tagName === 'DIV' && !n.className) || (n.tagName === 'LABEL' && !(n.classList.contains('chkRow')));
    if (starts || !blocks.length) blocks.push([n]); else blocks[blocks.length - 1].push(n);
  });
  const names = ['Account', 'Language', 'Voice', 'Display and location', 'API keys', 'Devices and data'], sec = {};
  names.forEach(t => { const s = document.createElement('details'); s.className = 'setSec'; s.appendChild(document.createElement('summary')).appendChild(document.createElement('h3')).textContent = t; sec[t] = s; box.insertBefore(s, actions); });
  blocks.forEach(b => {
    const n = b[0], has = q => b.some(x => x.matches(q) || x.querySelector(q)), t = n.textContent;
    let to = 'Account';
    if (n.id === 'apiKeys') to = 'API keys';
    else if (has('#uiLangSelect') || has('#chatLangSelect') || has('#langSelect')) to = 'Language';
    else if (has('#voiceGender') || /^Double clap/.test(t)) to = 'Voice';
    else if (has('#uiScaleSelect') || /^Location/.test(t)) to = 'Display and location';
    else if (has('#devList') || has('#dataFileName')) to = 'Devices and data';
    b.forEach(x => sec[to].appendChild(x));
  });
  const summary = document.getElementById('langSummary'); if (summary) sec.Language.appendChild(summary);
});

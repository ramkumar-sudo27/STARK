/* =====================================================================
   STARK CALCULATOR — the screen (Scientific · Calculus · Percentage · Units · Money · Tax & Finance · Number systems ·
   Statistics · Geometry · Date & time · Algebra), plus calculator answers in chat and voice.
   - Every visible WORD goes through T('…') so it is translated with the rest of the interface (Tamil and Hindi are built in).
   - NUMBERS are always written 0-9, and function names (sin, cos, ln …) and symbols are never translated (data-no-i18n).
   ===================================================================== */
(function () {
'use strict';
const C = window.StarkCalc;
const T = s => s;                                            // marker: collected by tools/make_i18n.py for translation
const TP = (s, ...a) => s.replace(/\{(\d)\}/g, (_, i) => a[+i]);          // templated text:  TP('In base {0}', 2)
function tr(s) {                                             // translate a finished string now (words inside result values)
  try { if (window.i18nGet && window.uiIsEnglish && !uiIsEnglish()) { const x = i18nGet(i18nNorm(s), uiLang()); if (x != null) return x; } } catch (_) {}
  return s;
}
const $c = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LS = (() => { try { return window.REAL_LS || window.localStorage; } catch (_) { return { getItem() { return null; }, setItem() {} }; } })();
const store = { get(k, d) { try { const v = LS.getItem(k); return v == null ? d : v; } catch (_) { return d; } }, set(k, v) { try { LS.setItem(k, v); } catch (_) {} } };
let angle = store.get('starkCalcAngle', 'deg');
let grouping = store.get('starkCalcGrouping', '');
if (!grouping) grouping = /-IN$/i.test((window.uiLang && uiLang()) || navigator.language || '') ? 'in' : 'intl';
let ans = 0, memory = 0, inv = false, hyp = false, activeTab = store.get('starkCalcTab', 'Scientific');
let history = []; try { history = JSON.parse(store.get('starkCalcHistory', '[]')) || []; } catch (_) { history = []; }
const G = s => C.group(s, grouping);

/* ---------- number reading ---------- */
function parseNum(str) {
  let s = String(str == null ? '' : str).trim(); if (!s) return NaN;
  s = s.replace(/%$/, '').replace(/^[₹$€£¥]/, '');
  try { const r = C.calculate(s, { angle: 'rad' }); return r.value; } catch (_) { return NaN; }
}
function need(v, label) { if (!isFinite(v)) throw new Error(TP('Please enter a valid number for “{0}”', tr(label))); return v; }

/* ---------- tool definitions ---------- */
const F = (id, label, type, def, extra) => Object.assign({ id, label, type: type || 'num', def: def == null ? '' : def }, extra || {});
const SEL = (id, label, opts, def) => F(id, label, 'select', def == null ? opts[0] : def, { opts });
const rows = (...r) => r;
const fm = (x, sig) => C.fmt(x, sig);
const R_ = (l, v, extra) => Object.assign({ l, v: typeof v === 'string' ? tr(v) : v }, extra || {});
const money = (x, dp) => G(C.money(x, 'none', dp));

const TOOLS = {
  'Calculus': [
    { id: 'deriv', title: T('Derivative'), fields: [F('f', T('Function of x'), 'text', 'x^3*sin(x)'), SEL('ord', T('Order'), ['1', '2', '3', '4', '5']), F('at', T('Value at x = (optional)'), 'num', '')],
      run(v) {
        const d = C.differentiate(v.f, 'x', +v.ord), out = [R_(T('Derivative'), d.text, { big: 1 })];
        if (String(v.at).trim() !== '') { const x = need(parseNum(v.at), T('Value at x = (optional)')); out.push(R_(T('Value at that point'), fm(C.evalNode(d.tree, { vars: { x }, angle: 'rad' })))); }
        return out;
      } },
    { id: 'integ', title: T('Integral'), fields: [F('f', T('Function of x'), 'text', 'x^2*e^x'), F('a', T('Lower limit (optional)'), 'num', ''), F('b', T('Upper limit (optional)'), 'num', '')],
      run(v) {
        const out = [], I = C.integrate(v.f, 'x');
        out.push(R_(T('Antiderivative'), I.text || T('No simple closed form found'), { big: 1 }));
        const hasA = String(v.a).trim() !== '', hasB = String(v.b).trim() !== '';
        if (hasA && hasB) {
          const a = need(parseNum(v.a), T('Lower limit (optional)')), b = need(parseNum(v.b), T('Upper limit (optional)'));
          const f = C.mkF(C.parseExpr(v.f), { angle: 'rad' });
          const val = C.integralNumeric(f, a, b);
          out.push(R_(T('Definite integral'), fm(val, 11), { big: 1 }));
          if (I.tree) { try { const Fx = C.mkF(I.tree, { angle: 'rad' }); const ex = Fx(b) - Fx(a); if (isFinite(ex) && Math.abs(ex - val) < 1e-6 * Math.max(1, Math.abs(val))) out.push(R_(T('Checked with the antiderivative'), fm(ex, 11))); } catch (_) {} }
        } else if (!I.tree) out.push(R_(T('Tip'), T('Enter both limits to get a numeric answer')));
        return out;
      } },
    { id: 'limit', title: T('Limit'), fields: [F('f', T('Function of x'), 'text', 'sin(x)/x'), F('x0', T('x approaches (number or inf)'), 'num', '0'), SEL('dir', T('From'), [T('Both sides'), T('Right (+)'), T('Left (−)')])],
      run(v) {
        const x0 = String(v.x0).trim().toLowerCase().replace('infinity', 'inf'); const xv = x0 === 'inf' || x0 === '∞' ? Infinity : (x0 === '-inf' || x0 === '-∞') ? -Infinity : need(parseNum(v.x0), T('x approaches (number or inf)'));
        const dir = v.dir === T('Right (+)') ? '+' : v.dir === T('Left (−)') ? '-' : 'both';
        return [R_(T('Limit'), C.limitOf(v.f, xv, dir).text, { big: 1 })];
      } },
    { id: 'graph', title: T('Graph'), graph: true },
    { id: 'solve', title: T('Equation solver'), fields: [F('eq', T('Equation in x'), 'text', 'x^3 - 6x^2 + 11x - 6 = 0'), F('lo', T('Search from x ='), 'num', '-10'), F('hi', T('to x ='), 'num', '10')],
      run(v) {
        const r = C.solveEquation(v.eq, need(parseNum(v.lo), T('Search from x =')), need(parseNum(v.hi), T('to x =')));
        if (r.kind === 'all') return [R_(T('Result'), T('Every x is a solution'))];
        if (r.kind === 'none') return [R_(T('Result'), T('No solution'))];
        const out = [];
        if (r.kind === 'poly') out.push(R_(T('Degree'), String(r.degree)));
        if (!r.roots.length) out.push(R_(T('Solutions'), T('None found in this range')));
        r.roots.slice(0, 30).forEach((z, i) => out.push(R_('x' + (r.roots.length > 1 ? ' ' + (i + 1) : ''), C.cfmt(z) + (z.mult > 1 ? '   (×' + z.mult + ')' : ''), { big: i === 0 })));
        if (r.kind === 'numeric') out.push(R_(T('Searched'), '[' + fm(r.lo) + ', ' + fm(r.hi) + ']'));
        return out;
      } },
    { id: 'taylor', title: T('Taylor series'), fields: [F('f', T('Function of x'), 'text', 'e^x'), F('a', T('Expand around x ='), 'num', '0'), SEL('n', T('Up to power'), ['2', '3', '4', '5', '6', '7', '8', '10'], '5')],
      run(v) { return [R_(T('Series'), C.taylor(v.f, need(parseNum(v.a), T('Expand around x =')), +v.n) + ' + …', { big: 1 })]; } },
    { id: 'series', title: T('Sum and product'), fields: [F('f', T('Term in k'), 'text', 'k^2'), F('lo', T('From k ='), 'num', '1'), F('hi', T('To k ='), 'num', '10')],
      run(v) {
        const lo = need(parseNum(v.lo), T('From k =')), hi = need(parseNum(v.hi), T('To k =')); const f = v.f.replace(/\s+/g, '');
        const s = C.calculate('sum(' + f + ',k,' + lo + ',' + hi + ')'), p = C.calculate('prod(' + f + ',k,' + lo + ',' + hi + ')');
        return [R_(T('Sum Σ'), s.text, { big: 1 }), R_(T('Product Π'), p.text)];
      } }
  ],
  'Percentage': [
    { id: 'pOf', title: T('X% of Y'), fields: [F('p', T('Percent (X)'), 'num', '15'), F('y', T('Of the number (Y)'), 'num', '2400')], run(v) { const p = need(parseNum(v.p), T('Percent (X)')), y = need(parseNum(v.y), T('Of the number (Y)')); return [R_(T('Result'), fm(p * y / 100), { big: 1 })]; } },
    { id: 'pWhat', title: T('X is what % of Y'), fields: [F('x', T('Part (X)'), 'num', '45'), F('y', T('Whole (Y)'), 'num', '180')], run(v) { const x = need(parseNum(v.x), T('Part (X)')), y = need(parseNum(v.y), T('Whole (Y)')); return [R_(T('Percentage'), fm(x / y * 100) + ' %', { big: 1 })]; } },
    { id: 'pRev', title: T('X is P% of what number'), fields: [F('x', T('Part (X)'), 'num', '45'), F('p', T('Percent (P)'), 'num', '25')], run(v) { const x = need(parseNum(v.x), T('Part (X)')), p = need(parseNum(v.p), T('Percent (P)')); return [R_(T('The whole number'), fm(x * 100 / p), { big: 1 })]; } },
    { id: 'pChange', title: T('Percentage change'), fields: [F('a', T('Old value'), 'num', '80'), F('b', T('New value'), 'num', '100')], run(v) { const a = need(parseNum(v.a), T('Old value')), b = need(parseNum(v.b), T('New value')); const ch = (b - a) / Math.abs(a) * 100; return [R_(T('Change'), fm(ch) + ' %', { big: 1 }), R_(T('Difference'), fm(b - a)), R_(T('Direction'), b > a ? T('Increase') : b < a ? T('Decrease') : T('No change'))]; } },
    { id: 'pAdd', title: T('Add or subtract a percent'), fields: [F('y', T('Number'), 'num', '500'), F('p', T('Percent'), 'num', '12')], run(v) { const y = need(parseNum(v.y), T('Number')), p = need(parseNum(v.p), T('Percent')); return [R_(T('Number + percent'), fm(y * (1 + p / 100)), { big: 1 }), R_(T('Number − percent'), fm(y * (1 - p / 100))), R_(T('The percent itself'), fm(y * p / 100))]; } },
    { id: 'pDisc', title: T('Discount'), fields: [F('price', T('Original price'), 'num', '2499'), F('d1', T('Discount %'), 'num', '20'), F('d2', T('Extra discount % (optional)'), 'num', '')],
      run(v) { const pr = need(parseNum(v.price), T('Original price')), d1 = need(parseNum(v.d1), T('Discount %')), d2 = String(v.d2).trim() === '' ? 0 : need(parseNum(v.d2), T('Extra discount % (optional)')); const fin = pr * (1 - d1 / 100) * (1 - d2 / 100); return [R_(T('Final price'), G(fm(fin)), { big: 1 }), R_(T('You save'), G(fm(pr - fin))), R_(T('Total discount'), fm((1 - fin / pr) * 100) + ' %')]; } },
    { id: 'pDiff', title: T('Percentage difference'), fields: [F('a', T('First value'), 'num', '50'), F('b', T('Second value'), 'num', '70')], run(v) { const a = need(parseNum(v.a), T('First value')), b = need(parseNum(v.b), T('Second value')); return [R_(T('Percentage difference'), fm(Math.abs(a - b) / ((a + b) / 2) * 100) + ' %', { big: 1 })]; } },
    { id: 'pMargin', title: T('Markup and margin'), fields: [F('cost', T('Cost price'), 'num', '600'), F('sell', T('Selling price'), 'num', '750')], run(v) { const c = need(parseNum(v.cost), T('Cost price')), s = need(parseNum(v.sell), T('Selling price')); return [R_(T('Profit'), G(fm(s - c)), { big: 1 }), R_(T('Markup on cost'), fm((s - c) / c * 100) + ' %'), R_(T('Margin on selling price'), fm((s - c) / s * 100) + ' %')]; } }
  ],
  'Tax & Finance': [
    { id: 'gst', title: T('GST / VAT / sales tax'), fields: [F('amt', T('Amount'), 'num', '1000'), F('rate', T('Tax rate %'), 'num', '18', { chips: [5, 12, 18, 28] }), SEL('mode', T('Mode'), [T('Add tax to amount'), T('Remove tax from amount')])],
      run(v) {
        const a = need(parseNum(v.amt), T('Amount')), r = need(parseNum(v.rate), T('Tax rate %')), add = v.mode === T('Add tax to amount');
        const net = add ? a : a / (1 + r / 100), tax = net * r / 100, gross = net + tax;
        return [R_(T('Amount before tax'), G(C.money(net, 'none')), { big: 0 }), R_(T('Tax'), G(C.money(tax, 'none'))), R_(T('Amount with tax'), G(C.money(gross, 'none')), { big: 1 }), R_(T('CGST + SGST (each half)'), G(C.money(tax / 2, 'none'))), R_(T('Note'), T('Rates vary by item and change over time — enter the rate that applies to you'))];
      } },
    { id: 'incTax', title: T('Income tax by slabs'), fields: [F('inc', T('Taxable income per year'), 'num', '1000000'), F('slabs', T('Tax slabs (up to amount, rate %)'), 'area', '400000, 0\n800000, 5\n1200000, 10\n1600000, 15\n2000000, 20\n2400000, 25\ninf, 30'), F('cess', T('Cess / surcharge %'), 'num', '4'), F('rebate', T('Rebate limit (tax is nil up to this income)'), 'num', '1200000')],
      note: T('The slabs above are the Indian new-regime slabs for FY 2025-26. Tax rules change every year — edit the slabs to match the current rules.'),
      run(v) {
        const inc = need(parseNum(v.inc), T('Taxable income per year')), cess = need(parseNum(v.cess), T('Cess / surcharge %')), reb = String(v.rebate).trim() === '' ? 0 : need(parseNum(v.rebate), T('Rebate limit (tax is nil up to this income)'));
        const slabs = String(v.slabs).split(/\n/).map(l => l.trim()).filter(Boolean).map(l => { const [u, r] = l.split(/[,;\s]+/); const up = /inf|∞|above|max/i.test(u) ? Infinity : parseNum(u); return { upTo: up, rate: parseNum(r) }; });
        if (!slabs.length || slabs.some(s => isNaN(s.upTo) || isNaN(s.rate))) throw new Error(T('Check the slabs: one per line as  amount, rate'));
        const t = C.slabTax(inc, slabs); let tax = t.tax; if (inc <= reb) tax = 0;
        const c = tax * cess / 100, out = [];
        t.lines.forEach(l => out.push(R_(G(fm(l.from)) + ' – ' + (isFinite(l.to) ? G(fm(l.to)) : '∞') + '  @ ' + l.rate + '%', G(C.money(l.tax, 'none')), { raw: 1 })));
        out.push(R_(T('Tax before cess'), G(C.money(tax, 'none'))), R_(T('Cess / surcharge'), G(C.money(c, 'none'))), R_(T('Total tax'), G(C.money(tax + c, 'none')), { big: 1 }), R_(T('Effective rate'), fm(inc ? (tax + c) / inc * 100 : 0, 4) + ' %'), R_(T('Income after tax'), G(C.money(inc - tax - c, 'none'))), R_(T('Monthly tax'), G(C.money((tax + c) / 12, 'none'))));
        return out;
      } },
    { id: 'simple', title: T('Simple interest'), fields: [F('p', T('Principal'), 'num', '100000'), F('r', T('Rate % per year'), 'num', '7.5'), F('t', T('Time (years)'), 'num', '3')], run(v) { const p = need(parseNum(v.p), T('Principal')), r = need(parseNum(v.r), T('Rate % per year')), t = need(parseNum(v.t), T('Time (years)')); const i = p * r * t / 100; return [R_(T('Interest'), G(C.money(i, 'none')), { big: 1 }), R_(T('Total amount'), G(C.money(p + i, 'none')))]; } },
    { id: 'comp', title: T('Compound interest'), fields: [F('p', T('Principal'), 'num', '100000'), F('r', T('Rate % per year'), 'num', '7.5'), F('t', T('Time (years)'), 'num', '5'), SEL('n', T('Compounded'), [T('Yearly'), T('Half-yearly'), T('Quarterly'), T('Monthly'), T('Daily')], T('Yearly'))],
      run(v) { const p = need(parseNum(v.p), T('Principal')), r = need(parseNum(v.r), T('Rate % per year')), t = need(parseNum(v.t), T('Time (years)')); const n = { [T('Yearly')]: 1, [T('Half-yearly')]: 2, [T('Quarterly')]: 4, [T('Monthly')]: 12, [T('Daily')]: 365 }[v.n] || 1; const a = p * Math.pow(1 + r / 100 / n, n * t); return [R_(T('Total amount'), G(C.money(a, 'none')), { big: 1 }), R_(T('Interest earned'), G(C.money(a - p, 'none'))), R_(T('Effective yearly rate'), fm((Math.pow(1 + r / 100 / n, n) - 1) * 100, 6) + ' %')]; } },
    { id: 'emi', title: T('Loan EMI'), fields: [F('p', T('Loan amount'), 'num', '2500000'), F('r', T('Interest % per year'), 'num', '8.5'), F('t', T('Tenure'), 'num', '20'), SEL('u', T('Tenure in'), [T('Years'), T('Months')], T('Years'))],
      run(v) { const p = need(parseNum(v.p), T('Loan amount')), r = need(parseNum(v.r), T('Interest % per year')); let m = need(parseNum(v.t), T('Tenure')); if (v.u === T('Years')) m *= 12; const e = C.emi(p, r, m), tot = e * m; const i1 = p * r / 1200; return [R_(T('Monthly EMI'), G(C.money(e, 'none')), { big: 1 }), R_(T('Total payment'), G(C.money(tot, 'none'))), R_(T('Total interest'), G(C.money(tot - p, 'none'))), R_(T('First month: interest'), G(C.money(i1, 'none'))), R_(T('First month: principal'), G(C.money(e - i1, 'none')))]; } },
    { id: 'sip', title: T('SIP / recurring deposit'), fields: [F('m', T('Monthly investment'), 'num', '10000'), F('r', T('Expected return % per year'), 'num', '12'), F('t', T('Years'), 'num', '10')],
      run(v) { const m = need(parseNum(v.m), T('Monthly investment')), r = need(parseNum(v.r), T('Expected return % per year')), y = need(parseNum(v.t), T('Years')); const i = r / 1200, n = y * 12; const fv = i === 0 ? m * n : m * ((Math.pow(1 + i, n) - 1) / i) * (1 + i); return [R_(T('Future value'), G(C.money(fv, 'none')), { big: 1 }), R_(T('Total invested'), G(C.money(m * n, 'none'))), R_(T('Estimated gains'), G(C.money(fv - m * n, 'none')))]; } },
    { id: 'cagr', title: T('CAGR and growth'), fields: [F('a', T('Starting value'), 'num', '100000'), F('b', T('Ending value'), 'num', '250000'), F('t', T('Years'), 'num', '6')], run(v) { const a = need(parseNum(v.a), T('Starting value')), b = need(parseNum(v.b), T('Ending value')), t = need(parseNum(v.t), T('Years')); return [R_(T('CAGR'), fm((Math.pow(b / a, 1 / t) - 1) * 100, 8) + ' %', { big: 1 }), R_(T('Total growth'), fm((b / a - 1) * 100) + ' %')]; } },
    { id: 'bill', title: T('Tip and split the bill'), fields: [F('bill', T('Bill amount'), 'num', '2480'), F('tip', T('Tip %'), 'num', '10'), F('n', T('Number of people'), 'num', '4')], run(v) { const b = need(parseNum(v.bill), T('Bill amount')), t = need(parseNum(v.tip), T('Tip %')), n = Math.max(1, Math.round(need(parseNum(v.n), T('Number of people')))); const tip = b * t / 100, tot = b + tip; return [R_(T('Tip'), G(C.money(tip, 'none'))), R_(T('Total'), G(C.money(tot, 'none'))), R_(T('Each person pays'), G(C.money(tot / n, 'none')), { big: 1 })]; } }
  ],
  'Number systems': [
    { id: 'base', title: T('Base converter'), fields: [F('n', T('Number'), 'text', '255'), F('from', T('From base (2–36)'), 'num', '10', { chips: [2, 8, 10, 16] }), F('to', T('To base (2–36)'), 'num', '2', { chips: [2, 8, 10, 16] })],
      run(v) {
        const f = Math.round(need(parseNum(v.from), T('From base (2–36)'))), t = Math.round(need(parseNum(v.to), T('To base (2–36)')));
        if (f < 2 || f > 36 || t < 2 || t > 36) throw new Error(T('Bases must be between 2 and 36'));
        const out = [R_(TP('In base {0}', t), C.convertBase(v.n, f, t), { big: 1 })];
        [[2, T('Binary (base 2)')], [8, T('Octal (base 8)')], [10, T('Decimal (base 10)')], [16, T('Hexadecimal (base 16)')]].forEach(([b, l]) => { if (b !== t) out.push(R_(l, C.convertBase(v.n, f, b))); });
        return out;
      } },
    { id: 'bits', title: T('Binary and bitwise'), fields: [F('a', T('First number (decimal)'), 'num', '202'), F('b', T('Second number (decimal)'), 'num', '99'), SEL('op', T('Operation'), ['AND', 'OR', 'XOR', 'NAND', 'NOR', 'NOT a', 'a << b', 'a >> b', 'a + b', 'a − b', 'a × b']), SEL('w', T('Bit width'), ['8', '16', '32', '64'], '8')],
      run(v) {
        const a = BigInt(Math.trunc(need(parseNum(v.a), T('First number (decimal)')))), b = BigInt(Math.trunc(need(parseNum(v.b), T('Second number (decimal)')))), w = BigInt(v.w), mask = (1n << w) - 1n; let r;
        switch (v.op) { case 'AND': r = a & b; break; case 'OR': r = a | b; break; case 'XOR': r = a ^ b; break; case 'NAND': r = ~(a & b) & mask; break; case 'NOR': r = ~(a | b) & mask; break; case 'NOT a': r = ~a & mask; break; case 'a << b': r = (a << b) & mask; break; case 'a >> b': r = a >> b; break; case 'a + b': r = a + b; break; case 'a − b': r = a - b; break; default: r = a * b; }
        const ab = x => (x < 0n ? (x & mask) : x).toString(2).padStart(Number(w), '0');
        return [R_(T('Decimal'), r.toString(), { big: 1 }), R_(T('Binary'), (r < 0n ? '-' : '') + (r < 0n ? -r : r).toString(2)), R_(T('Hexadecimal'), (r < 0n ? '-' : '') + (r < 0n ? -r : r).toString(16).toUpperCase()), R_(T('Octal'), (r < 0n ? '-' : '') + (r < 0n ? -r : r).toString(8)), R_('a', ab(a), { raw: 1 }), R_('b', ab(b), { raw: 1 })];
      } },
    { id: 'twos', title: T('Two’s complement'), fields: [F('n', T('Decimal number'), 'num', '-42'), SEL('w', T('Bit width'), ['4', '8', '16', '32', '64'], '8')],
      run(v) { const n = BigInt(Math.trunc(need(parseNum(v.n), T('Decimal number')))), w = BigInt(v.w), lo = -(1n << (w - 1n)), hi = (1n << (w - 1n)) - 1n; if (n < lo || n > hi) throw new Error(TP('Does not fit in this many bits ({0} … {1})', lo, hi)); const u = n < 0n ? n + (1n << w) : n; return [R_(T('Binary'), u.toString(2).padStart(Number(w), '0'), { big: 1 }), R_(T('Hexadecimal'), u.toString(16).toUpperCase().padStart(Math.ceil(Number(w) / 4), '0')), R_(T('Unsigned value'), u.toString())]; } },
    { id: 'roman', title: T('Roman numerals'), fields: [F('n', T('Number or Roman numeral'), 'text', '2026')], run(v) { const s = String(v.n).trim(); if (/^[0-9]+$/.test(s)) return [R_(T('Roman numeral'), C.toRoman(+s), { big: 1 })]; return [R_(T('Number'), String(C.fromRoman(s)), { big: 1 })]; } },
    { id: 'words', title: T('Number to words'), fields: [F('n', T('Number'), 'text', '1234567.89'), SEL('sys', T('Style'), [T('International (million, billion)'), T('Indian (lakh, crore)')])], run(v) { return [R_(T('In words (English)'), C.numberToWords(String(v.n).replace(/,/g, '').trim(), v.sys === T('Indian (lakh, crore)') ? 'in' : 'intl'), { big: 1 })]; } },
    { id: 'prime', title: T('Primes, GCD and LCM'), fields: [F('n', T('Numbers (separate with commas)'), 'text', '360, 84')],
      run(v) {
        const a = C.parseList(v.n).map(x => Math.round(x)); const out = [];
        a.forEach(x => { try { const f = C.primeFactors(x), cnt = {}; f.forEach(p => { cnt[p] = (cnt[p] || 0) + 1; }); out.push(R_(TP('Prime factors of {0}', x), Object.keys(cnt).map(p => p + (cnt[p] > 1 ? '^' + cnt[p] : '')).join(' × ') + (f.length === 1 ? '  (' + tr(T('prime')) + ')' : ''))); } catch (e) { out.push(R_(String(x), e.message, { raw: 1 })); } });
        if (a.length > 1) { const g = a.reduce((p, c) => C.gcdN(p, c)), l = a.reduce((p, c) => Math.abs(p * c) / (C.gcdN(p, c) || 1)); out.push(R_(T('GCD (HCF)'), String(g), { big: 1 }), R_(T('LCM'), String(l))); }
        return out;
      } },
    { id: 'frac', title: T('Fraction and decimal'), fields: [F('x', T('Decimal or fraction (e.g. 0.375 or 3/8)'), 'text', '0.375')],
      run(v) { const x = need(parseNum(String(v.x).replace(/(\d+)\s+(\d+)\/(\d+)/, '($1+$2/$3)')), T('Decimal or fraction (e.g. 0.375 or 3/8)')); const f = C.toFraction(x, 100000); const out = [R_(T('Fraction'), f[0] + '/' + f[1], { big: 1 }), R_(T('Decimal'), fm(x, 14)), R_(T('Percent'), fm(x * 100) + ' %')]; if (Math.abs(f[0]) >= f[1] && f[1] > 1) out.splice(1, 0, R_(T('Mixed number'), Math.trunc(f[0] / f[1]) + ' ' + Math.abs(f[0] % f[1]) + '/' + f[1])); return out; } },
    { id: 'sci', title: T('Scientific notation'), fields: [F('x', T('Number'), 'num', '123456789'), F('sig', T('Significant figures'), 'num', '4')], run(v) { const x = need(parseNum(v.x), T('Number')), s = Math.max(1, Math.min(20, Math.round(need(parseNum(v.sig), T('Significant figures'))))); return [R_(T('Scientific notation'), x.toExponential(s - 1).replace('e+', ' × 10^').replace('e-', ' × 10^-'), { big: 1 }), R_(T('Rounded'), String(Number(x.toPrecision(s)))), R_(T('Engineering notation'), (() => { const e = Math.floor(Math.log10(Math.abs(x)) / 3) * 3; return (x / Math.pow(10, e)).toPrecision(s) + ' × 10^' + e; })())]; } }
  ],
  'Statistics': [
    { id: 'desc', title: T('Mean, median, spread'), fields: [F('d', T('Numbers (commas, spaces or new lines)'), 'area', '12, 15, 15, 18, 22, 25, 29, 31')],
      run(v) { const s = C.stats(C.parseList(v.d)); return [R_(T('Count'), String(s.n)), R_(T('Sum'), fm(s.sum)), R_(T('Mean'), fm(s.mean), { big: 1 }), R_(T('Median'), fm(s.median)), R_(T('Mode'), s.modes.length ? s.modes.join(', ') : T('none')), R_(T('Minimum'), fm(s.min)), R_(T('Maximum'), fm(s.max)), R_(T('Range'), fm(s.range)), R_(T('Quartile 1 (Q1)'), fm(s.q1)), R_(T('Quartile 3 (Q3)'), fm(s.q3)), R_(T('Variance (population)'), fm(s.varP)), R_(T('Standard deviation (population)'), fm(s.sdP)), R_(T('Variance (sample)'), fm(s.varS)), R_(T('Standard deviation (sample)'), fm(s.sdS)), R_(T('Geometric mean'), fm(s.gm))]; } },
    { id: 'reg', title: T('Linear regression'), fields: [F('d', T('Points x, y (one pair per line)'), 'area', '1, 2\n2, 4.1\n3, 5.9\n4, 8.2')],
      run(v) { const pairs = String(v.d).split(/\n|;/).map(l => l.trim()).filter(Boolean).map(l => l.split(/[\s,]+/).map(Number)); if (pairs.some(p => p.length !== 2 || p.some(x => !isFinite(x)))) throw new Error(T('Enter one pair per line: x, y')); const r = C.regression(pairs); return [R_(T('Line'), 'y = ' + fm(r.m, 8) + '·x ' + (r.b < 0 ? '− ' : '+ ') + fm(Math.abs(r.b), 8), { big: 1 }), R_(T('Slope'), fm(r.m, 10)), R_(T('Intercept'), fm(r.b, 10)), R_(T('Correlation r'), fm(r.r, 8)), R_(T('R²'), fm(r.r2, 8))]; } },
    { id: 'binom', title: T('Binomial probability'), fields: [F('n', T('Trials (n)'), 'num', '10'), F('p', T('Chance of success each time (0–1)'), 'num', '0.5'), F('k', T('Successes (k)'), 'num', '3')],
      run(v) { const n = need(parseNum(v.n), T('Trials (n)')), p = need(parseNum(v.p), T('Chance of success each time (0–1)')), k = need(parseNum(v.k), T('Successes (k)')); const pm = j => C.nCr(n, j) * Math.pow(p, j) * Math.pow(1 - p, n - j); let cum = 0; for (let j = 0; j <= k; j++) cum += pm(j); return [R_(T('P(exactly k)'), fm(pm(k), 10), { big: 1 }), R_(T('P(at most k)'), fm(cum, 10)), R_(T('P(more than k)'), fm(1 - cum, 10)), R_(T('Mean'), fm(n * p)), R_(T('Standard deviation'), fm(Math.sqrt(n * p * (1 - p))))]; } },
    { id: 'normal', title: T('Normal distribution'), fields: [F('mu', T('Mean (μ)'), 'num', '0'), F('sd', T('Standard deviation (σ)'), 'num', '1'), F('x', T('Value (x)'), 'num', '1.96')],
      run(v) { const mu = need(parseNum(v.mu), T('Mean (μ)')), sd = need(parseNum(v.sd), T('Standard deviation (σ)')), x = need(parseNum(v.x), T('Value (x)')); const z = (x - mu) / sd; const erf = t => { const s = Math.sign(t); t = Math.abs(t); const a = 1 / (1 + 0.3275911 * t); const y = 1 - (((((1.061405429 * a - 1.453152027) * a) + 1.421413741) * a - 0.284496736) * a + 0.254829592) * a * Math.exp(-t * t); return s * y; }; const cdf = 0.5 * (1 + erf(z / Math.SQRT2)); const pdf = Math.exp(-z * z / 2) / (sd * Math.sqrt(2 * Math.PI)); return [R_(T('Z-score'), fm(z, 8)), R_(T('P(X ≤ x)'), fm(cdf, 6), { big: 1 }), R_(T('P(X > x)'), fm(1 - cdf, 6)), R_(T('Density at x'), fm(pdf, 8))]; } }
  ],
  'Geometry': [
    { id: 'shape', title: T('Shapes: area, perimeter, volume'), shape: true },
    { id: 'right', title: T('Right triangle'), fields: [F('a', T('Side a (leave empty if unknown)'), 'num', '3'), F('b', T('Side b (leave empty if unknown)'), 'num', '4'), F('c', T('Hypotenuse c (leave empty if unknown)'), 'num', '')],
      run(v) { let a = String(v.a).trim() ? parseNum(v.a) : NaN, b = String(v.b).trim() ? parseNum(v.b) : NaN, c = String(v.c).trim() ? parseNum(v.c) : NaN; const known = [a, b, c].filter(isFinite).length; if (known !== 2) throw new Error(T('Fill in exactly two sides')); if (!isFinite(c)) c = Math.hypot(a, b); else if (!isFinite(a)) a = Math.sqrt(c * c - b * b); else b = Math.sqrt(c * c - a * a); if (![a, b, c].every(x => x > 0)) throw new Error(T('These sides cannot form a right triangle')); const A = Math.atan(a / b) * 180 / Math.PI; return [R_(T('Side a'), fm(a)), R_(T('Side b'), fm(b)), R_(T('Hypotenuse c'), fm(c), { big: 1 }), R_(T('Angle A (°)'), fm(A, 10)), R_(T('Angle B (°)'), fm(90 - A, 10)), R_(T('Area'), fm(a * b / 2)), R_(T('Perimeter'), fm(a + b + c))]; } },
    { id: 'coord', title: T('Coordinate geometry'), fields: [F('x1', 'x₁', 'num', '1'), F('y1', 'y₁', 'num', '2'), F('x2', 'x₂', 'num', '7'), F('y2', 'y₂', 'num', '10')],
      run(v) { const x1 = need(parseNum(v.x1), 'x₁'), y1 = need(parseNum(v.y1), 'y₁'), x2 = need(parseNum(v.x2), 'x₂'), y2 = need(parseNum(v.y2), 'y₂'); const dx = x2 - x1, dy = y2 - y1, m = dx === 0 ? Infinity : dy / dx; return [R_(T('Distance'), fm(Math.hypot(dx, dy)), { big: 1 }), R_(T('Midpoint'), '(' + fm((x1 + x2) / 2) + ', ' + fm((y1 + y2) / 2) + ')'), R_(T('Slope'), isFinite(m) ? fm(m) : T('vertical line')), R_(T('Angle with x-axis (°)'), fm(Math.atan2(dy, dx) * 180 / Math.PI)), R_(T('Line'), isFinite(m) ? 'y = ' + fm(m) + 'x ' + (y1 - m * x1 < 0 ? '− ' : '+ ') + fm(Math.abs(y1 - m * x1)) : 'x = ' + fm(x1))]; } },
    { id: 'tri', title: T('Triangle from three sides'), fields: [F('a', T('Side a'), 'num', '7'), F('b', T('Side b'), 'num', '8'), F('c', T('Side c'), 'num', '9')],
      run(v) { const a = need(parseNum(v.a), T('Side a')), b = need(parseNum(v.b), T('Side b')), c = need(parseNum(v.c), T('Side c')); if (a + b <= c || a + c <= b || b + c <= a) throw new Error(T('These sides cannot form a triangle')); const ang = (x, y, z) => Math.acos((y * y + z * z - x * x) / (2 * y * z)) * 180 / Math.PI; const s = (a + b + c) / 2; return [R_(T('Angle A (°)'), fm(ang(a, b, c), 10), { big: 1 }), R_(T('Angle B (°)'), fm(ang(b, a, c), 10)), R_(T('Angle C (°)'), fm(ang(c, a, b), 10)), R_(T('Area'), fm(Math.sqrt(s * (s - a) * (s - b) * (s - c)))), R_(T('Perimeter'), fm(a + b + c))]; } }
  ],
  'Date & time': [
    { id: 'ddiff', title: T('Days between dates'), fields: [F('a', T('From date'), 'date', '@-30'), F('b', T('To date'), 'date', '@0')], run(v) { const a = C.parseDate(v.a), b = C.parseDate(v.b), d = C.dateDiff(a, b); const neg = d.days < 0; const dd = neg ? C.dateDiff(b, a) : d; return [R_(T('Total days'), String(d.days), { big: 1 }), R_(T('Years, months, days'), TP('{0} years, {1} months, {2} days', dd.y, dd.m, dd.d)), R_(T('Weeks'), fm(Math.abs(d.days) / 7, 6)), R_(T('Working days (Mon–Fri)'), String(C.businessDays(a, b)))]; } },
    { id: 'dadd', title: T('Add or subtract time'), fields: [F('a', T('Start date'), 'date', '@0'), SEL('sign', T('Action'), [T('Add'), T('Subtract')]), F('y', T('Years'), 'num', '0'), F('m', T('Months'), 'num', '0'), F('d', T('Days'), 'num', '30')],
      run(v) { const s = v.sign === T('Subtract') ? -1 : 1; const r = C.addToDate(C.parseDate(v.a), s * (parseNum(v.y) || 0), s * (parseNum(v.m) || 0), s * (parseNum(v.d) || 0)); return [R_(T('Result date'), C.isoDate(r), { big: 1 }), R_(T('Day of the week'), weekday(r))]; } },
    { id: 'age', title: T('Age calculator'), fields: [F('a', T('Date of birth'), 'date', '2000-01-01'), F('b', T('Age on (blank = today)'), 'date', '')], run(v) { const a = C.parseDate(v.a), t = String(v.b).trim() ? C.parseDate(v.b) : (() => { const n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())); })(); if (t < a) throw new Error(T('The date of birth is in the future')); const d = C.dateDiff(a, t); const nb = new Date(Date.UTC(t.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate())); if (nb <= t) nb.setUTCFullYear(nb.getUTCFullYear() + 1); return [R_(T('Age'), TP('{0} years, {1} months, {2} days', d.y, d.m, d.d), { big: 1 }), R_(T('Total days lived'), String(d.days)), R_(T('Next birthday in (days)'), String(Math.round((nb - t) / 86400000))), R_(T('Born on a'), weekday(a))]; } },
    { id: 'dinfo', title: T('Day of week and year'), fields: [F('a', T('Date'), 'date', '@0')], run(v) { const d = C.parseDate(v.a); const start = new Date(Date.UTC(d.getUTCFullYear(), 0, 0)); const doy = Math.round((d - start) / 86400000); const y = d.getUTCFullYear(); const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; const wk = Math.ceil((doy + new Date(Date.UTC(y, 0, 1)).getUTCDay()) / 7); return [R_(T('Day of the week'), weekday(d), { big: 1 }), R_(T('Day of the year'), String(doy)), R_(T('Week of the year'), String(wk)), R_(T('Leap year?'), leap ? T('Yes') : T('No'))]; } },
    { id: 'tdur', title: T('Add times (hours:minutes)'), fields: [F('t', T('Times, one per line (h:mm)'), 'area', '1:45\n2:30\n0:50')], run(v) { let tot = 0; String(v.t).split(/\n|,|;/).map(x => x.trim()).filter(Boolean).forEach(x => { const m = /^(-?\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(x); if (!m) throw new Error(T('Use the form h:mm, for example 1:45')); tot += Math.abs(+m[1]) * 3600 + (+m[2]) * 60 + (+m[3] || 0); }); const h = Math.floor(tot / 3600), mi = Math.floor(tot % 3600 / 60), se = tot % 60; return [R_(T('Total'), h + ':' + String(mi).padStart(2, '0') + (se ? ':' + String(se).padStart(2, '0') : ''), { big: 1 }), R_(T('In hours'), fm(tot / 3600, 8)), R_(T('In minutes'), fm(tot / 60, 8))]; } }
  ],
  'Algebra': [
    { id: 'quad', title: T('Quadratic equation'), fields: [F('a', 'a', 'num', '1'), F('b', 'b', 'num', '-3'), F('c', 'c', 'num', '2')], note: T('Solves ax² + bx + c = 0'),
      run(v) { const a = need(parseNum(v.a), 'a'), b = need(parseNum(v.b), 'b'), c = need(parseNum(v.c), 'c'); if (a === 0) { if (b === 0) throw new Error(T('Not an equation')); return [R_('x', fm(-c / b), { big: 1 })]; } const D = b * b - 4 * a * c; const out = [R_(T('Discriminant'), fm(D))]; if (D >= 0) { const s = Math.sqrt(D); out.push(R_('x₁', fm((-b + s) / (2 * a), 12), { big: 1 }), R_('x₂', fm((-b - s) / (2 * a), 12)), R_(T('Nature of roots'), D === 0 ? T('Real and equal') : T('Real and different'))); } else { const s = Math.sqrt(-D); out.push(R_('x₁', C.cfmt({ re: -b / (2 * a), im: s / (2 * a) }), { big: 1 }), R_('x₂', C.cfmt({ re: -b / (2 * a), im: -s / (2 * a) })), R_(T('Nature of roots'), T('Complex'))); } out.push(R_(T('Vertex'), '(' + fm(-b / (2 * a)) + ', ' + fm(c - b * b / (4 * a)) + ')')); return out; } },
    { id: 'poly', title: T('Polynomial roots'), fields: [F('c', T('Coefficients, highest power first'), 'text', '1, -6, 11, -6')], note: T('For x³ − 6x² + 11x − 6 enter 1, -6, 11, -6'),
      run(v) { const co = C.parseList(v.c); if (co.length < 2) throw new Error(T('Enter at least two coefficients')); const r = C.solveEquation(co.map((x, i) => '(' + x + ')*x^' + (co.length - 1 - i)).join('+') + '=0'); const out = [R_(T('Degree'), String(r.degree || co.length - 1))]; r.roots.forEach((z, i) => out.push(R_('x' + (r.roots.length > 1 ? ' ' + (i + 1) : ''), C.cfmt(z) + (z.mult > 1 ? '   (×' + z.mult + ')' : ''), { big: i === 0 }))); return out; } },
    { id: 'linsys', title: T('Linear equations (Ax = b)'), fields: [F('A', T('Matrix A (rows on new lines)'), 'area', '2 1 -1\n-3 -1 2\n-2 1 2'), F('b', T('Vector b (numbers)'), 'text', '8, -11, -3')],
      run(v) { const A = C.parseMatrix(v.A), b = C.parseList(v.b); if (A.length !== b.length || A.some(r => r.length !== A.length)) throw new Error(T('A must be square and b must have the same size')); const inv = C.inverse(A); const x = inv.map(r => r.reduce((s, c, i) => s + c * b[i], 0)); return x.map((xi, i) => R_('x' + (i + 1), fm(xi, 10), { big: i === 0 })).concat([R_(T('Determinant'), fm(C.det(A)))]); } },
    { id: 'matrix', title: T('Matrix operations'), fields: [F('A', T('Matrix A'), 'area', '1 2\n3 4'), F('B', T('Matrix B (for A × B)'), 'area', '5 6\n7 8')],
      run(v) { const A = C.parseMatrix(v.A), out = []; if (A.length === A[0].length) { out.push(R_(T('Determinant of A'), fm(C.det(A)), { big: 1 })); try { out.push(R_(T('Inverse of A'), C.matStr(C.inverse(A)), { pre: 1 })); } catch (e) { out.push(R_(T('Inverse of A'), e.message)); } } out.push(R_(T('Transpose of A'), C.matStr(C.transpose(A)), { pre: 1 })); if (String(v.B).trim()) { try { out.push(R_(T('A × B'), C.matStr(C.mmul(A, C.parseMatrix(v.B))), { pre: 1 })); } catch (e) { out.push(R_(T('A × B'), e.message)); } } return out; } },
    { id: 'vec', title: T('Vectors'), fields: [F('u', T('Vector u'), 'text', '1, 2, 3'), F('w', T('Vector v'), 'text', '4, 5, 6')],
      run(v) { const u = C.parseList(v.u), w = C.parseList(v.w); if (u.length !== w.length) throw new Error(T('Vectors must have the same length')); const dot = u.reduce((s, x, i) => s + x * w[i], 0), mu = Math.hypot(...u), mw = Math.hypot(...w); const out = [R_(T('Dot product'), fm(dot), { big: 1 }), R_(T('Length of u'), fm(mu)), R_(T('Length of v'), fm(mw)), R_(T('Angle between (°)'), fm(Math.acos(Math.max(-1, Math.min(1, dot / (mu * mw)))) * 180 / Math.PI, 10)), R_(T('Sum u + v'), '(' + u.map((x, i) => fm(x + w[i])).join(', ') + ')')]; if (u.length === 3) out.splice(1, 0, R_(T('Cross product'), '(' + [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]].map(x => fm(x)).join(', ') + ')')); return out; } },
    { id: 'ratio', title: T('Ratio and proportion'), fields: [F('a', 'a', 'num', '3'), F('b', 'b', 'num', '4'), F('c', 'c', 'num', '9')], note: T('Solves a : b = c : x'),
      run(v) { const a = need(parseNum(v.a), 'a'), b = need(parseNum(v.b), 'b'), c = need(parseNum(v.c), 'c'); const g = C.gcdN(a, b) || 1; return [R_('x', fm(b * c / a), { big: 1 }), R_(T('Simplest form of a : b'), Number.isInteger(a) && Number.isInteger(b) ? (a / g) + ' : ' + (b / g) : fm(a / b) + ' : 1')]; } }
  ]
};

/* ---------- permutations & combinations: every value is entered separately; exact (BigInt) results ---------- */
(function () {
  const MAXN = 2000;
  const bFact = n => { let x = 1n; for (let i = 2n; i <= n; i++) x *= i; return x; };
  const bPerm = (n, r) => { let x = 1n; for (let i = 0n; i < r; i++) x *= (n - i); return x; };
  const bComb = (n, r) => { if (r > n) return 0n; if (r > n - r) r = n - r; let x = 1n; for (let i = 1n; i <= r; i++) x = x * (n - r + i) / i; return x; };
  const show = b => { const t = b.toString(); return t.length <= 18 ? G(t) : t[0] + '.' + t.slice(1, 7) + ' × 10^' + (t.length - 1); };   // exact when short, scientific when very long
  const digits = b => R_(T('Number of digits'), G(String(b.toString().length)));
  const terms = (top, count) => {                                  // top × (top−1) × … for `count` terms, shortened when long
    if (count <= 0) return '1';
    const t = []; const k = count <= 6 ? count : 3;
    for (let i = 0; i < k; i++) t.push(top - i);
    return count <= 6 ? t.join(' × ') : t.join(' × ') + ' × … × ' + (top - count + 1);
  };
  function nr(v, needLe) {
    const n = need(parseNum(v.n), T('Total items (n)')), r = need(parseNum(v.r), T('Items chosen (r)'));
    if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0) throw new Error(T('n and r must be whole numbers, 0 or more.'));
    if (n > MAXN || r > MAXN) throw new Error(T('n and r are too large — use 2000 or less.'));
    if (needLe && r > n) throw new Error(T('r cannot be bigger than n.'));
    return [BigInt(n), BigInt(r), n, r];
  }
  const NF = () => F('n', T('Total items (n)'), 'num', '10');
  TOOLS['nPr & nCr'] = [
    { id: 'npr', title: T('Permutations (nPr)'), fields: [NF(), F('r', T('Items arranged (r)'), 'num', '3')],
      run(v) { const [N, Rr, n, r] = nr(v, true), p = bPerm(N, Rr);
        return [R_(T('Permutations nPr'), show(p), { big: 1 }), R_(T('Formula'), 'n! ÷ (n − r)!'), R_(T('Working'), terms(n, r) + ' = ' + show(p)), R_('n!', show(bFact(N))), R_('(n − r)!', show(bFact(N - Rr))), digits(p)]; } },
    { id: 'ncr', title: T('Combinations (nCr)'), fields: [NF(), F('r', T('Items chosen (r)'), 'num', '3')],
      run(v) { const [N, Rr, n, r] = nr(v, true), c = bComb(N, Rr);
        return [R_(T('Combinations nCr'), show(c), { big: 1 }), R_(T('Formula'), 'n! ÷ (r! × (n − r)!)'), R_(T('Working'), '(' + terms(n, r) + ') ÷ (' + terms(r, r) + ') = ' + show(c)), R_('r!', show(bFact(Rr))), R_('(n − r)!', show(bFact(N - Rr))), digits(c)]; } },
    { id: 'both', title: T('nPr and nCr together'), fields: [NF(), F('r', T('Items chosen (r)'), 'num', '3')],
      run(v) { const [N, Rr] = nr(v, true), p = bPerm(N, Rr), c = bComb(N, Rr);
        return [R_(T('Permutations nPr'), show(p), { big: 1 }), R_(T('Combinations nCr'), show(c), { big: 1 }), R_('n!', show(bFact(N))), R_('r!', show(bFact(Rr))), R_('(n − r)!', show(bFact(N - Rr)))]; } },
    { id: 'rep', title: T('With repetition allowed'), fields: [F('n', T('Kinds of items (n)'), 'num', '5'), F('r', T('Items chosen (r)'), 'num', '3')],
      run(v) { const [N, Rr, n, r] = nr(v, false), p = N ** Rr, c = N === 0n ? (Rr === 0n ? 1n : 0n) : bComb(N + Rr - 1n, Rr);
        return [R_(T('Permutations with repetition'), show(p), { big: 1 }), R_(T('Formula'), 'nʳ'), R_(T('Combinations with repetition'), show(c)), R_(T('Formula'), '(n + r − 1)! ÷ (r! × (n − 1)!)')]; } }
  ];
})();
function weekday(d) { try { return new Intl.DateTimeFormat((window.uiLang && uiLang()) || undefined, { weekday: 'long', timeZone: 'UTC', numberingSystem: 'latn' }).format(d); } catch (_) { return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getUTCDay()]; } }
window.__calcTools = TOOLS;

/* ---------- shapes (Geometry) ---------- */
function shapeUI(host) {
  const names = Object.keys(C.SHAPES);
  host.innerHTML = '<label class="cf"><span>' + T('Shape') + '</span><select id="shSel" data-no-i18n-opts>' + names.map(n => '<option value="' + esc(n) + '">' + esc(n) + '</option>').join('') + '</select></label><div id="shFields"></div><div class="cBtns"><button type="submit" class="calcGo">' + T('Calculate') + '</button></div>';
  const sel = host.querySelector('#shSel'), box = host.querySelector('#shFields');
  const draw = () => { const sh = C.SHAPES[sel.value]; box.innerHTML = sh.f.map(([lab, id], i) => '<label class="cf"><span>' + esc(lab) + '</span><input data-f="' + id + '" inputmode="decimal" autocomplete="off" value="' + (i === 0 ? '5' : '3') + '"></label>').join(''); };
  sel.addEventListener('change', draw); draw();
}

/* ---------- generic tool screen ---------- */
const curTool = {}; let lastRun = null;
function dateDef(d) { if (!/^@/.test(d || '')) return d || ''; const t = new Date(); t.setDate(t.getDate() + (+d.slice(1) || 0)); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); }
function renderTools(tab) {
  const list = TOOLS[tab], body = $c('calcBody');
  const idx = Math.min(curTool[tab] || 0, list.length - 1), tool = list[idx];
  body.innerHTML = '<div class="calcTool"><label class="cf toolPick"><span>' + T('Tool') + '</span><select id="ctSel">' + list.map((t, i) => '<option value="' + i + '"' + (i === idx ? ' selected' : '') + '>' + esc(t.title) + '</option>').join('') + '</select></label>' +
    '<form id="ctForm" class="calcForm" novalidate autocomplete="off"></form><div id="ctOut" class="calcOut" aria-live="polite"></div></div>';
  const form = $c('ctForm');
  if (tool.shape) shapeUI(form);
  else if (tool.graph) { graphUI(form); lastRun = null; return wireToolSel(tab); }
  else {
    form.innerHTML = tool.fields.map(f => {
      if (f.type === 'select') return '<label class="cf"><span>' + esc(f.label) + '</span><select data-f="' + f.id + '">' + f.opts.map(o => '<option value="' + esc(o) + '"' + (o === f.def ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select></label>';
      if (f.type === 'area') return '<label class="cf"><span>' + esc(f.label) + '</span><textarea data-f="' + f.id + '" rows="' + Math.min(8, String(f.def).split('\n').length + 1) + '" spellcheck="false" data-no-i18n>' + esc(f.def) + '</textarea></label>';
      if (f.type === 'date') return '<label class="cf"><span>' + esc(f.label) + '</span><input type="date" data-f="' + f.id + '" value="' + esc(dateDef(f.def)) + '"></label>';
      const chips = f.chips ? '<span class="chips" data-no-i18n>' + f.chips.map(c => '<button type="button" class="chip" data-set="' + f.id + '" data-val="' + c + '">' + c + '</button>').join('') + '</span>' : '';
      return '<label class="cf"><span>' + esc(f.label) + '</span><input data-f="' + f.id + '" type="text" inputmode="' + (f.type === 'text' ? 'text' : 'decimal') + '" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(f.def) + '" data-no-i18n></label>' + chips;
    }).join('') + (tool.note ? '<div class="calcNote">' + esc(tool.note) + '</div>' : '') + '<div class="cBtns"><button type="submit" class="calcGo">' + T('Calculate') + '</button><button type="button" class="calcGhost" id="ctReset">' + T('Reset') + '</button></div>';
  }
  const dateDefaults = () => { const t = new Date(), iso = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); form.querySelectorAll('input[type=date]').forEach(i => { if (!i.value && /Start date|From date|^Date$|To date/.test('')) i.value = iso; }); };
  const read = () => { const v = {}; form.querySelectorAll('[data-f]').forEach(e => { v[e.dataset.f] = e.value; }); return v; };
  const run = () => {
    const out = $c('ctOut');
    try {
      let rowsOut;
      if (tool.shape) { const shn = form.querySelector('#shSel').value, sh = C.SHAPES[shn], v = read(), vals = {}; sh.f.forEach(([lab, id]) => { vals[id] = need(parseNum(v[id]), lab); }); rowsOut = sh.run(vals).map(([lab, val], i) => R_(lab, fm(val, 12), { big: i === 0 })); }
      else rowsOut = tool.run(read());
      showRows(out, rowsOut);
      lastRun = run;
    } catch (e) { out.innerHTML = '<div class="calcErr" role="alert"></div>'; out.firstChild.textContent = tr(e.message || String(e)); }
  };
  form.addEventListener('submit', ev => { ev.preventDefault(); run(); });
  form.addEventListener('click', ev => { const b = ev.target.closest('.chip'); if (b) { const i = form.querySelector('[data-f="' + b.dataset.set + '"]'); if (i) { i.value = b.dataset.val; run(); } } });
  const rst = form.querySelector('#ctReset'); if (rst) rst.addEventListener('click', () => { renderTools(tab); });
  wireToolSel(tab);
  form.querySelectorAll('input[data-f]').forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); run(); } }));
  if (idx >= 0 && !tool.shape) { try { run(); } catch (_) {} } else run();
}
function wireToolSel(tab) { $c('ctSel').addEventListener('change', e => { curTool[tab] = +e.target.value; renderTools(tab); }); }
function showRows(out, rowsOut) {
  out.innerHTML = '';
  rowsOut.forEach(r => {
    const d = document.createElement('div'); d.className = 'cRow' + (r.big ? ' big' : '') + (r.pre ? ' pre' : '');
    const l = document.createElement('span'); l.className = 'cl'; l.textContent = r.l; if (r.raw) l.setAttribute('data-no-i18n', '');
    const v = document.createElement('span'); v.className = 'cv'; v.setAttribute('data-no-i18n', ''); v.textContent = r.v;
    const cp = document.createElement('button'); cp.type = 'button'; cp.className = 'cCopy'; cp.title = T('Copy'); cp.textContent = '⧉'; cp.addEventListener('click', () => copyText(String(r.v), cp));
    d.append(l, v, cp); out.appendChild(d);
  });
}
function copyText(t, btn) {
  const done = () => { if (btn) { const o = btn.textContent; btn.textContent = '✓'; setTimeout(() => { btn.textContent = o; }, 900); } };
  try { navigator.clipboard.writeText(t).then(done, () => fallback()); } catch (_) { fallback(); }
  function fallback() { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (_) {} ta.remove(); done(); }
}

/* ---------- graph ---------- */
function graphUI(host) {
  host.innerHTML = '<label class="cf"><span>' + T('Functions of x (separate with ;)') + '</span><input id="gFn" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" value="sin(x); x^2/10" data-no-i18n></label>' +
    '<div class="cBtns"><button type="submit" class="calcGo">' + T('Plot') + '</button><button type="button" class="calcGhost" id="gIn">+</button><button type="button" class="calcGhost" id="gOut">−</button><button type="button" class="calcGhost" id="gReset">' + T('Reset view') + '</button></div>' +
    '<div class="gWrap"><canvas id="gCv" width="640" height="340" role="img" aria-label="' + T('Graph') + '"></canvas><div id="gRead" class="gRead" data-no-i18n></div></div><div class="calcNote">' + T('Drag to move, scroll or pinch to zoom.') + '</div>';
  const cv = host.querySelector('#gCv'), ctx = cv.getContext('2d'), read = host.querySelector('#gRead');
  const view = { x0: -10, x1: 10, y0: -6, y1: 6 }, COLORS = ['#22c8ff', '#ffb04a', '#4be39a', '#ff6bd6', '#b6a0ff'];
  let fns = [];
  const parseFns = () => { fns = []; String(host.querySelector('#gFn').value).split(';').map(x => x.trim()).filter(Boolean).slice(0, 5).forEach(t => { const tree = C.parseExpr(t.replace(/^y\s*=\s*/i, '').replace(/^f\(x\)\s*=\s*/i, '')); fns.push({ t, f: C.mkF(tree, { angle: 'rad' }) }); }); };
  const nice = r => { const p = Math.pow(10, Math.floor(Math.log10(r))), m = r / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; };
  const size = () => { const w = Math.max(280, Math.min(900, host.clientWidth || 640)); const dpr = window.devicePixelRatio || 1; cv.style.width = w + 'px'; cv.style.height = Math.round(w * 0.55) + 'px'; cv.width = Math.round(w * dpr); cv.height = Math.round(w * 0.55 * dpr); return dpr; };
  const draw = () => {
    const dpr = size(), W = cv.width, H = cv.height, sx = x => (x - view.x0) / (view.x1 - view.x0) * W, sy = y => H - (y - view.y0) / (view.y1 - view.y0) * H;
    ctx.fillStyle = '#04121d'; ctx.fillRect(0, 0, W, H); ctx.lineWidth = 1; ctx.font = (11 * dpr) + 'px sans-serif';
    const gx = nice((view.x1 - view.x0) / 8), gy = nice((view.y1 - view.y0) / 6);
    ctx.strokeStyle = 'rgba(80,160,200,.18)'; ctx.fillStyle = 'rgba(160,210,235,.8)';
    for (let x = Math.ceil(view.x0 / gx) * gx; x <= view.x1; x += gx) { ctx.beginPath(); ctx.moveTo(sx(x), 0); ctx.lineTo(sx(x), H); ctx.stroke(); if (Math.abs(x) > gx / 2) ctx.fillText(C.fmt(Number(x.toPrecision(6)), 6), sx(x) + 3, Math.min(H - 4, Math.max(12 * dpr, sy(0) + 13 * dpr))); }
    for (let y = Math.ceil(view.y0 / gy) * gy; y <= view.y1; y += gy) { ctx.beginPath(); ctx.moveTo(0, sy(y)); ctx.lineTo(W, sy(y)); ctx.stroke(); if (Math.abs(y) > gy / 2) ctx.fillText(C.fmt(Number(y.toPrecision(6)), 6), Math.min(W - 40 * dpr, Math.max(4, sx(0) + 4)), sy(y) - 3); }
    ctx.strokeStyle = 'rgba(200,230,245,.7)'; ctx.lineWidth = 1.5 * dpr; ctx.beginPath(); ctx.moveTo(sx(0), 0); ctx.lineTo(sx(0), H); ctx.moveTo(0, sy(0)); ctx.lineTo(W, sy(0)); ctx.stroke();
    fns.forEach((fn, i) => {
      ctx.strokeStyle = COLORS[i % COLORS.length]; ctx.lineWidth = 2 * dpr; ctx.beginPath(); let pen = false, prev = null;
      for (let px = 0; px <= W; px++) { const x = view.x0 + px / W * (view.x1 - view.x0); let y; try { y = fn.f(x); } catch (_) { y = NaN; } if (!isFinite(y) || Math.abs(y) > 1e9) { pen = false; prev = null; continue; } const py = sy(y); if (!pen || (prev !== null && Math.abs(py - prev) > H * 1.5)) { ctx.moveTo(px, py); pen = true; } else ctx.lineTo(px, py); prev = py; }
      ctx.stroke();
    });
  };
  const doPlot = () => { try { parseFns(); draw(); read.textContent = fns.map((f, i) => '● ' + f.t).join('   '); read.style.color = ''; } catch (e) { read.textContent = tr(e.message); read.style.color = '#ff9aa6'; } };
  const zoom = (k, cx, cy) => { const w = view.x1 - view.x0, h = view.y1 - view.y0; cx = cx == null ? (view.x0 + view.x1) / 2 : cx; cy = cy == null ? (view.y0 + view.y1) / 2 : cy; view.x0 = cx - (cx - view.x0) * k; view.x1 = cx + (view.x1 - cx) * k; view.y0 = cy - (cy - view.y0) * k; view.y1 = cy + (view.y1 - cy) * k; draw(); };
  host.addEventListener('submit', e => { e.preventDefault(); doPlot(); });
  host.querySelector('#gIn').addEventListener('click', () => zoom(0.7)); host.querySelector('#gOut').addEventListener('click', () => zoom(1.4));
  host.querySelector('#gReset').addEventListener('click', () => { Object.assign(view, { x0: -10, x1: 10, y0: -6, y1: 6 }); draw(); });
  const toWorld = (ev) => { const r = cv.getBoundingClientRect(); return { x: view.x0 + (ev.clientX - r.left) / r.width * (view.x1 - view.x0), y: view.y1 - (ev.clientY - r.top) / r.height * (view.y1 - view.y0), px: ev.clientX - r.left, py: ev.clientY - r.top, w: r.width, h: r.height }; };
  const ptrs = new Map(); let pinch = 0;
  cv.style.touchAction = 'none';
  cv.addEventListener('wheel', e => { e.preventDefault(); const p = toWorld(e); zoom(e.deltaY > 0 ? 1.15 : 0.87, p.x, p.y); }, { passive: false });
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, e); pinch = 0; });
  cv.addEventListener('pointermove', e => {
    const before = ptrs.get(e.pointerId);
    if (ptrs.size === 2 && before) { ptrs.set(e.pointerId, e); const [a, b] = [...ptrs.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) { const p = toWorld({ clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }); zoom(pinch / d, p.x, p.y); } pinch = d; return; }
    if (ptrs.size === 1 && before) { const r = cv.getBoundingClientRect(), dx = (e.clientX - before.clientX) / r.width * (view.x1 - view.x0), dy = (e.clientY - before.clientY) / r.height * (view.y1 - view.y0); view.x0 -= dx; view.x1 -= dx; view.y0 += dy; view.y1 += dy; ptrs.set(e.pointerId, e); draw(); }
    const p = toWorld(e); let txt = 'x = ' + C.fmt(p.x, 5); fns.forEach((f, i) => { try { const y = f.f(p.x); if (isFinite(y)) txt += '   y' + (fns.length > 1 ? (i + 1) : '') + ' = ' + C.fmt(y, 5); } catch (_) {} }); read.textContent = txt; read.style.color = '';
  });
  const up = e => { ptrs.delete(e.pointerId); pinch = 0; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  window.addEventListener('resize', () => { if (document.body.contains(cv)) draw(); });
  doPlot();
}

/* ---------- Scientific keypad ---------- */
function sciUI() {
  const body = $c('calcBody');
  body.innerHTML =
    '<div class="sci"><div class="sciMain"><div class="sciDisp"><div class="sciTop"><span class="sciMode" id="sciAng" data-no-i18n></span><span class="sciMem" id="sciMem" data-no-i18n></span></div>' +
    '<input id="sciIn" class="sciIn" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + T('Type or tap an expression') + '" aria-label="' + T('Expression') + '">' +
    '<div id="sciPrev" class="sciPrev" data-no-i18n></div><div id="sciRes" class="sciRes" data-no-i18n>0</div></div>' +
    '<div class="sciKeys" id="sciKeys" data-no-i18n></div></div>' +
    '<aside class="sciHist"><div class="sciHistHead"><span>' + T('History') + '</span><button type="button" class="calcGhost small" id="sciClr">' + T('Clear') + '</button></div><div id="sciHist" class="sciHistList" data-no-i18n></div></aside></div>';
  buildKeys(); renderHist(); refreshModes();
  const inp = $c('sciIn'), touch = document.documentElement.dataset.input === 'touch';
  if (touch) inp.setAttribute('inputmode', 'none');
  inp.addEventListener('input', preview);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); equals(); } else if (e.key === 'Escape') { /* modal handler closes */ } });
  $c('sciClr').addEventListener('click', () => { history = []; store.set('starkCalcHistory', '[]'); renderHist(); });
  if (!touch) inp.focus();
  preview();
}
let justEval = false;
function refreshModes() {
  const a = $c('sciAng'), m = $c('sciMem'); if (a) a.textContent = angle === 'deg' ? 'DEG' : angle === 'rad' ? 'RAD' : 'GRAD'; if (m) m.textContent = memory ? 'M' : '';
}
function insertText(t, back) {
  const inp = $c('sciIn'); if (!inp) return;
  if (justEval) { justEval = false; if (/^[+\-*/^%!]|^ mod /.test(t)) inp.value = 'Ans'; else inp.value = ''; }
  const s = inp.selectionStart == null ? inp.value.length : inp.selectionStart, e = inp.selectionEnd == null ? s : inp.selectionEnd;
  inp.value = inp.value.slice(0, s) + t + inp.value.slice(e);
  const pos = s + t.length - (back || 0); try { inp.setSelectionRange(pos, pos); } catch (_) {}
  if (document.documentElement.dataset.input !== 'touch') inp.focus(); preview();
}
function preview() {
  const inp = $c('sciIn'), pv = $c('sciPrev'); if (!inp || !pv) return;
  const t = inp.value.trim(); pv.textContent = '';
  if (!t) return;
  try { const r = C.calculate(t, { angle, ans }); if (isFinite(r.value) || r.exact) pv.textContent = '= ' + G(r.text); } catch (_) {}
}
function equals() {
  const inp = $c('sciIn'), res = $c('sciRes'); const t = inp.value.trim(); if (!t) return;
  try {
    const r = C.calculate(t, { angle, ans });
    if (typeof r.value === 'number' && isNaN(r.value)) throw new Error(tr(T('Not a real number (undefined)')));
    ans = r.value; res.classList.remove('err'); res.textContent = G(r.text); $c('sciPrev').textContent = '';
    history.unshift({ e: t, r: r.text }); history = history.slice(0, 60); store.set('starkCalcHistory', JSON.stringify(history)); renderHist();
    justEval = true; window.__sciLast = r.text;
  } catch (e) { res.classList.add('err'); res.textContent = tr(e.message || String(e)); }
}
function renderHist() {
  const h = $c('sciHist'); if (!h) return; h.innerHTML = '';
  if (!history.length) { const d = document.createElement('div'); d.className = 'sciHistEmpty'; d.setAttribute('data-no-i18n', ''); d.textContent = '—'; h.appendChild(d); return; }
  history.forEach(it => { const d = document.createElement('button'); d.type = 'button'; d.className = 'sciHistItem'; const a = document.createElement('span'); a.className = 'he'; a.textContent = it.e; const b = document.createElement('span'); b.className = 'hr'; b.textContent = '= ' + G(it.r); d.append(a, b); d.addEventListener('click', () => { const inp = $c('sciIn'); inp.value = it.e; justEval = false; preview(); inp.focus(); }); h.appendChild(d); });
}
function kbHint(k) {                                              // the keyboard key that presses this on-screen key
  if (k.act) return ({ bs: 'Bksp', ac: 'Del', eq: 'Enter', neg: 'F9' })[k.act] || '';
  const i = k.ins == null ? '' : k.ins;
  if (/^[0-9.+\-*\/^%!()]$/.test(i)) return i;
  return ({ 'sqrt(': '@', '^2': 'Q', '1/(': 'R', 'π': 'P' })[i] || '';
}
function buildKeys() {
  const host = $c('sciKeys'); if (!host) return;
  const f = (lab, ins, cls, back) => ({ lab, ins, cls: cls || 'fn', back });
  const trig = (n) => (hyp ? (inv ? 'a' + n + 'h' : n + 'h') : (inv ? 'a' + n : n));
  const A = [
    [{ lab: 'Inv', act: 'inv', cls: 'tog' + (inv ? ' on' : '') }, { lab: 'Hyp', act: 'hyp', cls: 'tog' + (hyp ? ' on' : '') }, { lab: angle === 'deg' ? 'Deg' : angle === 'rad' ? 'Rad' : 'Grad', act: 'ang', cls: 'tog' }, f('(', '('), f(')', ')'), { lab: '⌫', act: 'bs', cls: 'ctl' }],
    [f(trig('sin'), trig('sin') + '(', 'fn', 0), f(trig('cos'), trig('cos') + '(', 'fn'), f(trig('tan'), trig('tan') + '(', 'fn'), f(inv ? 'eˣ' : 'ln', inv ? 'e^(' : 'ln('), f(inv ? '10ˣ' : 'log', inv ? '10^(' : 'log('), { lab: 'AC', act: 'ac', cls: 'ctl' }],
    [f(inv ? '√x' : 'x²', inv ? 'sqrt(' : '^2'), f('xʸ', '^'), f(inv ? 'x³' : '√', inv ? '^3' : 'sqrt('), f(inv ? 'x⅟₃' : '∛', inv ? '^(1/3)' : 'cbrt('), f('1/x', '1/('), f('n!', '!')],
    [f('π', 'π'), f('e', 'e'), { lab: 'Ans', ins: 'Ans', cls: 'fn' }, f('%', '%'), f('mod', ' mod '), f('EXP', '*10^')],
    [f('|x|', 'abs('), f('gcd', 'gcd('), f('lcm', 'lcm('), f('⌊x⌋', 'floor('), { lab: '=', act: 'eq', cls: 'eq eqFn', span: 2 }]
  ];
  const N = [
    [{ lab: 'MC', act: 'mc', cls: 'mem' }, { lab: 'MR', act: 'mr', cls: 'mem' }, { lab: 'M+', act: 'mp', cls: 'mem' }, { lab: 'M−', act: 'mm', cls: 'mem' }],
    [f('7', '7', 'num'), f('8', '8', 'num'), f('9', '9', 'num'), f('÷', '/', 'op')],
    [f('4', '4', 'num'), f('5', '5', 'num'), f('6', '6', 'num'), f('×', '*', 'op')],
    [f('1', '1', 'num'), f('2', '2', 'num'), f('3', '3', 'num'), f('−', '-', 'op')],
    [f('0', '0', 'num'), f('.', '.', 'num'), { lab: '±', act: 'neg', cls: 'num' }, f('+', '+', 'op')],
    [{ lab: '=', act: 'eq', cls: 'eq wide eqStack' }]
  ];
  const mk = rows => rows.map(r => '<div class="krow" style="--c:' + r.reduce((n, k) => n + (k.span || 1), 0) + '">' + r.map((k, i) => '<button type="button" class="key ' + k.cls + '"' + (k.span ? ' style="grid-column:span ' + k.span + '"' : '') + ' data-i="' + esc(k.ins == null ? '' : k.ins) + '" data-a="' + (k.act || '') + '" data-b="' + (k.back || 0) + '">' + esc(k.lab) + (kbHint(k) ? '<em class="kh">' + esc(kbHint(k)) + '</em>' : '') + '</button>').join('') + '</div>').join('');
  host.innerHTML = '<div class="kfn">' + mk(A) + '</div><div class="knum">' + mk(N) + '</div>';
  if (!host.__wired) {
    host.__wired = true;
    host.addEventListener('click', ev => {
      const b = ev.target.closest('.key'); if (!b) return;
      const a = b.dataset.a, inp = $c('sciIn');
      if (!a) { insertText(b.dataset.i, +b.dataset.b || 0); return; }
      switch (a) {
        case 'inv': inv = !inv; buildKeys(); break;
        case 'hyp': hyp = !hyp; buildKeys(); break;
        case 'ang': angle = angle === 'deg' ? 'rad' : angle === 'rad' ? 'grad' : 'deg'; store.set('starkCalcAngle', angle); refreshModes(); buildKeys(); preview(); break;
        case 'bs': { if (justEval) { inp.value = ''; justEval = false; } else { const s = inp.selectionStart == null ? inp.value.length : inp.selectionStart, e = inp.selectionEnd == null ? s : inp.selectionEnd; if (s !== e) inp.value = inp.value.slice(0, s) + inp.value.slice(e); else if (s > 0) { inp.value = inp.value.slice(0, s - 1) + inp.value.slice(s); try { inp.setSelectionRange(s - 1, s - 1); } catch (_) {} } } preview(); break; }
        case 'ac': inp.value = ''; $c('sciRes').textContent = '0'; $c('sciRes').classList.remove('err'); $c('sciPrev').textContent = ''; justEval = false; break;
        case 'eq': equals(); break;
        case 'neg': { const t = inp.value.trim(); inp.value = !t ? '-' : /^-\(.*\)$/.test(t) ? t.slice(2, -1) : '-(' + t + ')'; justEval = false; preview(); break; }
        case 'mc': memory = 0; refreshModes(); break;
        case 'mr': insertText(String(memory)); break;
        case 'mp': case 'mm': { let v = ans; try { const t = inp.value.trim(); if (t) v = C.calculate(t, { angle, ans }).value; } catch (_) {} memory += a === 'mp' ? v : -v; refreshModes(); break; }
      }
      if (document.documentElement.dataset.input !== 'touch' && inp) inp.focus();
    });
  }
}

/* ---------- Units ---------- */
const UNIT_DEFAULTS = { Length: ['km', 'mi'], Mass: ['kg', 'lb'], Volume: ['L', 'gal'], Area: ['m²', 'ft²'], Speed: ['km/h', 'mph'], Time: ['h', 'min'], Data: ['GB', 'MB'], Energy: ['kWh', 'kcal'], Power: ['kW', 'hp'], Pressure: ['bar', 'psi'], Force: ['N', 'lbf'], Angle: ['°', 'rad'], Frequency: ['MHz', 'kHz'], Temperature: ['°C', '°F'], 'Fuel economy': ['km/L', 'mpg'] };
const unitLabel = u => u[1] + ' (' + u[0] + ')';
let relang = null;
function numShow(x) { const s = C.fmt(x, 10); return G(s); }
function unitsUI() {
  const body = $c('calcBody'), cats = Object.keys(C.UNITS);
  body.innerHTML = '<div class="calcTool"><label class="cf toolPick"><span>' + T('Category') + '</span><select id="uCat">' + cats.map(c => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('') + '</select></label>' +
    '<div class="uRow"><label class="cf"><span>' + T('Value') + '</span><input id="uVal" type="text" inputmode="decimal" autocomplete="off" value="1" data-no-i18n></label>' +
    '<label class="cf"><span>' + T('From') + '</span><select id="uFrom"></select></label><button type="button" class="calcGhost swapBtn" id="uSwap" title="' + T('Swap') + '" aria-label="' + T('Swap') + '">⇄</button>' +
    '<label class="cf"><span>' + T('To') + '</span><select id="uTo"></select></label></div><div id="uOut" class="calcOut" aria-live="polite"></div>' +
    '<div class="calcTitle">' + T('All units in this category') + '</div><div id="uAll" class="calcOut"></div></div>';
  const cat = $c('uCat'), from = $c('uFrom'), to = $c('uTo'), val = $c('uVal');
  const fill = () => {
    const c = C.UNITS[cat.value], opts = c.list.map(u => '<option value="' + esc(u[0]) + '">' + esc(unitLabel(u)) + '</option>').join('');
    from.innerHTML = opts; to.innerHTML = opts; const d = UNIT_DEFAULTS[cat.value] || [c.list[0][0], c.list[1][0]]; from.value = d[0]; to.value = d[1]; calc();
  };
  const calc = () => {
    const out = $c('uOut'), all = $c('uAll'), c = C.UNITS[cat.value];
    try {
      const v = need(parseNum(val.value), T('Value')), r = C.convertUnit(cat.value, from.value, to.value, v);
      showRows(out, [R_(T('Result'), numShow(v) + ' ' + from.value + '  =  ' + numShow(r) + ' ' + to.value, { big: 1 })]);
      if (!c.temp && !c.fuel) out.appendChild(rowNote('1 ' + from.value + ' = ' + C.fmt(C.convertUnit(cat.value, from.value, to.value, 1), 10) + ' ' + to.value));
      const names = c.list.map(u => ({ l: unitLabel(u), v: numShow(C.convertUnit(cat.value, from.value, u[0], v)) + ' ' + u[0] }));
      all.innerHTML = ''; names.forEach(n => { const d = document.createElement('div'); d.className = 'cRow'; const l = document.createElement('span'); l.className = 'cl'; l.textContent = n.l; const vv = document.createElement('span'); vv.className = 'cv'; vv.setAttribute('data-no-i18n', ''); vv.textContent = n.v; d.append(l, vv); all.appendChild(d); });
    } catch (e) { out.innerHTML = '<div class="calcErr"></div>'; out.firstChild.textContent = tr(e.message); all.innerHTML = ''; }
  };
  cat.addEventListener('change', fill); [from, to].forEach(s => s.addEventListener('change', calc)); val.addEventListener('input', calc);
  $c('uSwap').addEventListener('click', () => { const a = from.value; from.value = to.value; to.value = a; calc(); });
  relang = calc; fill();
}
function rowNote(t) { const d = document.createElement('div'); d.className = 'calcNote'; d.setAttribute('data-no-i18n', ''); d.textContent = t; return d; }

/* ---------- Money ---------- */
let FX = (() => { try { const j = JSON.parse(LS.getItem('starkFxRates') || 'null'); if (j && j.rates && j.rates.USD) return j; } catch (_) {} return { t: 0, rates: C.builtinRates(), src: 'builtin' }; })();
const isOnline = () => { try { return typeof starkIsOnline === 'function' ? starkIsOnline() : navigator.onLine; } catch (_) { return navigator.onLine; } };
async function fxRefresh() {
  if (!isOnline()) throw new Error(T('You are offline — showing the saved rates'));
  const get = async url => { const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 9000); try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(to); } };
  let rates = null;
  try { const j = await get('https://open.er-api.com/v6/latest/USD'); if (j && j.result === 'success' && j.rates) rates = j.rates; } catch (_) {}
  if (!rates) { try { const j = await get('https://api.frankfurter.dev/v1/latest?base=USD'); if (j && j.rates) rates = Object.assign({ USD: 1 }, j.rates); } catch (_) {} }
  if (!rates) throw new Error(T('Could not reach the rate service — showing the saved rates'));
  const merged = Object.assign(C.builtinRates(), rates);
  FX = { t: Date.now(), rates: merged, src: 'live' };
  try { LS.setItem('starkFxRates', JSON.stringify(FX)); } catch (_) {}
  return FX;
}
const fxStamp = () => { const d = new Date(FX.t); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0') + ' ' + String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0') + ' UTC'; };
const curLabel = c => c[1] + ' (' + c[0] + ')';
const amtShow = x => Math.abs(x) >= 1 ? G(C.money(x, 'none', 2)) : C.fmt(x, 6);
function moneyUI() {
  const body = $c('calcBody'), opts = C.CURRENCIES.map(c => '<option value="' + c[0] + '">' + esc(curLabel(c)) + '</option>').join('');
  body.innerHTML = '<div class="calcTool"><div class="uRow"><label class="cf"><span>' + T('Amount') + '</span><input id="mAmt" type="text" inputmode="decimal" autocomplete="off" value="100" data-no-i18n></label>' +
    '<label class="cf"><span>' + T('From') + '</span><select id="mFrom">' + opts + '</select></label><button type="button" class="calcGhost swapBtn" id="mSwap" title="' + T('Swap') + '" aria-label="' + T('Swap') + '">⇄</button><label class="cf"><span>' + T('To') + '</span><select id="mTo">' + opts + '</select></label></div>' +
    '<div id="mOut" class="calcOut" aria-live="polite"></div><div class="fxInfo"><span id="mInfo"></span><button type="button" class="calcGhost small" id="mRef">' + T('Refresh rates') + '</button></div><div id="mMsg" class="calcNote"></div>' +
    '<div class="calcTitle">' + T('Popular currencies') + '</div><div id="mAll" class="calcOut"></div></div>';
  const from = $c('mFrom'), to = $c('mTo'), amt = $c('mAmt'); from.value = store.get('starkFxFrom', 'USD'); to.value = store.get('starkFxTo', 'INR');
  const info = () => { const i = $c('mInfo'); if (!i) return; i.textContent = FX.src === 'live' ? TP('Rates updated {0}', fxStamp()) : TP('Approximate built-in rates ({0}) — press Refresh when online for current rates', C.FX_BUILTIN_DATE); i.setAttribute('data-fx', FX.src); };
  const calc = () => {
    const out = $c('mOut'), all = $c('mAll');
    try {
      const a = need(parseNum(amt.value), T('Amount')), r = C.fxConvert(a, from.value, to.value, FX.rates), one = C.fxConvert(1, from.value, to.value, FX.rates);
      showRows(out, [R_(T('Converted amount'), amtShow(a) + ' ' + from.value + '  =  ' + amtShow(r) + ' ' + to.value, { big: 1 })]);
      out.appendChild(rowNote('1 ' + from.value + ' = ' + C.fmt(one, 6) + ' ' + to.value + '   ·   1 ' + to.value + ' = ' + C.fmt(1 / one, 6) + ' ' + from.value));
      all.innerHTML = ''; ['USD', 'INR', 'EUR', 'GBP', 'JPY', 'AED', 'AUD', 'CAD', 'SGD', 'CNY', 'CHF', 'SAR'].filter(c => c !== from.value).forEach(code => { const cur = C.CURRENCIES.find(c => c[0] === code); const d = document.createElement('div'); d.className = 'cRow'; const l = document.createElement('span'); l.className = 'cl'; l.textContent = curLabel(cur); const v = document.createElement('span'); v.className = 'cv'; v.setAttribute('data-no-i18n', ''); v.textContent = amtShow(C.fxConvert(a, from.value, code, FX.rates)) + ' ' + code; d.append(l, v); all.appendChild(d); });
      store.set('starkFxFrom', from.value); store.set('starkFxTo', to.value);
    } catch (e) { out.innerHTML = '<div class="calcErr"></div>'; out.firstChild.textContent = tr(e.message); all.innerHTML = ''; }
    info();
  };
  [from, to].forEach(s => s.addEventListener('change', calc)); amt.addEventListener('input', calc);
  $c('mSwap').addEventListener('click', () => { const a = from.value; from.value = to.value; to.value = a; calc(); });
  const msg = t => { const m = $c('mMsg'); if (m) { m.textContent = tr(t || ''); } };
  $c('mRef').addEventListener('click', async () => { msg(T('Updating…')); try { await fxRefresh(); msg(''); } catch (e) { msg(e.message); } calc(); });
  relang = () => { calc(); };
  calc();
  if (isOnline() && (!FX.t || Date.now() - FX.t > 6 * 3600 * 1000)) { fxRefresh().then(calc).catch(() => {}); }   // quietly refresh when the saved rates are old
}

/* ---------- tabs, open / close ---------- */
const TABS = [['Scientific', '∑'], ['Calculus', '∫'], ['Percentage', '%'], ['Units', '⇄'], ['Money', '¤'], ['Tax & Finance', '₹'], ['Number systems', '01'], ['Bin · Oct · Dec · Hex', '0x'], ['Statistics', 'σ'], ['nPr & nCr', 'nPr'], ['Geometry', '△'], ['Date & time', '◷'], ['Algebra', 'x=']];
function renderTabs() {
  const bar = $c('calcTabs'); if (!bar) return;
  bar.innerHTML = TABS.map(([n, ic]) => '<button type="button" role="tab" class="calcTab' + (n === activeTab ? ' on' : '') + '" data-tab="' + esc(n) + '" aria-selected="' + (n === activeTab) + '"><i data-no-i18n>' + esc(ic) + '</i><span>' + esc(n) + '</span></button>').join('');
}

/* ---------- Binary · Octal · Decimal · Hexadecimal: four boxes, type in any one and the others follow ---------- */
let basesState = { id: 'bDec', value: '255' };
function basesUI() {
  const defs = [[2, T('Binary (base 2)'), 'bBin', 'numeric', 'BIN'], [8, T('Octal (base 8)'), 'bOct', 'numeric', 'OCT'], [10, T('Decimal (base 10)'), 'bDec', 'text', 'DEC'], [16, T('Hexadecimal (base 16)'), 'bHex', 'text', 'HEX']];
  const msgs = { 2: T('Binary accepts only the digits 0 and 1.'), 8: T('Octal accepts only the digits 0 to 7.'), 10: T('Decimal accepts only the digits 0 to 9.'), 16: T('Hexadecimal accepts the digits 0 to 9 and the letters A to F.') };
  const body = $c('calcBody');
  body.innerHTML = '<div class="calcTool bases"><div class="calcNote">' + T('Type in any box — the other three update instantly. Whole numbers only; a leading − makes it negative. The prefixes 0b, 0o and 0x are accepted.') + '</div>' +
    defs.map(d => '<label class="cf"><span>' + esc(d[1]) + '</span><div class="bRow"><input id="' + d[2] + '" data-base="' + d[0] + '" type="text" inputmode="' + d[3] + '" autocomplete="off" autocapitalize="' + (d[0] === 16 ? 'characters' : 'off') + '" spellcheck="false" data-no-i18n><button type="button" class="cCopy" data-for="' + d[2] + '" title="' + esc(T('Copy')) + '">⧉</button></div></label>').join('') +
    '<div class="cBtns"><button type="button" class="calcGo" id="bNeg">± ' + T('Negate') + '</button><button type="button" class="calcGhost" id="bClear">' + T('Clear') + '</button></div>' +
    '<div id="bErr" class="calcErr" role="alert" hidden></div><div id="bInfo" class="calcOut" aria-live="polite"></div></div>';
  const box = id => $c(id), inputs = defs.map(d => box(d[2]));
  const DIG = '0123456789abcdefghijklmnopqrstuvwxyz';
  function parse(txt, base) {                              // BigInt, null (empty) or false (invalid)
    let t = String(txt).replace(/[\s_,]/g, '').toLowerCase(); if (!t) return null;
    let neg = false; if (/^[-−+]/.test(t)) { neg = t[0] !== '+'; t = t.slice(1); }
    t = t.replace(base === 2 ? /^0b/ : base === 8 ? /^0o/ : base === 16 ? /^0x/ : /^$/, '');
    if (!t || t.length > 400) return false;
    const B = BigInt(base); let v = 0n;
    for (const ch of t) { const d = DIG.indexOf(ch); if (d < 0 || d >= base) return false; v = v * B + BigInt(d); }
    return neg ? -v : v;
  }
  const grp = (str, n) => str.replace(new RegExp('\\B(?=(?:.{' + n + '})+$)', 'g'), ' ');   // from the right: 1111 0000
  function fmt(v, base) {
    const neg = v < 0n, a = neg ? -v : v, sg = neg ? '−' : '';
    if (base === 2) return sg + grp(a.toString(2), 4);
    if (base === 8) return sg + grp(a.toString(8), 3);
    if (base === 16) return sg + grp(a.toString(16).toUpperCase(), 4);
    return sg + G(a.toString(10));
  }
  const err = $c('bErr'), info = $c('bInfo');
  function setInfo(v) {
    if (v == null) { info.innerHTML = ''; return; }
    const a = v < 0n ? -v : v, bits = a === 0n ? 1 : a.toString(2).length, rows = [R_(T('Bits needed'), String(bits)), R_(T('Bytes'), String(Math.ceil(bits / 8)))];
    const n = a <= 0x10FFFFn ? Number(a) : -1;
    if (v >= 0n && n >= 32 && n !== 127 && !(n >= 128 && n < 160) && !(n >= 0xD800 && n <= 0xDFFF)) rows.push(R_(T('Character'), String.fromCodePoint(n), { raw: 1 }));
    showRows(info, rows);
  }
  function update(srcInput) {
    const base = +srcInput.dataset.base, v = parse(srcInput.value, base);
    basesState = { id: srcInput.id, value: srcInput.value };
    inputs.forEach(i => i.classList.remove('bad'));
    if (v === false) { srcInput.classList.add('bad'); err.hidden = false; err.textContent = msgs[base]; info.innerHTML = ''; return; }
    err.hidden = true;
    inputs.forEach(i => { if (i !== srcInput) i.value = v === null ? '' : fmt(v, +i.dataset.base); });
    setInfo(v);
  }
  inputs.forEach(i => {
    i.addEventListener('input', () => update(i));
    i.addEventListener('change', () => { const v = parse(i.value, +i.dataset.base); if (v !== null && v !== false) i.value = fmt(v, +i.dataset.base); });
  });
  body.querySelectorAll('.cCopy[data-for]').forEach(b => b.addEventListener('click', () => copyText(box(b.dataset.for).value, b)));
  $c('bClear').addEventListener('click', () => { inputs.forEach(i => { i.value = ''; i.classList.remove('bad'); }); err.hidden = true; info.innerHTML = ''; basesState = { id: 'bDec', value: '' }; box('bDec').focus(); });
  $c('bNeg').addEventListener('click', () => {
    const src = box(basesState.id) || box('bDec'), v = parse(src.value, +src.dataset.base);
    if (v == null || v === false) return;
    src.value = fmt(-v, +src.dataset.base); update(src);
  });
  const start = box(basesState.id) || box('bDec'); start.value = basesState.value; update(start);
  if (document.documentElement.dataset.input !== 'touch') box(basesState.id).focus();
  relang = () => { const keep = basesState; basesUI(); basesState = keep; const s2 = box(keep.id); if (s2) { s2.value = keep.value; update(s2); } };
}
function renderTab(name) {
  activeTab = TABS.some(t => t[0] === name) ? name : 'Scientific'; store.set('starkCalcTab', activeTab); relang = null; lastRun = null;
  renderTabs();
  if (activeTab === 'Scientific') { sciUI(); relang = () => { preview(); renderHist(); }; }
  else if (activeTab === 'Units') unitsUI();
  else if (activeTab === 'Money') moneyUI();
  else if (activeTab === 'Bin · Oct · Dec · Hex') basesUI();
  else { renderTools(activeTab); relang = () => { if (lastRun) lastRun(); }; }
  const on = document.querySelector('#calcTabs .calcTab.on'); if (on && on.scrollIntoView) try { on.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (_) {}
}
window.openCalculator = function (tab) {
  const m = $c('calcModal'); if (!m) return;
  const was = m.classList.contains('show');
  const g = $c('calcGrouping'); if (g) g.value = grouping;
  try { const a = document.activeElement, bx = $c('calcBox'); if (a && a !== document.body && bx && !bx.contains(a) && a.blur) a.blur(); } catch (_) {}
  m.classList.add('show');
  if (!was && window.__calcGeom) window.__calcGeom();
  renderTab(tab || activeTab);
};
window.closeCalculator = function () { const m = $c('calcModal'); if (m) m.classList.remove('show'); };
window.starkCalcRelang = function () { try { const m = $c('calcModal'); if (m && m.classList.contains('show') && relang) { renderTabs(); relang(); } } catch (_) {} };
(function wire() {
  const bar = $c('calcTabs'); if (bar) bar.addEventListener('click', e => { const b = e.target.closest('.calcTab'); if (b) renderTab(b.dataset.tab); });
  const g = $c('calcGrouping'); if (g) g.addEventListener('change', () => { grouping = g.value; store.set('starkCalcGrouping', grouping); if (relang) relang(); });
})();


/* synced from another device: re-read the account's calculator preferences and history */
window.__calcReload = function () {
  angle = store.get('starkCalcAngle', 'deg'); grouping = store.get('starkCalcGrouping', '');
  try { history = JSON.parse(store.get('starkCalcHistory', '[]')) || []; } catch (_) { history = []; }
  const g = $c('calcGrouping'); if (g) g.value = grouping;
  const m = $c('calcModal'); if (m && m.classList.contains('show')) renderTab(activeTab);
};

/* ---------- the calculator is a compact window: move it, resize it, it remembers where you left it ----------
   Works with mouse, finger and pen (pointer events). Drag the title bar; drag the corner grip to resize; double-click the bar to centre. */
(function floatWindow() {
  const m = $c('calcModal'), box = $c('calcBox'), bar = $c('calcBar'), grip = $c('calcGrip');
  if (!m || !box || !bar) return;
  const MINW = 300, MINH = 340;
  const place = (x, y) => {
    const vx = Math.max(0, innerWidth - Math.min(box.offsetWidth, innerWidth)), vy = Math.max(0, innerHeight - Math.min(box.offsetHeight, innerHeight));   // the whole window stays on screen
    box.style.left = Math.min(Math.max(0, x), vx) + 'px'; box.style.top = Math.min(Math.max(0, y), vy) + 'px';
  };
  const center = () => place((innerWidth - box.offsetWidth) / 2, Math.max(8, (innerHeight - box.offsetHeight) / 2));
  const fit = () => { if (box.offsetWidth > innerWidth) box.style.width = innerWidth + 'px'; if (box.offsetHeight > innerHeight) box.style.height = innerHeight + 'px'; };
  const read = k => { try { const o = JSON.parse(store.get(k, 'null')); return o && isFinite(o.x != null ? o.x : o.w) ? o : null; } catch (_) { return null; } };
  window.__calcGeom = function () {                                  // called every time the window opens
    const sz = read('starkCalcSize2');
    if (sz && sz.w >= MINW && sz.h >= MINH) { box.style.width = Math.min(sz.w, innerWidth) + 'px'; box.style.height = Math.min(sz.h, innerHeight) + 'px'; }
    else { box.style.width = box.style.height = ''; }
    const pos = read('starkCalcPos2');
    if (pos) place(pos.x, pos.y); else center();
  };
  let d = null;
  bar.addEventListener('pointerdown', e => {
    if (e.button > 0 || e.target.closest('button,select,label,input,a')) return;
    d = { dx: e.clientX - box.offsetLeft, dy: e.clientY - box.offsetTop };
    try { bar.setPointerCapture(e.pointerId); } catch (_) {}
    m.classList.add('dragging'); e.preventDefault();
  });
  bar.addEventListener('pointermove', e => { if (d) place(e.clientX - d.dx, e.clientY - d.dy); });
  const end = () => { if (!d) return; d = null; m.classList.remove('dragging'); store.set('starkCalcPos2', JSON.stringify({ x: box.offsetLeft, y: box.offsetTop })); };
  bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
  bar.addEventListener('dblclick', e => { if (e.target.closest('button,select,label,input,a')) return; center(); try { LS.removeItem('starkCalcPos2'); } catch (_) {} });
  let r = null;                                                      // corner grip: resize by mouse OR finger
  if (grip) {
    grip.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      r = { x: e.clientX, y: e.clientY, w: box.offsetWidth, h: box.offsetHeight };
      try { grip.setPointerCapture(e.pointerId); } catch (_) {}
      m.classList.add('dragging'); e.preventDefault(); e.stopPropagation();
    });
    grip.addEventListener('pointermove', e => {
      if (!r) return;
      box.style.width = Math.max(MINW, Math.min(r.w + e.clientX - r.x, innerWidth - box.offsetLeft)) + 'px';
      box.style.height = Math.max(MINH, Math.min(r.h + e.clientY - r.y, innerHeight - box.offsetTop)) + 'px';
    });
    const rend = () => { if (r) { r = null; m.classList.remove('dragging'); } };
    grip.addEventListener('pointerup', rend); grip.addEventListener('pointercancel', rend);
  }
  window.addEventListener('resize', () => { if (m.classList.contains('show')) { fit(); place(box.offsetLeft, box.offsetTop); } });
  if (window.ResizeObserver) {                                       // remember the size you drag it to
    let tm = 0;
    new ResizeObserver(() => {
      if (!m.classList.contains('show')) return;
      clearTimeout(tm); tm = setTimeout(() => { if (box.offsetWidth >= MINW) { store.set('starkCalcSize2', JSON.stringify({ w: box.offsetWidth, h: box.offsetHeight })); place(box.offsetLeft, box.offsetTop); } }, 250);
    }).observe(box);
  }
})();

/* ---------- touch extras (Scientific): hold the erase key to clear everything, swipe sideways on the small line above the result to erase ---------- */
(function calcTouch() {
  let lp = 0, fired = false, sw = null;
  const bsSel = '#sciKeys .key[data-a="bs"]';
  document.addEventListener('pointerdown', e => {
    const t = e.target && e.target.closest ? e.target : null; if (!t) return;
    if (t.closest(bsSel)) { fired = false; clearTimeout(lp); lp = setTimeout(() => { fired = true; const ac = document.querySelector('#sciKeys .key[data-a="ac"]'); if (ac) ac.click(); }, 550); }
    if (e.pointerType !== 'mouse' && t.closest('#sciPrev,.sciTop')) sw = { x: e.clientX, y: e.clientY };
  }, true);
  const stop = () => clearTimeout(lp);
  document.addEventListener('pointerup', e => {
    stop();
    if (!sw) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y; sw = null;
    if (Math.abs(dx) > 50 && Math.abs(dy) < 30) { const b = document.querySelector(bsSel); if (b) b.click(); }
  }, true);
  document.addEventListener('pointercancel', () => { stop(); sw = null; }, true);
  document.addEventListener('click', e => {                          // the click that ends a long-press must not erase one more character
    if (fired && e.target && e.target.closest && e.target.closest(bsSel)) { fired = false; e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
})();

/* ---------- keyboard: type numbers, brackets and keys straight into the calculator (Scientific) ----------
   0-9 . + - * / ^ % ! ( )   = or Enter -> equals   Backspace -> erase   Delete -> clear all   Esc -> clear, then close
   @ -> square root   F9 -> +/-   and, when no text box has the focus:  P -> pi   Q -> x squared   R -> 1/x
   The window never steals keys while you are typing in another box (chat bar, tasks ...). */
(function calcKeyboard() {
  const keys = () => [...document.querySelectorAll('#sciKeys .key')];
  const flash = b => { if (!b) return; b.classList.add('kb'); setTimeout(() => b.classList.remove('kb'), 140); };
  const byIns = ch => keys().find(b => b.dataset.i === ch);
  const byAct = a => keys().find(b => b.dataset.a === a && b.offsetParent !== null) || keys().find(b => b.dataset.a === a);
  const press = (b) => { if (!b) return false; flash(b); b.click(); return true; };
  window.addEventListener('keydown', e => {
    const m = $c('calcModal'), box = $c('calcBox'), inp = $c('sciIn');
    if (!m || !m.classList.contains('show') || activeTab !== 'Scientific' || !inp) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;              // Ctrl+C / Ctrl+V ... stay native
    const t = e.target, tag = t && t.tagName, inBox = !!(box && t && box.contains(t)), inField = t === inp;
    if (!inBox && t && t !== document.body && t !== document.documentElement) return;   // focus is in some other box or button: hands off
    if (inBox && !inField && (tag === 'SELECT' || tag === 'TEXTAREA' || (tag === 'INPUT'))) return;
    const k = e.key, empty = !inp.value.trim();
    const focusField = () => { if (document.documentElement.dataset.input !== 'touch') inp.focus(); };
    const done = () => { e.preventDefault(); e.stopImmediatePropagation(); };

    if (k === 'Enter' || k === '=') {
      if (k === '=' && empty) return;
      done(); focusField(); flash(byAct('eq')); equals(); return;
    }
    if (k === 'Escape') { if (!empty || justEval) { done(); focusField(); press(byAct('ac')); } return; }  // second Esc closes
    if (k === 'Delete') { done(); focusField(); press(byAct('ac')); return; }
    if (k === 'Backspace') {
      if (inField && !justEval) { flash(byAct('bs')); return; }                  // normal text editing
      done(); focusField(); press(byAct('bs')); return;
    }
    if (k === 'F9') { done(); press(byAct('neg')); return; }
    if (k === ' ' && !inField) { done(); return; }                                 // Space must not re-press a focused key
    if (k.length !== 1) return;                                                    // arrows, Tab, F-keys ... untouched

    let ch = k;
    if (ch === '@') ch = 'sqrt(';
    else if (ch === ',' && !inField) ch = '.';
    else if ((ch === 'x' || ch === 'X') && /[0-9).]$/.test(inp.value.slice(0, inp.selectionStart == null ? inp.value.length : inp.selectionStart))) ch = '*';
    else if (!inField) {
      const lc = ch.toLowerCase();
      if (lc === 'p') ch = 'π'; else if (lc === 'q') ch = '^2'; else if (lc === 'r') ch = '1/(';
    }
    if (!inField || justEval || ch !== k) {                                       // not plain typing in the box: insert it ourselves
      done(); focusField();
      insertText(ch, 0);
      flash(byIns(k) || byIns(ch));
    } else {
      flash(byIns(k));                                                              // plain typing: the browser inserts it, we just light the key
    }
  }, true);
})();

/* ---------- calculator answers in chat and voice ---------- */
const BASEN = { binary: 2, bin: 2, octal: 8, oct: 8, decimal: 10, dec: 10, hex: 16, hexadecimal: 16 };
const CUR_WORDS = { dollar: 'USD', dollars: 'USD', usd: 'USD', rupee: 'INR', rupees: 'INR', inr: 'INR', euro: 'EUR', euros: 'EUR', pound: 'GBP', pounds: 'GBP', sterling: 'GBP', yen: 'JPY', dirham: 'AED', dirhams: 'AED', riyal: 'SAR', riyals: 'SAR', yuan: 'CNY', franc: 'CHF', francs: 'CHF' };
const curCode = w => { w = String(w).toLowerCase(); if (CUR_WORDS[w]) return CUR_WORDS[w]; const u = w.toUpperCase(); return FX.rates[u] ? u : null; };
const numArg = s => { const v = parseNum(String(s).replace(/,/g, '')); return v; };
function chatCalc(raw) {
  let q = String(raw || '').trim(); if (!q || q.length > 220) return null;
  q = q.replace(/[?!]+$/, '').replace(/\s+/g, ' ').trim();
  const ql = q.toLowerCase().replace(/^(?:hey stark[, ]*|stark[, ]*|please\s+|can you\s+|could you\s+|tell me\s+|calculate\s+|compute\s+|find\s+)+/, '').replace(/^what(?:'s|’s| is| are)\s+/, '').trim();
  let m;
  // ----- calculus -----
  if ((m = /^(?:the\s+)?(second|third|2nd|3rd|fourth|4th)\s+derivative\s+of\s+(.+)$/.exec(ql))) { const o = { second: 2, '2nd': 2, third: 3, '3rd': 3, fourth: 4, '4th': 4 }[m[1]]; const d = C.differentiate(m[2].replace(/^\((.*)\)$/, '$1'), 'x', o); return 'd' + (o > 1 ? o : '') + '/dx' + (o > 1 ? o : '') + ' [' + m[2] + '] = ' + d.text; }
  if ((m = /^(?:the\s+)?(?:derivative|differentiation)\s+(?:of\s+)?(.+?)(?:\s+(?:with respect to|wrt|w\.r\.t\.?)\s+x)?$/.exec(ql)) || (m = /^differentiate\s+(.+)$/.exec(ql)) || (m = /^d\/dx\s*(?:of\s*)?(.+)$/.exec(ql))) { const e = m[1].replace(/^\((.*)\)$/, '$1'); const d = C.differentiate(e, 'x', 1); return 'd/dx [' + e + '] = ' + d.text; }
  if ((m = /^(?:the\s+)?(?:definite\s+)?(?:integral|integration|antiderivative)\s+(?:of\s+)?(.+?)(?:\s+from\s+(.+?)\s+to\s+(.+))?$/.exec(ql)) || (m = /^integrate\s+(.+?)(?:\s+from\s+(.+?)\s+to\s+(.+))?$/.exec(ql)) || (m = /^∫\s*(.+?)(?:\s+from\s+(.+?)\s+to\s+(.+))?$/.exec(ql))) {
    let e = m[1].replace(/\s*d\s*x$/, '').replace(/^\((.*)\)$/, '$1').trim();
    let lo = m[2], hi = m[3]; if (!lo) { const mm = /^(.+?)\s+(?:between|from)\s+(.+?)\s+(?:and|to)\s+(.+)$/.exec(e); if (mm) { e = mm[1]; lo = mm[2]; hi = mm[3]; } }
    const I = C.integrate(e, 'x'); let out = '∫ ' + e + ' dx = ' + (I.text || 'no simple closed form');
    if (lo && hi) { const pn = s => { s = String(s).trim().toLowerCase(); if (/^(inf|infinity|∞)$/.test(s)) return Infinity; if (/^-\s*(inf|infinity|∞)$/.test(s)) return -Infinity; return numArg(s); }; const a = pn(lo), b = pn(hi); if (isNaN(a) || isNaN(b)) return null; out = '∫ from ' + lo + ' to ' + hi + ' of ' + e + ' dx = ' + C.fmt(C.integralNumeric(C.mkF(C.parseExpr(e), { angle: 'rad' }), a, b), 11) + (I.text ? '\nAntiderivative: ' + I.text : ''); }
    return out;
  }
  if ((m = /^(?:the\s+)?limit\s+(?:of\s+)?(.+?)\s+as\s+x?\s*(?:approaches|tends to|goes to|->|→|=)\s*(.+)$/.exec(ql))) { const t = m[2].trim().toLowerCase(); const x0 = /^(inf|infinity|∞)$/.test(t) ? Infinity : /^-\s*(inf|infinity|∞)$/.test(t) ? -Infinity : numArg(t); if (isNaN(x0)) return null; return 'limit of ' + m[1] + ' as x → ' + m[2] + ' = ' + C.limitOf(m[1], x0, 'both').text; }
  if ((m = /^solve\s+(?:for\s+x\s*[:,]?\s*)?(.+)$/.exec(ql)) && /[x=]/.test(m[1])) {
    const r = C.solveEquation(m[1], -100, 100); if (r.kind === 'all') return 'Every x is a solution.'; if (r.kind === 'none') return 'No solution.';
    if (!r.roots.length) return 'No solutions found between -100 and 100.';
    return m[1] + '  →  ' + r.roots.slice(0, 8).map(z => 'x = ' + C.cfmt(z)).join(',  ') + (r.roots.length > 8 ? ', …' : '');
  }
  // ----- number systems -----
  const bw = '(binary|bin|octal|oct|decimal|dec|hexadecimal|hex)';
  if ((m = new RegExp('^(?:convert\\s+)?(?:the\\s+)?(?:number\\s+)?(-?(?:0x|0b|0o)?[0-9a-f.]+)\\s*(?:in\\s+|from\\s+)?(?:' + bw + '|base\\s*(\\d+))?\\s*(?:to|in|into|as)\\s*(?:' + bw + '|base\\s*(\\d+))$', 'i').exec(ql))) {
    let s = m[1], from = m[2] ? BASEN[m[2]] : m[3] ? +m[3] : 0, to = m[4] ? BASEN[m[4]] : m[5] ? +m[5] : 0;
    if (/^-?0x/.test(s)) { from = 16; s = s.replace('0x', ''); } else if (/^-?0b/.test(s)) { from = 2; s = s.replace('0b', ''); } else if (/^-?0o/.test(s)) { from = 8; s = s.replace('0o', ''); }
    if (!to) return null; if (!from) from = /[a-f]/i.test(s) ? 16 : 10; if (from < 2 || from > 36 || to < 2 || to > 36) return null;
    try { return s + ' (base ' + from + ') = ' + C.convertBase(s, from, to) + ' (base ' + to + ')'; } catch (_) { return null; }
  }
  if ((m = new RegExp('^' + bw + '\\s+(?:of|for)\\s+(-?\\d+)$', 'i').exec(ql))) return m[2] + ' in ' + m[1] + ' = ' + C.convertBase(m[2], 10, BASEN[m[1].toLowerCase()]);
  if ((m = /^(?:the\s+)?roman\s+numerals?\s+(?:of|for)\s+(\d+)$/.exec(ql)) || (m = /^(\d+)\s+(?:in|as)\s+roman(?:\s+numerals?)?$/.exec(ql))) return m[1] + ' = ' + C.toRoman(+m[1]);
  if ((m = /^(?:write\s+)?([\d,.]+)\s+in\s+words$/.exec(ql)) || (m = /^(?:the\s+)?(?:number\s+)?([\d,.]+)\s+in\s+(indian)\s+words$/.exec(ql))) return m[1] + ' = ' + C.numberToWords(m[1].replace(/,/g, ''), (m[2] === 'indian' || /lakh|crore/.test(q)) ? 'in' : 'intl');
  if ((m = /^prime\s+factors?\s+(?:of\s+)?(\d+)$/.exec(ql)) || (m = /^factori[sz]e\s+(\d+)$/.exec(ql))) { const f = C.primeFactors(+m[1]), cnt = {}; f.forEach(p => { cnt[p] = (cnt[p] || 0) + 1; }); return m[1] + ' = ' + Object.keys(cnt).map(p => p + (cnt[p] > 1 ? '^' + cnt[p] : '')).join(' × ') + (f.length === 1 ? '  (prime)' : ''); }
  if ((m = /^(gcd|hcf|lcm)\s+(?:of\s+)?([\d,\s]+?)(?:\s+and\s+(\d+))?$/.exec(ql)) || (m = /^(?:the\s+)?(gcd|hcf|lcm)\s+(?:of\s+)?(\d+)\s+and\s+(\d+)$/.exec(ql))) { const nums = ((m[2] || '') + ' ' + (m[3] || '')).split(/[\s,]+/).filter(Boolean).map(Number); if (nums.length < 2 || nums.some(x => !isFinite(x))) return null; const isG = m[1] !== 'lcm'; const r = nums.reduce((p, c) => isG ? C.gcdN(p, c) : Math.abs(p * c) / (C.gcdN(p, c) || 1)); return m[1].toUpperCase() + ' of ' + nums.join(', ') + ' = ' + r; }
  if ((m = /^(?:the\s+)?factorial\s+of\s+(\d+)$/.exec(ql))) return m[1] + '! = ' + C.calculate(m[1] + '!').text;
  if ((m = /^(?:the\s+)?(?:average|mean|median|sum|total)\s+of\s+(.+)$/.exec(ql)) && /\d/.test(m[1])) { try { const nums = C.parseList(m[1].replace(/\band\b/g, ',')); const s = C.stats(nums), w = ql.split(' ')[0].replace('the', ''); const label = /median/.test(ql) ? 'median' : /sum|total/.test(ql) ? 'sum' : 'mean'; return label + ' of ' + nums.join(', ') + ' = ' + C.fmt(label === 'median' ? s.median : label === 'sum' ? s.sum : s.mean); } catch (_) { return null; } }
  // ----- money & tax -----
  if ((m = /^(?:convert\s+)?([\d,.]+)\s*([a-z]{3,10})\s+(?:to|in|into|=)\s+([a-z]{3,10})$/.exec(ql))) {
    const a = numArg(m[1]), f = curCode(m[2]), t = curCode(m[3]);
    if (isFinite(a) && f && t && f !== t) { const r = C.fxConvert(a, f, t, FX.rates); return amtShow(a) + ' ' + f + ' = ' + amtShow(r) + ' ' + t + (FX.src === 'live' ? '  (rates of ' + fxStamp() + ')' : '  (approximate built-in rate from ' + C.FX_BUILTIN_DATE + ' — open Calculator → Money and press Refresh when online for the current rate)'); }
  }
  {
    let rate = NaN, amt = NaN, kind = '';
    if ((m = /^(?:add\s+)?(gst|vat|tax)\s*(?:of\s+)?(\d+(?:\.\d+)?)\s*%?\s+(?:on|to|of)\s+([\d,.]+)$/.exec(ql))) { kind = m[1]; rate = +m[2]; amt = numArg(m[3]); }
    else if ((m = /^(gst|vat|tax)\s+(?:on|of)\s+([\d,.]+)\s+(?:at|@)\s*(\d+(?:\.\d+)?)\s*%?$/.exec(ql))) { kind = m[1]; amt = numArg(m[2]); rate = +m[3]; }
    if (kind && isFinite(rate) && isFinite(amt)) { const tax = amt * rate / 100; return kind.toUpperCase() + ' ' + rate + '% on ' + G(C.money(amt, 'none')) + ': tax = ' + G(C.money(tax, 'none')) + ', total = ' + G(C.money(amt + tax, 'none')); }
  }
  if ((m = /^(?:remove|exclude|subtract|deduct)\s+(gst|vat|tax)\s*(?:of\s+)?(\d+(?:\.\d+)?)\s*%?\s+(?:from|of|in)\s+([\d,.]+)$/.exec(ql))) { const rate = +m[2], gross = numArg(m[3]); const net = gross / (1 + rate / 100); return m[1].toUpperCase() + ' ' + rate + '% included in ' + G(C.money(gross, 'none')) + ': price before tax = ' + G(C.money(net, 'none')) + ', tax = ' + G(C.money(gross - net, 'none')); }
  if ((m = /^emi\s+(?:for|of|on)\s+([\d,.]+)\s+(?:at|@)\s*([\d.]+)\s*%?\s+(?:for|over)\s+([\d.]+)\s*(years?|yrs?|months?)$/.exec(ql))) { const p = numArg(m[1]), r = +m[2]; let n = +m[3]; if (/^y/.test(m[4])) n *= 12; const e = C.emi(p, r, n); return 'EMI = ' + G(C.money(e, 'none')) + ' per month · total payment ' + G(C.money(e * n, 'none')) + ' · total interest ' + G(C.money(e * n - p, 'none')); }
  if ((m = /^(?:the\s+)?percent(?:age)?\s+(?:change|increase|decrease|difference)\s+from\s+([\d,.]+)\s+to\s+([\d,.]+)$/.exec(ql))) { const a = numArg(m[1]), b = numArg(m[2]); return 'change from ' + a + ' to ' + b + ' = ' + C.fmt((b - a) / Math.abs(a) * 100) + '%'; }
  // ----- scientific expressions (trig in degrees unless you say radians) -----
  if (/\d|\bpi\b|π/.test(ql)) {
    const rad = /\brad(?:ians?)?\b/.test(ql), expr = ql.replace(/\bradians?\b|\brad\b/g, '').replace(/\bdegrees?\b/g, '°').trim();
    if (/(?:sin|cos|tan|sec|csc|cot|ln|log|sqrt|cbrt|exp|abs|asin|acos|atan|sinh|cosh|tanh|ncr|npr|gcd|lcm|floor|ceil|round|pi|π|hypot|fact|gamma|root|arcsin|arccos|arctan)/.test(expr) && !/[xyz]\b/.test(expr.replace(/exp|hypot|sec/g, ''))) {
      try { const r = C.calculate(expr, { angle: rad ? 'rad' : 'deg' }); if (typeof r.value === 'number' && isNaN(r.value)) return 'That is not a real number (undefined).'; return expr + ' = ' + r.text + (/(?:sin|cos|tan|sec|csc|cot|arcsin|arccos|arctan|asin|acos|atan)/.test(expr) ? '  (' + (rad ? 'radians' : 'degrees') + ')' : ''); } catch (_) { return null; }
    }
  }
  return null;
}
window.starkCalcChat = function (q) { try { return chatCalc(q); } catch (e) { return null; } };
(function hook() {
  const base = window.starkMathAnswer;
  window.starkMathAnswer = function (q) { let r = null; try { r = typeof base === 'function' ? base(q) : null; } catch (_) {} return r || window.starkCalcChat(q); };
})();
})();

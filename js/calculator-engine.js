/* =====================================================================
   STARK CALCULATOR ENGINE — pure maths, no screen code (so it can be tested on its own).
   Parser -> expression tree -> exact (BigInt) or decimal evaluation, symbolic derivative / integral (every symbolic result
   is checked numerically before it is shown), numeric integral / limit / equation solving, finance, number systems,
   statistics, geometry, dates, matrices and unit tables.
   Numbers are always written with the digits 0-9, whatever the interface language is.
   ===================================================================== */
(function (root) {
'use strict';
const PI = Math.PI;

/* ---------- number formatting (never locale dependent: digits stay 0-9) ---------- */
function fmt(v, sig) {
  if (typeof v === 'bigint') return v.toString();
  if (typeof v !== 'number' || isNaN(v)) return 'undefined';
  if (!isFinite(v)) return v > 0 ? '∞' : '-∞';
  sig = sig || 12;
  let r = Number(v.toPrecision(sig));
  if (Object.is(r, -0)) r = 0;
  const a = Math.abs(r);
  if (a !== 0 && (a >= 1e15 || a < 1e-6)) {
    let s = r.toExponential(Math.min(sig - 1, 10)).replace(/\.?0+e/, 'e').replace('e+', 'e');
    return s;
  }
  return String(r);
}
function group(str, mode) {           // digit grouping: 'in' (12,34,567) | 'intl' (1,234,567) | 'none'
  if (mode === 'none' || !mode) return str;
  const m = /^(-?)(\d+)(\.\d+)?(e.*)?$/.exec(str); if (!m) return str;
  let ip = m[2], out;
  if (mode === 'in' && ip.length > 3) out = ip.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + ip.slice(-3);
  else out = ip.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return m[1] + out + (m[3] || '') + (m[4] || '');
}
function money(v, mode, dp) { const n = Number(v); if (!isFinite(n)) return 'undefined'; return group((Math.round(n * Math.pow(10, dp == null ? 2 : dp)) / Math.pow(10, dp == null ? 2 : dp)).toFixed(dp == null ? 2 : dp), mode); }

/* ---------- tokenizer ---------- */
const FUNCS = ['asinh', 'acosh', 'atanh', 'arcsin', 'arccos', 'arctan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'sin', 'cos', 'tan', 'sec', 'csc', 'cot',
  'log2', 'log10', 'logb', 'log', 'ln', 'exp', 'sqrt', 'cbrt', 'abs', 'floor', 'ceil', 'round', 'sign', 'fact', 'gamma', 'ncr', 'npr', 'gcd', 'lcm', 'min', 'max', 'mod', 'root', 'sum', 'prod', 'rad', 'deg', 'pow', 'frac', 'trunc', 'hypot'];
const ALIAS = { arcsin: 'asin', arccos: 'acos', arctan: 'atan' };
const CONSTS = { pi: PI, e: Math.E, phi: (1 + Math.sqrt(5)) / 2, tau: 2 * PI };
function tokenize(src) {
  let s = String(src == null ? '' : src).replace(/\s+/g, ' ');
  s = s.replace(/[×✕·⋅∗]/g, '*').replace(/÷/g, '/').replace(/[−–—]/g, '-').replace(/π/g, ' pi ').replace(/√/g, ' sqrt ').replace(/∛/g, ' cbrt ').replace(/∞/g, ' inf ')
    .replace(/²/g, '^2').replace(/³/g, '^3').replace(/\*\*/g, '^').replace(/°/g, ' deg_ ').replace(/\bdegrees?\b/gi, ' deg_ ');
  s = s.replace(/(\d),(?=\d{3}(?!\d))/g, '$1');            // 1,000
  const out = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === ' ') { i++; continue; }
    let m;
    if ((m = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(s.slice(i)))) {
      // "2e" / "3x": a number followed by the constant e is NOT an exponent unless digits follow
      out.push({ k: 'n', v: m[0] }); i += m[0].length; continue;
    }
    if ((m = /^[A-Za-z_][A-Za-z_0-9]*/.exec(s.slice(i)))) {
      const word = m[0].toLowerCase();
      if (word === 'deg_') { out.push({ k: 'o', v: 'deg' }); i += m[0].length; continue; }
      if (word === 'inf' || word === 'infinity') { out.push({ k: 'n', v: 'Infinity' }); i += m[0].length; continue; }
      if (word === 'ans') { out.push({ k: 'v', v: 'ans' }); i += 3; continue; }
      if (word === 'mod') { out.push({ k: 'o', v: 'mod' }); i += 3; continue; }
      // longest known function / constant at this position, else single-letter variable
      let found = null;
      for (const f of FUNCS) if (word.startsWith(f) && (!found || f.length > found.length)) found = f;
      for (const k of Object.keys(CONSTS)) if (word.startsWith(k) && (!found || k.length > found.length)) found = k;
      if (found && (found in CONSTS)) { out.push({ k: 'c', v: found }); i += found.length; continue; }
      if (found) { out.push({ k: 'f', v: ALIAS[found] || found }); i += found.length; continue; }
      out.push({ k: 'v', v: m[0][0] }); i += 1; continue;
    }
    if ('+-*/^()!%|,=<>'.includes(c)) { out.push({ k: 'o', v: c }); i++; continue; }
    throw new Error('Unexpected symbol “' + c + '”');
  }
  return out;
}

/* ---------- parser -> tree ---------- */
const num = v => ({ t: 'num', v });
const vr = n => ({ t: 'var', n });
const cst = n => ({ t: 'const', n });
const bin = (op, a, b) => ({ t: 'bin', op, a, b });
const neg = a => ({ t: 'neg', a });
const fn = (n, ...args) => ({ t: 'fn', n, args });
function parse(src) {
  const T = tokenize(src); let p = 0;
  const peek = () => T[p], isO = v => T[p] && T[p].k === 'o' && T[p].v === v;
  let absOpen = 0;
  const startsOperand = t => t && (t.k === 'n' || t.k === 'c' || t.k === 'v' || t.k === 'f' || (t.k === 'o' && (t.v === '(' || (t.v === '|' && absOpen === 0))));
  function expr() {
    let l = term();
    while (isO('+') || isO('-')) {
      const op = T[p++].v, r = term();
      if (r.t === 'pct') l = bin(op, l, bin('*', l, bin('/', r.a, num(100))));     // 200 + 10%  = 200 + 10% of 200
      else l = bin(op, l, r.t === 'pct' ? bin('/', r.a, num(100)) : r);
    }
    return l;
  }
  function term() {
    let l = unary();
    for (;;) {
      if (isO('*') || isO('/') || (peek() && peek().k === 'o' && peek().v === 'mod')) { const op = T[p++].v; l = bin(op, fix(l), fix(unary())); }
      else if (startsOperand(peek()) && !(peek().k === 'n' && l.t === 'num' && false)) { l = bin('*', fix(l), fix(unary())); }   // 2x, 2(3+4), 3 sin x
      else break;
    }
    return l;                      // a bare percent stays a percent so that  200 + 10%  can be read correctly
  }
  function fix(n) { return n.t === 'pct' ? bin('/', n.a, num(100)) : n; }
  function unary() {
    if (isO('-')) { p++; return neg(fix(unary())); }
    if (isO('+')) { p++; return unary(); }
    return power();
  }
  function power() {
    let b = postfix();
    if (isO('^')) { p++; const e = unary(); b = bin('^', fix(b), fix(e)); }
    return b;
  }
  function postfix() {
    let v = primary();
    for (;;) {
      if (isO('!')) { p++; v = fn('fact', fix(v)); }
      else if (isO('%')) { p++; v = { t: 'pct', a: fix(v) }; }
      else if (isO('deg')) { p++; v = fn('degmark', fix(v)); }
      else break;
    }
    return v;
  }
  function funcArg() {          // sin x, sin 2x, ln x^2 : a product of simple factors with powers
    if (isO('(')) return primary2();
    let a = powerNoUnary();
    while (startsOperand(peek()) && peek().k !== 'f') a = bin('*', a, powerNoUnary());
    return a;
  }
  function primary2() { return postfixOnly(primary()); }
  function postfixOnly(v) { return v; }
  function powerNoUnary() {
    let neg1 = false;
    if (isO('-')) { p++; neg1 = true; }
    let b = postfix();
    if (isO('^')) { p++; b = bin('^', fix(b), unary()); }
    return neg1 ? neg(b) : b;
  }
  function primary() {
    const t = T[p];
    if (!t) throw new Error('The expression ends too early');
    if (t.k === 'n') { p++; return num(t.v === 'Infinity' ? Infinity : parseFloat(t.v)); }
    if (t.k === 'c') { p++; return cst(t.v); }
    if (t.k === 'v') { p++; return vr(t.v); }
    if (t.k === 'f') {
      p++;
      const name = t.v;
      if (isO('(')) {
        p++; const args = [];
        if (!isO(')')) { for (;;) { args.push(fix(expr())); if (isO(',')) { p++; continue; } break; } }
        if (!isO(')')) throw new Error('Missing )'); p++;
        let node = fn(name, ...args);
        if (isO('^') && ['sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'sinh', 'cosh', 'tanh', 'ln', 'log'].includes(name) && args.length === 1) {   // sin(x)^2 stays (sin x)^2 — handled by power(), nothing to do
        }
        return node;
      }
      if (name === 'sum' || name === 'prod') throw new Error(name + ' needs brackets: ' + name + '(expression, k, from, to)');
      const arg = funcArg();
      // sin^2 x written as sin x ^ 2 is read as sin(x^2); people usually mean (sin x)^2 only when typing sin^2(x) — handled below
      return fn(name, fix(arg));
    }
    if (isO('(')) { p++; const e = expr(); if (!isO(')')) throw new Error('Missing )'); p++; return e; }
    if (isO('|')) { p++; absOpen++; const e = expr(); absOpen--; if (!isO('|')) throw new Error('Missing closing |'); p++; return fn('abs', e); }
    throw new Error('Unexpected “' + t.v + '”');
  }
  // sin^2(x) / cos^2 x style: rewrite  f ^ n ( … )  before parsing is awkward, so handle via a pre-pass on the token list
  const e = expr();
  if (p < T.length) throw new Error('Unexpected “' + T[p].v + '”');
  return fix(e);
}
// allow sin^2(x), cos^3 x : pre-process the text
function preprocess(src) {
  return String(src).replace(/\b(sinh|cosh|tanh|sin|cos|tan|sec|csc|cot|ln|log)\s*\^\s*(\d+)\s*(\()/gi, '($1$3').replace(/\b(sinh|cosh|tanh|sin|cos|tan|sec|csc|cot|ln|log)\s*\^\s*(\d+)\s*([a-z0-9.]+)/gi, '($1($3))^$2');
}
function parseExpr(src) {
  let s = String(src);
  // sin^2(x)  ->  (sin(x))^2
  s = s.replace(/\b(sinh|cosh|tanh|sin|cos|tan|sec|csc|cot|ln|log)\s*\^\s*(\d+)\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)/gi, '(($1($3))^$2)');
  s = s.replace(/\b(sinh|cosh|tanh|sin|cos|tan|sec|csc|cot)\s*\^\s*(\d+)\s*([a-z][a-z0-9]*|\d+(?:\.\d+)?)/gi, '(($1($3))^$2)');
  return parse(s);
}

/* ---------- evaluation ---------- */
function gammaFn(z) {
  if (z < 0.5) return PI / (Math.sin(PI * z) * gammaFn(1 - z));
  z -= 1;
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  let x = c[0]; for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return Math.sqrt(2 * PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
}
function factorialN(n) {
  if (n < 0 || !Number.isFinite(n)) return NaN;
  if (Number.isInteger(n)) { if (n > 170) return Infinity; let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; }
  return gammaFn(n + 1);
}
function gcdN(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { [a, b] = [b, a % b]; } return a; }
function nCr(n, r) { if (r < 0 || r > n || !Number.isInteger(n) || !Number.isInteger(r)) return NaN; r = Math.min(r, n - r); let v = 1; for (let i = 1; i <= r; i++) v = v * (n - r + i) / i; return Math.round(v); }
function nPr(n, r) { if (r < 0 || r > n || !Number.isInteger(n) || !Number.isInteger(r)) return NaN; let v = 1; for (let i = 0; i < r; i++) v *= (n - i); return v; }
function angleToRad(x, mode) { return mode === 'deg' ? x * PI / 180 : mode === 'grad' ? x * PI / 200 : x; }
function radToAngle(x, mode) { return mode === 'deg' ? x * 180 / PI : mode === 'grad' ? x * 200 / PI : x; }
function cleanTrig(v) { return Math.abs(v) < 1e-15 ? 0 : v; }
function evalNode(n, env) {
  env = env || {};
  const ang = env.angle || 'rad';
  switch (n.t) {
    case 'num': return n.v;
    case 'const': return CONSTS[n.n];
    case 'var': {
      if (n.n === 'ans') return env.ans == null ? 0 : env.ans;
      if (env.vars && n.n in env.vars) return env.vars[n.n];
      if (n.n === 'x' && env.x != null) return env.x;
      throw new Error('“' + n.n + '” has no value (use x only in calculus tools)');
    }
    case 'neg': return -evalNode(n.a, env);
    case 'bin': {
      const a = evalNode(n.a, env), b = evalNode(n.b, env);
      switch (n.op) {
        case '+': return a + b; case '-': return a - b; case '*': return a * b;
        case '/': return a / b;
        case 'mod': return b === 0 ? NaN : a - b * Math.floor(a / b);
        case '^': return Math.pow(a, b);
      }
      break;
    }
    case 'fn': {
      if (n.n === 'sum' || n.n === 'prod') {
        if (n.args.length !== 4 || n.args[1].t !== 'var') throw new Error(n.n + '(expression, k, from, to)');
        const k = n.args[1].n, lo = Math.round(evalNode(n.args[2], env)), hi = Math.round(evalNode(n.args[3], env));
        if (hi - lo > 1e6) throw new Error('Too many terms');
        let acc = n.n === 'sum' ? 0 : 1;
        const vars = Object.assign({}, env.vars || {});
        for (let i = lo; i <= hi; i++) { vars[k] = i; const v = evalNode(n.args[0], Object.assign({}, env, { vars })); acc = n.n === 'sum' ? acc + v : acc * v; }
        return acc;
      }
      const a = n.args.map(x => evalNode(x, env)), x = a[0];
      switch (n.n) {
        case 'sin': return cleanTrig(Math.sin(angleToRad(x, ang)));
        case 'cos': return cleanTrig(Math.cos(angleToRad(x, ang)));
        case 'tan': { const r = angleToRad(x, ang); if (Math.abs(Math.cos(r)) < 1e-15) return NaN; return cleanTrig(Math.tan(r)); }
        case 'sec': return 1 / cleanTrig(Math.cos(angleToRad(x, ang)));
        case 'csc': return 1 / cleanTrig(Math.sin(angleToRad(x, ang)));
        case 'cot': return 1 / cleanTrig(Math.tan(angleToRad(x, ang)));
        case 'asin': return radToAngle(Math.asin(x), ang);
        case 'acos': return radToAngle(Math.acos(x), ang);
        case 'atan': return radToAngle(Math.atan(x), ang);
        case 'sinh': return Math.sinh(x); case 'cosh': return Math.cosh(x); case 'tanh': return Math.tanh(x);
        case 'asinh': return Math.asinh(x); case 'acosh': return Math.acosh(x); case 'atanh': return Math.atanh(x);
        case 'ln': return Math.log(x);
        case 'log': case 'log10': return Math.log10(x);
        case 'log2': return Math.log2(x);
        case 'logb': return Math.log(a[1]) / Math.log(x);        // logb(x, base)? -> see below
        case 'exp': return Math.exp(x);
        case 'sqrt': return Math.sqrt(x);
        case 'cbrt': return Math.cbrt(x);
        case 'abs': return Math.abs(x);
        case 'floor': return Math.floor(x); case 'ceil': return Math.ceil(x); case 'trunc': return Math.trunc(x);
        case 'round': return a.length > 1 ? Math.round(x * Math.pow(10, a[1])) / Math.pow(10, a[1]) : Math.round(x);
        case 'sign': return Math.sign(x);
        case 'frac': return x - Math.trunc(x);
        case 'fact': return factorialN(x);
        case 'gamma': return gammaFn(x);
        case 'ncr': return nCr(a[0], a[1]);
        case 'npr': return nPr(a[0], a[1]);
        case 'gcd': return a.reduce((p, c) => gcdN(p, c));
        case 'lcm': return a.reduce((p, c) => Math.abs(p * c) / (gcdN(p, c) || 1));
        case 'min': return Math.min(...a); case 'max': return Math.max(...a);
        case 'mod': return a[1] === 0 ? NaN : x - a[1] * Math.floor(x / a[1]);
        case 'root': return a[0] < 0 && a[1] % 2 === 1 ? -Math.pow(-a[0], 1 / a[1]) : Math.pow(a[0], 1 / a[1]);
        case 'pow': return Math.pow(a[0], a[1]);
        case 'hypot': return Math.hypot(...a);
        case 'rad': return x * PI / 180; case 'deg': return x * 180 / PI;
        case 'degmark': return ang === 'deg' ? x : ang === 'grad' ? x * 200 / 180 : x * PI / 180;
      }
    }
  }
  throw new Error('Cannot evaluate this');
}
// exact integer evaluation (BigInt) — returns undefined when the expression is not made of whole numbers
function evalExact(n) {
  const NO = Symbol('no');
  function ev(n) {
    switch (n.t) {
      case 'num': if (!Number.isInteger(n.v) || !isFinite(n.v)) throw NO; return BigInt(n.v) === BigInt(n.v) && Math.abs(n.v) <= 9007199254740991 ? BigInt(n.v) : (() => { throw NO; })();
      case 'neg': return -ev(n.a);
      case 'bin': {
        const a = ev(n.a), b = ev(n.b);
        switch (n.op) {
          case '+': return a + b; case '-': return a - b; case '*': return a * b;
          case '/': if (b === 0n || a % b !== 0n) throw NO; return a / b;
          case 'mod': if (b === 0n) throw NO; return ((a % b) + b) % b;
          case '^': if (b < 0n || b > 5000n) throw NO; return a ** b;
        }
        throw NO;
      }
      case 'fn': {
        const a = n.args.map(ev);
        if (n.n === 'fact') { if (a[0] < 0n || a[0] > 2000n) throw NO; let r = 1n; for (let i = 2n; i <= a[0]; i++) r *= i; return r; }
        if (n.n === 'abs') return a[0] < 0n ? -a[0] : a[0];
        if (n.n === 'gcd') return a.reduce((p, c) => { p = p < 0n ? -p : p; c = c < 0n ? -c : c; while (c) { [p, c] = [c, p % c]; } return p; });
        if (n.n === 'lcm') return a.reduce((p, c) => { let g = (x, y) => { x = x < 0n ? -x : x; y = y < 0n ? -y : y; while (y) { [x, y] = [y, x % y]; } return x; }; const d = g(p, c); return d === 0n ? 0n : (p * c < 0n ? -(p * c) : p * c) / d; });
        if (n.n === 'ncr' || n.n === 'npr') { const nn = a[0], rr = a[1]; if (rr < 0n || rr > nn || nn > 5000n) throw NO; let r = 1n; if (n.n === 'npr') { for (let i = 0n; i < rr; i++) r *= (nn - i); return r; } const k = rr < nn - rr ? rr : nn - rr; for (let i = 1n; i <= k; i++) r = r * (nn - k + i) / i; return r; }
        if (n.n === 'sign') return a[0] > 0n ? 1n : a[0] < 0n ? -1n : 0n;
        throw NO;
      }
    }
    throw NO;
  }
  try { return ev(n); } catch (e) { if (e === NO || (e && e.message && /BigInt|Cannot mix/.test(e.message))) return undefined; if (e instanceof RangeError) return undefined; throw e; }
}
function calculate(src, env) {                 // -> { value, text, exact }
  const tree = parseExpr(src);
  const ex = evalExact(tree);
  if (ex !== undefined) return { value: Number(ex), text: ex.toString(), exact: true, tree };
  const v = evalNode(tree, env);
  if (typeof v === 'number' && (v === Infinity || v === -Infinity) && !/inf|∞/i.test(String(src))) throw new Error('Result is not finite (division by zero or too large)');
  return { value: v, text: fmt(v), exact: false, tree };
}

/* ---------- tree utilities ---------- */
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function has(n, v) { switch (n.t) { case 'var': return n.n === v; case 'num': case 'const': return false; case 'neg': return has(n.a, v); case 'bin': return has(n.a, v) || has(n.b, v); case 'fn': return n.args.some(x => has(x, v)); } return false; }
function isNum(n, v) { return n.t === 'num' && (v === undefined || n.v === v); }
function simp(n) {
  switch (n.t) {
    case 'num': case 'const': case 'var': return n;
    case 'neg': { const a = simp(n.a); if (isNum(a)) return num(-a.v); if (a.t === 'neg') return a.a; return neg(a); }
    case 'fn': {
      const f = fn(n.n, ...n.args.map(simp)), a0 = f.args[0];
      if (f.n === 'ln' && a0.t === 'const' && a0.n === 'e') return num(1);
      if (f.n === 'ln' && isNum(a0, 1)) return num(0);
      if (f.n === 'exp' && isNum(a0, 0)) return num(1);
      if (f.n === 'exp' && isNum(a0, 1)) return cst('e');
      if ((f.n === 'sin' || f.n === 'tan' || f.n === 'asin' || f.n === 'atan' || f.n === 'sinh') && isNum(a0, 0)) return num(0);
      if ((f.n === 'cos' || f.n === 'cosh') && isNum(a0, 0)) return num(1);
      if (f.n === 'sqrt' && isNum(a0) && a0.v >= 0 && Number.isInteger(Math.sqrt(a0.v))) return num(Math.sqrt(a0.v));
      if (f.n === 'abs' && isNum(a0)) return num(Math.abs(a0.v));
      if (f.n === 'sqrt' && a0.t === 'bin' && a0.op === '^' && isNum(a0.b, 2)) return fn('abs', a0.a);
      return f;
    }
    case 'bin': {
      const a = simp(n.a), b = simp(n.b);
      if (n.op === '^' && a.t === 'const' && a.n === 'e' && !(b.t === 'num')) { /* keep e^x readable */ }
      switch (n.op) {
        case '+':
          if (isNum(a, 0)) return b; if (isNum(b, 0)) return a;
          if (isNum(a) && isNum(b)) return num(a.v + b.v);
          if (b.t === 'neg') return simp(bin('-', a, b.a));
          if (eq(a, b)) return simp(bin('*', num(2), a));
          if (b.t === 'bin' && b.op === '+' && isNum(a) && isNum(b.a)) return simp(bin('+', num(a.v + b.a.v), b.b));
          return bin('+', a, b);
        case '-':
          if (isNum(b, 0)) return a; if (isNum(a, 0)) return simp(neg(b));
          if (isNum(a) && isNum(b)) return num(a.v - b.v);
          if (eq(a, b)) return num(0);
          if (b.t === 'neg') return simp(bin('+', a, b.a));
          return bin('-', a, b);
        case '*':
          if (isNum(a, 0) || isNum(b, 0)) return num(0);
          if (isNum(a, 1)) return b; if (isNum(b, 1)) return a;
          if (isNum(a, -1)) return simp(neg(b)); if (isNum(b, -1)) return simp(neg(a));
          if (isNum(a) && isNum(b)) return num(a.v * b.v);
          if (a.t === 'neg') return simp(neg(bin('*', a.a, b)));
          if (b.t === 'neg') return simp(neg(bin('*', a, b.a)));
          if (isNum(a) && a.v < 0) return simp(neg(bin('*', num(-a.v), b)));
          if (isNum(b) && !isNum(a)) return simp(bin('*', b, a));
          if (isNum(a) && b.t === 'bin' && b.op === '*' && isNum(b.a)) return simp(bin('*', num(a.v * b.a.v), b.b));
          if (isNum(a) && b.t === 'bin' && b.op === '/' && isNum(b.a)) return simp(bin('/', num(a.v * b.a.v), b.b));
          if (isNum(a) && !Number.isInteger(a.v) && a.v > 0) { const fr = toFraction(a.v, 1000); if (fr[1] > 1 && Math.abs(fr[0] / fr[1] - a.v) < 1e-12) return simp(bin('/', fr[0] === 1 ? b : bin('*', num(fr[0]), b), num(fr[1]))); }
          if (isNum(a) && b.t === 'bin' && b.op === '/' && isNum(b.b)) return simp(bin('/', bin('*', a, b.a), b.b));
          if (a.t === 'bin' && a.op === '*' && isNum(a.a) && !isNum(b)) return simp(bin('*', a.a, bin('*', a.b, b)));
          if (eq(a, b)) return bin('^', a, num(2));
          if (a.t === 'bin' && a.op === '^' && eq(a.a, b) && isNum(a.b)) return simp(bin('^', b, num(a.b.v + 1)));
          if (b.t === 'bin' && b.op === '^' && eq(b.a, a) && isNum(b.b)) return simp(bin('^', a, num(b.b.v + 1)));
          if (a.t === 'bin' && a.op === '^' && b.t === 'bin' && b.op === '^' && eq(a.a, b.a) && isNum(a.b) && isNum(b.b)) return simp(bin('^', a.a, num(a.b.v + b.b.v)));
          return bin('*', a, b);
        case '/':
          if (isNum(b, 1)) return a; if (isNum(a, 0)) return num(0);
          if (isNum(a) && isNum(b) && b.v !== 0) { const r = a.v / b.v; if (Number.isInteger(r)) return num(r); return bin('/', a, b); }
          if (eq(a, b)) return num(1);
          if (b.t === 'neg') return simp(neg(bin('/', a, b.a)));
          if (a.t === 'neg') return simp(neg(bin('/', a.a, b)));
          if (isNum(a) && a.v < 0) return simp(neg(bin('/', num(-a.v), b)));
          if (a.t === 'bin' && a.op === '/' && isNum(a.b) && isNum(b) && b.v !== 0) return simp(bin('/', a.a, num(a.b.v * b.v)));
          if (a.t === 'bin' && a.op === '*' && isNum(a.a) && isNum(b) && b.v !== 0) {      // 3*x^3/3 -> x^3 ; 4x/6 -> 2x/3
            const g = gcdN(a.a.v, b.v); if (g > 1 && Number.isInteger(a.a.v) && Number.isInteger(b.v)) return simp(bin('/', bin('*', num(a.a.v / g), a.b), num(b.v / g)));
            if (Number.isInteger(a.a.v / b.v)) return simp(bin('*', num(a.a.v / b.v), a.b));
          }
          return bin('/', a, b);
        case '^':
          if (isNum(b, 0)) return num(1); if (isNum(b, 1)) return a;
          if (isNum(a, 1)) return num(1); if (isNum(a, 0) && isNum(b) && b.v > 0) return num(0);
          if (isNum(a) && isNum(b)) { const r = Math.pow(a.v, b.v); if (Number.isFinite(r) && (Number.isInteger(r) || Math.abs(r) < 1e15) && Number.isInteger(b.v)) return num(r); }
          if (a.t === 'bin' && a.op === '^' && isNum(b)) return simp(bin('^', a.a, bin('*', a.b, b)));
          return bin('^', a, b);
        case 'mod': return bin('mod', a, b);
      }
    }
  }
  return n;
}
function simplify(n) { let cur = n, last = ''; for (let i = 0; i < 8; i++) { cur = simp(cur); const s = JSON.stringify(cur); if (s === last) break; last = s; } return cur; }
function fracStr(v) { if (Number.isInteger(v)) return null; const f = toFraction(Math.abs(v), 1000); if (f[1] > 1 && Math.abs(f[0] / f[1] - Math.abs(v)) < 1e-12 * Math.max(1, Math.abs(v))) return (v < 0 ? '-' : '') + f[0] + '/' + f[1]; return null; }
function prec(n) { switch (n.t) { case 'num': return n.v < 0 ? 3 : (fracStr(n.v) ? 1.5 : 10); case 'neg': return 3; case 'bin': return n.op === '^' ? 4 : (n.op === '*' || n.op === '/' || n.op === 'mod') ? 2 : 1; default: return 10; } }
function str(n) {
  switch (n.t) {
    case 'num': return fracStr(n.v) || fmt(n.v, 10);
    case 'const': return n.n === 'pi' ? 'π' : n.n;
    case 'var': return n.n;
    case 'neg': { const c = str(n.a); return '-' + (prec(n.a) < 2 ? '(' + c + ')' : c); }
    case 'fn': return (n.n === 'abs' && n.args.length === 1) ? '|' + str(n.args[0]) + '|' : n.n + '(' + n.args.map(str).join(', ') + ')';
    case 'bin': {
      const p = prec(n), pl = prec(n.a), pr = prec(n.b); let l = str(n.a), r = str(n.b);
      if (n.op === '^') { if (pl <= 4) l = '(' + l + ')'; if (pr < 10) r = '(' + r + ')'; return l + '^' + r; }
      if (pl < p) l = '(' + l + ')';
      if (pr < p || (pr === p && (n.op === '-' || n.op === '/' || n.op === 'mod')) || pr === 3) r = '(' + r + ')';
      if (n.op === '*') {
        const implicit = isNum(n.a) && n.a.v >= 0 && (n.b.t === 'var' || n.b.t === 'const' || (n.b.t === 'bin' && n.b.op === '^' && (n.b.a.t === 'var' || n.b.a.t === 'const')));
        return implicit ? l + r : l + '*' + r;
      }
      if (n.op === '/') return l + '/' + r;
      if (n.op === 'mod') return l + ' mod ' + r;
      return l + ' ' + n.op + ' ' + r;
    }
  }
  return '?';
}
function toText(n) { return str(simplify(n)); }

/* ---------- symbolic derivative ---------- */
function diff(n, v) {
  const d = x => diff(x, v);
  switch (n.t) {
    case 'num': case 'const': return num(0);
    case 'var': return num(n.n === v ? 1 : 0);
    case 'neg': return neg(d(n.a));
    case 'bin': {
      const a = n.a, b = n.b;
      switch (n.op) {
        case '+': return bin('+', d(a), d(b));
        case '-': return bin('-', d(a), d(b));
        case '*': return bin('+', bin('*', d(a), b), bin('*', a, d(b)));
        case '/': return bin('/', bin('-', bin('*', d(a), b), bin('*', a, d(b))), bin('^', b, num(2)));
        case '^':
          if (!has(b, v)) return bin('*', bin('*', b, bin('^', a, bin('-', b, num(1)))), d(a));
          if (!has(a, v)) return bin('*', bin('*', n, fn('ln', a)), d(b));
          return bin('*', n, bin('+', bin('*', d(b), fn('ln', a)), bin('/', bin('*', b, d(a)), a)));
        case 'mod': return d(a);
      }
      break;
    }
    case 'fn': {
      const u = n.args[0], du = d(u);
      let outer;
      switch (n.n) {
        case 'sin': outer = fn('cos', u); break;
        case 'cos': outer = neg(fn('sin', u)); break;
        case 'tan': outer = bin('/', num(1), bin('^', fn('cos', u), num(2))); break;
        case 'sec': outer = bin('*', fn('sec', u), fn('tan', u)); break;
        case 'csc': outer = neg(bin('*', fn('csc', u), fn('cot', u))); break;
        case 'cot': outer = neg(bin('/', num(1), bin('^', fn('sin', u), num(2)))); break;
        case 'asin': outer = bin('/', num(1), fn('sqrt', bin('-', num(1), bin('^', u, num(2))))); break;
        case 'acos': outer = neg(bin('/', num(1), fn('sqrt', bin('-', num(1), bin('^', u, num(2)))))); break;
        case 'atan': outer = bin('/', num(1), bin('+', num(1), bin('^', u, num(2)))); break;
        case 'sinh': outer = fn('cosh', u); break;
        case 'cosh': outer = fn('sinh', u); break;
        case 'tanh': outer = bin('/', num(1), bin('^', fn('cosh', u), num(2))); break;
        case 'asinh': outer = bin('/', num(1), fn('sqrt', bin('+', bin('^', u, num(2)), num(1)))); break;
        case 'acosh': outer = bin('/', num(1), fn('sqrt', bin('-', bin('^', u, num(2)), num(1)))); break;
        case 'atanh': outer = bin('/', num(1), bin('-', num(1), bin('^', u, num(2)))); break;
        case 'exp': outer = n; break;
        case 'ln': outer = bin('/', num(1), u); break;
        case 'log': case 'log10': outer = bin('/', num(1), bin('*', u, num(Math.LN10))); break;
        case 'log2': outer = bin('/', num(1), bin('*', u, num(Math.LN2))); break;
        case 'sqrt': outer = bin('/', num(1), bin('*', num(2), n)); break;
        case 'cbrt': outer = bin('/', num(1), bin('*', num(3), bin('^', u, bin('/', num(2), num(3))))); break;
        case 'abs': outer = fn('sign', u); break;
        case 'degmark': outer = bin('/', cst('pi'), num(180)); break;
        case 'sign': case 'floor': case 'ceil': case 'round': case 'trunc': return num(0);
        default: throw new Error('Cannot differentiate ' + n.n);
      }
      return bin('*', outer, du);
    }
  }
  throw new Error('Cannot differentiate this');
}
function numDeriv(f, x, h) { h = h || 1e-5 * Math.max(1, Math.abs(x)); return (f(x + h) - f(x - h)) / (2 * h); }
function mkF(tree, env, v) { v = v || 'x'; return x => { const vars = Object.assign({}, (env && env.vars) || {}); vars[v] = x; return evalNode(tree, Object.assign({}, env || {}, { vars })); }; }
function differentiate(src, v, order) {
  v = v || 'x'; order = order || 1;
  const t0 = parseExpr(src);
  let t = t0;
  for (let i = 0; i < order; i++) t = simplify(diff(t, v));
  // check the result against a numerical derivative (first order) before showing it
  if (order === 1) {
    const f = mkF(t0, { angle: 'rad' }, v), g = mkF(t, { angle: 'rad' }, v);
    let ok = 0, tried = 0;
    for (const x of [0.37, 1.13, 2.41, -0.73, 3.3, 0.91, -1.9]) {
      let a, b; try { a = numDeriv(f, x); b = g(x); } catch (_) { continue; }
      if (!isFinite(a) || !isFinite(b)) continue; tried++;
      if (Math.abs(a - b) <= 1e-4 * Math.max(1, Math.abs(a), Math.abs(b))) ok++;
    }
    if (tried >= 2 && ok < tried) throw new Error('Could not verify this derivative — please check the expression');
  }
  return { tree: t, text: toText(t) };
}

/* ---------- polynomials (used for integration & root finding) ---------- */
function toPoly(n, v) {          // -> array of coefficients (index = power) or null
  switch (n.t) {
    case 'num': return [n.v];
    case 'const': return [CONSTS[n.n]];
    case 'var': return n.n === v ? [0, 1] : null;
    case 'neg': { const a = toPoly(n.a, v); return a && a.map(x => -x); }
    case 'bin': {
      if (n.op === '^') { const a = toPoly(n.a, v); if (!a || n.b.t !== 'num' || !Number.isInteger(n.b.v) || n.b.v < 0 || n.b.v > 40) return null; let r = [1]; for (let i = 0; i < n.b.v; i++) r = pmul(r, a); return r; }
      const a = toPoly(n.a, v), b = toPoly(n.b, v); if (!a || !b) return null;
      if (n.op === '+') return padd(a, b); if (n.op === '-') return padd(a, b.map(x => -x)); if (n.op === '*') return pmul(a, b);
      if (n.op === '/') { if (b.length === 1 && b[0] !== 0) return a.map(x => x / b[0]); return null; }
      return null;
    }
  }
  return null;
}
const padd = (a, b) => { const r = []; for (let i = 0; i < Math.max(a.length, b.length); i++) r[i] = (a[i] || 0) + (b[i] || 0); return r; };
const pmul = (a, b) => { const r = new Array(a.length + b.length - 1).fill(0); a.forEach((x, i) => b.forEach((y, j) => { r[i + j] += x * y; })); return r; };
const ptrim = p => { p = p.slice(); while (p.length > 1 && Math.abs(p[p.length - 1]) < 1e-14) p.pop(); return p; };
const peval = (p, x) => p.reduceRight((acc, c) => acc * x + c, 0);
function polyToNode(p, v) {
  let node = null;
  for (let i = p.length - 1; i >= 0; i--) {
    const c = p[i]; if (Math.abs(c) < 1e-14) continue;
    const ac = Math.abs(c), mono = i === 0 ? null : (i === 1 ? vr(v) : bin('^', vr(v), num(i)));
    let term;
    const fr = Number.isInteger(ac) ? null : toFraction(ac, 5000);
    if (fr && Math.abs(fr[0] / fr[1] - ac) < 1e-12 * Math.max(1, ac)) term = mono ? bin('/', fr[0] === 1 ? mono : bin('*', num(fr[0]), mono), num(fr[1])) : bin('/', num(fr[0]), num(fr[1]));
    else term = mono ? bin('*', num(ac), mono) : num(ac);
    node = node === null ? (c < 0 ? neg(term) : term) : bin(c < 0 ? '-' : '+', node, term);
  }
  return node || num(0);
}
function polyRoots(p) {          // Durand–Kerner: returns [{re,im}]
  p = ptrim(p); const n = p.length - 1; if (n < 1) return [];
  const lead = p[n], c = p.map(x => x / lead);
  let r = []; const R = 1 + Math.max(...c.slice(0, n).map(Math.abs));
  for (let i = 0; i < n; i++) { const a = 2 * PI * i / n + 0.4; r.push({ re: R * 0.5 * Math.cos(a), im: R * 0.5 * Math.sin(a) }); }
  const cm = (a, b) => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
  const cd = (a, b) => { const d = b.re * b.re + b.im * b.im || 1e-300; return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d }; };
  for (let it = 0; it < 500; it++) {
    let delta = 0;
    r = r.map((z, i) => {
      let pv = { re: 0, im: 0 }; for (let k = n; k >= 0; k--) { pv = cm(pv, z); pv.re += c[k]; }
      let den = { re: 1, im: 0 }; r.forEach((w, j) => { if (j !== i) den = cm(den, { re: z.re - w.re, im: z.im - w.im }); });
      const q = cd(pv, den); delta = Math.max(delta, Math.hypot(q.re, q.im)); return { re: z.re - q.re, im: z.im - q.im };
    });
    if (delta < 1e-13) break;
  }
  return r.map(z => ({ re: Math.abs(z.re) < 1e-9 ? 0 : z.re, im: Math.abs(z.im) < 1e-9 ? 0 : z.im })).sort((a, b) => a.re - b.re || a.im - b.im);
}
function cfmt(z) { if (!z.im) return fmt(z.re, 10); const re = z.re ? fmt(z.re, 10) + ' ' : ''; return re + (z.im < 0 ? '- ' : (z.re ? '+ ' : '')) + (Math.abs(z.im) === 1 ? '' : fmt(Math.abs(z.im), 10)) + 'i'; }

/* ---------- symbolic integration (each answer is checked by differentiating numerically) ---------- */
function linearIn(n, v) {      // returns {a,b} when n = a*v + b with numeric a,b, else null
  const p = toPoly(n, v); if (!p || p.length > 2) return null; return { a: p[1] || 0, b: p[0] || 0 };
}
function integ(n, v) {          // -> tree or null
  n = simplify(n);
  if (!has(n, v)) return bin('*', n, vr(v));
  if (n.t !== 'var') { const pf0 = toPoly(n, v); if (pf0) return integPoly(pf0, v); }
  switch (n.t) {
    case 'var': return bin('/', bin('^', vr(v), num(2)), num(2));
    case 'neg': { const a = integ(n.a, v); return a && neg(a); }
    case 'bin': {
      if (n.op === '+' || n.op === '-') { const a = integ(n.a, v), b = integ(n.b, v); return a && b && bin(n.op, a, b); }
      if (n.op === '*') {
        if (!has(n.a, v)) { const b = integ(n.b, v); return b && bin('*', n.a, b); }
        if (!has(n.b, v)) { const a = integ(n.a, v); return a && bin('*', n.b, a); }
        const r = integByParts(n, v); if (r) return r;
        const pf = toPoly(n, v); if (pf) return integPoly(pf, v);
        return trigProduct(n, v) || integExpTrig(n, v) || integPowLog(n, v) || integSub(n, v);
      }
      if (n.op === '/') {
        if (!has(n.b, v)) { const a = integ(n.a, v); return a && bin('/', a, n.b); }
        const special = integQuotient(n, v); if (special) return special;
        const rat = integRational(n, v); if (rat) return rat;
        return integSub(n, v);
      }
      if (n.op === '^') {
        const lin = linearIn(n.a, v);
        if (!has(n.b, v) && lin && lin.a !== 0 && n.b.t === 'num') {
          const e = n.b.v;
          if (e === -1) return bin('/', fn('ln', fn('abs', n.a)), num(lin.a));
          return bin('/', bin('^', n.a, num(e + 1)), num(lin.a * (e + 1)));
        }
        if (!has(n.b, v) && n.b.t === 'num' && n.b.v === 2 && n.a.t === 'fn') {       // sin^2, cos^2
          const f = n.a, u = f.args[0], lu = linearIn(u, v);
          if (lu && lu.a !== 0 && (f.n === 'sin' || f.n === 'cos')) {
            const half = bin('/', u, num(2));
            const s = bin('/', fn('sin', bin('*', num(2), u)), num(4 * lu.a));
            return f.n === 'sin' ? bin('-', bin('/', u, bin('*', num(2), num(lu.a))), s) : bin('+', bin('/', u, bin('*', num(2), num(lu.a))), s);
          }
          if (lu && lu.a !== 0 && f.n === 'tan') return bin('-', bin('/', fn('tan', u), num(lu.a)), bin('/', u, num(lu.a)));
        }
        if (!has(n.b, v) && n.b.t === 'num' && n.b.v === 2 && n.a.t === 'fn' && (n.a.n === 'sec' || n.a.n === 'csc')) {
          const lu = linearIn(n.a.args[0], v); if (lu && lu.a !== 0) return n.a.n === 'sec' ? bin('/', fn('tan', n.a.args[0]), num(lu.a)) : neg(bin('/', fn('cot', n.a.args[0]), num(lu.a)));
        }
        if (!has(n.a, v) && n.a.t !== undefined) {                                   // a^(linear)
          const lin2 = linearIn(n.b, v);
          if (lin2 && lin2.a !== 0) return bin('/', n, bin('*', num(lin2.a), n.a.t === 'const' && n.a.n === 'e' ? num(1) : fn('ln', n.a)));
        }
        const pf = toPoly(n, v); if (pf) return integPoly(pf, v);
      }
      return null;
    }
    case 'fn': {
      const u = n.args[0], lin = linearIn(u, v);
      if (!lin || lin.a === 0) {
        if (n.n === 'sqrt') { /* sqrt of non-linear */ }
        return null;
      }
      const a = lin.a, k = x => bin('/', x, num(a));
      switch (n.n) {
        case 'sin': return k(neg(fn('cos', u)));
        case 'cos': return k(fn('sin', u));
        case 'tan': return k(neg(fn('ln', fn('abs', fn('cos', u)))));
        case 'cot': return k(fn('ln', fn('abs', fn('sin', u))));
        case 'sec': return k(fn('ln', fn('abs', bin('+', fn('sec', u), fn('tan', u)))));
        case 'csc': return k(neg(fn('ln', fn('abs', bin('+', fn('csc', u), fn('cot', u))))));
        case 'sinh': return k(fn('cosh', u));
        case 'cosh': return k(fn('sinh', u));
        case 'tanh': return k(fn('ln', fn('cosh', u)));
        case 'exp': return k(n);
        case 'ln': return k(bin('-', bin('*', u, fn('ln', u)), u));
        case 'log': case 'log10': return k(bin('/', bin('-', bin('*', u, fn('ln', u)), u), num(Math.LN10)));
        case 'sqrt': return k(bin('/', bin('*', num(2), bin('^', u, bin('/', num(3), num(2)))), num(3)));
        case 'cbrt': return k(bin('/', bin('*', num(3), bin('^', u, bin('/', num(4), num(3)))), num(4)));
        case 'abs': return k(bin('/', bin('*', u, fn('abs', u)), num(2)));
        case 'asin': return k(bin('+', bin('*', u, fn('asin', u)), fn('sqrt', bin('-', num(1), bin('^', u, num(2))))));
        case 'acos': return k(bin('-', bin('*', u, fn('acos', u)), fn('sqrt', bin('-', num(1), bin('^', u, num(2))))));
        case 'atan': return k(bin('-', bin('*', u, fn('atan', u)), bin('/', fn('ln', bin('+', num(1), bin('^', u, num(2)))), num(2))));
      }
      return null;
    }
  }
  return null;
}
function integQuotient(n, v) {       // c / cos(u)^2,  c / sqrt(k - m x^2),  c / sqrt(x^2 + k)
  if (n.a.t !== 'num' && has(n.a, v)) return null;
  const c = n.a, d = n.b;
  if (d.t === 'bin' && d.op === '^' && d.b.t === 'num' && d.b.v === 2 && d.a.t === 'fn' && (d.a.n === 'cos' || d.a.n === 'sin')) {
    const lu = linearIn(d.a.args[0], v); if (!lu || lu.a === 0) return null;
    const core = d.a.n === 'cos' ? bin('/', fn('tan', d.a.args[0]), num(lu.a)) : neg(bin('/', fn('cot', d.a.args[0]), num(lu.a)));
    return bin('*', c, core);
  }
  if (d.t === 'fn' && d.n === 'sqrt') {
    const P = toPoly(d.args[0], v); if (P && P.length === 3 && Math.abs(P[1]) < 1e-14) {
      const c0 = P[0], c2 = P[2];
      if (c2 < 0 && c0 > 0) { const k = Math.sqrt(-c2), rr = Math.sqrt(c0); return bin('*', bin('/', c, num(k)), fn('asin', bin('/', bin('*', num(k), vr(v)), num(rr)))); }
      if (c2 > 0) return bin('*', bin('/', c, num(Math.sqrt(c2))), fn('ln', fn('abs', bin('+', bin('*', num(Math.sqrt(c2)), vr(v)), d))));
    }
  }
  return null;
}
function integExpTrig(n, v) {         // exp(a x + p) * sin/cos(b x + q)
  const pick = (e, t) => {
    if (!(t.t === 'fn' && (t.n === 'sin' || t.n === 'cos'))) return null;
    let A = null;
    if (e.t === 'fn' && e.n === 'exp') A = e.args[0]; else if (e.t === 'bin' && e.op === '^' && e.a.t === 'const' && e.a.n === 'e') A = e.b;
    if (!A) return null; const la = linearIn(A, v), lb = linearIn(t.args[0], v);
    if (!la || !lb || la.a === 0 && lb.a === 0) return null;
    const a = la.a, b = lb.a, d = a * a + b * b; if (d === 0) return null;
    const expo = e;
    const s_ = t.n === 'sin' ? bin('-', bin('*', num(a), fn('sin', t.args[0])), bin('*', num(b), fn('cos', t.args[0]))) : bin('+', bin('*', num(a), fn('cos', t.args[0])), bin('*', num(b), fn('sin', t.args[0])));
    return bin('/', bin('*', expo, s_), num(d));
  };
  return pick(n.a, n.b) || pick(n.b, n.a);
}
function integPowLog(n, v) {          // x^k * ln(x)
  const g = (a, b) => {
    if (!(b.t === 'fn' && b.n === 'ln' && b.args[0].t === 'var' && b.args[0].n === v)) return null;
    const pp = toPoly(a, v); if (!pp) return null; const t = ptrim(pp); if (t.length < 2 || t.slice(0, -1).some(c => c !== 0)) return null;
    const k = t.length - 1, c = t[k];
    return bin('*', num(c / (k + 1)), bin('*', bin('^', vr(v), num(k + 1)), bin('-', fn('ln', vr(v)), num(1 / (k + 1)))));
  };
  return g(n.a, n.b) || g(n.b, n.a);
}
// u-substitution:  f(g(x)) * g'(x) * c   (also g^k * g', and  g * g')
function flattenMul(n, out) {
  if (n.t === 'bin' && n.op === '*') { flattenMul(n.a, out); flattenMul(n.b, out); }
  else if (n.t === 'bin' && n.op === '/') { flattenMul(n.a, out); out.push(bin('^', n.b, num(-1))); }
  else out.push(n);
  return out;
}
function substTree(n, v, repl) {
  if (n.t === 'var') return n.n === v ? repl : n;
  if (n.t === 'neg') return neg(substTree(n.a, v, repl));
  if (n.t === 'bin') return bin(n.op, substTree(n.a, v, repl), substTree(n.b, v, repl));
  if (n.t === 'fn') return fn(n.n, ...n.args.map(a => substTree(a, v, repl)));
  return n;
}
function integSub(n, v) {
  const factors = flattenMul(n, []);
  for (let i = 0; i < factors.length; i++) {
    const f = factors[i]; let u = null, outer = null;
    if (f.t === 'fn' && f.args.length === 1 && !linearIn(f.args[0], v) && has(f.args[0], v)) { u = f.args[0]; outer = fn(f.n, vr('__u')); }
    else if (f.t === 'bin' && f.op === '^' && f.b.t === 'num' && !linearIn(f.a, v) && has(f.a, v)) { u = f.a; outer = bin('^', vr('__u'), f.b); }
    else if (f.t === 'bin' && f.op === '^' && !has(f.a, v) && has(f.b, v) && !linearIn(f.b, v)) { u = f.b; outer = bin('^', f.a, vr('__u')); }
    else if (f.t === 'fn' || (f.t === 'bin' && f.op === '^' && f.b.t === 'num' && f.b.v < 0 && f.a.t === 'var')) { /* identity candidate below */ }
    const cands = [];
    if (u) cands.push({ u, outer });
    if (f.t === 'fn' && f.args.length === 1) cands.push({ u: f, outer: vr('__u') });    // ln(x)/x : u = ln x
    for (const c of cands) {
      let du; try { du = simplify(diff(c.u, v)); } catch (_) { continue; }
      const rest = factors.filter((_, j) => j !== i).reduce((acc, x) => acc === null ? x : bin('*', acc, x), null) || num(1);
      // rest / du must be a constant
      const g = mkF(rest, { angle: 'rad' }, v), h = mkF(du, { angle: 'rad' }, v);
      let k = null, ok = true;
      for (const x of [0.61, 1.37, 2.23, 0.88]) { let a, b; try { a = g(x); b = h(x); } catch (_) { ok = false; break; } if (!isFinite(a) || !isFinite(b) || Math.abs(b) < 1e-12) { ok = false; break; } const r = a / b; if (k === null) k = r; else if (Math.abs(r - k) > 1e-8 * Math.max(1, Math.abs(k))) { ok = false; break; } }
      if (!ok || k === null) continue;
      const Fu = integ(c.outer, '__u'); if (!Fu) continue;
      const res = substTree(Fu, '__u', c.u);
      return bin('*', num(Math.abs(k - Math.round(k)) < 1e-9 ? Math.round(k) : k), res);
    }
  }
  return null;
}
function integPoly(p, v) { const q = [0]; p.forEach((c, i) => { q[i + 1] = c / (i + 1); }); return polyToNode(q, v); }
function expLike(n, v) {       // exp(a x + b) / sin / cos of a linear argument -> its antiderivative chain, or null
  if (n.t === 'fn' && ['exp', 'sin', 'cos', 'sinh', 'cosh'].includes(n.n)) { const l = linearIn(n.args[0], v); if (l && l.a !== 0) return n; }
  if (n.t === 'bin' && n.op === '^' && !has(n.a, v) && linearIn(n.b, v) && linearIn(n.b, v).a !== 0) return n;
  return null;
}
function integByParts(n, v) {
  let p = null, e = null;
  const tryPair = (a, b) => { const pp = toPoly(a, v); if (pp && pp.length > 1 && pp.length <= 9 && expLike(b, v)) { p = pp; e = b; return true; } return false; };
  if (!tryPair(n.a, n.b) && !tryPair(n.b, n.a)) {
    // x^n * ln(x)
    const pair = (a, b) => { const lg = b.t === 'fn' && b.n === 'ln' && b.args[0].t === 'var' && b.args[0].n === v; const pp = toPoly(a, v); return lg && pp && pp.length === 2 && pp[0] === 0 ? pp : null; };
    return null;
  }
  // tabular: sum (-1)^k p^(k)(x) * V_{k+1}
  let V = e, terms = [], sign = 1, q = p.slice();
  for (let k = 0; k < 12 && !(q.length === 1 && q[0] === 0); k++) {
    V = integ(V, v); if (!V) return null;
    const term = bin('*', polyToNode(ptrim(q), v), V);
    terms.push(sign === 1 ? term : neg(term)); sign = -sign;
    q = q.slice(1).map((c, i) => c * (i + 1)); if (!q.length) break;
  }
  return terms.reduce((acc, t) => acc === null ? t : (t.t === 'neg' ? bin('-', acc, t.a) : bin('+', acc, t)), null);
}
function trigProduct(n, v) {
  const a = n.a, b = n.b;
  if (a.t === 'fn' && b.t === 'fn' && a.args.length === 1 && b.args.length === 1 && eq(a.args[0], b.args[0])) {
    const l = linearIn(a.args[0], v); if (!l || l.a === 0) return null;
    const u = a.args[0];
    if ((a.n === 'sin' && b.n === 'cos') || (a.n === 'cos' && b.n === 'sin')) return bin('/', bin('^', fn('sin', u), num(2)), num(2 * l.a));
  }
  return null;
}
function integRational(n, v) {
  const N = toPoly(n.a, v), D = toPoly(n.b, v); if (!N || !D) return null;
  let dp = ptrim(D), np = ptrim(N);
  if (dp.length === 1) return null;
  // polynomial division
  let quo = [0], rem = np.slice();
  while (rem.length >= dp.length && !(rem.length === 1 && rem[0] === 0)) {
    const k = rem.length - dp.length, c = rem[rem.length - 1] / dp[dp.length - 1];
    quo[k] = (quo[k] || 0) + c; for (let i = 0; i < dp.length; i++) rem[i + k] -= c * dp[i]; rem = ptrim(rem.slice(0, rem.length - 1).length ? rem.slice(0, rem.length - 1) : [0]);
    if (rem.length > 0 && Math.abs(rem[rem.length - 1]) < 1e-14 && rem.length > 1) rem = ptrim(rem);
  }
  for (let i = 0; i < quo.length; i++) if (quo[i] === undefined) quo[i] = 0;
  rem = ptrim(rem);
  let res = null; const add = t => { res = res === null ? t : bin('+', res, t); };
  if (quo.some(c => Math.abs(c) > 1e-14)) add(integPoly(quo, v));
  const isZero = rem.length === 1 && Math.abs(rem[0]) < 1e-14;
  if (!isZero) {
    if (dp.length === 2) {                         // c/(a x + b)
      const a = dp[1], b = dp[0]; add(bin('*', num(rem[0] / a), fn('ln', fn('abs', polyToNode(dp, v)))));
    } else if (dp.length === 3) {
      const [c0, b1, a2] = [dp[0], dp[1], dp[2]], disc = b1 * b1 - 4 * a2 * c0;
      const r1 = rem[1] || 0, r0 = rem[0] || 0;
      if (disc < -1e-12) {
        // (r1 x + r0)/(a x^2 + b x + c)
        const lnPart = r1 / (2 * a2);
        if (Math.abs(lnPart) > 1e-14) add(bin('*', num(lnPart), fn('ln', polyToNode(dp, v))));
        const rest = r0 - lnPart * b1, s = Math.sqrt(-disc);
        if (Math.abs(rest) > 1e-14) add(bin('*', num(2 * rest / s), fn('atan', bin('/', polyToNode([b1, 2 * a2], v), num(s)))));
      } else if (disc > 1e-12) {
        const s = Math.sqrt(disc), x1 = (-b1 + s) / (2 * a2), x2 = (-b1 - s) / (2 * a2);
        const A = (r1 * x1 + r0) / (a2 * (x1 - x2)), B = (r1 * x2 + r0) / (a2 * (x2 - x1));
        add(bin('*', num(A), fn('ln', fn('abs', polyToNode([-x1, 1], v)))));
        add(bin('*', num(B), fn('ln', fn('abs', polyToNode([-x2, 1], v)))));
      } else {
        const x0 = -b1 / (2 * a2);
        if (Math.abs(r1) > 1e-14) add(bin('*', num(r1 / a2), fn('ln', fn('abs', polyToNode([-x0, 1], v)))));
        const k = (r0 + r1 * x0) / a2; if (Math.abs(k) > 1e-14) add(bin('/', num(-k), polyToNode([-x0, 1], v)));
      }
    } else return null;
  }
  return res;
}
function integrate(src, v) {
  v = v || 'x';
  const t0 = parseExpr(src);
  let F = null; try { F = integ(t0, v); } catch (_) { F = null; }
  if (!F) return { tree: null, text: null };
  F = simplify(F);
  // verify: d/dx F  must equal the integrand
  const f = mkF(t0, { angle: 'rad' }, v), g = mkF(F, { angle: 'rad' }, v);
  let ok = 0, tried = 0;
  for (const x of [0.43, 1.27, 2.61, 0.86, 3.4, 1.9, -0.5, -1.7]) {
    let a, b; try { a = f(x); b = numDeriv(g, x); } catch (_) { continue; }
    if (!isFinite(a) || !isFinite(b)) continue; tried++;
    if (Math.abs(a - b) <= 1e-4 * Math.max(1, Math.abs(a), Math.abs(b))) ok++;
  }
  if (tried < 2 || ok < tried) return { tree: null, text: null };
  return { tree: F, text: toText(F) + ' + C' };
}

/* ---------- numeric integration / limits / solving ---------- */
function adaptiveSimpson(f, a, b, tol) {
  const simpson = (fa, fm, fb, h) => h / 6 * (fa + 4 * fm + fb);
  let calls = 0;
  function rec(a, b, fa, fm, fb, whole, tol, depth) {
    const m = (a + b) / 2, lm = (a + m) / 2, rm = (m + b) / 2;
    const flm = f(lm), frm = f(rm); calls++;
    const left = simpson(fa, flm, fm, m - a), right = simpson(fm, frm, fb, b - m), delta = left + right - whole;
    if (depth <= 0 || Math.abs(delta) <= 15 * tol) return left + right + delta / 15;
    return rec(a, m, fa, flm, fm, left, tol / 2, depth - 1) + rec(m, b, fm, frm, fb, right, tol / 2, depth - 1);
  }
  const fa = f(a), fb = f(b), m = (a + b) / 2, fm = f(m);
  return rec(a, b, fa, fm, fb, simpson(fa, fm, fb, b - a), tol || 1e-10, 22);
}
function tanhSinh(f, a, b) {
  // double-exponential quadrature: accurate even when the function blows up at an end point (1/sqrt x, ln x ...)
  const half = (b - a) / 2, L = b - a;
  let prev = null, h = 1, best = 0;
  for (let level = 0; level <= 7; level++) {
    let sum = 0, cnt = 0;
    const step = h;
    for (let k = -Math.round(3.4 / step); k <= Math.round(3.4 / step); k++) {
      if (level > 0 && k % 2 === 0) continue;                     // those nodes were used by the coarser level
      const t = k * step, u = PI / 2 * Math.sinh(t), w = PI / 2 * Math.cosh(t) / Math.pow(Math.cosh(u), 2);
      if (w < 1e-300) continue;
      const sl = 1 / (1 + Math.exp(-2 * u));                         // (1+x)/2, exact near 0
      const sr = 1 / (1 + Math.exp(2 * u));                          // (1-x)/2, exact near 0
      const x = u <= 0 ? a + L * sl : b - L * sr;
      let y; try { y = f(x); } catch (_) { y = NaN; }
      if (!isFinite(y)) continue;
      sum += w * y; cnt++;
    }
    best = level === 0 ? sum * step : best / 2 + sum * step;
    const est = best * half * 1;
    if (prev !== null && Math.abs(est - prev) <= 1e-12 * Math.max(1, Math.abs(est))) return est;
    prev = est; h = step / 2;
  }
  return prev;
}
function integralNumeric(f, a, b) {
  if (a === b) return 0;
  if (a > b) return -integralNumeric(f, b, a);
  if (!isFinite(a) || !isFinite(b)) {            // x = t/(1-t^2) maps (-1,1) onto the whole real line
    const g = t => { const x = t / (1 - t * t), dx = (1 + t * t) / Math.pow(1 - t * t, 2); return f(x) * dx; };
    const tOf = x => x === Infinity ? 1 : x === -Infinity ? -1 : (x === 0 ? 0 : (-1 + Math.sqrt(1 + 4 * x * x)) / (2 * x));
    return tanhSinh(g, tOf(a), tOf(b));
  }
  return tanhSinh(f, a, b);
}
function limitOf(src, x0, dir) {            // dir: 'both' | '+' | '-'
  const tree = parseExpr(src), f = mkF(tree, { angle: 'rad' });
  const sample = (s, ks) => ks.map(k => { let y; try { y = f(isFinite(x0) ? x0 + s * Math.pow(10, -k) : s * Math.pow(10, k)); } catch (_) { y = NaN; } return y; });
  const estimate = s => {
    const near = isFinite(x0) ? [2, 3, 4, 5, 6, 7] : [2, 3, 4, 5, 6, 7, 8];
    const v = sample(s, near);
    if (v.length && v[v.length - 1] === Infinity) return Infinity; if (v.length && v[v.length - 1] === -Infinity) return -Infinity;
    const fin = v.map((y, i) => ({ y, i })).filter(o => isFinite(o.y));
    if (fin.length < 3) return fin.length ? fin[fin.length - 1].y : NaN;
    // divergence: grows without bound
    const l = fin[fin.length - 1].y, m = fin[fin.length - 2].y;
    if (Math.abs(l) > 1e5 && Math.abs(l) > 5 * Math.abs(m)) return l > 0 ? Infinity : -Infinity;
    if (Math.abs(l) > 1e6 && Math.abs(l) > Math.abs(m)) return l > 0 ? Infinity : -Infinity;
    // convergence: pick the scale where successive values change least (before rounding noise takes over)
    let bi = 1, bd = Infinity;
    for (let i = 1; i < fin.length; i++) { const d = Math.abs(fin[i].y - fin[i - 1].y); if (d < bd) { bd = d; bi = i; } }
    return fin[bi].y;
  };
  if (!isFinite(x0)) { const v = estimate(x0 > 0 ? 1 : -1); return { value: v, text: fmtLimit(v) }; }
  const R = estimate(1), L = estimate(-1);
  if (dir === '+') return { value: R, text: fmtLimit(R) };
  if (dir === '-') return { value: L, text: fmtLimit(L) };
  if (isFinite(R) && isFinite(L)) { if (Math.abs(R - L) <= 1e-5 * Math.max(1, Math.abs(R))) { const v = (R + L) / 2; return { value: v, text: fmtLimit(v) }; } return { value: NaN, text: 'does not exist (left ' + fmt(L, 8) + ', right ' + fmt(R, 8) + ')', noExist: true }; }
  if (R === L) return { value: R, text: fmtLimit(R) };
  return { value: NaN, text: 'does not exist (left ' + fmtLimit(L) + ', right ' + fmtLimit(R) + ')', noExist: true };
}
function fmtLimit(v) { if (v === Infinity) return '∞'; if (v === -Infinity) return '-∞'; if (!isFinite(v)) return 'undefined'; const r = Math.round(v); if (Math.abs(v - r) < 1e-7 * Math.max(1, Math.abs(v))) return String(r); const fr = toFraction(v, 200); if (fr[1] <= 200 && Math.abs(fr[0] / fr[1] - v) < 1e-7 * Math.max(1, Math.abs(v))) return fr[1] === 1 ? String(fr[0]) : String(v.toPrecision(7)).replace(/0+$/, '').replace(/\.$/, ''); return fmt(v, 8); }
function solveEquation(src, lo, hi) {               // "x^2 - 4 = 0", "sin(x) = 0.5", "3x + 2 = 11"
  lo = lo == null ? -100 : lo; hi = hi == null ? 100 : hi;
  let lhs = src, rhs = '0';
  const parts = String(src).split('='); if (parts.length === 2) { lhs = parts[0]; rhs = parts[1]; } else if (parts.length > 2) throw new Error('Use a single = sign');
  const tree = bin('-', parseExpr(lhs), parseExpr(rhs)), sim = simplify(tree);
  const P = toPoly(sim, 'x');
  if (P) {
    const p = ptrim(P);
    if (p.length === 1) return p[0] === 0 ? { kind: 'all', roots: [] } : { kind: 'none', roots: [] };
    let rts = polyRoots(p).map(z => (Math.abs(z.im) < 1e-6 * (1 + Math.abs(z.re)) ? { re: z.re, im: 0 } : z));
    const out = [];                                           // merge repeated roots and report their multiplicity
    rts.forEach(z => { const m = out.find(q => Math.hypot(q.re - z.re, q.im - z.im) < 1e-5 * (1 + Math.abs(z.re))); if (m) { m.mult++; m.re = (m.re * (m.mult - 1) + z.re) / m.mult; m.im = (m.im * (m.mult - 1) + z.im) / m.mult; } else out.push({ re: z.re, im: z.im, mult: 1 }); });
    out.forEach(z => { z.re = Number(z.re.toPrecision(10)); z.im = Number(z.im.toPrecision(10)); if (Math.abs(z.re) < 1e-9) z.re = 0; if (Math.abs(z.im) < 1e-9) z.im = 0; });
    return { kind: 'poly', degree: p.length - 1, roots: out, coeffs: p };
  }
  const f = mkF(sim, { angle: 'rad' });
  const roots = [];
  const push = r => { if (isFinite(r) && !roots.some(q => Math.abs(q - r) < 1e-7 * Math.max(1, Math.abs(r)))) roots.push(r); };
  const pts = []; const N = Math.max(400, Math.min(40000, Math.round((hi - lo) * 40))); for (let i = 0; i <= N; i++) pts.push(lo + (hi - lo) * i / N);
  let prev = null;
  for (const x of pts) {
    let y; try { y = f(x); } catch (_) { y = NaN; }
    if (prev && isFinite(prev.y) && isFinite(y)) {
      if (prev.y === 0) push(prev.x);
      else if (prev.y * y < 0 && Math.abs(prev.y - y) < 1e6) {
        let a = prev.x, b = x, fa = prev.y;
        for (let k = 0; k < 90; k++) { const m = (a + b) / 2, fm = f(m); if (fm === 0) { a = b = m; break; } if (fa * fm < 0) b = m; else { a = m; fa = fm; } }
        const r = (a + b) / 2; if (Math.abs(f(r)) < 1e-6 * Math.max(1, Math.abs(f(a) - f(b)), 1) || Math.abs(f(r)) < 1e-6) push(r);
      }
    }
    prev = { x, y };
  }
  // double roots (touching zero): look for local minima of |f|
  for (let i = 1; i < pts.length - 1 && roots.length < 40; i++) {
    let a, b, c; try { a = Math.abs(f(pts[i - 1])); b = Math.abs(f(pts[i])); c = Math.abs(f(pts[i + 1])); } catch (_) { continue; }
    if (isFinite(a) && isFinite(b) && isFinite(c) && b < a && b < c && b < 1e-3) {
      let lo = pts[i - 1], hi = pts[i + 1];
      for (let k = 0; k < 80; k++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (Math.abs(f(m1)) < Math.abs(f(m2))) hi = m2; else lo = m1; }
      const r = (lo + hi) / 2; if (Math.abs(f(r)) < 1e-7) push(r);
    }
  }
  roots.sort((a, b) => a - b);
  return { kind: 'numeric', roots: roots.map(r => ({ re: Math.abs(r) < 1e-10 ? 0 : r, im: 0, mult: 1 })), lo, hi };
}
function taylor(src, a, n) {
  const t0 = parseExpr(src); let cur = t0; const terms = [];
  for (let k = 0; k <= n; k++) {
    const val = evalNode(cur, { vars: { x: a }, angle: 'rad' });
    let c = val / factorialN(k); if (!isFinite(c)) throw new Error('Not defined at ' + fmt(a));
    terms.push(c);
    cur = simplify(diff(cur, 'x'));
  }
  let text = '';
  terms.forEach((c, k) => {
    if (Math.abs(c) < 1e-12) return;
    const base = a === 0 ? 'x' : '(x - ' + fmt(a, 8) + ')';
    const mono = k === 0 ? '' : (k === 1 ? base : base + '^' + k);
    const ac = Math.abs(c), fr = Number.isInteger(ac) ? null : toFraction(ac, 100000), exact = fr && fr[1] > 1 && Math.abs(fr[0] / fr[1] - ac) < 1e-10 * Math.max(1, ac);
    let body;
    if (exact) body = (fr[0] === 1 ? (mono || '1') : fr[0] + (mono ? '*' + mono : '')) + '/' + fr[1];
    else { const coef = fmt(ac, 8); body = k === 0 ? coef : (ac === 1 ? mono : coef + (mono ? '*' + mono : '')); }
    text += (text ? (c < 0 ? ' - ' : ' + ') : (c < 0 ? '-' : '')) + body;
  });
  return text || '0';
}

/* ---------- number systems ---------- */
const DIG = '0123456789abcdefghijklmnopqrstuvwxyz';
function parseBase(str, base) {      // -> {neg, int: BigInt, frac: [digits]}
  let s = String(str).trim().toLowerCase().replace(/[_ ,]/g, '');
  let neg = false; if (s[0] === '-') { neg = true; s = s.slice(1); } else if (s[0] === '+') s = s.slice(1);
  if (base === 16) s = s.replace(/^0x/, ''); else if (base === 2) s = s.replace(/^0b/, ''); else if (base === 8) s = s.replace(/^0o/, '');
  if (!s) throw new Error('Enter a number');
  const [ip, fp] = s.split('.'); if (s.split('.').length > 2) throw new Error('Too many points');
  const chk = ch => { const d = DIG.indexOf(ch); if (d < 0 || d >= base) throw new Error('“' + ch.toUpperCase() + '” is not a base ' + base + ' digit'); return d; };
  let I = 0n; const B = BigInt(base); for (const ch of (ip || '0')) I = I * B + BigInt(chk(ch));
  const frac = (fp || '').split('').map(chk);
  return { neg, int: I, frac };
}
function toBase(p, base, maxFrac) {   // from parsed value to a string in base
  const B = BigInt(base); let I = p.int, s = '';
  if (I === 0n) s = '0'; while (I > 0n) { s = DIG[Number(I % B)] + s; I /= B; }
  let out = (p.neg && (p.int !== 0n || p.frac.some(d => d)) ? '-' : '') + s.toUpperCase();
  if (p.frac.length) {
    // fraction value as a rational num/den in the source base is not available here: caller supplies p.fracNum/p.fracDen
    if (p.fracNum !== undefined) {
      let num_ = p.fracNum, den = p.fracDen, digits = '', n = 0; const mf = maxFrac || 16;
      while (num_ !== 0n && n < mf) { num_ *= B; const d = num_ / den; digits += DIG[Number(d)]; num_ %= den; n++; }
      if (digits) out += '.' + digits.toUpperCase() + (num_ !== 0n ? '…' : '');
    }
  }
  return out;
}
function convertBase(str, from, to) {
  const p = parseBase(str, from);
  let fn_ = 0n, fd = 1n; const F = BigInt(from);
  p.frac.forEach(d => { fn_ = fn_ * F + BigInt(d); fd *= F; });
  p.fracNum = fn_; p.fracDen = fd;
  return toBase(p, to, 20);
}
function toRoman(n) { if (!Number.isInteger(n) || n < 1 || n > 3999) throw new Error('Roman numerals cover 1 to 3999'); const m = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]; let s = ''; m.forEach(([v, r]) => { while (n >= v) { s += r; n -= v; } }); return s; }
function fromRoman(s) { s = String(s).trim().toUpperCase(); if (!/^[MDCLXVI]+$/.test(s)) throw new Error('Not a Roman numeral'); const v = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 }; let t = 0; for (let i = 0; i < s.length; i++) { const a = v[s[i]], b = v[s[i + 1]] || 0; t += a < b ? -a : a; } if (toRoman(t) !== s) throw new Error('Not a standard Roman numeral'); return t; }
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function below1000(n) { let s = ''; if (n >= 100) { s += ONES[Math.floor(n / 100)] + ' hundred'; n %= 100; if (n) s += ' and '; } if (n >= 20) { s += TENS[Math.floor(n / 10)]; if (n % 10) s += '-' + ONES[n % 10]; } else if (n > 0 || !s) s += ONES[n]; return s; }
function numberToWords(v, system) {
  let s = String(v).trim(); let neg = false; if (s[0] === '-') { neg = true; s = s.slice(1); }
  if (!/^\d+(\.\d+)?$/.test(s)) throw new Error('Enter a plain number');
  const [ip, fp] = s.split('.'); let n = BigInt(ip);
  if (ip.length > 36) throw new Error('Too large for words');
  const words = (x) => {
    if (x === 0n) return 'zero';
    const parts = [];
    if (system === 'in') {
      const units = [[10000000n, 'crore'], [100000n, 'lakh'], [1000n, 'thousand']];
      let rest = x; const big = rest / 10000000n; 
      if (big > 0n) { parts.push(words(big) + ' crore'); rest %= 10000000n; }
      const la = rest / 100000n; if (la > 0n) { parts.push(below1000(Number(la)) + ' lakh'); rest %= 100000n; }
      const th = rest / 1000n; if (th > 0n) { parts.push(below1000(Number(th)) + ' thousand'); rest %= 1000n; }
      if (rest > 0n) parts.push(below1000(Number(rest)));
      return parts.join(' ');
    }
    const scales = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion', 'septillion', 'octillion', 'nonillion', 'decillion'];
    let i = 0, rest = x; const groups = [];
    while (rest > 0n) { groups.push(Number(rest % 1000n)); rest /= 1000n; }
    for (let g = groups.length - 1; g >= 0; g--) if (groups[g]) parts.push(below1000(groups[g]) + (scales[g] ? ' ' + scales[g] : ''));
    return parts.join(' ');
  };
  let out = (neg ? 'minus ' : '') + words(n);
  if (fp) out += ' point ' + fp.split('').map(d => ONES[+d]).join(' ');
  return out;
}
function primeFactors(n) {
  n = BigInt(n); if (n < 2n) throw new Error('Enter an integer of 2 or more');
  if (n > 10n ** 15n) throw new Error('Too large (limit 10^15)');
  let x = Number(n); const f = []; for (let d = 2; d * d <= x; d += d === 2 ? 1 : 2) { while (x % d === 0) { f.push(d); x /= d; } } if (x > 1) f.push(x);
  return f;
}
function toFraction(x, maxDen) {
  maxDen = maxDen || 100000; if (Number.isInteger(x)) return [x, 1];
  let sign = x < 0 ? -1 : 1; x = Math.abs(x); let h1 = 1, h0 = 0, k1 = 0, k0 = 1, b = x;
  for (let i = 0; i < 40; i++) { const a = Math.floor(b), h2 = a * h1 + h0, k2 = a * k1 + k0; if (k2 > maxDen) break; h0 = h1; h1 = h2; k0 = k1; k1 = k2; if (Math.abs(x - h1 / k1) < 1e-12 * Math.max(1, x)) break; b = 1 / (b - a); if (!isFinite(b)) break; }
  return [sign * h1, k1];
}

/* ---------- statistics ---------- */
function parseList(text) { const a = String(text).split(/[\s,;]+/).filter(Boolean).map(Number); if (!a.length || a.some(x => !isFinite(x))) throw new Error('Enter numbers separated by commas or spaces'); return a; }
function quantile(sorted, q) { const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos); return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo); }
function stats(a) {
  const n = a.length, s = a.reduce((x, y) => x + y, 0), mean = s / n, sorted = a.slice().sort((x, y) => x - y);
  const ssq = a.reduce((x, y) => x + (y - mean) * (y - mean), 0);
  const freq = {}; a.forEach(x => { freq[x] = (freq[x] || 0) + 1; }); const mf = Math.max(...Object.values(freq));
  const modes = mf > 1 ? Object.keys(freq).filter(k => freq[k] === mf).map(Number).sort((x, y) => x - y) : [];
  return { n, sum: s, mean, median: quantile(sorted, 0.5), modes, min: sorted[0], max: sorted[n - 1], range: sorted[n - 1] - sorted[0], q1: quantile(sorted, 0.25), q3: quantile(sorted, 0.75),
    varP: ssq / n, sdP: Math.sqrt(ssq / n), varS: n > 1 ? ssq / (n - 1) : NaN, sdS: n > 1 ? Math.sqrt(ssq / (n - 1)) : NaN, gm: a.every(x => x > 0) ? Math.exp(a.reduce((x, y) => x + Math.log(y), 0) / n) : NaN, prod: a.reduce((x, y) => x * y, 1) };
}
function regression(pairs) {
  const n = pairs.length; if (n < 2) throw new Error('Need at least two points');
  const sx = pairs.reduce((a, p) => a + p[0], 0), sy = pairs.reduce((a, p) => a + p[1], 0), sxx = pairs.reduce((a, p) => a + p[0] * p[0], 0), sxy = pairs.reduce((a, p) => a + p[0] * p[1], 0), syy = pairs.reduce((a, p) => a + p[1] * p[1], 0);
  const d = n * sxx - sx * sx; if (d === 0) throw new Error('All x values are equal');
  const m = (n * sxy - sx * sy) / d, b = (sy - m * sx) / n;
  const r = (n * sxy - sx * sy) / Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy));
  return { m, b, r, r2: r * r };
}

/* ---------- matrices ---------- */
function parseMatrix(text) { const rows = String(text).trim().split(/\n|;/).map(r => r.trim()).filter(Boolean).map(r => r.split(/[\s,]+/).filter(Boolean).map(Number)); if (!rows.length || rows.some(r => r.length !== rows[0].length || r.some(x => !isFinite(x)))) throw new Error('Rows must have the same number of numbers'); return rows; }
function det(M) { const n = M.length; if (M.some(r => r.length !== n)) throw new Error('Matrix must be square'); const A = M.map(r => r.slice()); let d = 1; for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; if (Math.abs(A[p][i]) < 1e-14) return 0; if (p !== i) { [A[p], A[i]] = [A[i], A[p]]; d = -d; } d *= A[i][i]; for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; } } return d; }
function inverse(M) { const n = M.length; if (M.some(r => r.length !== n)) throw new Error('Matrix must be square'); const A = M.map((r, i) => r.concat(Array.from({ length: n }, (_, j) => i === j ? 1 : 0))); for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; if (Math.abs(A[p][i]) < 1e-12) throw new Error('This matrix has no inverse (determinant is 0)'); [A[p], A[i]] = [A[i], A[p]]; const pv = A[i][i]; for (let c = 0; c < 2 * n; c++) A[i][c] /= pv; for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i]; for (let c = 0; c < 2 * n; c++) A[r][c] -= f * A[i][c]; } } return A.map(r => r.slice(n)); }
const transpose = M => M[0].map((_, j) => M.map(r => r[j]));
function mmul(A, B) { if (A[0].length !== B.length) throw new Error('Columns of A must equal rows of B'); return A.map(r => B[0].map((_, j) => r.reduce((s, x, k) => s + x * B[k][j], 0))); }
const matStr = M => M.map(r => r.map(x => fmt(x, 8)).join('   ')).join('\n');

/* ---------- finance & tax ---------- */
function emi(P, annualPct, months) { const r = annualPct / 1200; if (r === 0) return P / months; const f = Math.pow(1 + r, months); return P * r * f / (f - 1); }
function slabTax(income, slabs) {      // slabs: [{upTo: number|Infinity, rate: %}] ascending
  let tax = 0, prev = 0; const lines = [];
  for (const s of slabs) { if (income <= prev) break; const top = Math.min(income, s.upTo), part = top - prev; if (part > 0) { const t = part * s.rate / 100; tax += t; lines.push({ from: prev, to: top, rate: s.rate, tax: t }); } prev = s.upTo; }
  return { tax, lines };
}
const INDIA_NEW_REGIME_FY2025_26 = [{ upTo: 400000, rate: 0 }, { upTo: 800000, rate: 5 }, { upTo: 1200000, rate: 10 }, { upTo: 1600000, rate: 15 }, { upTo: 2000000, rate: 20 }, { upTo: 2400000, rate: 25 }, { upTo: Infinity, rate: 30 }];

/* ---------- dates ---------- */
function parseDate(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s)); if (!m) throw new Error('Choose a date'); const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); if (isNaN(d)) throw new Error('Invalid date'); return d; }
function dateDiff(a, b) {
  let y = b.getUTCFullYear() - a.getUTCFullYear(), m = b.getUTCMonth() - a.getUTCMonth(), d = b.getUTCDate() - a.getUTCDate();
  if (d < 0) { m--; d += new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), 0)).getUTCDate(); }
  if (m < 0) { y--; m += 12; }
  return { y, m, d, days: Math.round((b - a) / 86400000) };
}
function addToDate(d, y, m, days) { const r = new Date(d.getTime()); r.setUTCFullYear(r.getUTCFullYear() + y); const day = r.getUTCDate(); r.setUTCDate(1); r.setUTCMonth(r.getUTCMonth() + m); const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate(); r.setUTCDate(Math.min(day, last)); r.setUTCDate(r.getUTCDate() + days); return r; }
const isoDate = d => d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
function businessDays(a, b) { let n = 0; const s = a <= b ? a : b, e = a <= b ? b : a; for (let d = new Date(s.getTime()); d < e; d.setUTCDate(d.getUTCDate() + 1)) { const w = d.getUTCDay(); if (w !== 0 && w !== 6) n++; } return a <= b ? n : -n; }

/* ---------- units ---------- */
// factor = how many base units in one of this unit. name = English word (translated by the screen); sym = symbol (never translated)
const UNITS = {
  'Length': { base: 'm', list: [['m', 'metre', 1], ['km', 'kilometre', 1000], ['cm', 'centimetre', 0.01], ['mm', 'millimetre', 0.001], ['µm', 'micrometre', 1e-6], ['nm', 'nanometre', 1e-9], ['mi', 'mile', 1609.344], ['yd', 'yard', 0.9144], ['ft', 'foot', 0.3048], ['in', 'inch', 0.0254], ['nmi', 'nautical mile', 1852], ['ly', 'light year', 9460730472580800], ['au', 'astronomical unit', 149597870700]] },
  'Mass': { base: 'kg', list: [['kg', 'kilogram', 1], ['g', 'gram', 0.001], ['mg', 'milligram', 1e-6], ['µg', 'microgram', 1e-9], ['t', 'tonne', 1000], ['q', 'quintal', 100], ['lb', 'pound', 0.45359237], ['oz', 'ounce', 0.028349523125], ['st', 'stone', 6.35029318], ['ct', 'carat', 0.0002]] },
  'Volume': { base: 'L', list: [['L', 'litre', 1], ['mL', 'millilitre', 0.001], ['m³', 'cubic metre', 1000], ['cm³', 'cubic centimetre', 0.001], ['gal', 'US gallon', 3.785411784], ['qt', 'US quart', 0.946352946], ['pt', 'US pint', 0.473176473], ['cup', 'US cup', 0.2365882365], ['fl oz', 'US fluid ounce', 0.0295735295625], ['tbsp', 'tablespoon', 0.01478676478125], ['tsp', 'teaspoon', 0.00492892159375], ['imp gal', 'imperial gallon', 4.54609], ['ft³', 'cubic foot', 28.316846592]] },
  'Area': { base: 'm²', list: [['m²', 'square metre', 1], ['km²', 'square kilometre', 1e6], ['cm²', 'square centimetre', 1e-4], ['ha', 'hectare', 1e4], ['acre', 'acre', 4046.8564224], ['ft²', 'square foot', 0.09290304], ['in²', 'square inch', 0.00064516], ['yd²', 'square yard', 0.83612736], ['mi²', 'square mile', 2589988.110336], ['cent', 'cent', 40.4685642], ['ground', 'ground (Tamil Nadu)', 222.967]] },
  'Speed': { base: 'm/s', list: [['m/s', 'metre per second', 1], ['km/h', 'kilometre per hour', 1 / 3.6], ['mph', 'mile per hour', 0.44704], ['kn', 'knot', 0.514444444], ['ft/s', 'foot per second', 0.3048], ['Mach', 'Mach (sea level)', 340.29]] },
  'Time': { base: 's', list: [['s', 'second', 1], ['ms', 'millisecond', 0.001], ['min', 'minute', 60], ['h', 'hour', 3600], ['day', 'day', 86400], ['week', 'week', 604800], ['month', 'month (30.44 days)', 2629746], ['year', 'year (365.25 days)', 31557600]] },
  'Data': { base: 'B', list: [['bit', 'bit', 0.125], ['B', 'byte', 1], ['KB', 'kilobyte', 1024], ['MB', 'megabyte', 1048576], ['GB', 'gigabyte', 1073741824], ['TB', 'terabyte', 1099511627776], ['PB', 'petabyte', 1125899906842624]] },
  'Energy': { base: 'J', list: [['J', 'joule', 1], ['kJ', 'kilojoule', 1000], ['cal', 'calorie', 4.184], ['kcal', 'kilocalorie', 4184], ['Wh', 'watt hour', 3600], ['kWh', 'kilowatt hour', 3600000], ['eV', 'electronvolt', 1.602176634e-19], ['BTU', 'British thermal unit', 1055.05585262], ['ft·lbf', 'foot-pound', 1.3558179483]] },
  'Power': { base: 'W', list: [['W', 'watt', 1], ['kW', 'kilowatt', 1000], ['MW', 'megawatt', 1e6], ['hp', 'horsepower (mechanical)', 745.69987158], ['PS', 'metric horsepower', 735.49875], ['BTU/h', 'BTU per hour', 0.29307107]] },
  'Pressure': { base: 'Pa', list: [['Pa', 'pascal', 1], ['kPa', 'kilopascal', 1000], ['bar', 'bar', 100000], ['mbar', 'millibar', 100], ['atm', 'atmosphere', 101325], ['psi', 'pound per square inch', 6894.757293168], ['mmHg', 'millimetre of mercury', 133.322387415], ['torr', 'torr', 133.322368421]] },
  'Force': { base: 'N', list: [['N', 'newton', 1], ['kN', 'kilonewton', 1000], ['kgf', 'kilogram-force', 9.80665], ['lbf', 'pound-force', 4.4482216152605], ['dyn', 'dyne', 1e-5]] },
  'Angle': { base: 'rad', list: [['°', 'degree', PI / 180], ['rad', 'radian', 1], ['grad', 'gradian', PI / 200], ['′', 'arcminute', PI / 10800], ['″', 'arcsecond', PI / 648000], ['rev', 'revolution', 2 * PI]] },
  'Frequency': { base: 'Hz', list: [['Hz', 'hertz', 1], ['kHz', 'kilohertz', 1000], ['MHz', 'megahertz', 1e6], ['GHz', 'gigahertz', 1e9], ['rpm', 'revolution per minute', 1 / 60]] },
  'Temperature': { base: 'K', temp: true, list: [['°C', 'Celsius', 0], ['°F', 'Fahrenheit', 0], ['K', 'Kelvin', 0], ['°R', 'Rankine', 0]] },
  'Fuel economy': { base: 'km/L', fuel: true, list: [['km/L', 'kilometre per litre', 1], ['L/100km', 'litre per 100 km', 1], ['mpg', 'mile per gallon (US)', 1], ['mpg UK', 'mile per gallon (UK)', 1]] }
};
function convertUnit(cat, from, to, v) {
  const c = UNITS[cat]; if (!c) throw new Error('Unknown category');
  if (c.temp) {
    const toK = { '°C': x => x + 273.15, '°F': x => (x - 32) * 5 / 9 + 273.15, 'K': x => x, '°R': x => x * 5 / 9 }, fromK = { '°C': k => k - 273.15, '°F': k => (k - 273.15) * 9 / 5 + 32, 'K': k => k, '°R': k => k * 9 / 5 };
    return fromK[to](toK[from](v));
  }
  if (c.fuel) {
    const toKmL = { 'km/L': x => x, 'L/100km': x => x === 0 ? Infinity : 100 / x, 'mpg': x => x * 1.609344 / 3.785411784, 'mpg UK': x => x * 1.609344 / 4.54609 };
    const fromKmL = { 'km/L': x => x, 'L/100km': x => x === 0 ? Infinity : 100 / x, 'mpg': x => x * 3.785411784 / 1.609344, 'mpg UK': x => x * 4.54609 / 1.609344 };
    return fromKmL[to](toKmL[from](v));
  }
  const a = c.list.find(u => u[0] === from), b = c.list.find(u => u[0] === to); if (!a || !b) throw new Error('Unknown unit');
  return v * a[2] / b[2];
}

/* ---------- money: built-in approximate rates (per 1 USD) — replaced by live rates when online ---------- */
const FX_BUILTIN_DATE = '2025-07';
const CURRENCIES = [   // code, English name, symbol, built-in approx. units per USD
  ['USD', 'US Dollar', '$', 1], ['INR', 'Indian Rupee', '₹', 86.0], ['EUR', 'Euro', '€', 0.86], ['GBP', 'British Pound', '£', 0.74], ['JPY', 'Japanese Yen', '¥', 147], ['CNY', 'Chinese Yuan', '¥', 7.18],
  ['AUD', 'Australian Dollar', 'A$', 1.52], ['CAD', 'Canadian Dollar', 'C$', 1.37], ['CHF', 'Swiss Franc', 'CHF', 0.80], ['SGD', 'Singapore Dollar', 'S$', 1.29], ['AED', 'UAE Dirham', 'د.إ', 3.6725],
  ['SAR', 'Saudi Riyal', '﷼', 3.75], ['QAR', 'Qatari Riyal', 'ر.ق', 3.64], ['KWD', 'Kuwaiti Dinar', 'د.ك', 0.306], ['BHD', 'Bahraini Dinar', 'BD', 0.376], ['OMR', 'Omani Rial', 'ر.ع', 0.385],
  ['HKD', 'Hong Kong Dollar', 'HK$', 7.85], ['NZD', 'New Zealand Dollar', 'NZ$', 1.66], ['KRW', 'South Korean Won', '₩', 1380], ['THB', 'Thai Baht', '฿', 33], ['MYR', 'Malaysian Ringgit', 'RM', 4.25],
  ['IDR', 'Indonesian Rupiah', 'Rp', 16300], ['PHP', 'Philippine Peso', '₱', 57], ['VND', 'Vietnamese Dong', '₫', 26000], ['PKR', 'Pakistani Rupee', '₨', 283], ['BDT', 'Bangladeshi Taka', '৳', 122],
  ['LKR', 'Sri Lankan Rupee', 'Rs', 300], ['NPR', 'Nepalese Rupee', '₨', 139], ['ZAR', 'South African Rand', 'R', 17.8], ['EGP', 'Egyptian Pound', 'E£', 49], ['NGN', 'Nigerian Naira', '₦', 1530],
  ['KES', 'Kenyan Shilling', 'KSh', 129], ['BRL', 'Brazilian Real', 'R$', 5.5], ['MXN', 'Mexican Peso', 'Mex$', 18.8], ['ARS', 'Argentine Peso', '$', 1200], ['RUB', 'Russian Ruble', '₽', 80],
  ['TRY', 'Turkish Lira', '₺', 40], ['SEK', 'Swedish Krona', 'kr', 9.6], ['NOK', 'Norwegian Krone', 'kr', 10.1], ['DKK', 'Danish Krone', 'kr', 6.4], ['PLN', 'Polish Zloty', 'zł', 3.65], ['CZK', 'Czech Koruna', 'Kč', 21],
  ['HUF', 'Hungarian Forint', 'Ft', 345], ['ILS', 'Israeli Shekel', '₪', 3.35], ['TWD', 'Taiwan Dollar', 'NT$', 29.5]
];
function fxConvert(amount, from, to, rates) { const a = rates[from], b = rates[to]; if (!a || !b) throw new Error('Unknown currency'); return amount / a * b; }
function builtinRates() { const r = {}; CURRENCIES.forEach(c => { r[c[0]] = c[3]; }); return r; }

/* ---------- geometry ---------- */
const SHAPES = {
  'Circle': { f: [['Radius', 'r']], run: v => [['Area', PI * v.r ** 2], ['Circumference', 2 * PI * v.r], ['Diameter', 2 * v.r]] },
  'Rectangle': { f: [['Length', 'l'], ['Width', 'w']], run: v => [['Area', v.l * v.w], ['Perimeter', 2 * (v.l + v.w)], ['Diagonal', Math.hypot(v.l, v.w)]] },
  'Square': { f: [['Side', 's']], run: v => [['Area', v.s ** 2], ['Perimeter', 4 * v.s], ['Diagonal', v.s * Math.SQRT2]] },
  'Triangle (3 sides)': { f: [['Side a', 'a'], ['Side b', 'b'], ['Side c', 'c']], run: v => { const s = (v.a + v.b + v.c) / 2, A2 = s * (s - v.a) * (s - v.b) * (s - v.c); if (A2 <= 0) throw new Error('These sides cannot form a triangle'); const A = Math.sqrt(A2); return [['Area', A], ['Perimeter', v.a + v.b + v.c], ['Inradius', A / s], ['Circumradius', v.a * v.b * v.c / (4 * A)]]; } },
  'Triangle (base, height)': { f: [['Base', 'b'], ['Height', 'h']], run: v => [['Area', v.b * v.h / 2]] },
  'Trapezium': { f: [['Parallel side a', 'a'], ['Parallel side b', 'b'], ['Height', 'h']], run: v => [['Area', (v.a + v.b) / 2 * v.h]] },
  'Parallelogram': { f: [['Base', 'b'], ['Height', 'h'], ['Slant side', 's']], run: v => [['Area', v.b * v.h], ['Perimeter', 2 * (v.b + v.s)]] },
  'Ellipse': { f: [['Semi-axis a', 'a'], ['Semi-axis b', 'b']], run: v => [['Area', PI * v.a * v.b], ['Perimeter (approx.)', PI * (3 * (v.a + v.b) - Math.sqrt((3 * v.a + v.b) * (v.a + 3 * v.b)))]] },
  'Regular polygon': { f: [['Number of sides', 'n'], ['Side length', 's']], run: v => [['Area', v.n * v.s * v.s / (4 * Math.tan(PI / v.n))], ['Perimeter', v.n * v.s], ['Interior angle (°)', (v.n - 2) * 180 / v.n]] },
  'Sphere': { f: [['Radius', 'r']], run: v => [['Volume', 4 / 3 * PI * v.r ** 3], ['Surface area', 4 * PI * v.r ** 2]] },
  'Cube': { f: [['Side', 's']], run: v => [['Volume', v.s ** 3], ['Surface area', 6 * v.s ** 2], ['Space diagonal', v.s * Math.sqrt(3)]] },
  'Cuboid': { f: [['Length', 'l'], ['Width', 'w'], ['Height', 'h']], run: v => [['Volume', v.l * v.w * v.h], ['Surface area', 2 * (v.l * v.w + v.w * v.h + v.l * v.h)], ['Space diagonal', Math.sqrt(v.l ** 2 + v.w ** 2 + v.h ** 2)]] },
  'Cylinder': { f: [['Radius', 'r'], ['Height', 'h']], run: v => [['Volume', PI * v.r ** 2 * v.h], ['Curved surface area', 2 * PI * v.r * v.h], ['Total surface area', 2 * PI * v.r * (v.r + v.h)]] },
  'Cone': { f: [['Radius', 'r'], ['Height', 'h']], run: v => { const l = Math.hypot(v.r, v.h); return [['Volume', PI * v.r ** 2 * v.h / 3], ['Slant height', l], ['Curved surface area', PI * v.r * l], ['Total surface area', PI * v.r * (v.r + l)]]; } },
  'Pyramid (square base)': { f: [['Base side', 'a'], ['Height', 'h']], run: v => { const sl = Math.sqrt(v.h ** 2 + (v.a / 2) ** 2); return [['Volume', v.a ** 2 * v.h / 3], ['Slant height', sl], ['Total surface area', v.a ** 2 + 2 * v.a * sl]]; } }
};

root.StarkCalc = { fmt, group, money, tokenize, parseExpr, calculate, evalNode, evalExact, simplify, toText, diff, differentiate, integrate, integralNumeric, limitOf, solveEquation, taylor, polyRoots, toPoly, cfmt, ptrim, mkF,
  convertBase, parseBase, toRoman, fromRoman, numberToWords, primeFactors, toFraction, gcdN, nCr, nPr, factorialN, parseList, stats, regression, parseMatrix, det, inverse, transpose, mmul, matStr, emi, slabTax, INDIA_NEW_REGIME_FY2025_26,
  parseDate, dateDiff, addToDate, isoDate, businessDays, UNITS, convertUnit, CURRENCIES, FX_BUILTIN_DATE, fxConvert, builtinRates, SHAPES, CONSTS, FUNCS, peval };
})(typeof window !== 'undefined' ? window : globalThis);

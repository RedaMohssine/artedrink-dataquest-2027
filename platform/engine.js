// ArteDrink platform engine: every figure is recomputed from the aggregated sales cube for the current selection.
// Week index w = weeks since Monday 2014-12-29. Month index m = (year-2015)*12 + month-1.
const ENGINE = (() => {
  const END = { '2017-18': 166, '2016-17': 114 };          // Monday 2018-03-05 and 2017-03-06
  const CAL_YEAR = { '2017-18': 2017, '2016-17': 2016 };   // calendar year used by the quarterly reference

  function accountFilter(db, st) {
    return db.accounts.map(([code, ch, br, basket]) =>
      (st.channel === 'All' || ch === st.channel) && (st.branch === 'All' || String(br) === String(st.branch)));
  }
  const brandOk = (st, b) => !st.brands || st.brands.length === 0 || st.brands.includes(b);

  // sums per account over a week range [w0, w1)
  function sums(db, st, keep, w0, w1) {
    const n = db.accounts.length, g = new Float64Array(n), nc = new Float64Array(n), all = new Float64Array(n);
    for (const [a, b, br, w, camp, gr, d] of db.weekly) {
      if (w < w0 || w >= w1 || !keep[a] || !brandOk(st, b)) continue;
      g[a] += gr; all[a] += d; if (!camp || st.includeCampaigns) nc[a] += d;
    }
    return { g, nc, all };
  }

  // The decision KPI: discount withheld from accounts below target
  function decision(db, st, yearKey) {
    const keep = accountFilter(db, st), end = END[yearKey || st.year];
    const A = sums(db, st, keep, end - 52, end), B = sums(db, st, keep, end - 104, end - 52), C = sums(db, st, keep, end - 156, end - 104);
    const rows = [];
    let budget = 0, gross = 0, active = 0;
    db.accounts.forEach((acc, a) => {
      if (!keep[a]) return;
      budget += A.all[a]; gross += A.g[a];
      if (!(A.g[a] > 0 && B.g[a] > 0)) return;
      active++;
      const ref = st.reference === '2y' && C.g[a] > 0 ? (B.g[a] + C.g[a]) / 2 : B.g[a];
      if (A.g[a] < st.threshold * ref)
        rows.push({ a, code: acc[0], channel: acc[1], branch: acc[2], ref, prev: B.g[a], now: A.g[a], growth: A.g[a] / ref - 1, withheld: A.nc[a], rate: A.nc[a] / A.g[a] });
    }
    );
    rows.sort((x, y) => y.withheld - x.withheld);
    const top3 = rows.slice(0, 3).map((r) => r.code);
    const used = st.excludeTop3 ? rows.slice(3) : rows;
    const withheld = used.reduce((s, r) => s + r.withheld, 0), gBelow = used.reduce((s, r) => s + r.now, 0);
    const pts = gBelow ? (100 * withheld) / gBelow : 0;
    const value = (r) => withheld - (r / 100) * pts * gBelow;   // r = % of volume lost per discount point removed
    const nonCamp = (() => { let x = 0; for (const [a, b, br, w, camp, gr, d] of db.weekly) if (w >= end - 52 && w < end && keep[a] && brandOk(st, b) && !camp) x += d; return x; })();
    return { rows, used, top3, withheld, gBelow, pts, budget, gross, active, nAccounts: keep.filter(Boolean).length, value, nonCamp,
             top3Share: rows.length ? rows.slice(0, 3).reduce((s, r) => s + r.withheld, 0) / rows.reduce((s, r) => s + r.withheld, 0) : 0 };
  }

  // Test 1 variant: each calendar quarter vs the same quarter one year earlier
  function quarterly(db, st) {
    const keep = accountFilter(db, st), Y = CAL_YEAR[st.year], m0 = (Y - 2015) * 12;
    const n = db.accounts.length, Q = (m) => Math.floor(m / 3);
    const g = {}, nc = {}; let budget = 0;
    for (const [a, b, br, m, camp, gr, d] of db.monthly) {
      if (!keep[a] || !brandOk(st, b)) continue;
      if (m >= m0 && m < m0 + 12) budget += d;
      const k = a + '_' + Q(m); g[k] = (g[k] || 0) + gr; if (!camp || st.includeCampaigns) nc[k] = (nc[k] || 0) + d;
    }
    let withheld = 0, below = 0;
    for (let q = Q(m0); q < Q(m0) + 4; q++)
      for (let a = 0; a < n; a++) {
        if (!keep[a]) continue;
        const cur = g[a + '_' + q] || 0, prev = g[a + '_' + (q - 4)] || 0;
        if (prev > 0 && cur < st.threshold * prev) { withheld += nc[a + '_' + q] || 0; below++; }
      }
    return { withheld, budget, below, year: Y };
  }

  function test1(db, st) {
    const base = decision(db, { ...st, reference: 'ly' }), two = decision(db, { ...st, reference: '2y' });
    const other = decision(db, { ...st, reference: 'ly', year: st.year === '2017-18' ? '2016-17' : '2017-18' });
    const q = quarterly(db, st);
    return [
      { label: 'Same 52 weeks last year', withheld: base.withheld, budget: base.budget, n: base.used.length },
      { label: 'Average of the two previous years', withheld: two.withheld, budget: two.budget, n: two.used.length },
      { label: 'Each quarter vs the same quarter last year (' + q.year + ')', withheld: q.withheld, budget: q.budget, n: null },
      { label: 'Same rule, other year (' + (st.year === '2017-18' ? '2016-17' : '2017-18') + ')', withheld: other.withheld, budget: other.budget, n: other.used.length },
    ];
  }

  // Evidence 1: discounts by class over the window
  function byClass(db, st) {
    const keep = accountFilter(db, st), end = END[st.year], out = {};
    for (const [a, b, br, w, c, d] of db.classes_weekly) if (w >= end - 52 && w < end && keep[a] && brandOk(st, b)) out[db.classes[c]] = (out[db.classes[c]] || 0) + d;
    return out;
  }

  // Evidence 2: growth by change in discount rate, Mar 2015-Feb 2016 vs Mar 2017-Feb 2018, basket users excluded
  function drift(db, st) {
    const keep = accountFilter(db, st), n = db.accounts.length;
    const g1 = new Float64Array(n), d1 = new Float64Array(n), g3 = new Float64Array(n), d3 = new Float64Array(n);
    for (const [a, b, br, m, camp, gr, d] of db.monthly) {
      if (!keep[a] || db.accounts[a][3] || !brandOk(st, b)) continue;
      if (m >= 2 && m <= 13) { g1[a] += gr; d1[a] += d; }
      if (m >= 26 && m <= 37) { g3[a] += gr; d3[a] += d; }
    }
    const grp = { fell: [0, 0, 0], small: [0, 0, 0], big: [0, 0, 0] };
    for (let a = 0; a < n; a++) {
      if (!(g1[a] > 0 && g3[a] > 0)) continue;
      const dr = 100 * (d3[a] / g3[a] - d1[a] / g1[a]);
      const k = dr <= 0 ? 'fell' : dr <= 3 ? 'small' : 'big';
      grp[k][0]++; grp[k][1] += g1[a]; grp[k][2] += g3[a];
    }
    return Object.fromEntries(Object.entries(grp).map(([k, [nn, a1, a3]]) => [k, { n: nn, growth: a1 ? a3 / a1 - 1 : NaN }]));
  }

  // Evidence 4: accounts below target in 2016-17, what happened next year by change in their discount
  function flee(db, st) {
    const keep = accountFilter(db, st);
    const y1 = sums(db, { ...st, includeCampaigns: false }, keep, 10, 62), y2 = sums(db, { ...st, includeCampaigns: false }, keep, 62, 114), y3 = sums(db, { ...st, includeCampaigns: false }, keep, 114, 166);
    const grp = { cut: [], kept: [], raised: [] }; let all = [];
    db.accounts.forEach((_, a) => {
      if (!keep[a] || !(y1.g[a] > 0 && y2.g[a] > 0)) return;
      if (!(y2.g[a] < 0.95 * y1.g[a])) return;
      if (!(y3.g[a] > 0)) return;
      const dr = 100 * (y3.nc[a] / y3.g[a] - y2.nc[a] / y2.g[a]);
      const r = { a, g2: y2.g[a], g3: y3.g[a], dr };
      (dr <= -1 ? grp.cut : dr <= 1 ? grp.kept : grp.raised).push(r); all.push(r);
    });
    const med = (v) => { if (!v.length) return NaN; const s = [...v].sort((x, y) => x - y), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
    const summ = (L) => ({ n: L.length, dr: L.length ? L.reduce((s, r) => s + r.dr, 0) / L.length : NaN,
      growth: L.length ? L.reduce((s, r) => s + r.g3, 0) / L.reduce((s, r) => s + r.g2, 0) - 1 : NaN,
      median: med(L.map((r) => r.g3 / r.g2 - 1)), lost: L.filter((r) => r.g3 / r.g2 - 1 < -0.8).length });
    return { cut: summ(grp.cut), kept: summ(grp.kept), raised: summ(grp.raised), all: summ(all) };
  }

  // Evidence 3: accounts taking turns inside a branch x channel
  function rotation(db, st) {
    const end = END[st.year], out = {};
    for (const [a, b, br, w, camp, gr] of db.weekly) {
      if (!brandOk(st, b)) continue;
      const k = db.accounts[a][1] + '|' + br; const o = (out[k] = out[k] || { A: {}, B: {} });
      if (w >= end - 52 && w < end) o.A[a] = (o.A[a] || 0) + gr; else if (w >= end - 104 && w < end - 52) o.B[a] = (o.B[a] || 0) + gr;
    }
    return Object.entries(out).map(([k, o]) => {
      const ids = new Set([...Object.keys(o.A), ...Object.keys(o.B)]);
      let abs = 0, net = 0, tA = 0, tB = 0, gain = 0, loss = 0;
      ids.forEach((a) => { const d = (o.A[a] || 0) - (o.B[a] || 0); abs += Math.abs(d); net += d; if (d > 0) gain += d; else loss -= d; });
      Object.values(o.A).forEach((v) => (tA += v)); Object.values(o.B).forEach((v) => (tB += v));
      const [channel, branch] = k.split('|');
      return { channel, branch, accounts: ids.size, A: tA, B: tB, moved: Math.min(gain, loss), gain, loss, net, ratio: Math.abs(net) > 0 ? abs / Math.abs(net) : Infinity, share: tA ? Math.min(gain, loss) / tA : NaN };
    }).filter((r) => r.B > 50000 && r.branch !== '0').sort((x, y) => y.ratio - x.ratio);
  }

  function quarterlySeries(db, st, channel, branch) {
    const per = {};
    for (const [a, b, br, m, camp, gr] of db.monthly) {
      if (String(br) !== String(branch) || db.accounts[a][1] !== channel || !brandOk(st, b) || m > 35) continue;
      const q = Math.floor(m / 3); (per[a] = per[a] || new Array(12).fill(0))[q] += gr;
    }
    return Object.entries(per).map(([a, v]) => ({ code: db.accounts[a][0], v, swing: Math.max(...v) - Math.min(...v) }))
      .sort((x, y) => y.swing - x.swing);
  }

  // Test 2: WAPE of each method at the chosen level, with a paired bootstrap of LightGBM minus MA13
  function test2(db, st, level, period, reps = 4000) {
    const cols = db.model.columns, R = db.model.rows, acc = Object.fromEntries(db.accounts.map((x) => [x[0], x]));
    const origins = [...new Set(R.map((r) => r[1]))].sort(), cutoff = origins[Math.floor((origins.length * 2) / 3)];
    const M = ['rule_ma13', 'rule_last_year', 'ridge', 'lightgbm'], idx = M.map((m) => cols.indexOf(m));
    const groups = {};
    for (const r of R) {
      const x = acc[r[0]]; if (!x) continue;
      if (st.channel !== 'All' && x[1] !== st.channel) continue;
      if (st.branch !== 'All' && String(x[2]) !== String(st.branch)) continue;
      if (period === 'recent' && r[1] < cutoff) continue;
      const key = level === 'account' ? r[0] + '|' + r[1] : level === 'branch' ? x[1] + x[2] + '|' + r[1] : x[1] + '|' + r[1];
      const g = (groups[key] = groups[key] || { unit: level === 'account' ? r[0] : r[1], y: 0, p: [0, 0, 0, 0] });
      g.y += r[2]; idx.forEach((j, i) => (g.p[i] += r[j]));
    }
    const G = Object.values(groups), units = {};
    for (const g of G) { const u = (units[g.unit] = units[g.unit] || { y: 0, e: [0, 0, 0, 0] }); u.y += g.y; g.p.forEach((p, i) => (u.e[i] += Math.abs(p - g.y))); }
    const U = Object.values(units), Y = U.reduce((s, u) => s + u.y, 0);
    const wape = M.map((_, i) => (100 * U.reduce((s, u) => s + u.e[i], 0)) / Y);
    let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const diffs = [];
    for (let k = 0; k < reps; k++) {
      let y = 0, eL = 0, eR = 0;
      for (let j = 0; j < U.length; j++) { const u = U[Math.floor(rnd() * U.length)]; y += u.y; eL += u.e[3]; eR += u.e[0]; }
      diffs.push((100 * (eL - eR)) / y);
    }
    diffs.sort((x, y) => x - y);
    let better = 0; if (level === 'account') { const per = {}; for (const r of R) { const x = acc[r[0]]; if (!x || (st.channel !== 'All' && x[1] !== st.channel) || (st.branch !== 'All' && String(x[2]) !== String(st.branch)) || (period === 'recent' && r[1] < cutoff)) continue; const p = (per[r[0]] = per[r[0]] || [0, 0]); p[0] += Math.abs(r[idx[3]] - r[2]); p[1] += Math.abs(r[idx[0]] - r[2]); } better = [Object.values(per).filter((p) => p[0] < p[1]).length, Object.keys(per).length]; }
    return { methods: ['13-week rule (MA13)', 'Same quarter last year', 'Ridge', 'Our model'], wape, cases: G.length, units: U.length,
             gap: wape[3] - wape[0], ci: [diffs[Math.floor(0.05 * reps)], diffs[Math.floor(0.95 * reps)]], pBetter: diffs.filter((d) => d < 0).length / reps, better, cutoff };
  }

  return { decision, test1, quarterly, byClass, drift, flee, rotation, quarterlySeries, test2, END };
})();
if (typeof module !== 'undefined') module.exports = ENGINE;

// UI: filters -> ENGINE -> charts and tables. Everything below is recomputed on each change.
const C = { g: '#123E2E', g2: '#2F6B4F', g3: '#7FA88E', g4: '#A9C4B2', or: '#E8703A', or2: '#E9B08F', mute: '#5E6B63', line: '#D9D4C4', red: '#B5452A' };
const DEFAULT = { tab: 'decision', year: '2017-18', channel: 'All', branch: 'All', brands: [], threshold: 0.95, reference: 'ly',
  includeCampaigns: false, excludeTop3: false, reaction: 0.5, t2level: 'branch', t2period: 'recent', rot: 'Direct|2' };
let st = { ...DEFAULT };
const $ = (q) => document.querySelector(q);
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const mad = (v) => { const r = Math.round(v); return (r < 0 ? '−' : '') + Math.abs(r).toLocaleString('en-US'); };
const smad = (v) => { const r = Math.round(v); return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r).toLocaleString('en-US'); };
const pct = (v, d = 1) => (isFinite(v) ? (v * 100).toFixed(d).replace(/^-(0\.?0*)$/, '$1').replace('-', '−') + '%' : 'n/a');
const spct = (v, d = 1) => (isFinite(v) ? (v >= 0 ? '+' : '−') + Math.abs(v * 100).toFixed(d) + '%' : 'n/a');
const branches = [...new Set(db.accounts.map((a) => a[2]))].filter((b) => b).sort();

// ---------- charts ----------
function hbars(rows, { lo = 0, hi, W = 620, rowh = 40, labw = 230, fmt = (v) => smad(v) } = {}) {
  hi = hi ?? Math.max(...rows.map((r) => r.v), 1) * 1.15; lo = Math.min(lo, ...rows.map((r) => r.v * 1.15));
  const H = rowh * rows.length + 10, X = (v) => labw + ((v - lo) / (hi - lo)) * (W - labw - 90), x0 = X(0);
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%">`;
  rows.forEach((r, i) => {
    const y = 4 + i * rowh, [a, b] = [Math.min(x0, X(r.v)), Math.max(x0, X(r.v))];
    s += `<text x="0" y="${y + 17}" font-size="13.5" fill="${C.g}" font-weight="600">${esc(r.label)}</text>`;
    if (r.sub) s += `<text x="0" y="${y + 32}" font-size="11.5" fill="${C.mute}">${esc(r.sub)}</text>`;
    s += `<rect x="${a}" y="${y + 4}" width="${Math.max(b - a, 1.5)}" height="${rowh - 12}" rx="3" fill="${r.c || C.g2}"/>`;
    s += `<text x="${r.v >= 0 ? b + 6 : a - 6}" y="${y + 21}" font-size="13" font-weight="700" fill="${C.g}" text-anchor="${r.v >= 0 ? 'start' : 'end'}">${fmt(r.v)}</text>`;
  });
  return s + `<line x1="${x0}" x2="${x0}" y1="0" y2="${H}" stroke="${C.g}"/></svg>`;
}
function vbars(cats, series, { W = 560, H = 300, fmt = (v) => spct(v), lo, hi } = {}) {
  const all = series.flatMap((s) => s.v.filter(isFinite));
  hi = hi ?? (Math.max(0, ...all) * 1.2 || 1); lo = lo ?? Math.min(0, ...all) * 1.3;
  const l = 8, t = 26, b = 52, n = cats.length, k = series.length, cw = (W - 2 * l) / n, bw = (cw * 0.64) / k, Y = (v) => t + ((hi - v) / (hi - lo)) * (H - t - b);
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%">`;
  if (k > 1) series.forEach((se, j) => (s += `<rect x="${l + j * 170}" y="2" width="12" height="12" fill="${se.c}"/><text x="${l + j * 170 + 18}" y="12" font-size="12" fill="${C.mute}">${esc(se.name)}</text>`));
  cats.forEach((c, i) => {
    series.forEach((se, j) => {
      const v = se.v[i]; if (!isFinite(v)) return;
      const x = l + i * cw + cw * 0.18 + j * bw, [y1, y2] = [Math.min(Y(0), Y(v)), Math.max(Y(0), Y(v))];
      s += `<rect x="${x}" y="${y1}" width="${bw - 5}" height="${Math.max(y2 - y1, 1.5)}" rx="3" fill="${se.c}"/>`;
      s += `<text x="${x + (bw - 5) / 2}" y="${v >= 0 ? y1 - 5 : Y(0) - 6}" font-size="12.5" font-weight="700" text-anchor="middle" fill="${C.g}">${fmt(v)}</text>`;
    });
    c.split('|').forEach((tl, li) => (s += `<text x="${l + i * cw + cw / 2}" y="${H - b + 20 + li * 16}" font-size="12.5" text-anchor="middle" fill="${C.g}">${esc(tl)}</text>`));
  });
  return s + `<line x1="${l}" x2="${W - l}" y1="${Y(0)}" y2="${Y(0)}" stroke="${C.g}"/></svg>`;
}
function lines(series, labels, { W = 620, H = 280 } = {}) {
  const hi = Math.max(...series.flatMap((s) => s.v), 1) * 1.1, l = 44, r = 10, t = 10, b = 26;
  const X = (i) => l + (i * (W - l - r)) / (labels.length - 1), Y = (v) => t + (1 - v / hi) * (H - t - b);
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%">`;
  for (let k = 0; k <= 4; k++) { const v = (hi * k) / 4; s += `<line x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}" stroke="${C.line}"/><text x="${l - 6}" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="${C.mute}">${Math.round(v / 1000)}k</text>`; }
  labels.forEach((lb, i) => (s += `<text x="${X(i)}" y="${H - 8}" font-size="11" text-anchor="middle" fill="${C.mute}">${lb}</text>`));
  series.forEach((se) => {
    s += `<polyline fill="none" stroke="${se.c}" stroke-width="${se.w || 2.5}" points="${se.v.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ')}"/>`;
    const im = se.v.indexOf(Math.max(...se.v)); s += `<text x="${X(im)}" y="${Y(se.v[im]) - 6}" font-size="11" font-weight="700" text-anchor="middle" fill="${se.c}">${esc(se.name)}</text>`;
  });
  return s + '</svg>';
}
function valueCurve(d) {
  const W = 620, H = 240, l = 60, r = 14, t = 14, b = 34, xs = [...Array(21).keys()].map((i) => i / 10), vs = xs.map((x) => d.value(x));
  const hi = Math.max(...vs, 1), lo = Math.min(...vs, -1), X = (x) => l + (x / 2) * (W - l - r), Y = (v) => t + ((hi - v) / (hi - lo)) * (H - t - b);
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%"><line x1="${l}" x2="${W - r}" y1="${Y(0)}" y2="${Y(0)}" stroke="${C.g}"/>`;
  [0, 0.5, 1, 1.5, 2].forEach((x) => (s += `<text x="${X(x)}" y="${H - 12}" font-size="11" text-anchor="${x === 2 ? 'end' : x === 0 ? 'start' : 'middle'}" fill="${C.mute}">${x ? '−' + (x * d.pts).toFixed(1) + '%' : '0%'} · ${x}%/pt</text>`));
  [hi, 0, lo].forEach((v) => (s += `<text x="${l - 6}" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="${C.mute}">${smad(v)}</text>`));
  s += `<polyline fill="none" stroke="${C.g2}" stroke-width="3" points="${xs.map((x, i) => X(x) + ',' + Y(vs[i])).join(' ')}"/>`;
  s += `<line x1="${X(1)}" x2="${X(1)}" y1="${t}" y2="${H - b}" stroke="${C.or}" stroke-dasharray="4,4"/><text x="${X(1) + 4}" y="${t + 10}" font-size="11" fill="${C.or}">break-even: they buy ${d.pts.toFixed(1)}% less</text>`;
  s += `<circle cx="${X(st.reaction)}" cy="${Y(d.value(st.reaction))}" r="7" fill="${C.or}"/>`;
  return s + '</svg>';
}

// ---------- filters ----------
function filters() {
  const opt = (v, l, cur) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${l}</option>`;
  $('#filters').innerHTML = `
  <label>Year (52 weeks)<select data-k="year">${opt('2017-18', 'Mar 2017 – Mar 2018', st.year)}${opt('2016-17', 'Mar 2016 – Mar 2017', st.year)}</select></label>
  <label>Channel<select data-k="channel">${['All', 'Direct', 'Indirect'].map((c) => opt(c, c, st.channel)).join('')}</select></label>
  <label>Branch<select data-k="branch">${opt('All', 'All', st.branch)}${branches.map((b) => opt(b, 'Branch ' + b, st.branch)).join('')}</select></label>
  <label>Target<select data-k="threshold">${[0.9, 0.95, 1].map((v) => opt(v, Math.round(v * 100) + '% of last year', st.threshold)).join('')}</select></label>
  <label>Reference<select data-k="reference">${opt('ly', 'Last year', st.reference)}${opt('2y', 'Average of 2 years', st.reference)}</select></label>
  <label>Customer reaction: <b>${st.reaction.toFixed(1)}% lost per discount point</b><input type="range" min="0" max="2" step="0.1" value="${st.reaction}" data-k="reaction"></label>
  <label>Brands<span class="chips">${db.brands.map((b, i) => `<span class="chip ${st.brands.includes(i) ? 'on' : ''}" data-brand="${i}">${b}</span>`).join('')}</span></label>
  <label class="check"><input type="checkbox" data-k="excludeTop3" ${st.excludeTop3 ? 'checked' : ''}>Exempt top 3 accounts</label>
  <label class="check"><input type="checkbox" data-k="includeCampaigns" ${st.includeCampaigns ? 'checked' : ''}>Include campaigns</label>
  <button class="btn" data-act="reset">Reset</button>`;
}
document.addEventListener('input', (e) => {
  const k = e.target.dataset.k; if (!k) return;
  const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  st[k] = ['threshold', 'reaction'].includes(k) ? +v : v;
  if (k === 'reaction') { e.target.previousElementSibling.textContent = st.reaction.toFixed(1) + '% lost per discount point'; renderMain(); return; }
  render();
});
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab],[data-brand],[data-act],[data-t2]'); if (!t) return;
  if (t.dataset.tab) st.tab = t.dataset.tab;
  if (t.dataset.brand) { const i = +t.dataset.brand; st.brands = st.brands.includes(i) ? st.brands.filter((x) => x !== i) : [...st.brands, i]; }
  if (t.dataset.act === 'reset') st = { ...DEFAULT, tab: st.tab };
  if (t.dataset.t2) { const [k, v] = t.dataset.t2.split(':'); st[k] = v; }
  render();
});
document.addEventListener('change', (e) => { if (e.target.dataset.rot) { st.rot = e.target.value; render(); } });

// ---------- pages ----------
function decisionPage() {
  const d = ENGINE.decision(db, st), v = d.value(st.reaction), share = d.budget ? d.withheld / d.budget : 0;
  const verdict = d.used.length ? 'Modify: make permanent discounts conditional on volume' : 'No account below target in this selection';
  return `
  <div class="hero"><div style="flex:1.4"><div class="mono" style="color:#BFE3C8">Recommendation · ${esc(st.year)} · ${esc(st.channel)} · ${st.branch === 'All' ? 'all branches' : 'branch ' + st.branch}</div>
   <h1>${verdict}</h1><p class="sub">Keep every rate. Pay permanent offers and account deals as a rebate only to accounts that buy at least ${Math.round(st.threshold * 100)}% of ${st.reference === 'ly' ? 'last year' : 'the two-year average'}. Campaigns stay on the invoice.</p></div>
   <div><div class="mono" style="color:#BFE3C8">value if they buy ${(st.reaction * d.pts).toFixed(1)}% less</div><div class="big">${smad(v)} MAD</div><div style="margin-top:6px">${pct(d.budget ? v / d.budget : 0)} of the discount budget a year</div>
   <div class="mono" style="color:#BFE3C8;margin-top:12px">if purchases hold</div><div style="font-size:26px;font-weight:700">${smad(d.withheld)} MAD · ${pct(share)}</div></div></div>
  <div class="grid">
   <div class="card"><div class="n">${mad(d.gross)}</div><div class="t">gross sales, MAD, 52 weeks</div></div>
   <div class="card"><div class="n">${mad(d.budget)}</div><div class="t">discount budget, ${pct(d.gross ? d.budget / d.gross : 0)} of gross sales</div></div>
   <div class="card"><div class="n">${pct(d.budget ? d.nonCamp / d.budget : 0, 0)}</div><div class="t">of discounts run outside campaigns</div></div>
   <div class="card"><div class="n o">${d.used.length} / ${d.active}</div><div class="t">active accounts below target${st.excludeTop3 ? ' (top 3 exempted)' : ''}</div></div>
   <div class="card"><div class="n o">${mad(d.withheld)}</div><div class="t">non-campaign discount they received, MAD (${pct(share)} of budget)</div></div>
   <div class="card"><div class="n">−${d.pts.toFixed(1)}%</div><div class="t">break-even: these accounts can buy this much less before ArteDrink loses revenue</div></div>
  </div>
  <div class="explain">In this selection, <b>${d.used.length}</b> accounts bought less than ${Math.round(st.threshold * 100)}% of their reference and still received <b>${mad(d.withheld)} MAD</b> of non-campaign discounts (${d.pts.toFixed(1)} points of their gross sales).
   Under the rule, ArteDrink keeps that money unless they buy back to target. That discount is ${d.pts.toFixed(1)}% of their purchases. If they buy ${(st.reaction * d.pts).toFixed(1)}% less (${st.reaction.toFixed(1)}% per discount point), the net value is <b>${smad(v)} MAD</b> a year.
   We lose revenue only if they cut purchases by more than the ${d.pts.toFixed(1)}% discount they lose. Each 1% of their purchases is worth ${mad(d.gBelow / 100)} MAD. This is revenue, not profit.</div>
  <div class="two">
   <div class="panel"><h3>Value by customer reaction</h3>${valueCurve(d)}<div class="note">Horizontal axis: purchases lost by the accounts below target (and the reaction per discount point). Move the reaction slider above. Intermediate scenario: 0.5% per point. Past within-account estimates: −2.5% per point [−7.0; +2.1] over two years, +2.3% [−0.6; +5.7] last year: the pilot settles it.</div></div>
   <div class="panel"><h3>Value table</h3><table><tr><th>Reaction</th><th class="r">MAD / year</th><th class="r">% of budget</th></tr>
    ${[0, 0.5, 1, 2].map((r) => `<tr><td>${r === 0 ? 'Purchases hold' : 'They buy ' + (r * d.pts).toFixed(1) + '% less'}${r === 0 ? '' : r === 0.5 ? ' (intermediate)' : r === 1 ? ' (break-even)' : ' (stress test)'}</td><td class="r">${smad(d.value(r))}</td><td class="r">${pct(d.budget ? d.value(r) / d.budget : 0)}</td></tr>`).join('')}</table>
    <div class="note">Value = discount kept − purchases lost. Purchases lost = r × discount points × gross sales of the accounts below target. Why 95%: a 5% margin so stable accounts are not penalised; try 90% or 100%.</div></div>
  </div>
  <div class="panel"><h3>Accounts below target (${d.rows.length})</h3><div class="note">The top 3 accounts hold ${pct(d.top3Share, 0)} of the value: their managers negotiate those terms one by one.</div>
   <table><tr><th>Account</th><th>Channel</th><th>Branch</th><th class="r">Reference gross</th><th class="r">Gross now</th><th class="r">vs reference</th><th class="r">Non-campaign discount</th><th class="r">Rate</th></tr>
   ${d.rows.map((r) => `<tr class="${d.top3.includes(r.code) ? 'top' : ''}"><td>${r.code}${d.top3.includes(r.code) ? ' · top 3' : ''}</td><td>${r.channel}</td><td>${r.branch}</td><td class="r">${mad(r.ref)}</td><td class="r">${mad(r.now)}</td><td class="r">${spct(r.growth, 0)}</td><td class="r">${mad(r.withheld)}</td><td class="r">${pct(r.rate)}</td></tr>`).join('')}</table></div>`;
}

function evidencePage() {
  const cls = ENGINE.byClass(db, st), dr = ENGINE.drift(db, st), fl = ENGINE.flee(db, st), rot = ENGINE.rotation(db, st);
  const order = [['permanent', 'Permanent offers', C.g], ['deal', 'Account-specific deals', C.g2], ['mixed', 'Mixed', C.g3], ['unmatched', 'Unmatched', C.g4], ['long', 'Long campaigns', C.or2], ['flash', 'Flash campaigns', C.or]];
  const tot = Object.values(cls).reduce((s, v) => s + v, 0) || 1, camp = (cls.long || 0) + (cls.flash || 0);
  const [rc, rb] = st.rot.split('|'), qs = ENGINE.quarterlySeries(db, st, rc, rb).slice(0, 5), pal = [C.or, C.g, C.g2, C.g3, C.or2];
  const qlab = ['15Q1', 'Q2', 'Q3', 'Q4', '16Q1', 'Q2', 'Q3', 'Q4', '17Q1', 'Q2', 'Q3', 'Q4'];
  const sel = rot.find((r) => r.channel === rc && r.branch === rb);
  return `<h1>Why: the evidence</h1><p class="sub">Each panel recalculates with the filters above.</p>
  <div class="panel"><h3>1 · Two thirds of discounts never switch off</h3>
   <div style="display:flex;height:34px;border-radius:4px;overflow:hidden;margin:8px 0">${order.map(([k, , c]) => `<div style="flex:${cls[k] || 0};background:${c}"></div>`).join('')}</div>
   <table>${order.map(([k, l, c]) => `<tr><td><span style="display:inline-block;width:11px;height:11px;background:${c};margin-right:8px"></span>${l}</td><td class="r">${mad(cls[k] || 0)}</td><td class="r">${pct((cls[k] || 0) / tot)}</td></tr>`).join('')}</table>
   <div class="explain">${pct(1 - camp / tot, 0)} of the ${mad(ENGINE.decision(db, st).budget)} MAD of discounts run outside campaigns. Of the permanent offers that ended in 2015-2018, 25 of 31 were replaced at the same rate (within 2 points): a discount, once given, is rarely taken back.</div></div>
  <div class="two">
   <div class="panel"><h3>2 · Higher discounts did not buy growth</h3><div class="note">Gross growth, Mar 2015–Feb 2016 to Mar 2017–Feb 2018, by change in the account's discount rate. Direct basket users excluded.</div>
    ${vbars([`Rate fell|${dr.fell.n} accounts`, `Rose 0–3 pts|${dr.small.n} accounts`, `Rose 3+ pts|${dr.big.n} accounts`], [{ name: 'growth', c: C.g2, v: [dr.fell.growth, dr.small.growth, dr.big.growth] }])}
    <div class="explain">Accounts that received 3 or more extra points grew ${spct(dr.big.growth)}, against ${spct(dr.small.growth)} for small rises. Association only: discounts may be raised to retain falling accounts.</div></div>
   <div class="panel"><h3>4 · Shrinking accounts did not flee when their discount fell</h3><div class="note">Accounts below 95% of the previous year in 2016-17 (${fl.all.n}). Growth in 2017-18 by change in their non-campaign discount.</div>
    ${vbars([`Discount cut|${fl.cut.n} accounts`, `Kept|${fl.kept.n} accounts`, `Raised|${fl.raised.n} accounts`], [{ name: 'growth', c: C.g2, v: [fl.cut.growth, fl.kept.growth, fl.raised.growth] }])}
    <div class="explain">${fl.cut.n} accounts saw their discount cut by ${Math.abs(fl.cut.dr || 0).toFixed(1)} points: ${fl.cut.lost} left (more than −80%), and their median growth was ${spct(fl.cut.median, 0)}. Counter-example: 4 offers that ended with a real cut saw those products fall (×0.41 vs ×1.09 for controls).</div></div>
  </div>
  <div class="panel"><h3>3 · What sales totals hide: accounts take turns inside a branch</h3>
   <div class="two"><div><label class="mono">Branch and channel <select data-rot="1">${rot.map((r) => `<option value="${r.channel}|${r.branch}" ${r.channel + '|' + r.branch === st.rot ? 'selected' : ''}>${r.channel} · branch ${r.branch}</option>`).join('')}</select></label>
    ${qs.length ? lines(qs.map((q, i) => ({ name: q.code.replace('CUST000', ''), v: q.v, c: pal[i], w: i < 2 ? 3.5 : 2 })), qlab) : '<p>No data</p>'}
    <div class="note">Gross sales per quarter of the 5 accounts with the largest swings, MAD.</div></div>
    <div><table><tr><th>Branch</th><th class="r">Moved between accounts</th><th class="r">Net change</th><th class="r">Rotation index</th><th class="r">% of sales moved</th></tr>
     ${rot.map((r) => `<tr class="${r.channel + '|' + r.branch === st.rot ? 'top' : ''}"><td>${r.channel} · ${r.branch}</td><td class="r">${mad(r.moved)}</td><td class="r">${smad(r.net)}</td><td class="r">${isFinite(r.ratio) ? r.ratio.toFixed(1) + '×' : '∞'}</td><td class="r">${pct(r.share, 0)}</td></tr>`).join('')}</table>
     ${sel ? `<div class="explain">In ${sel.channel.toLowerCase()} branch ${sel.branch}, ${mad(sel.moved)} MAD (${pct(sel.share, 0)} of annual sales) moved from shrinking to growing accounts in a year, while the branch changed by ${smad(sel.net)} MAD. Rotation index (sum of account changes / branch change): ${sel.ratio.toFixed(1)}. A discount paid to whoever holds the volume does not grow the branch. Association: the accounts may share an owner.</div>` : ''}</div></div></div>`;
}

function testsPage() {
  const t1 = ENGINE.test1(db, st), shares = t1.map((r) => (r.budget ? r.withheld / r.budget : 0)), holds = Math.min(...shares) >= 0.05;
  const t2 = ENGINE.test2(db, st, st.t2level, st.t2period), b = (k, v, l) => `<button class="chip ${st[k] === v ? 'on' : ''}" data-t2="${k}:${v}">${l}</button>`;
  const beats = t2.ci[1] < 0 ? 'Our model beats the 13-week rule' : t2.gap < 0 && t2.pBetter >= 0.9 ? `Our model beats the 13-week rule in ${pct(t2.pBetter, 0)} of resamples` : Math.abs(t2.gap) < 2 ? 'Our model and the 13-week rule are tied' : t2.gap > 0 ? 'The 13-week rule beats our model' : 'Our model is ahead, but not clearly';
  return `<h1>Tests</h1><p class="sub">Both tests apply to the decision shown on the Decision page and recompute with the filters.</p>
  <div class="panel"><h3>Test 1 · Would a different comparison change the recommendation?</h3>
   <div class="note">Alternative explanation: last year was unusually strong, so accounts did not really decline. We change only the reference. KPI: non-campaign discount withheld from accounts below target, as a share of that year's discount budget.</div>
   ${hbars(t1.map((r, i) => ({ label: r.label, sub: mad(r.withheld) + ' MAD' + (r.n != null ? ' · ' + r.n + ' accounts' : ''), v: shares[i] * 100, c: i === 0 ? C.or : C.g2 })), { fmt: (v) => v.toFixed(1) + '%', W: 900, labw: 340, lo: 0 })}
   <span class="verdict ${holds ? '' : 'warn'}">${holds ? `The recommendation holds: ${pct(Math.min(...shares), 0)} to ${pct(Math.max(...shares), 0)} of the budget under every reference` : 'Uncertain: one reference gives less than 5% of the budget'}</span>
   <div class="note">Decision criterion: keep the rule if it withholds at least 5% of the discount budget under every reference.</div></div>
  <div class="panel"><h3>Test 2 · Does machine learning beat a rule?</h3>
   <div class="note">Task: forecast what each account buys in the next 13 weeks. The pilot uses this expected level to compare the treated and control groups. Walk-forward validation: 17 starting points from Sep 2016 to Dec 2017; each model is trained only on quarters completed before the starting point.</div>
   <p>Level: ${b('t2level', 'account', 'Account')} ${b('t2level', 'branch', 'Branch × channel')} ${b('t2level', 'channel', 'Channel')} &nbsp; Period: ${b('t2period', 'all', 'All periods')} ${b('t2period', 'recent', 'Most recent third')}</p>
   <div class="two"><div>${vbars(t2.methods.map((m) => m.replace(' (MA13)', '|(MA13)').replace('Same quarter last year', 'Same quarter|last year')), [{ name: 'WAPE', c: C.g2, v: t2.wape.map((x) => x / 100) }], { fmt: (v) => (v * 100).toFixed(1) + '%', lo: 0 })}</div>
   <div><div class="card"><div class="n o">${(t2.gap > 0 ? '+' : '−') + Math.abs(t2.gap).toFixed(1)} pts</div><div class="t">Our model minus the 13-week rule (WAPE). 90% interval [${t2.ci[0].toFixed(1)}; ${t2.ci[1].toFixed(1)}]. Our model better in ${pct(t2.pBetter, 0)} of 4,000 resamples (${st.t2level === 'account' ? 'accounts' : 'dates'}).</div></div>
    ${Array.isArray(t2.better) ? `<div class="card" style="margin-top:10px"><div class="n">${t2.better[0]} of ${t2.better[1]}</div><div class="t">accounts forecast better by our model</div></div>` : ''}
    <span class="verdict">${beats}</span>
    <div class="explain">How the model helps: our model learns from each account's recent and seasonal history, discount rate and purchase frequency to predict its normal purchases. In the pilot, the gap between actual and predicted sales shows whether accounts on the rebate buy less than expected. ${t2.cases} cases at this level.</div></div></div></div>`;
}

function guidePage() {
  const k = db.kpi;
  return `<h1>Guide: KPI dictionary and method</h1>
  <div class="panel"><h3>Data and rules</h3><div class="note">Source: the supplied data folder (${db.meta.rows.toLocaleString('en-US')} sales lines, ${db.meta.first} to ${db.meta.last}). Gross = CA_NET + REMISE (free goods are valued in REMISE). Windows are 52 weeks ending Monday 5 March 2018 or 6 March 2017; March 2018 is incomplete and excluded.
   Discount classes follow the team rule: each promotion code × channel is split into episodes separated by over 8 weeks. Permanent = over 26 weeks, long campaign = 5–26 weeks, flash = 4 weeks or less, account deal = 1–2 users. Campaign = flash or long.
   Results are associations in observational data, not causal effects. Revenue in MAD, never profit (no costs in the data). Only applied promotions are recorded.</div></div>
  <div class="panel"><h3>KPI dictionary</h3><table class="kpi"><tr>${k[0].map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${k.slice(1).map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>`;
}

function render() {
  $('#nav').innerHTML = [['decision', 'Decision'], ['evidence', 'Evidence'], ['tests', 'Tests'], ['guide', 'Guide']].map(([k, l]) => `<button data-tab="${k}" class="${st.tab === k ? 'on' : ''}">${l}</button>`).join('');
  filters(); renderMain();
}
function renderMain() {
  $('#main').innerHTML = st.tab === 'decision' ? decisionPage() : st.tab === 'evidence' ? evidencePage() : st.tab === 'tests' ? testsPage() : guidePage();
}
render();

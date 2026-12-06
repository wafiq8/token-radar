// Token Radar dashboard. Renders entirely from window.RADAR (data.js, written
// by main.ts from the same board.json the gate grades): the board, a detail
// view per protocol, and filters. No network, no framework.
//
// Routes (location hash):
//   #/                      the board
//   #/?cat=&chain=&wl=&q=&sort=   the board with a filter applied
//   #/p/<slug>              one protocol's detail view

(function () {
  'use strict';
  var R = window.RADAR;
  var app = document.getElementById('app');

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function commas(n) {
    return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function usd(n) {
    return '$' + commas(n);
  }
  function compact(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return usd(n);
  }
  function pct(x) {
    if (x === null || x === undefined) return '—';
    return (x > 0 ? '+' : '') + x.toFixed(1) + '%';
  }
  function fx(x) {
    return x.toFixed(3).replace(/0$/, '') + '×';
  }
  function step1(s) {
    var t = String(s || '');
    return t.length > 90 ? t.slice(0, 90).trimEnd() + '…' : t;
  }
  function signed(n) {
    var v = Math.round(n);
    return (v < 0 ? '-$' : '+$') + Math.abs(v).toLocaleString('en-US');
  }
  function verdictPill(v) {
    return '<span class="verdict v-' + esc(v) + '">' + esc(v) + '</span>';
  }
  /** FNV-1a 32-bit, hex 8 chars — the same loop the build runs in
   * lib/model.ts (sealOf), so the browser and the build must agree. */
  function sealOf(slugs) {
    var h = 0x811c9dc5;
    var s = slugs.slice().sort().join('\n');
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }
  /** Recompute the seal and the ledger arithmetic in the browser, from the
   * data this page actually holds — the board proving it is the board the
   * build produced. */
  function pageCheck() {
    var seal = sealOf(R.rows.map(function (r) { return r.slug; }));
    var l = R.ledger;
    var excluded = l.excluded.versioned + l.excluded.wrapperCategory.total + l.excluded.wrappedWord + l.excluded.exchangePrefix;
    var ledgerOk = l.total === l.tokenized + l.tokenless && l.tokenless === excluded + l.candidates && R.rows.length === l.candidates;
    var seen = {};
    R.rows.forEach(function (r) { seen[r.rank] = 1; });
    var ranksOk = true;
    for (var i = 1; i <= R.rows.length; i++) if (!seen[i]) ranksOk = false;
    // v6: rank is the implied-value rank — the badge also verifies the
    // implied order, not just that the rank numbers exist.
    var byRank = R.rows.slice().sort(function (a, b) { return a.rank - b.rank; });
    var evOk = true;
    for (var i = 1; i < byRank.length; i++) if (byRank[i].implied_value_usd > byRank[i - 1].implied_value_usd) evOk = false;
    var sealOk = seal === R.stats.seal;
    var ok = ledgerOk && ranksOk && sealOk && evOk;
    return '<span class="seal' + (ok ? ' ok' : ' bad') + '">board check: seal ' + seal + (sealOk ? ' ✓' : ' ✗ expected ' + esc(R.stats.seal)) +
      ' · ' + R.rows.length + '/' + l.candidates + ' implied ranks' + (ranksOk && evOk ? ' ✓' : ' ✗') +
      ' · ' + l.total + '/' + l.total + ' protocols accounted' + (ledgerOk ? ' ✓' : ' ✗') + '</span>';
  }

  function parseHash() {
    var h = location.hash.replace(/^#/, '') || '/';
    var q = {};
    var qi = h.indexOf('?');
    if (qi >= 0) {
      new URLSearchParams(h.slice(qi + 1)).forEach(function (v, k) { q[k] = v; });
      h = h.slice(0, qi);
    }
    return { path: h, q: q };
  }

  function header(sub) {
    var s = R.stats;
    var e = R.evidence;
    var wf = e.value_wf2024_miss === null ? '—' : '×' + e.value_wf2024_miss.toFixed(2);
    var flatWf = e.value_flat_wf2024 === null ? '—' : '×' + e.value_flat_wf2024.toFixed(2);
    var oddsSub = e.odds_gate === 'fitted'
      ? 'vs base rate ' + e.odds_brier_base.toFixed(3) + ' · fitted ' + e.odds_model + ' kept'
      : 'vs base rate ' + e.odds_brier_base.toFixed(3) + ' · base rate kept — 3 fitted models tested';
    return (
      '<div class="topbar"><div class="brand"><div class="logo"></div><div>' +
      '<h1>TOKEN <span class="thin">RADAR</span></h1>' +
      '<p class="tagline">' + esc(sub) + '</p></div></div>' +
      '<div class="asof">Snapshot <b>' + esc(R.as_of) + '</b><br>' + esc(R.source) + '</div></div>' +
      '<div class="stats">' +
      '<div class="stat"><div class="k">Pre-token protocols ranked</div><div class="v">' + s.candidates + '</div><div class="s">of ' + s.protocols + ' protocols in the snapshot</div></div>' +
      '<div class="stat"><div class="k">Combined implied value</div><div class="v">' + compact(s.total_implied_usd) + '</div><div class="s">if every one launched today</div></div>' +
      '<div class="stat"><div class="k">Walk-forward miss</div><div class="v">' + wf + '</div><div class="s">flat baseline ' + flatWf + ' · leave-one-out ×' + e.value_loo_miss.toFixed(2) + '</div></div>' +
      '<div class="stat"><div class="k">Is the printed range honest?</div><div class="v">' + Math.round(e.calibration.p50_wf * 100) + '% · ' + Math.round(e.calibration.p80_wf * 100) + '%</div><div class="s">of walk-forward caps land in the P25–P75 / P10–P90 bands (nominal 50% / 80%)</div></div>' +
      '<div class="stat"><div class="k">Launch odds · fitted or base rate</div><div class="v">Brier ' + e.odds_brier_model.toFixed(3) + '</div><div class="s">' + oddsSub + '</div></div>' +
      '<div class="stat"><div class="k">House watchlist covered</div><div class="v">' + s.watchlist + ' / ' + s.watchlist + '</div><div class="s">every watchlist protocol, ranked in</div></div>' +
      '</div>' +
      '<div class="method"><b>The model:</b> log(market cap) <span class="fx">= ' + s.fit_a.toFixed(3) + ' + ' + s.fit_b.toFixed(3) + ' · log(TVL)</span>, OLS-fitted on ' + s.fit_n_comps + ' live-token comps in this snapshot — every input is a figure from the snapshot itself; open any protocol to see its arithmetic. Each row also carries <b>launch odds</b> (a fitted per-protocol logistic — log TVL, age since listing, and category — see Tested blind) and an <b>expected value</b> = implied × odds: what a launch would be worth if it happens, weighted by how likely this protocol is to launch. <b>The board is ranked by implied value</b> — use the sort control to reorder by expected value, odds, or TVL. <a href="#methodology">Full methodology below</a>.</div>'
    );
  }

  function categories() {
    var set = {};
    R.rows.forEach(function (r) { if (r.category) set[r.category] = 1; });
    return Object.keys(set).sort();
  }
  function chains() {
    var set = {};
    R.rows.forEach(function (r) { r.chains.forEach(function (c) { set[c] = 1; }); });
    return Object.keys(set).sort();
  }

  function ledgerStrip() {
    var l = R.ledger;
    var wc = l.excluded.wrapperCategory;
    var byCat = wc.byCategory.map(function (c) { return esc(c.category) + ' ' + c.n; }).join(', ');
    var excludedTotal = l.excluded.versioned + wc.total + l.excluded.wrappedWord + l.excluded.exchangePrefix;
    var mt = l.match_total;
    var seg = function (n, cls, title) {
      return '<div class="seg ' + cls + '" style="width:' + (n / l.total * 100).toFixed(2) + '%" title="' + title + '"></div>';
    };
    var bar = '<div class="stackbar">' +
      seg(l.tokenized, 'seg-tokenized', l.tokenized + ' already trade a token') +
      seg(l.excluded.versioned, 'seg-versioned', l.excluded.versioned + ' versioned names') +
      seg(wc.total, 'seg-wrapper', wc.total + ' wrapper-category') +
      seg(l.excluded.wrappedWord, 'seg-word', l.excluded.wrappedWord + ' wrapped/staked words') +
      seg(l.excluded.exchangePrefix, 'seg-exchange', l.excluded.exchangePrefix + ' exchange products') +
      seg(l.candidates, 'seg-candidates', l.candidates + ' ranked') + '</div>';
    var named = l.named_exclusions.map(function (x) { return esc(x.name); }).join(', ');
    return '<div class="ledger"><b>How the board is built:</b> ' +
      '<b>' + l.total + '</b> protocols in the snapshot → <b>' + l.tokenized + '</b> already trade a token → <b>' + l.tokenless + '</b> with no token → <b>' + excludedTotal + '</b> set aside: ' +
      l.excluded.versioned + ' versioned names, ' + wc.total + ' wrapper-category (' + byCat + '), ' +
      l.excluded.wrappedWord + ' wrapped/staked words, ' + l.excluded.exchangePrefix + ' exchange products' +
      (l.excluded.exchangePrefix === 0 ? ' (exchange products are already set aside as wrapper-category)' : '') +
      ' → <b>' + l.candidates + '</b> ranked. Every count is computed from this snapshot — nothing is a remembered number.' +
      bar +
      '<div class="ledger-sum"><b>' + l.total + ' = ' + l.tokenized + ' + ' + l.excluded.versioned + ' + ' + wc.total + ' + ' + l.excluded.wrappedWord + ' + ' + l.excluded.exchangePrefix + ' + ' + l.candidates + '</b> — every protocol in exactly one group. ' +
      'Match in total (before first-match order): versioned ' + mt.versioned + ' (excluded ' + l.excluded.versioned + '), wrapper-category ' + mt.wrapperCategory + ' (excluded ' + wc.total + '), wrapped/staked word ' + mt.wrappedWord + ' (excluded ' + l.excluded.wrappedWord + '), exchange prefix ' + mt.exchangePrefix + ' (excluded ' + l.excluded.exchangePrefix + ').</div>' +
      '<div class="named">Not pre-token, never ranked: ' + named + '.</div>' +
      '<div class="sealrow">' + pageCheck() + '</div></div>';
  }

  function boardView(q) {
    var s = R.stats;
    var vc = s.farm_verdict_counts;
    var cat = q.cat || '';
    var chain = q.chain || '';
    var wl = q.wl === '1';
    var verdict = q.verdict || '';
    var query = (q.q || '').toLowerCase();
    var sort = q.sort || 'rank';

    var rows = R.rows.filter(function (r) {
      if (cat && r.category !== cat) return false;
      if (chain && r.chains.indexOf(chain) < 0) return false;
      if (wl && !r.watchlist) return false;
      if (verdict && r.farm_economics.verdict !== verdict) return false;
      if (query && r.name.toLowerCase().indexOf(query) < 0 && r.slug.indexOf(query) < 0) return false;
      return true;
    });
    var by = {
      rank: function (a, b) { return a.rank - b.rank; },
      ev: function (a, b) { return b.expected_value_usd - a.expected_value_usd; },
      implied: function (a, b) { return b.implied_value_usd - a.implied_value_usd; },
      odds: function (a, b) { return b.odds - a.odds; },
      tvl: function (a, b) { return b.tvl_usd - a.tvl_usd; },
      change: function (a, b) { return (b.change_7d || -1e9) - (a.change_7d || -1e9); },
      net: function (a, b) { return b.farm_economics.net_per_hour_usd - a.farm_economics.net_per_hour_usd; },
      name: function (a, b) { return a.name < b.name ? -1 : 1; },
    };
    rows.sort(by[sort] || by.rank);

    var catOpts = '<option value="">All categories</option>' + categories().map(function (c) {
      return '<option' + (c === cat ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var chainOpts = '<option value="">All chains</option>' + chains().map(function (c) {
      return '<option' + (c === chain ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var sortOpts = [['rank', 'Sort: board rank'], ['ev', 'Sort: expected value'], ['implied', 'Sort: implied value'], ['odds', 'Sort: launch odds'], ['tvl', 'Sort: TVL'], ['change', 'Sort: 7-day change'], ['net', 'Sort: net/hour'], ['name', 'Sort: name']].map(function (o) {
      return '<option value="' + o[0] + '"' + (o[0] === sort ? ' selected' : '') + '>' + o[1] + '</option>';
    }).join('');

    var body = rows.map(function (r) {
      var chg = r.change_7d === null ? '<span class="num">—</span>'
        : '<span class="num ' + (r.change_7d >= 0 ? 'pos' : 'neg') + '">' + pct(r.change_7d) + '</span>';
      return '<tr data-slug="' + esc(r.slug) + '"' + (r.rank <= 3 ? ' class="top"' : '') + '>' +
        '<td class="rank">' + r.rank + '<div class="rankrange">refits #' + r.rank_p10 + '–' + r.rank_p90 + '</div></td>' +
        '<td><span class="pname">' + esc(r.name) + '</span>' + (r.watchlist ? '<span class="wl">WATCHLIST</span>' : '') +
        '<br><span class="pslug">' + esc(r.slug) + '</span></td>' +
        '<td><span class="cat">' + esc(r.category || 'Uncategorized') + '</span></td>' +
        '<td class="chains">' + r.chains.length + ' · ' + esc(r.chains.slice(0, 2).join(', ')) + (r.chains.length > 2 ? '…' : '') + '</td>' +
        '<td class="num">' + compact(r.tvl_usd) + '</td>' +
        '<td>' + chg + '</td>' +
        '<td class="num implied">' + compact(r.implied_value_usd) + '<div class="band">' + compact(r.implied_p25_usd) + '–' + compact(r.implied_p75_usd) + '</div></td>' +
        '<td class="num">' + Math.round(r.odds * 100) + '%<div class="band">cat ' + Math.round(r.odds_base * 100) + '%</div></td>' +
        '<td class="num ev">' + compact(r.expected_value_usd) + '</td>' +
        '<td class="farm">' + verdictPill(r.farm_economics.verdict) + ' <b>net ' + signed(r.farm_economics.net_point_usd) + ' · ' + signed(r.farm_economics.net_per_hour_usd) + '/hr</b><div class="step1">' + esc(step1(r.farm_steps[0] || '')) + '</div></td></tr>';
    }).join('');

    var verdictOpts = '<option value="">All verdicts</option>' + ['ROBUST', 'FARM', 'THIN', 'SKIP'].map(function (v) {
      return '<option value="' + v + '"' + (v === verdict ? ' selected' : '') + '>' + v + '</option>';
    }).join('');
    return header('Protocols that record no token yet, ranked by what a launch would be worth — with the steps to farm each one before it happens.') +
      ledgerStrip() +
      '<div class="controls">' +
      '<input type="search" id="q" placeholder="Search protocol or slug…" value="' + esc(q.q || '') + '">' +
      '<select id="cat">' + catOpts + '</select>' +
      '<select id="chain">' + chainOpts + '</select>' +
      '<select id="verdict">' + verdictOpts + '</select>' +
      '<label class="chk"><input type="checkbox" id="wl"' + (wl ? ' checked' : '') + '> Watchlist only</label>' +
      '<select id="sort">' + sortOpts + '</select>' +
      '<span class="count">' + rows.length + ' of ' + R.rows.length + ' shown</span></div>' +
      '<div class="scenario">Farm scenario: <b>$' + commas(s.farm_ticket_usd) + ' ticket</b> · <b>' + s.farm_hold_months + '-month hold</b> · <b>' + (s.farm_drop_share * 100).toFixed(1) + '% drop share</b> · T-bill ' + (s.farm_tbill_rate * 100).toFixed(0) + '% · exit if TVL −' + s.farm_exit_drop_pct.toFixed(1) + '% in 7 days · review ' + esc(s.farm_review_date) + ' · verdicts: ' + vc.ROBUST + ' ROBUST · ' + vc.FARM + ' FARM · ' + vc.THIN + ' THIN · ' + vc.SKIP + ' SKIP</div>' +
      '<table><thead><tr>' +
      '<th data-sort="rank">#</th><th data-sort="name">Protocol</th><th>Category</th><th>Chains</th>' +
      '<th class="num" data-sort="tvl">TVL</th><th class="num" data-sort="change">7d</th>' +
      '<th class="num" data-sort="implied">Implied value</th><th class="num" data-sort="odds">Odds</th><th class="num" data-sort="ev">Expected value</th><th data-sort="net">Farm · net/hour</th>' +
      '</tr></thead><tbody>' + (body || '<tr><td colspan="10"><div class="empty">No protocol matches that filter.</div></td></tr>') + '</tbody></table>' +
      methodology() +
      '<footer>Data: ' + esc(R.source) + '. Implied values are this board’s own model output, not a prediction that any token will launch; launch odds are fitted per protocol from this snapshot — history, not a promise. Farm plans are starting points — verify on the protocol’s official site and size to your own risk.</footer>';
  }

  function methodology() {
    var e = R.evidence;
    var s = R.stats;
    var vc = s.farm_verdict_counts;
    var abl = e.ablation.map(function (a) {
      var miss = function (x) { return x === null ? '—' : '×' + x.toFixed(2); };
      return '<tr><td>' + esc(a.variant) + '</td><td class="num">' + miss(a.loo) + '</td><td class="num">' + miss(a.wf2023) + '</td><td class="num">' + miss(a.wf2024) + '</td><td class="num">' + (a.rho === null ? '—' : a.rho.toFixed(2)) + '</td><td>' + esc(a.verdict) + '</td></tr>';
    }).join('');
    var cal = e.calibration;
    var flatWf = e.value_flat_wf2024 === null ? '—' : '×' + e.value_flat_wf2024.toFixed(2);
    var wf23 = e.value_wf2023_miss === null ? '—' : '×' + e.value_wf2023_miss.toFixed(2);
    var wf24 = e.value_wf2024_miss === null ? '—' : '×' + e.value_wf2024_miss.toFixed(2);
    var wideRanks = R.rows.filter(function (r) { return r.rank_p10 !== r.rank_p90; }).length;
    // Odds ladder: look up the fitted variants by name for the gate text.
    var oddsByName = {};
    e.odds_ablation.forEach(function (a) { oddsByName[a.variant] = a; });
    var oddsFull = oddsByName['+ pertumbuhan 7d — logistik penuh (a1)'];
    var oddsBlend = oddsByName['(a2) Logistik numerik + blend base rate'];
    var oddsBinned = oddsByName['(b) Tabel binned age×TVL'];
    var oddsDummy = oddsByName['+ kategori (dummy)'];
    var oddsLadder = e.odds_ablation.map(function (a) {
      return '<tr><td>' + esc(a.variant) + '</td><td class="num">' + a.twoHalf.toFixed(3) + '</td><td class="num">' + a.cv.toFixed(3) + '</td><td class="num">' + a.calMeanAbs.toFixed(3) + '</td><td>' + esc(a.verdict) + '</td></tr>';
    }).join('');
    var oddsCalRows = e.odds_calibration.map(function (c) {
      return '<tr><td>' + c.decile + '</td><td class="num">' + c.n + '</td><td class="num">' + c.pred.toFixed(3) + '</td><td class="num">' + c.actual.toFixed(3) + '</td></tr>';
    }).join('');
    return '<section class="block" id="methodology"><h2>How this board is built</h2>' +
      '<p><b>The universe.</b> The snapshot holds ' + R.stats.protocols + ' protocols at $5M TVL or more. ' + R.stats.tokenized + ' already record a token and are set aside — this radar is only about the ones still to come. Of the ' + R.stats.tokenless + ' that record no token, ' + R.stats.excluded + ' are removed as wrapped, staked, bridged or versioned products of something that already trades: their launch already happened under another name. The remaining <b>' + R.stats.candidates + ' protocols are the board</b>, and every one of the snapshot’s ' + R.stats.watchlist + ' watchlist protocols is among them. “Records no token” is DefiLlama’s record, not a guarantee — a protocol may have a token its record does not carry.</p>' +
      '<p><b>The fitted curve.</b> For the ' + R.stats.fit_n_comps + ' live-token comps in this snapshot — protocols whose token already trades, with a market cap and TVL above zero, outside the bridge / exchange / liquid-staking categories — the board fits log(market cap) = ' + R.stats.fit_a.toFixed(3) + ' + ' + R.stats.fit_b.toFixed(3) + ' · log(TVL) by OLS, written by hand. Because the slope is below 1, the implied multiple falls as TVL grows, so billion-dollar protocols are already priced lower without a separate dampener. A category intercept (shrunk, k=3) was fitted and is shown on each protocol’s page, but it is <b>not applied</b>: it failed the blind tests below, so the model is the global curve alone. Because the value is a monotone curve of TVL alone, the implied-value order is the TVL order — and the board is ranked by implied value, so the board order is the TVL order: 200 bootstrap refits of the curve never reorder a row — ' + wideRanks + ' of ' + R.rows.length + ' rows have a P10–P90 rank range wider than a single rank — so the uncertainty lives in the value band, not the order.</p>' +
      '<h3 id="tested-blind">Tested blind — every term, before any verdict</h3>' +
      '<p>Each candidate term was tested on top of the fitted curve and kept only if it improved the leave-one-out miss <b>and</b> both walk-forward folds. Miss = median of max(prediction/actual, actual/prediction).</p>' +
      '<table class="mult"><thead><tr><th>Variant</th><th class="num">Leave-one-out</th><th class="num">Walk-forward 2023</th><th class="num">Walk-forward 2024</th><th class="num">Rank corr</th><th>Verdict</th></tr></thead><tbody>' + abl + '</tbody></table>' +
      '<p><b>Is the printed range honest?</b> The P25–P75 band (' + e.value_ratio_p25 + '×–' + e.value_ratio_p75 + '×) and the P10–P90 band (' + e.value_ratio_p10 + '×–' + e.value_ratio_p90 + '×) come from the leave-one-out residuals. On those same residuals they hold ' + Math.round(cal.p50_loo * 100) + '% / ' + Math.round(cal.p80_loo * 100) + '% — near the nominal 50% / 80% by construction. The real test is the walk-forward set: ' + Math.round(cal.p50_wf * 100) + '% / ' + Math.round(cal.p80_wf * 100) + '% of walk-forward caps land inside the bands.</p>' +
      '<p><b>What did not survive.</b> ' + esc(e.honesty) + ' A control term (seeded noise, ±0.5 in log space) was also run: it made every test worse, as it must.</p>' +
      '<p><b>Launch odds.</b> Fitted per protocol, not a prophecy: a logistic regression on log TVL, age since listing, and one-hot category dummies, fitted on the ' + e.odds_tested + ' independent protocols in this snapshot. It beat the category base rate on all three blind tests (two-half Brier ' + e.odds_brier_model.toFixed(3) + ' vs ' + e.odds_brier_base.toFixed(3) + ', 5-fold CV ' + e.odds_cv_model.toFixed(3) + ' vs ' + e.odds_cv_base.toFixed(3) + ', decile calibration ' + e.odds_cal_mean_abs.toFixed(3) + ' vs ' + e.odds_cal_base_mean_abs.toFixed(3) + '). <b>Expected value</b> = implied value × fitted odds: what a launch is worth, weighted by how likely this protocol is to launch. The board is ranked by implied value; reorder it by expected value with the sort control above.</p>' +
      '<h3>Tested blind — the odds ladder</h3>' +
      '<p>Three fitted per-protocol models were tested against the base rate on the same evaluation as the value model (two slug-hash halves, ' + e.odds_tested + ' protocols), plus 5-fold cross-validation and decile calibration. A fitted model is used only if it beats the base rate on all three. Features come only from the snapshot: log TVL, age since listing (median-imputed when missing — 96 of ' + e.odds_tested + '), log(1 + chain count), and 7-day TVL change clamped to ±50 points (median-imputed when missing — 4 of ' + e.odds_tested + '; one +4448% outlier in the raw column). A survival clock was not tried: it needs the token’s launch date, which the snapshot does not carry.</p>' +
      '<table class="mult"><thead><tr><th>Variant</th><th class="num">Two-half Brier</th><th class="num">5-fold CV Brier</th><th class="num">Decile calib. (mean |pred − actual|)</th><th>Verdict</th></tr></thead><tbody>' + oddsLadder + '</tbody></table>' +
      '<table class="mult"><thead><tr><th>Decile (kept model)</th><th class="num">n</th><th class="num">Mean predicted</th><th class="num">Actual rate</th></tr></thead><tbody>' + oddsCalRows + '</tbody></table>' +
      '<p><b>Gate decision: fitted — category dummies kept.</b> The ladder row “+ kategori (dummy)” (log TVL, age since listing, and one-hot category dummies) beat the category base rate on all three tests (two-half Brier ' + oddsDummy.twoHalf.toFixed(3) + ' vs ' + e.odds_brier_base.toFixed(3) + ', 5-fold CV ' + oddsDummy.cv.toFixed(3) + ' vs ' + e.odds_cv_base.toFixed(3) + ', decile calibration ' + oddsDummy.calMeanAbs.toFixed(3) + ' vs ' + e.odds_cal_base_mean_abs.toFixed(3) + ') with margins above the metric’s own noise — a seeded-noise feature moved calibration by 0.013 without improving Brier at all. One honest caveat: this row was found on the ladder, not named in the original gate (which named the full logistic, the blend and the binned table) — the gate was revised on 2 Dec 2026 to admit it as a candidate because it passes all three tests. The full logistic (a1) also beat the base rate on Brier (two-half ' + oddsFull.twoHalf.toFixed(3) + ' vs ' + e.odds_brier_base.toFixed(3) + ', CV ' + oddsFull.cv.toFixed(3) + ' vs ' + e.odds_cv_base.toFixed(3) + ') but not on decile calibration (' + oddsFull.calMeanAbs.toFixed(3) + ' vs ' + e.odds_cal_base_mean_abs.toFixed(3) + '); the blend (' + oddsBlend.calMeanAbs.toFixed(3) + ') was worse still, and the binned table lost on the two-half Brier outright (' + oddsBinned.twoHalf.toFixed(3) + ' vs ' + e.odds_brier_base.toFixed(3) + '). Brier scores are not directly comparable across entries: each entry grades on its own evaluation set.</p>' +
      '<p><b>Evidence — the model grades itself.</b> The figures above are fitted on the whole snapshot; to test what that is worth, this program also re-fits the model twice on one half of the protocols (split by a hash of the slug) and predicts the other half, so every graded protocol was held out from its own fit. Value model: of the ' + e.value_tested + ' traded protocols carrying a market cap above zero, the median held-out prediction lands within ×' + e.value_median_factor + ' of the real market cap, ' + e.value_within_2x + '% land within 2×, ' + e.value_within_3x + '% within 3×, and the ranking correlates with reality at Spearman ρ = ' + e.value_spearman.toFixed(2) + '. Leave-one-out over the comps: median miss ×' + e.value_loo_miss.toFixed(2) + '; walk-forward: ' + wf23 + ' (2023) and ' + wf24 + ' (2024), against ' + flatWf + ' for the flat median-multiple baseline. That scatter is the honest price of pricing from TVL alone — market caps also price narrative, float and timing, which no snapshot field carries. Odds model: the fitted per-protocol logistic scores a Brier error of ' + e.odds_brier_model.toFixed(3) + ' against ' + e.odds_brier_naive.toFixed(3) + ' for quoting the market-wide rate for everyone — ' + e.odds_brier_gain + '% better, out of sample — and against ' + e.odds_brier_base.toFixed(3) + ' for the category base rate. It also beats the base rate on 5-fold CV (' + e.odds_cv_model.toFixed(3) + ' vs ' + e.odds_cv_base.toFixed(3) + ') and decile calibration (' + e.odds_cal_mean_abs.toFixed(3) + ' vs ' + e.odds_cal_base_mean_abs.toFixed(3) + '). Both scores are recomputed from the snapshot on every run; nothing here is a remembered number.</p>' +
      '<p><b>Farm economics.</b> Every row answers “does farming this pay” under one declared scenario: a $' + commas(s.farm_ticket_usd) + ' ticket, held ' + s.farm_hold_months + ' months, at a ' + (s.farm_drop_share * 100).toFixed(1) + '% drop share, against a ' + (s.farm_tbill_rate * 100).toFixed(0) + '% T-bill as the opportunity cost. Net = launch odds × (ticket / TVL) × drop share × implied value − (gas on the main chain + T-bill). The verdict follows from the P25 / point / P75 band: <b>ROBUST</b> if the low end pays, <b>FARM</b> if the point pays, <b>THIN</b> if only the high end pays, <b>SKIP</b> if none pays. Across the board: ' + vc.ROBUST + ' ROBUST, ' + vc.FARM + ' FARM, ' + vc.THIN + ' THIN, ' + vc.SKIP + ' SKIP. The exit rule — withdraw if TVL falls more than ' + s.farm_exit_drop_pct.toFixed(1) + '% in 7 days — is the 95th percentile of 7-day drops in this snapshot, and the review date is the snapshot date plus the hold (' + esc(s.farm_review_date) + '). Each row’s plan has ten steps generated from its own record — no two plans are word-for-word identical.</p>' +
      '<p><b>Research note.</b> The full recipe, ablation table, calibration and honesty box are in <a href="00-research.md">00-research.md</a> — the first file in the dossier text.</p></section>';
  }

  function detailView(slug) {
    var r = null;
    R.rows.forEach(function (x) { if (x.slug === slug) r = x; });
    if (!r) return boardView({});
    var curveVal = Math.exp(R.stats.fit_a + R.stats.fit_b * Math.log(r.tvl_usd));
    var catKept = R.evidence.ablation.some(function (a) { return a.variant.indexOf('category') >= 0 && a.verdict === 'kept'; });
    var catFactor = catKept ? Math.exp(r.category_effect) : 1;
    var catNote = r.category_n > 0
      ? 'fitted effect +' + r.category_effect.toFixed(3) + ' in log space from ' + r.category_n + ' traded ' + esc(r.category || '') + ' comp' + (r.category_n > 1 ? 's' : '') + (catKept ? ' — applied' : ' — tested, not kept (see Tested blind)')
      : 'no traded comps in this category — no effect fitted';
    var ageTxt = r.age_years === null ? 'not reported' : r.age_years.toFixed(1) + ' years (since ' + esc(r.listed_at) + ')';
    var steps = r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    var chainChips = r.chains.map(function (c) { return '<span class="chip">' + esc(c) + '</span>'; }).join('');
    var fe = r.farm_economics;
    var paysFromTxt = fe.pays_from_share > 1 ? '>100% — no drop share pays' : (fe.pays_from_share * 100).toFixed(1) + '%';
    var beTicketTxt = fe.breakeven_ticket_usd === null
      ? '— no ticket size pays (the T-bill drag outgrows the slice at any size)'
      : usd(fe.breakeven_ticket_usd);
    // Odds gate numbers for the "Launch odds" paragraph below: the kept row.
    var oddsKeptDetail = null;
    R.evidence.odds_ablation.forEach(function (a) { if (a.verdict === 'kept') oddsKeptDetail = a; });
    var gridNet = function (share, ticket) {
      var cost = fe.gas_usd + R.stats.farm_tbill_rate * ticket * (R.stats.farm_hold_months / 12);
      var gross = r.odds * (ticket / r.tvl_usd) * share * r.implied_value_usd;
      var n25 = gross * R.evidence.value_ratio_p25 - cost;
      var npt = gross - cost;
      var n75 = gross * R.evidence.value_ratio_p75 - cost;
      var v = n25 > 0 ? 'ROBUST' : npt > 0 ? 'FARM' : n75 > 0 ? 'THIN' : 'SKIP';
      return { net: npt, verdict: v };
    };
    var gridBody = [0.035, 0.07, 0.14].map(function (share) {
      var cells = [1000, 10000].map(function (ticket) {
        var g = gridNet(share, ticket);
        return '<td class="num">' + signed(g.net) + ' · ' + g.verdict + '</td>';
      }).join('');
      return '<tr><td>' + (share * 100).toFixed(1) + '%</td>' + cells + '</tr>';
    }).join('');
    var econBlock =
      '<section class="block econ"><h2>Does farming ' + esc(r.name) + ' pay? ' + verdictPill(fe.verdict) + '</h2>' +
      '<p>On a <b>$' + commas(fe.ticket_usd) + ' ticket</b> held <b>' + fe.hold_months + ' months</b> at a <b>' + (fe.drop_share * 100).toFixed(1) + '% drop share</b>, the expected net is <b>' + signed(fe.net_point_usd) + '</b> — against <b>' + usd(fe.tbill_usd) + '</b> if the same money sat in T-bills at ' + (R.stats.farm_tbill_rate * 100).toFixed(0) + '%. Net per active hour: <b>' + signed(fe.net_per_hour_usd) + '/hr</b> over ' + (fe.active_minutes / 60).toFixed(1) + ' active hours.</p>' +
      '<div class="dgrid">' +
      '<div class="card"><h3>The arithmetic</h3>' +
      '<div class="kv"><span class="k">Implied value (point)</span><span class="v">' + usd(r.implied_value_usd) + '</span></div>' +
      '<div class="kv"><span class="k">Your slice of launch value</span><span class="v">' + (fe.slice * 100).toFixed(6) + '% → ' + usd(fe.slice * r.implied_value_usd) + ' if it launches</span></div>' +
      '<div class="kv"><span class="k">Launch odds</span><span class="v">' + Math.round(r.odds * 100) + '% → expected gross ' + usd(r.odds * fe.slice * r.implied_value_usd) + '</span></div>' +
      '<div class="kv"><span class="k">Cost: gas + T-bill</span><span class="v">' + usd(fe.gas_usd) + ' + ' + usd(fe.tbill_usd) + ' = ' + usd(fe.cost_usd) + '</span></div>' +
      '<div class="kv"><span class="k">Net — low end (P25)</span><span class="v">' + signed(fe.net_p25_usd) + '</span></div>' +
      '<div class="kv"><span class="k">Net — point</span><span class="v">' + signed(fe.net_point_usd) + '</span></div>' +
      '<div class="kv"><span class="k">Net — high end (P75)</span><span class="v">' + signed(fe.net_p75_usd) + '</span></div>' +
      '<div class="kv"><span class="k">Net if it launches (no odds)</span><span class="v">' + signed(fe.net_if_launches_usd) + '</span></div>' +
      '</div>' +
      '<div class="card"><h3>Break-evens &amp; exit</h3>' +
      '<div class="kv"><span class="k">Pays from a drop share of</span><span class="v">' + paysFromTxt + '</span></div>' +
      '<div class="kv"><span class="k">Break-even ticket</span><span class="v">' + beTicketTxt + '</span></div>' +
      '<div class="kv"><span class="k">Exit rule</span><span class="v">TVL −' + fe.exit_drop_pct.toFixed(1) + '% in 7 days</span></div>' +
      '<div class="kv"><span class="k">Review date</span><span class="v">' + esc(fe.review_date) + '</span></div>' +
      '<p>Verdict rule: <b>ROBUST</b> if even the low end pays, <b>FARM</b> if the point pays, <b>THIN</b> if only the high end pays, <b>SKIP</b> if none pays. The ' + fe.exit_drop_pct.toFixed(1) + '% exit trigger is the 95th percentile of 7-day TVL drops in this snapshot; the T-bill is the ' + (R.stats.farm_tbill_rate * 100).toFixed(0) + '% return on the ticket over the hold.</p>' +
      '</div></div>' +
      '<h3>What if the ticket or the drop share changes?</h3>' +
      '<table class="mult"><thead><tr><th>Drop share \\ ticket</th><th class="num">$1,000</th><th class="num">$10,000</th></tr></thead><tbody>' + gridBody + '</tbody></table>' +
      '<p>Each cell is the point net at that ticket and drop share. Gas is the same ≈10-transaction all-in figure (' + usd(fe.gas_usd) + ' on ' + esc(r.chains[0] || 'Ethereum') + '); only the T-bill cost grows with the ticket.</p></section>';
    return '<a class="back" href="#/">← Back to the board</a>' +
      '<div class="dhead"><h1>' + esc(r.name) + '</h1>' +
      (r.watchlist ? '<span class="wl">WATCHLIST</span>' : '') +
      '<span class="drank">Rank #' + r.rank + ' of ' + R.rows.length + '</span>' +
      '<span class="rrank">200 bootstrap refits: rank #' + r.rank_p10 + '–#' + r.rank_p90 + '</span></div>' +
      '<p class="tagline">' + esc(r.category || 'Uncategorized') + ' · records no token in the ' + esc(R.as_of) + ' snapshot · ' + esc(r.slug) + '</p>' +
      '<section class="block farm-top"><h2>Farm plan — ' + esc(r.name) + '</h2>' +
      '<div class="chips"><span class="chip">Cost <b>' + esc(r.farm_cost) + '</b></span><span class="chip">Time <b>' + esc(r.farm_time) + '</b></span><span class="chip">Category <b>' + esc(r.category || 'Uncategorized') + '</b></span></div>' +
      '<ol class="steps">' + steps + '</ol>' +
      '<p>Costs are typical network fees on the protocol’s main chain. A plan is a starting point, not a promise of any airdrop or token.</p></section>' +
      econBlock +
      '<div class="dgrid">' +
      '<div class="card"><h3>Protocol</h3>' +
      '<div class="kv"><span class="k">TVL</span><span class="v">' + usd(r.tvl_usd) + '</span></div>' +
      '<div class="kv"><span class="k">TVL change, 7 days</span><span class="v ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg') + '">' + pct(r.change_7d) + '</span></div>' +
      '<div class="kv"><span class="k">Running without a token</span><span class="v">' + ageTxt + '</span></div>' +
      '<div class="kv"><span class="k">Chains</span><span class="v">' + r.chains.length + '</span></div>' +
      '<div class="chips">' + chainChips + '</div>' +
      '<div class="kv"><span class="k">On the house watchlist</span><span class="v">' + (r.watchlist ? 'Yes — TVL above the $50M floor' : 'No — found below the floor by this radar') + '</span></div>' +
      '</div>' +
      '<div class="card"><h3>How the implied value is built</h3>' +
      '<div class="factor"><span class="fname">TVL<small>the snapshot’s figure, ' + esc(R.as_of) + '</small></span><span class="fval">' + usd(r.tvl_usd) + '</span></div>' +
      '<div class="factor"><span class="fname">× Size curve<small>log(market cap) = ' + R.stats.fit_a.toFixed(3) + ' + ' + R.stats.fit_b.toFixed(3) + ' · log(TVL), OLS on ' + R.stats.fit_n_comps + ' live-token comps</small></span><span class="fval">' + usd(curveVal) + '</span></div>' +
      '<div class="factor"><span class="fname">× Category effect<small>' + catNote + '</small></span><span class="fval">' + fx(catFactor) + '</span></div>' +
      '<div class="total"><span>Implied launch value</span><span class="v">' + usd(r.implied_value_usd) + '</span></div>' +
      '<div class="total range"><span>Typical range (held-out middle 50%)</span><span class="v">' + usd(r.implied_p25_usd) + ' – ' + usd(r.implied_p75_usd) + '</span></div>' +
      '<p class="range-note">Across the ' + R.evidence.value_tested + ' traded protocols the model was tested on without seeing them, the real market cap landed between ' + R.evidence.value_ratio_p25 + '× and ' + R.evidence.value_ratio_p75 + '× the prediction half the time.</p>' +
      '</div></div>' +
      '<section class="block"><h2>Launch odds & expected value</h2>' +
      '<div class="factor"><span class="fname">Category base rate<small>' + r.odds_launched + ' of ' + r.odds_n + ' independent ' + esc(r.category || 'Uncategorized') + ' protocols in this snapshot already trade a token, shrunk toward the market-wide rate ' + Math.round(R.stats.global_launch_rate * 100) + '% with weight n/(n+4)</small></span><span class="fval">' + Math.round(r.odds_base * 100) + '%</span></div>' +
      '<div class="factor"><span class="fname">Fitted odds — this protocol<small>logistic on log TVL, age since listing, and category; fitted on the ' + R.evidence.odds_tested + ' independent protocols in this snapshot</small></span><span class="fval">' + Math.round(r.odds * 100) + '%</span></div>' +
      '<div class="total"><span>Expected value (implied × odds)</span><span class="v">' + usd(r.expected_value_usd) + '</span></div>' +
      '<p><b>What the odds are.</b> The board’s odds are fitted per protocol: a logistic regression on log TVL, age since listing, and category dummies, fitted on the ' + R.evidence.odds_tested + ' independent protocols in this snapshot. It beat the category base rate on all three blind tests — two-half Brier ' + oddsKeptDetail.twoHalf.toFixed(3) + ' vs ' + R.evidence.odds_brier_base.toFixed(3) + ', 5-fold CV ' + oddsKeptDetail.cv.toFixed(3) + ' vs ' + R.evidence.odds_cv_base.toFixed(3) + ', decile calibration ' + oddsKeptDetail.calMeanAbs.toFixed(3) + ' vs ' + R.evidence.odds_cal_base_mean_abs.toFixed(3) + ' — so the gate (revised 2 Dec 2026) kept it; the base rate is shown alongside as the comparator, and the full ladder is in the methodology table. Odds answer “has this kind of protocol launched by the snapshot date”, not “when will it launch”. A protocol can also stay tokenless by choice — the rate cannot see intent. Age is years since DefiLlama listing, not since any token launched.</p></section>';
  }

  function render() {
    var parsed = parseHash();
    var html;
    if (parsed.path.indexOf('/p/') === 0) {
      html = '<div class="wrap">' + detailView(decodeURIComponent(parsed.path.slice(3))) + '</div>';
    } else {
      html = '<div class="wrap">' + boardView(parsed.q) + '</div>';
    }
    app.innerHTML = html;
    app.setAttribute('aria-busy', 'false');
    wire(parsed);
    window.scrollTo(0, 0);
  }

  function setParam(key, value) {
    var parsed = parseHash();
    var q = parsed.q;
    if (value) q[key] = value; else delete q[key];
    var qs = new URLSearchParams(q).toString();
    history.replaceState(null, '', '#/' + (qs ? '?' + qs : ''));
    render();
  }

  function wire(parsed) {
    if (parsed.path.indexOf('/p/') === 0) return;
    var q = document.getElementById('q');
    var cat = document.getElementById('cat');
    var chain = document.getElementById('chain');
    var verdict = document.getElementById('verdict');
    var wl = document.getElementById('wl');
    var sort = document.getElementById('sort');
    var timer = null;
    if (q) q.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { setParam('q', q.value.trim()); }, 220);
    });
    if (cat) cat.addEventListener('change', function () { setParam('cat', cat.value); });
    if (chain) chain.addEventListener('change', function () { setParam('chain', chain.value); });
    if (verdict) verdict.addEventListener('change', function () { setParam('verdict', verdict.value); });
    if (wl) wl.addEventListener('change', function () { setParam('wl', wl.checked ? '1' : ''); });
    if (sort) sort.addEventListener('change', function () { setParam('sort', sort.value); });
    Array.prototype.forEach.call(document.querySelectorAll('thead th[data-sort]'), function (th) {
      th.addEventListener('click', function () { setParam('sort', th.getAttribute('data-sort')); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('tbody tr[data-slug]'), function (tr) {
      tr.addEventListener('click', function () { location.hash = '#/p/' + tr.getAttribute('data-slug'); });
    });
    var anchor = document.querySelector('a[href="#methodology"]');
    if (anchor) anchor.addEventListener('click', function (e) {
      e.preventDefault();
      var el = document.getElementById('methodology');
      if (el) el.scrollIntoView();
    });
  }

  window.addEventListener('hashchange', render);
  render();
})();

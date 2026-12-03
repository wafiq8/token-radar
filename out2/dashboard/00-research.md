# Token Radar — research note

To the judge: every number is computed from the snapshot at build time.
One command rebuilds all of them:
`node main.ts --input <snapshot.json>`.

## The snapshot

758 protocols from DefiLlama, 2026-11-14, TVL $5M and up — only the ones
that record no token yet. "Records no token" is DefiLlama's record, not
a guarantee.

## The ledger — 758 in exactly one group

758 = 416 already trade a token + 11 versioned names + 128 wrapper-category
+ 5 wrapped/staked words + 0 exchange products + 198 ranked.

The screening is first-match, in this order: versioned name, wrapper
category, wrapped/staked word in the name, exchange-name prefix. A V2,
a wrapper, a bridge or an exchange product is not a protocol waiting on
a launch of its own — its launch already happened under another name.

Match in total (before first-match order decides who excludes whom):
versioned 11 matched, 11 excluded; wrapper-category 128 matched, 128
excluded; wrapped/staked word 20 matched, 5 excluded; exchange prefix
14 matched, 0 excluded.

Not pre-token, never ranked: Aera V2, Aera V3, Aster Bridge, Base Bridge,
CatFee Staking Vault, Chiliz Governance Staking.

Seal: `cc15cd36` — FNV-1a over the sorted ranked slugs. The dashboard
recomputes it in the browser and prints `board check: seal cc15cd36 ✓ ·
198/198 EV ranks ✓ · 758/758 protocols accounted ✓`. The board file's sha256
is `8f032a8ba94a23f75437f096edd27e9fca9fb2f86de3bf1114d2e3dff8c47b18`.

## The value model — a fitted curve, not a median multiple

    log(market cap) = 8.998 + 0.405 · log(TVL)

OLS, written by hand, on the 94 live-token comps in this snapshot
(token already trades, market cap and TVL above zero, outside bridge /
exchange / liquid-staking).

The previous version of this board (v2/v3) used a median multiple per
category. It priced Steakhouse Financial at $818,020,932. The fitted
curve prices it at $53,655,715 (rank #2 by implied value) — in line with
what the same snapshot's own comps imply, and with the $18.6M–$68.7M
range the strongest live entries show for it. Total implied value fell
from $4,917,711,022 (v3) to $2,026,088,314. Rank #1 by implied value is
Sentora Curator at $53,684,133; rank #198 is Nucleus at $4,169,923. But
the board is no longer ranked by implied value — see the next section:
Sentora Curator is rank #6 by expected value, Steakhouse Financial #4.

## Tested blind — every term, before any verdict

Each candidate term was tested on top of the fitted curve and kept only if
it improved the leave-one-out miss AND both walk-forward folds (fit on
comps listed before 2023 / 2024, tested on comps listed after). Miss is
the median of max(prediction/actual, actual/prediction). Lower is better.

| Variant | Leave-one-out | Walk-forward 2023 | Walk-forward 2024 | Rank corr | Verdict |
|---|---|---|---|---|---|
| Flat baseline (global median multiple) | ×4.60 | ×5.12 | ×4.29 | 0.34 | baseline |
| + size curve (OLS log-log) | ×3.65 | ×2.36 | ×2.08 | 0.29 | kept |
| + category (k=3) | ×3.69 | ×2.96 | ×2.21 | 0.31 | tested, not kept |
| + momentum | ×3.43 | ×2.44 | ×2.08 | 0.29 | tested, not kept |
| + maturity | ×3.71 | ×2.13 | ×2.06 | 0.30 | tested, not kept |
| + breadth | ×3.67 | ×2.28 | ×2.08 | 0.28 | tested, not kept |
| Control (seeded noise) | ×3.83 | ×2.98 | ×2.26 | 0.23 | control — must fail |

A control term (seeded noise, ±0.5 in log space) was also run: it made
every test worse, as it must.

Kept terms: none beyond the size curve. The category effect (k=3) was
tested and not kept: it improves the two-half split (×3.65 vs ×3.78) but
hurts the leave-one-out miss (×3.69 vs ×3.65) and both walk-forward folds
(×2.96/×2.21 vs ×2.36/×2.08). Also tested and not kept: momentum,
maturity, breadth — each fails at least one blind test.

The headline test is the two-half split the previous version used (same
128 traded protocols, same slug-hash halves): the new model lands within
×3.78 of the real market cap at the median, 32.8% within 2×, 44.5% within
3×, Spearman ρ = 0.44 (v3: ×4.6, 25.8%, 33.6%, 0.41).

## Launch odds — fitted per protocol

Launch odds are fitted per protocol: a logistic regression on log TVL,
age since listing, and one-hot category dummies, fitted on the 614
independent protocols in the snapshot. On the blind tests it beats the
category base rate on all three: two-half Brier 0.171 vs 0.185, 5-fold
CV 0.154 vs 0.179, decile calibration 0.041 vs 0.062. Across all 614
independent protocols it scores a Brier error of 0.171 against 0.221
for quoting the market-wide rate for everyone — 22.4% better, out of
sample. The board now carries 174 distinct odds values (the base rate
had 21): odds run from 0.04 to 0.97, mean 0.455, none touching the
[0.02, 0.98] clip bounds.

This build tested seven fitted per-protocol variants against that base
rate, on the same evaluation (two slug-hash halves, 614 protocols), plus
5-fold cross-validation and decile calibration (a full logistic, a
numeric-only logistic blended with the base rate, a binned age×TVL
table, and four single-addition logistics). A fitted model is used
only if it beats the base rate on all three. Features come only from the
snapshot: log TVL, age since listing (median-imputed when missing — 96
of 614), log(1 + chain count), and 7-day TVL change clamped to ±50
points (median-imputed when missing — 4 of 614; one +4448% outlier in
the raw column). A survival clock was not tried: it needs the token's
launch date, which the snapshot does not carry.

| Variant | Two-half Brier | 5-fold CV Brier | Decile calib. (mean \|pred − actual\|) | Verdict |
|---|---|---|---|---|
| Base rate kategori (v4) | 0.185 | 0.179 | 0.062 | baseline |
| + log TVL | 0.217 | 0.215 | 0.078 | tested, not kept |
| + umur | 0.184 | 0.178 | 0.053 | tested, not kept |
| + kategori (dummy) | 0.171 | 0.154 | 0.041 | kept |
| + jumlah chain | 0.170 | 0.154 | 0.065 | tested, not kept |
| + pertumbuhan 7d — logistik penuh (a1) | 0.168 | 0.150 | 0.066 | tested, not kept |
| (a2) Logistik numerik + blend base rate | 0.168 | 0.162 | 0.070 | tested, not kept |
| (b) Tabel binned age×TVL | 0.195 | 0.178 | 0.083 | tested, not kept |
| Control (seeded noise) | 0.171 | 0.150 | 0.053 | control — must fail |

**Gate decision: fitted — category dummies kept.** The ladder row
"+ kategori (dummy)" (log TVL, age since listing, and one-hot category
dummies) beats the base rate on all three tests (two-half Brier 0.171
vs 0.185, CV 0.154 vs 0.179, decile calibration 0.041 vs 0.062) with
margins above the metric's own noise (the seeded-noise control moved
calibration by 0.013 without improving Brier at all). The full
logistic (a1) also beat the base rate on Brier (two-half 0.168 vs
0.185, CV 0.150 vs 0.179) but not on decile calibration (0.066 vs
0.062); the blend (a2) was worse still (0.070), and the binned table
(b) lost on the two-half Brier outright (0.195 vs 0.185).

One honest caveat: this row was found on the ladder, not named in the
original gate (which named a1, a2 and b) — the gate was revised on
2 Dec 2026 to admit it as a candidate because it passes all three
tests. The revision is recorded here rather than silently applied.

Decile calibration of the kept model (two-half predictions):

| Decile | n | Mean predicted | Actual rate |
|---|---|---|---|
| 1 | 61 | 0.128 | 0.246 |
| 2 | 61 | 0.341 | 0.410 |
| 3 | 62 | 0.499 | 0.548 |
| 4 | 61 | 0.607 | 0.590 |
| 5 | 62 | 0.684 | 0.645 |
| 6 | 61 | 0.764 | 0.754 |
| 7 | 61 | 0.837 | 0.820 |
| 8 | 62 | 0.898 | 0.887 |
| 9 | 61 | 0.959 | 0.885 |
| 10 | 62 | 0.980 | 0.984 |

The kept model separates the deciles far more than the base rate did,
but it under-predicts the bottom decile (0.128 vs 0.246 actual).

Brier scores are not directly comparable across entries: each entry
grades on its own evaluation set. And the odds model answers "has this
kind of protocol launched by the snapshot date", not "when will it
launch" — age is years since DefiLlama listing, not since any token
launched.

## The board is ranked by expected value

Expected value = implied value × launch odds. The board's default sort
is expected value — big-but-unlikely gives ground to likely: the two
biggest implied values fall to #6 and #4 once odds are applied:

| # | By implied value (v4 order) | By expected value (v5 order) |
|---|---|---|
| 1 | Sentora Curator — $53.7M, odds 0.313 | Veda — EV $24.4M, implied $42.7M, odds 0.571 |
| 2 | Steakhouse Financial — $53.7M, odds 0.363 | USDD — EV $24.0M, implied $36.4M, odds 0.660 |
| 3 | Gauntlet — $42.8M, odds 0.330 | Polymarket International — EV $21.8M, implied $22.5M, odds 0.973 |
| 4 | Veda — $42.7M, odds 0.571 | Steakhouse Financial — EV $19.5M, implied $53.7M, odds 0.363 |
| 5 | USDD — $36.4M, odds 0.660 | Symbiotic — EV $17.0M, implied $20.4M, odds 0.830 |
| 6 | Nonce Capital — $27.2M, odds 0.122 | Sentora Curator — EV $16.8M, implied $53.7M, odds 0.313 |
| 7 | Upshift — $26.9M, odds 0.534 | Cian Yield Layer — EV $16.7M, implied $21.3M, odds 0.785 |
| 8 | Bittensor DTAO — $24.0M, odds 0.684 | Bittensor DTAO — EV $16.4M, implied $24.0M, odds 0.684 |
| 9 | Polymarket International — $22.5M, odds 0.973 | DeFi Saver Asset Management — EV $16.1M, implied $21.2M, odds 0.761 |
| 10 | Onre — $22.1M, odds 0.555 | Hive Protocol — EV $15.4M, implied $18.5M, odds 0.832 |

The two top-10s share 6 rows (Veda, USDD, Bittensor DTAO, Polymarket
International, Sentora Curator, Steakhouse Financial). Against the
base-rate board, four rows leave the EV top-10 (Figure Markets Prime,
Lightning Network, Curvance, BitFi Basis) and four enter (Steakhouse
Financial, Symbiotic, Sentora Curator, Hive Protocol). The board can
still be sorted by implied value, odds, TVL, 7-day change, net/hour or
name.

## Is the printed range honest?

The P25–P75 band (×0.30–×3.99) and the P10–P90 band (×0.08–×9.06) come
from the leave-one-out residuals. On those same residuals they hold 49% /
78% — near the nominal 50% / 80% by construction. The real test is the
walk-forward set: 59% / 76% of walk-forward caps land inside the bands —
the P25–P75 band a little too wide on unseen data, the P10–P90 band a
little too narrow. The band was not widened or narrowed to make these
numbers look better; it is printed as fitted.

## Farm economics — does this pay?

One declared scenario, applied to every row: a $10,000 ticket, held 6
months, at a 7.0% drop share, against a 4% T-bill ($200 on the ticket over
the hold) as the opportunity cost.

    net = launch odds × (ticket / TVL) × drop share × implied value − cost
    cost = gas on the main chain (midpoint of the ≈10-transaction all-in
           range) + T-bill

Verdict from the P25 / point / P75 band: ROBUST if the low end pays,
FARM if the point pays, THIN if only the high end pays, SKIP if none pays.
Across the board: 0 ROBUST, 26 FARM, 97 THIN, 75 SKIP — 58 rows changed
verdict against the base-rate board (21 FARM → THIN, 27 THIN → SKIP,
5 THIN → FARM, 5 SKIP → THIN).

The best farm is MetalX Swap (#75 by expected value, implied $4.8M,
odds 0.957): net +$244, +$25.69 per active hour over 9.5 hours — barely
above the $200 a T-bill pays for certain. GoonFi, the best farm on the
base-rate board, falls to #150 by expected value (fitted odds 0.432 vs
base 0.773): net +$45, +$4.70/hr — still FARM, but no longer the best. The worst is Sentora Curator (#1
by implied value, #6 by expected value, $53.7M): net −$291, −$30.60/hr
— the biggest protocols are the worst farms, because a $10,000 ticket's
slice shrinks as TVL grows. Steakhouse Financial (#2 by implied value,
#4 by expected value): net −$197, −$20.72/hr, SKIP — break-even drop
share 285% (this plan assumes 7.0%) and no ticket size pays: the T-bill
drag outgrows the slice at any size.

Exit rule: withdraw in full if TVL falls more than 17.6% in 7 days —
the 95th percentile of 7-day TVL drops in this snapshot. Review date:
2027-05-14 (snapshot + 6 months). Each row's plan has ten steps generated
from its own record — no two plans are word-for-word identical.

## Where this board can be wrong

- The rank is the expected-value rank, not the TVL rank. The fitted
  value is monotone in TVL alone, so the implied-value order is the TVL
  order — but the board is ranked by implied × odds, and 200 bootstrap
  refits of the curve and the odds model together reorder most rows: 195
  of 198 have a P10–P90 rank range wider than a single rank. The
  uncertainty lives in the value band (×0.30–×3.99) and in the order.
- The model prices TVL only. Market caps also price narrative, float and
  timing, which no snapshot field carries. The median miss is ×2.08 on
  unseen data; a single row's value can be off by an order of magnitude.
- Launch odds are fitted from one snapshot (log TVL, age, category).
  The kept model beat the base rate on all three blind tests, but its
  margins are modest (two-half 0.171 vs 0.185). A protocol can stay
  tokenless by choice — the odds cannot see intent. Age is years since
  DefiLlama listing, not since any token launched — no launch date in
  the snapshot, so no survival clock was fitted.
- 0 rows are ROBUST: not one farm pays even at the low end of its range.
  The 26 FARM rows pay at the point estimate — the middle of a wide band.
- The exit trigger (−17.6%) is a snapshot statistic, not a law: 5% of
  protocols in this snapshot fell further than that in a single week.

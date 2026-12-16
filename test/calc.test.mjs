// Runnable check for calc.js — pin the math and the gate order.
// Run: node test/calc.test.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../calc.js');

// --- fit: 27B Q4 + 32K KV (0.0655 GB/1K) + 2 GB overhead = 16.2 + 2.096 + 2 = 20.296 GB
let mem = C.fitGB(27, 0.6, 0.0655, 32);
assert.ok(Math.abs(mem.totalGB - 20.296) < 0.001, `fit total ${mem.totalGB}`);
// --- fit, fp8 KV: scale halves the KV term = 16.2 + 1.048 + 2 = 19.248 GB
mem = C.fitGB(27, 0.6, 0.0655, 32, 0.5);
assert.ok(Math.abs(mem.totalGB - 19.248) <  0.001, `fit total fp8 ${mem.totalGB}`);

// --- decode: 1792 GB/s, 6B active @ 0.55 bytes/weight, 50% eff → 1792/3.3*0.5 = 271.52
assert.ok(Math.abs(C.decodeTps(1792, 6, 0.55, 50) - 271.515) < 0.01);

// --- prefill: 460 TFLOPS, 27B active, 35% eff → 460e12*.35/(54e9) = 2981.5
assert.ok(Math.abs(C.prefillTps(460, 27, 35) - 2981.48) < 1);

// --- electricity: idle 25W 24/7 + 325W extra for 4 load h/day @ $0.12 → $83.22
assert.ok(Math.abs(C.annualElecUSD(25, 350, 4, 0.12) - 83.22) < 0.01);

// --- resale: 25%/yr depreciation → 42.2% back after the 3 y hold
assert.ok(Math.abs(C.resaleFraction(3) - 0.421875) < 1e-9);

// --- breakeven: net $9250 ($16k × 57.8%), 300 turns/day × 512 tok × 365 = 56.064M tok/y
//     @ $15.95/M → $894.22/y hosted − $131.4/y electricity (PRO 6000) = $762.82/y → 12.13 y
assert.ok(Math.abs(C.breakevenYears(9250, 131.4, 56.064e6, 15.95) - 12.126) < 0.001);

// --- hosted $/M output, input-loaded: out + (in×(O+T) + in×(1−disc×(1−miss))×(C/2−O−T))/O
// 256K context, 512-token response: (128000−512)/512 = 249 → 3 + 0.5 + 0.05×249 = 15.95
assert.ok(Math.abs(C.hostedUsdPerM(3, 0.5, 90, 256, 512) - 15.95) < 0.001);
// half the context ≤ response: nothing to cache → out + in
assert.ok(Math.abs(C.hostedUsdPerM(3, 0.5, 90, 1, 512) - 3.5) < 1e-9);
// no cache discount: the cache reads bill at in → 0.47 + 0.15 + 0.15×249 = 37.97
assert.ok(Math.abs(C.hostedUsdPerM(0.47, 0.15, 0, 256, 512) - 37.97) < 0.001);
// tool output 2000 tok joins the fresh input: (0.5×2512 + 0.05×125488)/512 = 14.71 → 17.71
assert.ok(Math.abs(C.hostedUsdPerM(3, 0.5, 90, 256, 512, 2000) - 17.7078) < 0.001);
// 10% cache misses: cached rate 0.5×(1 − 0.9×0.9) = 0.095 → (1256 + 11921.4)/512 + 3 = 28.74
assert.ok(Math.abs(C.hostedUsdPerM(3, 0.5, 90, 256, 512, 2000, 10) - 28.737) < 0.001);
// 100% misses bill the whole average context at in: 3 + 0.5×128000/512 = 128
assert.ok(Math.abs(C.hostedUsdPerM(3, 0.5, 90, 256, 512, 0, 100) - 128) < 1e-9);
// outTokens 0 (exported surface): guarded divisor stays finite
assert.ok(Number.isFinite(C.hostedUsdPerM(3, 0.5, 90, 256, 0)));

// --- local $/M over 3 y: ($9250 + 3 × $131.4) ÷ 168.192 M tok = $57.34
assert.ok(Math.abs(C.localCostPerM(16000, 131.4, 56.064e6, 3) - 57.340) < 0.001);

// --- end-to-end verdicts
// loaded hosted rate at 32K context, 512-token response + 2000 tool tokens, 5% cache misses:
// cached rate 0.5×(1 − 0.9×0.95) = 0.0725 → 3 + (0.5×2512 + 0.0725×13488)/512 = 7.363
const usage = { hoursPerDay: 4, usdPerKwh: 0.12, contextK: 32, hostedUsdPerM: 3,
  hostedInUsdPerM: 0.5, hostedCacheDiscPct: 90, cacheMissPct: 5,
  outTokensPerTurn: 512, toolTokensPerTurn: 2000 };
const m27   = { totalParamsB: 27, activeParamsB: 27, bytesPerWeight: 0.6, kvPerKGB: 0.0655 };
const m70   = { totalParamsB: 70, activeParamsB: 70, bytesPerWeight: 0.6, kvPerKGB: 0.328 };
const m14   = { totalParamsB: 14, activeParamsB: 14, bytesPerWeight: 0.6, kvPerKGB: 0.082 };
const pro   = { vramGB: 96, bandwidthGBs: 1792, tflops: 504, tdpW: 600, idleW: 30, priceUSD: 16000 };
const r5090 = { vramGB: 32, bandwidthGBs: 1792, tflops: 419, tdpW: 575, idleW: 30, priceUSD: 2400 };
const r3090 = { vramGB: 24, bandwidthGBs: 936, tflops: 142, tdpW: 350, idleW: 25, priceUSD: 946 };
const box128 = { vramGB: 128, bandwidthGBs: 273, tflops: 119, tdpW: 140, idleW: 12, priceUSD: 6000 };

// NO_FIT before decode: 70B Q4 needs 54.5 GB > 24; 50 GB/s would also fail decode (0.6 t/s)
let r = C.evaluate({ ...r3090, bandwidthGBs: 50 }, m70, usage);
assert.equal(r.verdict, 'NO_FIT');
assert.equal(r.agents, 0, `agents ${r.agents}`);
// 27B on the 5090 at 32K, 4 h/day — one agent's 24.87M fresh tokens/week clears the 12M floor:
// one agent: 2512 tok ÷ 2715.7 t/s prefill + 512 ÷ 55.31 t/s decode = 10.18 s/turn → 1,414 turns/day
// = 9,900 turns × 2512 tok = 24.87M fresh/week → 264.3 M tok/y × $7.363/M = $1946.1/y hosted
// − $127.02/y electricity (TDP all 4 h) against net $1387.5 → break-even 0.76 y
// VRAM holds 6 sessions, all ≥ 30 t/s: 55.31 × (16.2 + 1.048) ÷ (16.2 + 6 × 1.048) = 42.42 t/s;
// 2512 ÷ 2715.7 + 512 ÷ (6 × 42.42) = 2.94 s/turn → 34,326 turns = 86.23M fresh/week → break-even 0.21 y
r = C.evaluate(r5090, m27, usage);
assert.equal(r.verdict, 'PASS');
assert.equal(r.sessions, 6, `sessions ${r.sessions}`);
assert.equal(r.agents, 6, `agents ${r.agents}`);
assert.ok(Math.abs(r.tpsMulti - 42.421) < 0.001, `tpsMulti ${r.tpsMulti}`);
assert.ok(Math.abs(r.totalGB - (16.2 + 6 * 2.096 + 2)) < 0.001, `fit total ${r.totalGB}`);
assert.ok(Math.abs(r.freshPerWeek - 24.8681e6) < 100, `fresh/week ${r.freshPerWeek}`);
assert.ok(Math.abs(r.freshPerWeekMulti - 86.2266e6) < 100, `fresh/week multi ${r.freshPerWeekMulti}`);
assert.ok(Math.abs(r.elecAnnualUSD - 127.02) < 0.01, `electricity ${r.elecAnnualUSD}`);
assert.ok(Math.abs(r.breakevenYears1 - 0.763) < 0.001, `breakeven 1 ${r.breakevenYears1}`);
assert.ok(Math.abs(r.breakevenYears - 0.210) < 0.001, `breakeven ${r.breakevenYears}`);
// every session runs as an agent → no cap reason
assert.equal(r.agentsReason, '');
// hosted spend follows card capacity: the 5090 decodes ~2× the 3090 → more output/year
assert.ok(r.outTokensPerYear > C.evaluate(r3090, m27, usage).outTokensPerYear);
// the 30 t/s floor caps agents below VRAM: 27B on the PRO 6000 at 32K fits 37 sessions, but
// 55.31 × (16.2 + 1.048) ÷ (16.2 + S × 1.048) ≥ 30 → S ≤ 14.9 → 14 agents at 30.90 t/s
r = C.evaluate(pro, m27, usage);
assert.equal(r.sessions, 37, `sessions ${r.sessions}`);
assert.equal(r.agents, 14, `agents ${r.agents}`);
assert.ok(Math.abs(r.tpsMulti - 30.901) < 0.001, `tpsMulti ${r.tpsMulti}`);
assert.equal(r.agentsReason, 'VRAM fits 37 sessions; 14 run as agents — the 15th would drop each agent below' +
  ' 30 t/s (every agent\'s decode reads all sessions\' KV).');
assert.equal(r.reasons.at(-1), r.agentsReason);
// verdict follows multi-agent break-even: PRO 6000 × 27B at 3 h/day, $0.47/$0.15 hosted,
// 14 agents → 5.34 y RENT; one agent alone takes 36.8 y, and its 18.9M fresh tokens/week clear the floor
r = C.evaluate(pro, m27, { ...usage, hostedUsdPerM: 0.47, hostedInUsdPerM: 0.15, hoursPerDay: 3 });
assert.equal(r.verdict, 'RENT');
assert.equal(r.agents, 14, `agents ${r.agents}`);
assert.ok(Math.abs(r.breakevenYears - 5.339) < 0.001, `breakeven ${r.breakevenYears}`);
assert.ok(Math.abs(r.breakevenYears1 - 36.755) < 0.001, `breakeven 1 ${r.breakevenYears1}`);
assert.ok(r.reasons[0].includes('at 14 agents'), r.reasons[0]);
// a 21 GB 5090 holds one 27B session → singular "agent"; 6 h/day = 37.3M fresh tokens/week, 4.8 y RENT
r = C.evaluate({ ...r5090, vramGB: 21 }, m27, { ...usage, hostedUsdPerM: 0.3, hostedInUsdPerM: 0.1, hoursPerDay: 6 });
assert.equal(r.agents, 1, `agents ${r.agents}`);
assert.ok(r.reasons[0].includes('at 1 agent,'), r.reasons[0]);
// capacity-floor failure keeps the TTFT warning: 48 GB card at 60 TFLOPS, 128K, 2.5 h/day → 5.5 min, 10.1M/week
r = C.evaluate({ ...r5090, vramGB: 48, tflops: 60 }, m27, { ...usage, contextK: 128, hoursPerDay: 2.5 });
assert.equal(r.verdict, 'TOO_SLOW');
assert.ok(r.reasons[0].includes('under the 12M floor'), r.reasons[0]);
assert.ok(r.reasons[1].includes('min warn'), r.reasons[1]);
// offloaded tables count only on unified memory: 27B (16.2 + 2.1 KV@32K + 2 GB) + 10 GB host table on 25 GB
const mHost = { ...m27, hostRamGB: 10 };
assert.notEqual(C.evaluate({ ...r5090, vramGB: 25 }, mHost, { ...usage, contextK: 32 }).verdict, 'NO_FIT');
r = C.evaluate({ ...r5090, vramGB: 25, unified: true }, mHost, { ...usage, contextK: 32 });
assert.equal(r.verdict, 'NO_FIT');
assert.ok(r.reasons[0].includes('weights 26.2'), r.reasons[0]);
// just under the floor: 11.99M fresh tokens/week prints ~11.9M, never the 12M floor itself
r = C.evaluate(r5090, m27, { ...usage, hoursPerDay: 4 * 11.99e6 / 24868061.14 });
assert.ok(r.reasons[0].startsWith('Only ~11.9M'), r.reasons[0]);
// 0.05 h/day: below the floor → TOO_SLOW; one agent never covers electricity (be1 = ∞)
// and the 6-agent break-even (~26.88 y) is still returned
r = C.evaluate(r5090, m27, { ...usage, hoursPerDay: 0.05 });
assert.equal(r.verdict, 'TOO_SLOW');
assert.ok(r.reasons[0].includes('under the 12M floor'), r.reasons[0]);
assert.equal(r.breakevenYears1, Infinity);
assert.ok(Math.abs(r.breakevenYears - 26.882) < 0.001, `breakeven ${r.breakevenYears}`);
// no usage hours → one reason, not "never breaks even" on top
r = C.evaluate(r5090, m27, { ...usage, hoursPerDay: 0 });
assert.deepEqual(r.reasons, ['No usage hours — nothing to amortize against.']);
// TOO_SLOW, decode before TTFT: 70B Q4 fits a 128 GB box at 273 GB/s → 3.25 t/s < 30;
// 2 TFLOPS would also fail TTFT (~213 min)
r = C.evaluate({ ...box128, tflops: 2 }, m70, usage);
assert.equal(r.verdict, 'TOO_SLOW');
assert.ok(r.reasons[0].includes('t/s'), r.reasons[0]);
// below the floor at one agent → one agent shown
assert.equal(r.agents, 1, `agents ${r.agents}`);
// TOO_SLOW, TTFT: 14B on a 2-TFLOPS 3090, 64K prefill ~43 min
r = C.evaluate({ ...r3090, tflops: 2 }, m14, { ...usage, contextK: 64 });
assert.equal(r.verdict, 'TOO_SLOW');
assert.ok(r.reasons[0].includes('prefill'), r.reasons[0]);
// context over the model max: 512K requested, capped at 256K → 4 sessions of 16.77 GB KV
r = C.evaluate(pro, { ...m27, maxContextK: 256 }, { ...usage, contextK: 512 });
assert.equal(r.sessions, 4, `sessions ${r.sessions}`);
assert.ok(Math.abs(r.totalGB - (16.2 + r.agents * 16.768 + 2)) < 0.001, `fit total ${r.totalGB}`);
// measured t/s override wins over the estimate
r = C.evaluate(r3090, m14, usage, 20);
assert.ok(Math.abs(r.tps - 20) < 1e-9);
// decode floor is 30 t/s: a measured 29 t/s fails usability, 30 t/s clears it
r = C.evaluate(r3090, m14, usage, 29);
assert.equal(r.verdict, 'TOO_SLOW');
assert.ok(r.reasons[0].includes('below the 30 t/s'), r.reasons[0]);
assert.equal(C.evaluate(r3090, m14, usage, 30).verdict, 'PASS');
// fp8 KV flips 5090 × 27B at 256K context: 35.0 GB (NO_FIT) → 26.6 GB (fits → PASS)
r = C.evaluate(r5090, { ...m27, maxContextK: 256 }, { ...usage, contextK: 256 });
assert.equal(r.verdict, 'NO_FIT');
r = C.evaluate(r5090, { ...m27, maxContextK: 256, kvScale: 0.5 }, { ...usage, contextK: 256 });
assert.equal(r.verdict, 'PASS');

// --- multi-GPU node: overhead is 2 GB per GPU → 16.2 + 2.096 + 2 × 2 = 22.296 GB (4 KV heads ≥ 2 GPUs: 1×)
assert.ok(Math.abs(C.fitGB(27, 0.6, 0.0655, 32, 1, 2, 4).totalGB - 22.296) < 0.001);
// KV replication on 8 GPUs = 8 ÷ min(KV heads, 8): 1 head 8×, 2 heads 4×, 8 or more 1×; 1 GPU 1×
for (const [heads, x] of [[1, 8], [2, 4], [8, 1], [16, 1]])
  assert.ok(Math.abs(C.fitGB(27, 0.6, 0.0655, 32, 1, 8, heads).kvGB - 2.096 * x) < 1e-9, `${heads} KV heads`);
assert.ok(Math.abs(C.fitGB(27, 0.6, 0.0655, 32, 1, 1, 1).kvGB - 2.096) < 1e-9);
// 2 × 3090 node, 27B with 64 layers, 4 KV heads: decode step = (16.2 + S × 1.048) ÷ (1872 × 82%)
// + 64 × 40 µs → S = 1: 72.48 t/s; prefill 284 TFLOPS × 35% ÷ 54 × 90% = 1656.7 t/s → 32K TTFT
// 0.3219 min; sessions (48 − 16.2 − 4) ÷ 2.096 = 13.3 → 13, all ≥ 30 t/s: S = 13 → 45.48 t/s
const node2 = { ...r3090, gpus: 2, vramGB: 48, bandwidthGBs: 1872, tflops: 284 };
const m27n = { ...m27, layers: 64, kvHeads: 4 };
r = C.evaluate(node2, m27n, usage);
assert.ok(Math.abs(r.tps - 72.4838) < 1e-4, `node tps ${r.tps}`);
assert.ok(Math.abs(r.ttftMin - 0.32193) < 1e-5, `node ttft ${r.ttftMin}`);
assert.equal(r.sessions, 13, `node sessions ${r.sessions}`);
assert.equal(r.agents, 13, `node agents ${r.agents}`);
assert.ok(Math.abs(r.tpsMulti - 45.4777) < 1e-4, `node tpsMulti ${r.tpsMulti}`);
// 1 KV head replicates 2× on 2 GPUs: 4.192 GB per session → (48 − 16.2 − 4) ÷ 4.192 = 6.6 → 6
assert.equal(C.evaluate(node2, { ...m27n, kvHeads: 1 }, usage).sessions, 6);
// the floor caps node agents: at 1000 GB/s the step solves to S ≤ ((1/30 − 2.56 ms) × 820 − 16.2)
// ÷ 1.048 = 8.6 → 8 agents at 30.73 t/s
r = C.evaluate({ ...node2, bandwidthGBs: 1000 }, m27n, usage);
assert.equal(r.agents, 8, `node agents ${r.agents}`);
assert.ok(Math.abs(r.tpsMulti - 30.7309) < 1e-4, `node tpsMulti ${r.tpsMulti}`);
// a measured override on a node shows at S = 1 and keeps the ratio: 40 × 17.248 ÷ (16.2 + S × 1.048)
// ≥ 30 → S ≤ 6.5 → 6 agents at 30.68 t/s
r = C.evaluate(node2, m27n, usage, 40);
assert.equal(r.tps, 40);
assert.equal(r.agents, 6, `override agents ${r.agents}`);
assert.ok(Math.abs(r.tpsMulti - 30.6795) < 1e-4, `override tpsMulti ${r.tpsMulti}`);
// a card with no gpus field evaluates as 1 GPU
assert.deepEqual(C.evaluate({ ...r3090, gpus: 1 }, m27, usage), C.evaluate(r3090, m27, usage));

// presets: cards.json × models.json parse and evaluate to finite numbers
const cards = require('../cards.json'), models = require('../models.json');
// HGX H200 TP8 FP8 batch-1 benches (TensorRT-LLM): Llama 3.1 70B 184 t/s, 405B 56 t/s, within 15%
// 70B: 70 ÷ (39120 × 82%) + 80 × 40 µs = 5.38 ms → 185.4 t/s; 405B: 12.63 + 5.04 ms → 56.6 t/s
const hgxH200 = cards.find(c => c.id === 'hgx-h200');
for (const [p, layers, kv, measured] of [[70, 80, 0.328, 184], [405, 126, 0.516, 56]]) {
  r = C.evaluate(hgxH200, { totalParamsB: p, activeParamsB: p, bytesPerWeight: 1, kvPerKGB: kv, layers,
    kvHeads: 8 }, { ...usage, contextK: 2 });
  assert.ok(Math.abs(r.tps / measured - 1) < 0.15, `${p}B on HGX H200: ${r.tps} t/s vs ${measured}`);
}
// HGX B200 (1440 GB, 8 GPUs), 27B at 32K: 1 KV head holds 8 × 2.096 GB a session → (1440 − 16.2 − 16)
// ÷ 16.768 = 83 sessions; 8 KV heads hold 2.096 GB → 671
const hgxB200 = cards.find(c => c.id === 'hgx-b200');
assert.equal(C.evaluate(hgxB200, { ...m27n, kvHeads: 1 }, usage).sessions, 83);
assert.equal(C.evaluate(hgxB200, { ...m27n, kvHeads: 8 }, usage).sessions, 671);
for (const m of models) {
  assert.ok(Number.isFinite(m.contextK) && m.contextK > 0 && (!m.maxContextK || m.maxContextK >= m.contextK),
    `${m.id}: contextK = ${m.contextK}, maxContextK = ${m.maxContextK}`);
  assert.ok(m.hostedUsdPerM > 0 && m.hostedInUsdPerM > 0 && m.hostedCacheDiscPct >= 0,
    `${m.id}: hosted out/in rates and cache discount`);
  assert.ok(Number.isInteger(m.layers) && Number.isInteger(m.kvHeads) && m.kvHeads > 0, `${m.id}: layers, kvHeads`);
}
const uiUsage = { hoursPerDay: 30 / 7, usdPerKwh: 0.12, cacheMissPct: 1,
  outTokensPerTurn: 400, toolTokensPerTurn: 4150 };
for (const m of models) for (const c of cards) {
  r = C.evaluate(c, m, { ...uiUsage, contextK: m.contextK, hostedUsdPerM: m.hostedUsdPerM,
    hostedInUsdPerM: m.hostedInUsdPerM, hostedCacheDiscPct: m.hostedCacheDiscPct });
  assert.ok(r.agents <= r.sessions && r.freshPerWeekMulti >= r.freshPerWeek - 1e-6, `${c.id} × ${m.id}: agents`);
  assert.ok(r.tps < C.GATES.decodeTpsMin || r.agents === 0 || r.tpsMulti >= C.GATES.decodeTpsMin - 1e-9,
    `${c.id} × ${m.id}: tpsMulti ${r.tpsMulti}`);
  for (const k of ['totalGB', 'tps', 'tpsMulti', 'ttftMin', 'freshPerWeek', 'freshPerWeekMulti', 'netHardwareUSD',
    'elecAnnualUSD', 'hostedUsdPerM', 'sessions', 'agents'])
    assert.ok(Number.isFinite(r[k]), `${c.id} × ${m.id}: ${k} = ${r[k]}`);
  // HGX nodes fit every model preset, so each row shows a verdict, t/s, TTFT and break-even
  if (c.gpus > 1) assert.notEqual(r.verdict, 'NO_FIT', `${c.id} × ${m.id}: node row`);
}
assert.deepEqual(cards.filter(c => c.gpus > 1).map(c => c.gpus), [8, 8, 8]);
// gpus is absent or a positive integer: a bad count would skew overhead and the table grouping
for (const c of cards) assert.ok(c.gpus === undefined || (Number.isInteger(c.gpus) && c.gpus > 0), `${c.id}: gpus`);

// every card must fit at least one model at the lightest settings (128K = UI min, fp8 KV)
for (const c of cards) {
  const fitsAny = models.some(m =>
    C.fitGB(m.totalParamsB, m.bytesPerWeight, m.kvPerKGB, 128, 0.5, c.gpus, m.kvHeads).totalGB <= c.vramGB);
  assert.ok(fitsAny, `${c.id}: fits no model at 128K fp8 KV — a useless row`);
}

console.log('calc.js: all checks passed');

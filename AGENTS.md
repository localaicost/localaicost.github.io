# AGENTS.md

Single-page calculator: buy a GPU to serve local LLMs, or rent hosted tokens? Read `README.md`
first: formulas, gate order, accuracy caveats and presets live there.

## Keeping this file light

- One line, one thought — no history (git has it), no restating README, preset notes or code.
- Rules constrain what we build; Decisions record deliberate choices. If a decision reads
  like a constraint, move it to Rules.
- Name a card or model only where the choice is specific to it.

## Files

- `calc.js` — pure math (fit, decode/prefill estimates, electricity, break-even, gates).
- `index.html` — UI (card table, model/usage controls, row detail strip), wiring.
- `cards.json`, `models.json` — card and model presets; add one by appending an object.
  Units follow the field names in `calc.js` (`evaluate`).
- `test/calc.test.mjs` — pins the formulas and gate order; checks every preset evaluates and
  every card fits at least one model at the lightest settings.

## Rules

- `node test/calc.test.mjs` must pass before claiming anything works. New math → new assertion.
- `calc.js` stays DOM-free (UMD, runs in node and the browser). Formulas and assumption
  constants (`GATES`) stay there.
- UI text stays source-free and date-free.
- A preset `note` flags estimated specs in plain terms. Prices are all estimates; don't flag them.
- Take TFLOPS from TechPowerUp's FP16 row; flopper.io shows TechPowerUp's BF16 as FP16 on
  consumer cards. TechPowerUp blocks bots: ask the user to paste the spec block.
- A card `note` adds facts the columns don't show: FP8/FP4 support, cooling, form factor,
  software limits. No market commentary, nothing the table or footer already says.
- Keep the measured-t/s override prominent (README → Accuracy, MoE caveat).
- Formula text lives in four places: `calc.js`, README → Accuracy, AGENTS.md → Decisions,
  `index.html` `accuracy_body`. Change all four together.
- No build, no dependencies, no frameworks.
- No decision dates in AGENTS.md — git history has them.
- Live market price feeds are planned but unbuilt — don't scaffold for them.
- No PCIe multi-card composites: their interconnect is a variable the formulas can't see
  (2-card bench: NVLink ~10% off, PCIe Gen3 P2P ~40% off, both degrade 2–4× more by 260K).
- NVLink SXM nodes (HGX 8×) are one row (`gpus` > 1): NVSwitch is one fixed interconnect, so
  prefill takes `GATES.tpEffPct` (90%), decode the node per-layer form, and the overhead is
  2 GB × `gpus`.
- Model presets are current-gen (2026) — check the HF repo `createdAt` before adding.
- Preset quant = the vendor's own ~4-bit release (Ergo ships MXFP4/MXFP8/FP16 → MXFP4), its
  quant team included (Tencent AngelSlim); none → a community ~4-bit.
- Detail the code doesn't show goes in the commit or README — never in module header comments.
- A fact the code and paths don't show lives in one doc (README), updated in the MR that
  changes it; formula text is the one exception, kept in the four places above.

## Decisions

Made on purpose — don't reverse them silently.

- Table shape: cards are rows, model + usage the variables, price the only per-card input.
  No bandwidth/$ or memory/$ columns — the verdict, t/s, TTFT and break-even columns answer them.
- Decode floor is 30 t/s, not 10 — about Kimi K3.1 Pro's hosted speed, the slow end of
  practical; the same floor sets the agent count.
- Prefill is a disqualifier, not a cost — slow decode, TTFT or weekly fresh tokens ⇒ `TOO_SLOW`,
  never a $ penalty.
- Failed-gate rows still show t/s, break-even and $/M — the badge carries the verdict.
- Working context = a session's prompt fill, system prompt included (no separate input — it
  double-counts); presets default 256K, dropdown caps at `maxContextK` (defaults to `contextK`).
- Deliberate preset absences: GPT-OSS-120B (user: tail of the 2026 leaderboard); 2025 Kimi
  small models (K3 / K2.7-Code are 1T-class, no 2026 local-tier Kimi); DGX Spark — slowest box
  in the list, below the decode floor on every preset but one MoE model; RTX 3090 — below the
  decode floor on every preset; Kimi K3.1 Pro — 3T-class, ~1.5 TB at FP4, too large;
  Hy4-flash — just above Qwen3.8-27B on intelligence.
- Card rows are products you can buy: no M3 Ultra (M5 Ultra replaced it); no single B200 or
  B300 (SXM only, sold only in 8-GPU HGX nodes, which have rows).
- Resale = 25%/yr declining balance over the PASS horizon — businesses rarely resell, so no
  short-hold variant.
- Break-even nets electricity out of hosted savings.
- No data-source table — prices go stale, git dates a number; the preset `note` flags
  estimated specs.
- Power circuits are not modeled — assume 230 V.
- Working context and hosted $/M are prefilled per preset, stay user-editable.
- Quant dropdown spans FP8–4-bit; presets default ~FP4 — below 4-bit agentic quality falls
  double digits and no gate models quality; BF16 weights out (2× FP8 memory, not run locally).
- No trading quality for fit: no smaller model or harder quant so a smaller card passes — a
  weaker model costs more hand-holding.
- KV precision is a dropdown (bf16 default, fp8 = ½) — at 256K it flips fit (Qwen3.8-27B on
  5090: 35.0 → 26.6 GB).
- Hosted $/M is input-loaded: `out + (in×(O+T) + in×(1−disc×(1−miss))×(C/2−O−T))/O` — per
  turn the fresh input = O + T, cache reads ≈ C/2−O−T, a miss % at full `in`; full C stays for
  fit and TTFT; no I:O knob, no cache writes.
- Workload = card capacity in the usage hours (no turns input); usage hours are fully busy;
  both break-evens shown, the verdict uses the agents'.
- Usage default 30 h/week — hours the card runs agents under load, not the work week.
- Usage defaults come from a heavy agent user's logged means over three weeks (400 out /
  4150 tool / 1% miss), not medians or P90 — medians undercount spend, a P90 day annualized
  ~doubles it.
- Capacity floor: 1-agent fresh tokens/week (turns × (O+T)) < 12M ⇒ `TOO_SLOW` (TTFT warning
  still added) — fresh input, not turns, tracks plan limits; 12M = one logged Pro week at the
  cap; full-price buyers don't buy to match it.
- Agents = most S ≤ sessions fit with t/s per agent ≥ the decode floor; sessions fit =
  `floor((VRAM − weights − 2 GB × gpus) ÷ KV per session)` (2 GB engine-level, per GPU; KV
  × replication on a node); turns/day at S = `usage h × 3600 ÷ ((O+T) ÷ prefill t/s + O ÷
  (S × t/s(S)))`; prefill doesn't batch.
- Per-session decode reads every session's KV: `t/s(S) = t/s(1) × (active + KV/2) ÷
  (active + S × KV/2)` on a single card or under an override, KV at C/2 — anchored at S = 1
  (batch-1 estimate and measured override stay put; a 2-card bench shows batch-1 also decays
  with context, single-card magnitude unconfirmed — the measured override subsumes it).
  Lockstep, no compute cap on batched decode: optimistic bound.
- Electricity bills TDP for all usage hours — the card runs at capacity for them.
- One HGX node = one row: VRAM, bandwidth, TFLOPS are node totals, TDP/idle system power, the
  node price; `gpus` defaults to 1; `gpus` > 1 ⇒ prefill × 90% TP efficiency, fit and sessions
  fit take 2 GB × `gpus`; no PUE, colocation or 4×/NVL72 rows.
- Node decode is a fixed per-layer cost, no DP8 (8-replica) path: step = (active + S × KV/2) ÷
  (node bandwidth × 82%) + layers × 40 µs, `t/s(S) = 1 ÷ step` — TP8 adds a fixed all-reduce
  per layer that a flat factor misses.
- 82% + 40 µs is one pair for H200, B200 and B300 nodes: the TensorRT-LLM best case (fits the
  H200 70B and 405B TP8 benches), an optimistic bound like batched decode.
- A measured t/s override on a node keeps the single-card ratio, anchored at the override.
- Tables offloaded to system RAM (`hostRamGB`) stay out of fit on discrete cards and count in
  fit and sessions fit on a `unified` card — there system RAM is the VRAM pool.
- KV replication = gpus ÷ min(`kvHeads`, gpus), 1 on a single card (vLLM keeps max(1, heads ÷
  TP) KV heads per GPU); it multiplies KV per session in fit, sessions fit and decode KV reads.

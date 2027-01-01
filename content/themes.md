# Brief Signal — Theme Registry

The recurring macro-narratives ("arcs") the briefing tracks over time. These are the
briefing's **long-term memory**: they change slowly, and they're why a reader who follows
every edition understands the market better than someone reading 50 sources cold.

**How this is used (see the Lead-Story Doctrine in `scripts/briefing-prompt.md`):**
a lead = **a fresh event × (a developing theme *or* a genuinely new thread) × a real seller play.**
The registry *informs* selection — it never gates it. New threads may always lead on their own
merits; a strong new thread with staying power earns its way into a *new* theme.

**Discipline (no hard cap — the count is emergent):**
- **Entry bar:** a structural force that has recurred across multiple editions AND is seller-relevant.
  Not a one-off, not a per-story tag. If you're about to add one, first check whether two existing
  themes are really the same arc.
- **Retirement:** an arc that hasn't led in ~4-5 editions goes ⚪ dormant — still tracked, not forced
  into leads — and resurfaces when it moves again.
- Themes **rotate**: each edition's 2-3 Big Picture stories are the arcs that moved most this week,
  plus any new thread. A quiet theme drops to a Quick Hit or sits out; it hasn't died.

**Status legend:** 🟢 active · 🟡 active but quiet · ⚪ dormant
**Last updated:** Edition #45 (2026-12-28)

---

## Compute Scarcity & the Physical Buildout
- **Status:** 🟢 active
- **Led editions:** #7, #10, #12, #16 · **First seen:** #7 · **Last led:** #16
- **Where it stands:** ~50% of announced AI data centers may never be built (cost/labor/regulatory);
  compute is starting to trade as a commodity (Kalshi GPU forward curves); NY enacted a data-center
  moratorium. Appeared as a Big Picture story (not lead) in #22.

## Sovereignty / Who Owns the Model & the Alpha
- **Status:** 🟢 hot
- **Led editions:** #18, #19, #21, #22 · **First seen:** #18 · **Last led:** #22
- **Where it stands:** Closed labs are pulling up the ladder by restricting pre-training research
  (Anthropic) and gating top models behind invite-only partner programs (OpenAI Voyager), accelerating
  enterprise flight toward sovereign open-weight ownership. Advanced in #45.

## Open Weights Closing / Leapfrogging the Frontier
- **Status:** 🟢 hot, accelerating
- **Led editions:** #19, #22 · **First seen:** #19 · **Last led:** #22
- **Where it stands:** Kimi K3 became the first open model to top *every* proprietary model on Vercel's
  web-engineering benchmark; Inkling opened a US Apache-2.0 base. Open-weight pricing is converging *up*
  toward closed models.

## Token / AI-Spend Economics (cost & value migration)
- **Status:** 🟢 active
- **Led editions:** #5, #15, #17, #20, #45 · **First seen:** #5 · **Last led:** #45
- **Where it stands:** The "$50M annual inference rule" defines the tipping point where scale startups break
  API lock-in; production workloads flip to an 80/20 architecture (80% post-trained open weights, 20%
  frontier validation) to rescue gross margins. Led edition #45.

## Agent Infrastructure Maturing (harnesses, stateful agents, reliability)
- **Status:** 🟢 active
- **Led editions:** #1, #2, #4, #8, #14 · **First seen:** #1 · **Last led:** #14
- **Where it stands:** Agent execution shifts from local developer laptops to distributed cloud sandboxes
  (GKE running 1M gVisor sandboxes in under 28s with open-source env-rl) as high-throughput swarms break
  traditional Git and CI infrastructure. Advanced in #45.

## SaaS → Agent-Native Flip (build-vs-buy)
- **Status:** 🟢 active
- **Led editions:** #6, #9 · **First seen:** #6 · **Last led:** #9
- **Where it stands:** Enterprises replacing seven-figure SaaS with internal agents — Curative canceled a
  $600K Salesforce contract; Replit's "self-driving company." Carried #22 as Quick Hits.

## The Org Restructuring / Who Builds (solo founders, self-driving companies)
- **Status:** 🟡 recurring
- **Led editions:** #3, #15 · **First seen:** #3 · **Last led:** #15
- **Where it stands:** One-person million-dollar companies; staff going from "doers to directors." Lives
  mostly in Quick Hits now.

## AI Economy / Market Structure (capex vs ROI, IPOs, the $1T theses)
- **Status:** 🟡 active
- **Led editions:** #8, #9, #16 · **First seen:** #8 · **Last led:** #16
- **Where it stands:** Anthropic ~$3T and a fall IPO; OpenAI IPO watch; bubble / capex-vs-ROI debates.

---

---

<!-- AUTO-LEDGER-START -->
## Recent Editions Ledger (auto-generated)

- #45 (2026-12-28): The $50M Inference Cliff, the Frontier Ladder Pull, and 1M Sandboxes on GKE — `scale-startups-post-training-split`, `frontier-ladder-pull-gated-models`, `gke-million-agent-sandboxes-env-rl`
- #44 (2026-12-21): Devin Routes to Neon, the Desktop Margin Trap, and the Warehouse Hangover — `cognition-devin-gemini-neon-routing`, `gemini-helium-opus-price-collapse`, `skydive-desktop-agent-unit-economics`, `stranded-chips-datacenter-power-bottleneck`, `datacenter-contract-walk-away-clauses`
- #43 (2026-12-14): Astra's Trust Gap, Uber's Agent Blueprint, and the Neocloud Credit Squeeze — `gpt-6-3-astra-eval-driven-routing`, `uber-vibe-enterprise-agent-runtimes`, `neocloud-debt-squeeze-datacenter-financing`
- #42 (2026-12-07): Chrome Dates the Crypto Scare, AWS Competes on Trust, and Founders Pull AI In-House — `ai-cryptography-weakness-post-quantum-migration`, `aws-reinvent-ergo-trainium-ai-factories`, `river-ai-compute-ownership-open-weights`
- #41 (2026-11-30): Google Flips OpenRouter Spend, the Neocloud Margin Trap, and the $1B Headless Agent Wave — `openrouter-google-spend-arena-sweep`, `neocloud-margin-penalty-custom-silicon`, `cognition-citi-headless-agents-arr`
- #40 (2026-11-23): Gemini 4 Neon Takes #1, Anthropic's S-1 Reckoning, and the Inference Supply Chain Breaks — `gemini-4-neon-bug-fixing-opus-cost-halved`, `anthropic-s1-ipo-900b-compute-commitments`, `fireworks-api-key-leak-autonomous-exploits`
- #39 (2026-11-16): Jensen Huang's Exit, the Neocloud Credit Freeze, and the Death of Model Monogamy — `jensen-huang-exit-megaspeed-blackwell-forensics`, `mercor-daily-eval-swap-multi-model-routing`, `sierra-poppy-protocol-agent-front-door`
- #38 (2026-11-09): The Idle-VM Margin Trap, Machine-Speed Zero-Days, and the Local Revolt Against Data Centers — `antigravity-cloud-remote-agents-vm-economics`, `openai-gpt-6-cyber-linux-zero-days-supply-chain`, `midterm-permitting-revolt-neocloud-debt-freeze`
- #37 (2026-11-02): Gemini 4 Carbon Claims #1, Anthropic's $430B Compute Trap, and the 10-Person Software Factory — `gemini-4-carbon-artificial-analysis-agent-arena`, `anthropic-s1-compute-commitments-distributor-share`, `spawn-replit-agent-habitat-software-factory`
- #36 (2026-10-26): All Three Frontier Labs on One Bill, Black October Makes Security the Gas Pedal, and Commit Like a Lab — `openai-models-google-cloud-three-labs-one-bill`, `black-october-php2shell-wiz-railway-agent-attack-surface`, `commit-like-a-lab-capacity-contract-terms`
<!-- AUTO-LEDGER-END -->

---

## Notes & open judgment calls

- **Open Weights ↔ Sovereignty are tightly coupled** (#19, #21, #22 all blend them: "open weights
  *fueling* sovereign AI"). Kept **separate** on purpose: Open Weights is a *capability* story (models
  got good enough to own), Sovereignty is a *control/ownership* story (enterprises want to own model +
  data). They move on different clocks; when both fire, let the lead sit at their intersection (as #22
  did). Revisit if they stop diverging.
- This registry was seeded from the 22-edition lead history and is a **first draft** — boundaries are
  meant to be redrawn as the arcs evolve. Updates are proposed per edition and approved on review.

<!-- PROPOSED — do not merge directly. Simon reviews and promotes this to content/themes.md on PR approval. -->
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
**Last updated:** Edition #42 (2026-12-07)

---

## Machine-Speed Security & Post-AI Cryptography
- **Status:** 🟢 hot
- **Led editions:** #25, #42 · **First seen:** #25 · **Last led:** #42
- **Where it stands:** Unreleased frontier models discovered mathematical vulnerabilities in internet cryptography, forcing an 8-hyperscaler coalition and the NSA to accelerate post-quantum migration to H1 2027; machine-speed zero-days and multi-agent containment make security an infrastructure substrate layer.

## Compute Scarcity & the Physical Buildout
- **Status:** 🟢 active
- **Led editions:** #7, #10, #12, #16 · **First seen:** #7 · **Last led:** #16
- **Where it stands:** ~50% of announced AI data centers may never be built (cost/labor/regulatory);
  compute is starting to trade as a commodity (Kalshi GPU forward curves); NY enacted a data-center
  moratorium. Appeared as a Big Picture story (not lead) in #22.

## Sovereignty / Who Owns the Model & the Alpha
- **Status:** 🟢 hot
- **Led editions:** #18, #19, #21, #22 · **First seen:** #18 · **Last led:** #22
- **Where it stands:** Enterprises fighting to own their model + data layer ("alpha leakage"); Anthropic
  repositioning as "ecosystem, not walled garden" vs. Microsoft's "trust us" Frontier Tuning; the Karp
  "alpha transfer" thread. Tightly coupled with Open Weights (see note).

## Open Weights Closing / Leapfrogging the Frontier
- **Status:** 🟢 hot, accelerating
- **Led editions:** #19, #22 · **First seen:** #19 · **Last led:** #22
- **Where it stands:** River AI demonstrated fine-tuning an open-weight Qwen 35B model for $46 to match Claude Fable at 1,000x lower cost; Bending Spoons cut AI coding spend 90% across 400 SWEs by routing to self-hosted open models.

## Token / AI-Spend Economics (cost & value migration)
- **Status:** 🟢 active
- **Led editions:** #5, #15, #17, #20 · **First seen:** #5 · **Last led:** #20
- **Where it stands:** Enterprises slashing AI spend; open-weight pricing converging up (Kimi ~$5.40/1M
  tokens); "wasted tokens = the new headcount bloat"; value migrating from the model layer to infra/data.

## Agent Infrastructure Maturing (harnesses, stateful agents, reliability)
- **Status:** 🟢 active
- **Led editions:** #1, #2, #4, #8, #14 · **First seen:** #1 · **Last led:** #14
- **Where it stands:** AI agents now deploy 70% of Supabase databases (>1M/week), triggering runaway log-polling egress spikes and IPv4 exhaustion; ClickHouse and River AI report acute cloud compute bottlenecks.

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

## Notes & open judgment calls

- **Open Weights ↔ Sovereignty are tightly coupled** (#19, #21, #22 all blend them: "open weights
  *fueling* sovereign AI"). Kept **separate** on purpose: Open Weights is a *capability* story (models
  got good enough to own), Sovereignty is a *control/ownership* story (enterprises want to own model +
  data). They move on different clocks; when both fire, let the lead sit at their intersection (as #22
  did). Revisit if they stop diverging.
- This registry was seeded from the 22-edition lead history and is a **first draft** — boundaries are
  meant to be redrawn as the arcs evolve. Updates are proposed per edition and approved on review.
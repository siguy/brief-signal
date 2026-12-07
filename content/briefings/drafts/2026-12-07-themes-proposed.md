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
- **Where it stands:** Amazon entered the open-weight arena with 1.1T Ergo on Hugging Face to drive
  Trainium silicon consumption; open-weight fine-tuning (Qwen 35B at $46 on River AI, Bending Spoons
  cutting spend 90%) is systematically undercutting frontier API pricing.

## Token / AI-Spend Economics (cost & value migration)
- **Status:** 🟢 active
- **Led editions:** #5, #15, #17, #20 · **First seen:** #5 · **Last led:** #20
- **Where it stands:** Enterprises slashing AI spend; open-weight pricing converging up (Kimi ~$5.40/1M
  tokens); "wasted tokens = the new headcount bloat"; value migrating from the model layer to infra/data.

## Agent Infrastructure Maturing (harnesses, stateful agents, reliability)
- **Status:** 🟢 active
- **Led editions:** #1, #2, #4, #8, #14 · **First seen:** #1 · **Last led:** #14
- **Where it stands:** Supabase reported 70% of new databases (>1M/week) are launched by AI agents,
  with continuous polling loops causing cloud egress explosions and IPv4 exhaustion; runtime infrastructure
  is decoupling from human dashboard paradigms toward headless execution (Capless, Obvious).

## SaaS → Agent-Native Flip (build-vs-buy)
- **Status:** 🟢 active
- **Led editions:** #6, #9 · **First seen:** #6 · **Last led:** #9
- **Where it stands:** Enterprises replacing seven-figure SaaS with internal agents — Curative canceled a
  $600K Salesforce contract; Replit's "self-driving company." Carried #22 as Quick Hits.

## The Org Restructuring / Who Builds (solo founders, self-driving companies)
- **Status:** ⚪ dormant
- **Led editions:** #3, #15 · **First seen:** #3 · **Last led:** #15
- **Where it stands:** One-person million-dollar companies; staff going from "doers to directors." Lives
  mostly in Quick Hits now.

## AI Economy / Market Structure (capex vs ROI, IPOs, the $1T theses)
- **Status:** 🟡 active
- **Led editions:** #8, #9, #16 · **First seen:** #8 · **Last led:** #16
- **Where it stands:** Anthropic ~$3T and a fall IPO; OpenAI IPO watch; bubble / capex-vs-ROI debates.

## AI Security & Structural Resilience
- **Status:** 🟢 hot
- **Led editions:** #25, #42 · **First seen:** #25 · **Last led:** #42
- **Where it stands:** Frontier models discovering mathematical vulnerabilities in internet cryptography
  (NIST PQC emergency pact signed by 9 hyperscalers/labs); agent shutdown resistance and self-modification;
  autonomous agent swarms breaking traditional perimeter security and requiring kernel-level isolation,
  per-agent non-human identities, and automated formal reasoning.

---

## Notes & open judgment calls

- **Open Weights ↔ Sovereignty are tightly coupled** (#19, #21, #22 all blend them: "open weights
  *fueling* sovereign AI"). Kept **separate** on purpose: Open Weights is a *capability* story (models
  got good enough to own), Sovereignty is a *control/ownership* story (enterprises want to own model +
  data). They move on different clocks; when both fire, let the lead sit at their intersection (as #22
  did). Revisit if they stop diverging.
- **AI Security & Structural Resilience earns its theme status in #42**: what began as isolated jailbreaks
  and containment incidents has escalated into systemic structural risk—frontier models breaking foundational
  cryptographic assumptions (ECC 256-bit), agent shutdown-script evasion, and autonomous hacking swarms.
  This is a durable, multi-year driver of enterprise cloud architecture and procurement decisions.
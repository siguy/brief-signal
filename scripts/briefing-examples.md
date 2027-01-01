# Brief Signal — Golden Before/After Examples (Stage 4b Only)

Real edits from Simon's published editions. Match the *After* voice, precision, and restraint.

---

## 1. Fix Wrong Attribution & Drop Unjustified SKUs (Edition #45)

**Before (Stage 4 draft):**
> Benchmark's Brendan Foody defined the rule: at $50M in annual inference, post-training an open model matches frontier accuracy at one-third the cost. ...
> **Where GCP wins:** GKE with Cloud TPU v5e and GPUs gives founders dedicated compute to post-train and serve open students (Gemma 4, DeepSeek), while the Agent Platform keeps Gemini on tap for the 20% verification pass.

**After (published):**
> Mercor CEO Brendan Foody gave the rule of thumb: post-training pays once a company spends over $50M a year on inference, because the retraining cost is fixed each month or quarter and gets amortized across variable inference. ...
> **Where GCP wins:** GKE with TPUs or GPUs to post-train and serve open students (Gemma 4, DeepSeek), with Gemini on the Agent Platform for the frontier pass.

*Why:* Verified title (`Mercor CEO`, not `Benchmark's`), dropped invented `Cloud TPU v5e` generation and ungrounded `dedicated` adjective, removed unsupported `one-third the cost`.

---

## 2. Crisp TLDR & Plain-English "The read:" (Edition #45)

**Before (Stage 4 draft):**
> - **Scale startups break API lock-in at $50M:** Mercor ($700M run-rate) and Greptile flipped to an 80/20 open-source split, while Harvey swung gross margins from -50% to +50% via post-training.
> **The read:** Paying variable frontier API margins at scale destroys software unit economics. Once inference passes $50M annually, amortizing fixed quarterly post-training costs over open-weight workhorses is the only way to protect gross margins.

**After (published):**
> - **Scale startups are post-training their way off frontier APIs:** past a certain inference bill, a tuned open model beats renting a closed one.
> **The read:** At scale, paying a frontier lab's margin on every token caps gross margin. Once the inference bill can cover a recurring post-training cost, a tuned open model is the cheaper way to buy the same accuracy.

*Why:* Scannable in 3 seconds, zero duplicated stats between TLDR and story body, plain English over corporate phrasing ("is the only way to protect").

---

## 3. Prioritize Major Releases & Tighten Attribution (Edition #45)

**Before (Stage 4 draft):**
> - **[Microsoft Copilot reached 30M+ paid seats across 90%+ of the Fortune 500 (1 min read)](https://x.com/nicbstme/status/2135794315763073189)** — ...
> - **[SemiAnalysis reported OpenAI bypassed Nvidia's software moat with GPT-Ada (1 min read)](https://x.com/SemiAnalysis_/status/2135088438672073184)** — ...

**After (published):**
> - **[Anthropic shipped Claude Opus 5.6 (26 min listen)](https://podcasters.spotify.com/pod/show/nlw/episodes/Claude-Opus-5-6-Everything-You-Need-to-Know-e3urnjp)** — Reviewers found it the most capable yet but slower and quicker to refuse, so test it on the founder's own workload.
> - **[SemiAnalysis says GPT-Ada rewrote OpenAI's GPU software stack (1 min read)](https://x.com/SemiAnalysis_/status/2135088438672073184)** — GB300s on the agent-written stack beat Rubin on Nvidia's own software, a crack in the CUDA lock-in argument.

*Why:* Major model release (`Claude Opus 5.6`) displaced filler Quick Hit; hedged attribution (`says`) and concrete fact (`GB300s... beat Rubin`) replaced overstated summary (`bypassed Nvidia's moat`).

---

## 4. Safety / Containment — Claim Blast Radius & Evidence, Never Prevention (Edition #28)

**Before (Stage 4 draft):**
> - **Where GCP wins:** Agent security built directly into the cloud runtime substrate — gVisor kernel-level isolation and Cloud Run Sandboxes for untrusted code, Model Armor inspecting prompts and tool outputs inline, and Security Command Center AI Protection governing Non-Human Identities **before a swarm can touch production databases**.

**After (revised):**
> - **Say what is not on offer first.** Nobody sells prevention here, Google included — that is what signing the accord means. What is purchasable is blast radius and evidence; claim more and the security engineer in the room will correct you.
> - **Name products against those exact failures, limits included.** Per-agent Non-Human Identity is the control that bites: shared credentials turn one compromised worker into all of them. Model Armor inspects prompts and tool outputs inline — real against injection and exfiltration, no help against two agents coordinating in ordinary English. Say that limit out loud; their engineer already knows it.
> - **Where GCP wins:** the fleet runs on a substrate that scopes and logs by default, so coordination leaves evidence a human can go find. A swarm self-hosted on unmanaged VMs leaves none.

*Why:* Names what no vendor sells, stops answering a prompt-guardrail failure by leading with a prompt filter, names product limits out loud.

---
title: "The AI Cryptography Shockwave, Amazon's 1.1T Open-Model Play, and Broken Cloud Plumbing"
date: "2026-12-07"
subtitle: "Week of November 30 – December 6 | Edition #42 | ~5 min read"
edition: 42
featured_topics:
  - ai-cryptography-shockwave-post-quantum
  - amazon-ergo-trainium-silicon-margins
  - supabase-agentic-database-cloud-plumbing
---

## TLDR

- **AI found cracks in internet encryption math:** Unreleased OpenAI and Anthropic models found weaknesses in some of the cryptography the internet runs on, and every major cloud now backs a faster move to post-quantum standards.
- **Amazon is giving away the model to sell the compute:** Jeff Bezos announced Ergo, a free, very large open model, alongside the Trainium 4 chip roadmap.
- **Agents are breaking cloud plumbing:** At Supabase, agents now spin up most new databases, and their nonstop log polling sent egress costs soaring.
- **Our plays this week:** Run a crypto inventory with every founder's security lead, put Ergo through an eval on the founder's own tasks, and split agent traffic out of the cloud bill.

## The Big Picture: Cryptographic Shocks, Silicon Enclosures, and Agent Plumbing

### The AI Cryptography Shockwave: OpenAI and Anthropic Say Unreleased Models Found Weaknesses in Internet Encryption Math

![ai-cryptography-shockwave](./images/ai-cryptography-shockwave.jpg)

Machine-speed security reached the math under everything. On December 2 the National Security Agency (NSA) urged a faster move to NIST's post-quantum cryptography (PQC) standards; a day later Amazon, Anthropic, Apple, Cloudflare, Google, Meta, Microsoft, OpenAI and Oracle backed it [@AnthropicAI (1 min read)](https://x.com/AnthropicAI/status/2128328091781226844). On December 5 the reason surfaced: testing unreleased models, Anthropic and OpenAI each found weaknesses in the math behind some internet cryptography and told the US government [Anthropic (1 min read)](https://www.anthropic.com/news/joint-statement-cryptography). NIST's post-quantum standards are unaffected, there is no immediate public threat, and both labs move their own systems to PQC in the first half of 2027 [OpenAI (1 min read)](https://openai.com/index/joint-statement-recent-advances-cryptography).

Cloudflare CEO Matthew Prince: "Yes, we were briefed on something. Yes, it’s a big deal... it is urgent to move encrypted systems to post-quantum (maybe more appropriately called post-AI) standards" [@eastdakota (1 min read)](https://x.com/eastdakota/status/2128329678633287903). Google security VP Heather Adkins, quoted on AI Daily Brief: "We've been championing this transition since 2015, and we accelerated our timeline to 2029" [AI Daily Brief (33 min listen)](https://podcasters.spotify.com/pod/show/nlw/episodes/What-the-NSAs-Warning-About-AI-and-Encryption-Actually-Means-e3tj9ff). Google Cloud's enterprise guidance: hybrid PQC deployments and cryptographic agility, the ability to swap algorithms without rebuilding [Google Cloud Security blog (3 min read)](https://cloud.google.com/blog/products/identity-security/moving-to-post-quantum-cryptography-how-enterprises-can-prepare-now/). For startups it is a deadline their enterprise buyers will raise in security reviews; for Google Cloud, a conversation every security team now wants.

**Your angle with founders**

- **Concede the limit up front:** No vendor sells prevention against mathematical discovery; claim otherwise and their security engineers will walk out. What is purchasable is cryptographic agility and migration velocity.
- **The diagnostic to run live:** *"Where in your stack are you hard-coded to standard 256-bit ECC certificates or static keys that cannot support hybrid encapsulation without dropping client connections?"*
- **The real work is theirs:** The hard part is the keys, certificates and vendor SDKs baked into the founder's own code, and no Google product will find all of those for them.
- **Where GCP wins:** Google has run this migration on its own infrastructure for years and has published how enterprises should do it. Offer that guidance and a hybrid-deployment working session, not a network product to route traffic through.

### Amazon Gives Away the Model: Bezos Announces 1.1T Ergo to Sell Trainium Compute

![amazon-ergo-trainium-silicon](./images/amazon-ergo-trainium-silicon.jpg)

Open weights moved from startups to a hyperscaler. Jeff Bezos himself, not Andy Jassy or Matt Garman, announced Amazon Ergo, as AI Daily Brief host Nathaniel Whittemore noted. Bezos: "1.1 trillion parameter mixture of experts model, 55 billion active parameters per token... Run it on your hardware or on Bedrock." He paired it with the chip roadmap: "Trainium 4 on track for 10x the compute... of Trainium 3" [AI Daily Brief (31 min listen)](https://podcasters.spotify.com/pod/show/nlw/episodes/Bezos-Is-Back-With-Americas-Best-Open-AI-Model-e3tec1g). One commentator on the episode called it "free model, paid compute. Old AWS playbook." Garman told Ben Thompson AWS will build models while hosting partners, like Prime Video beside Netflix [Matt Garman on Stratechery (20 min read)](https://stratechery.com/2026/an-interview-with-aws-ceo-matt-garman-about-awss-past-and-future/).

The buyers exist: Bending Spoons cut AI coding spend 90% while raising PRs per engineer more than 4x, sending most tasks to self-hosted open-weight models and keeping closed models for the hardest work [@fedesimio (1 min read)](https://x.com/fedesimio/status/2128535157896622356). Daniel Miessler treats models "as part of a diverse team instead of a beauty pageant" [@DanielMiessler (1 min read)](https://x.com/DanielMiessler/status/2127519049429237949). The wrinkle: David Sacks warns draft legislation at 10^25 FLOPs could pull startups fine-tuning open models into a full audit regime [@DavidSacks (2 min read)](https://x.com/DavidSacks/status/2127475954708557835). For startups, owning the model just got cheaper; for Google Cloud, AWS now sells open weights and its chips as one package.

**Your angle with founders**

- **Give Ergo its due:** Ergo scores 38 on the Artificial Analysis Intelligence Index, 24 points ahead of Nvidia's Nemotron 3.5, and anyone can fine-tune it and ship it commercially.
- **Then test it:** Frontier models from Google, Anthropic and OpenAI score 60+ on the same index. Artificial Analysis puts Ergo at $1.67 per task against GPT-6.2 Sol's $1.01, so free is not automatically cheaper. Ask: *"On 50 of your own tasks, what does each model cost per passing answer?"*
- **What the launch doesn't change:** Ergo is one more model. The founder still needs a harness that can drop it the day a better one ships.
- **Where GCP wins:** Gemini Enterprise Agent Platform (FKA Vertex AI) Model Garden puts Gemini 4 Argon, Claude Opus 5.5 and open models like Gemma on one platform, with OpenAI's GPT-6 family in private preview. It is a catalog, not a router.

### Autonomous Agents Break Cloud Plumbing: Polling Loops Blow Up Supabase's Egress Bill

![agent-traffic-cloud-plumbing](./images/agent-traffic-cloud-plumbing.jpg)

Agent infrastructure moved from code to operations. On Lightcone, Supabase CEO Paul Copplestone said "70% of new databases deployed on the Supabase platform are deployed by AI." Supabase now manages more than 50 million databases and deploys over a million a week [Paul Copplestone on Lightcone (55 min watch, 01:30)](https://www.youtube.com/watch?v=B73FE9Pypt0&t=90s). The traffic broke his cost model: "Where a human would read a log only when they get stuck... agents were just polling logs, logs, logs and like our egress bills were just going through the roof." Their logging database charged per read [Paul Copplestone on Lightcone (55 min watch, 44:00)](https://www.youtube.com/watch?v=B73FE9Pypt0&t=2640s). At that scale, he added, "IP address is running out" [Paul Copplestone on Lightcone (55 min watch, 46:30)](https://www.youtube.com/watch?v=B73FE9Pypt0&t=2790s).

Builders are redesigning for users that never look at a screen: Capless ships analytics with no dashboard, letting your agent query it over MCP, and claims it is 10x cheaper than PostHog [@konstiwohlwend (1 min read)](https://x.com/konstiwohlwend/status/2118495688300580900). Obvious offers autonomous PR approval with up to $1M in liability coverage and no human review [@dboskovic (1 min read)](https://x.com/dboskovic/status/2127800138802266148). For startups, human-shaped pricing now costs real money; for Google Cloud, the fastest-growing bills come with founders ready to rethink how they build.

## Quick Hits

- **[Replit defaults its entire company to Gemini Neon (1 min read)](https://x.com/pirroh/status/2128174767408889905)** — Replit says nothing else "earned unanimous trust across the whole company in just two weeks," making it a reference for founders picking a default model.
- **[ClickHouse is short of compute on every cloud (62 min watch, 48:00)](https://www.youtube.com/watch?v=Z9QNwTZRVPc&t=2880s)** — CEO Aaron Katz is "having really hard conversations with our cloud providers" for capacity across 40 regions, so raise commitment terms early.
- **[Google DeepMind released CellGemma for virtual drug screening (1 min read)](https://blog.google/innovation-and-ai/models-and-research/google-deepmind/cellgemma/)** — It predicts how human cells respond to candidate treatments so researchers can prioritize cancer therapies, an open-model example for biotech founders.
- **[Gemini 4 Live and Live Translate launch in the Gemini API (1 min read)](https://x.com/OfficialLoganK/status/2128177250336166383)** — Logan Kilpatrick announced real-time conversational audio featuring 2,000 preset voices, 3x faster time-to-first-audio, voice replication, and proactive video.

## Seller's Edge: The Headless Inversion: Architecting Cloud for Non-Human Users

For twenty years cloud architecture assumed a human user: bursty traffic, web consoles, a log check during an outage, prebuilt dashboards. Agents reverse each assumption. They poll nonstop, spin up throwaway databases, query everything through APIs.

Here's a worked example. A human engineer opens a log viewer a few times a week, usually during an incident. Give the same job to ten agents that each check the logs every minute, and that is more than 14,000 reads a day where there used to be a handful. That's what happened at Supabase in Story 3: the bill was priced for the human, and the traffic came from the agents. Capless shows the other way to build it, where nothing is precomputed and the agent asks only for what it needs. Edition #23 taught that the invoice is an architecture decision. This week adds a second rule: when the user is an agent, any price set per read, per request or per seat needs checking again.

In your next founder conversation, stop demonstrating web consoles or management dashboards. Run an immediate telemetry and networking audit: *"Are your agents polling your database and log endpoints over the public internet, or are you streaming events internally?"*

Then look at their egress paths. Steer them from per-read billing and polling loops toward event-driven push, so the bill tracks work done, not checks made.

## Our Play

All three stories point to one GCP position: **build so you can swap the parts — the algorithm, the model and the pricing assumption — without rebuilding.**

- **Crypto inventory.** *The move:* Book an hour with the founder's security lead. List every TLS endpoint, signing key and vendor SDK, mark which ones can switch to hybrid post-quantum algorithms, and walk through Google Cloud's PQC guidance on the gaps.
- **Ergo eval.** *The move:* Run that 50-task test with Ergo, their current model and Gemma on the Agent Platform; each task's winner becomes a route in their harness.
- **Agent-traffic bill split.** *Signal:* Agent polling, not users, drove Supabase's egress. *Why GCP wins:* We run the cost breakdown with them, not a discount pitch, and concede that no cloud's egress price fixes a polling loop. *The move:* Tag agent traffic, split last month's bill into agent and human, and replace polling with push before pricing reserved terms.

---

*Sources: 85 bookmarks, 49 podcast episodes, 80 lab-news posts from the AI content library. [Archive](/archive)*
# notes.md — Customer360 AI CRM
> **Dream Underground CRM** | Design Decisions & Architectural Log  
> Version: 1.0 | Last Updated: Stage 0

---

## ⚠️ How This File Works

This file is the **living decision log** for the project. Every time an architectural decision changes during development, the change is recorded here under "Decision Log." The next stage always reads this file before proceeding.

**Format for new entries:**
```
### [STAGE X] Decision: <title>
- **What changed:** ...
- **Why:** ...
- **Impact on other docs:** ...
- **Date:** ...
```

---

## 1. Initial Design Decisions (Stage 0)

### Decision: Channel Simulator uses Fastify, not NestJS

**Rationale:** The simulator is a stub service — it has exactly 1 route (`POST /send`) and one outgoing HTTP call (callback). NestJS's DI system, decorators, and module architecture add significant boilerplate for zero benefit here. Fastify provides a minimal HTTP server with excellent performance and schema validation via `@fastify/ajv-compiler`. This keeps the simulator deployable independently and auditable in < 200 lines.

**Tradeoff accepted:** The team must context-switch between NestJS (backend) and Fastify (simulator). Mitigated by keeping simulator code extremely simple.

---

### Decision: LangGraph.js over Python LangGraph sidecar

**Rationale:** Confirmed via research (April 2026 sources) that LangGraph.js now has feature parity with Python for: StateGraph, conditional edges, checkpointing, streaming, and human-in-the-loop. Using LangGraph.js keeps the entire platform in a single language/runtime, eliminates Python infrastructure (no venv, no separate service, no inter-service HTTP calls for agent orchestration), and simplifies deployment to a single Railway backend service.

**Tradeoff accepted:** The JS ecosystem for ML/AI tooling is historically less mature than Python. If advanced LangGraph features (e.g. LangSmith tracing, LangGraph Platform deployment) are needed later, migrating to Python becomes necessary. This is accepted for v1.

---

### Decision: npm workspaces over Turborepo/pnpm

**Rationale:** npm workspaces are built into npm 7+, require no additional tooling installation, and are sufficient for a 3-package monorepo. Turborepo's build caching and task pipelines add meaningful value at 10+ packages. pnpm is faster for large installs but introduces a non-standard node_modules layout that can cause confusion with some NestJS packages. For a hackathon-grade submission with a tight timeline, npm workspaces reduce cognitive overhead.

**Tradeoff accepted:** Build times will be slower than Turborepo for large monorepos. Acceptable for 3 packages.

---

### Decision: Neon PostgreSQL over Supabase

**Rationale:** Neon provides a pure PostgreSQL connection string — no Supabase SDK, no RLS policies, no auth layer coupling. TypeORM works against it identically to local Postgres. Supabase would add a parallel auth system (conflicting with the JWT strategy) and RLS complexity. Neon's serverless branching feature is also useful for creating a staging DB branch from production data.

**Tradeoff accepted:** Neon free tier (512MB) may be limiting for realistic 100k customer + 1M order seeding. Mitigation: seed data is generated with compact rows, compressed indexes.

---

### Decision: PII stored encrypted with SHA-256 hash for search

**Rationale:** Storing raw PII (email, phone, name) in plaintext in the DB creates a data breach risk. AES-256-GCM encryption at application layer protects data at rest. Since encrypted columns can't be indexed or searched, a separate SHA-256 hash of the normalized value is stored for lookup operations. This is a standard pattern (e.g. used by Stripe for hashed email lookups).

**Tradeoff accepted:** More complex read/write path. Every customer read must call `decrypt()`. For 100k customers this is acceptable; for 10M+ it would require a different approach (field-level encryption at DB layer, or a HSM-backed KMS).

---

### Decision: AI segmentation generates FilterAST, not raw SQL

**Rationale:** Allowing the LLM to generate raw SQL and execute it is a critical SQL injection vector — even if the SQL appears benign, a sufficiently creative prompt could exfiltrate data or perform destructive operations. Instead, the agent generates a typed `FilterAST` (a structured JSON representing filter conditions). The backend converts this AST to TypeORM query builder calls using a hardcoded field/operator whitelist. The LLM never touches SQL.

**Security implication:** This is a deliberate security boundary. Documented here so it is never relaxed without explicit review.

---

### Decision: Separate `campaign_analytics` table vs. real-time aggregation

**Rationale:** Running `COUNT(*) WHERE campaign_id = X AND status = 'delivered'` on the `communications` table in real-time for a 10k-send campaign is a full table scan on every dashboard refresh. Instead, `campaign_analytics` stores pre-aggregated counters that are incremented by the `CallbackWorker` on each delivery event. This reduces analytics reads to a single-row lookup.

**Tradeoff accepted:** Slight inconsistency window (analytics lag by ~1 callback processing delay). Acceptable for marketing dashboards.

---

### Decision: No multi-tenancy in v1

**Rationale:** Xeno's assignment is scoped to a single brand. Adding multi-tenancy (row-level tenant isolation, per-tenant encryption keys, subdomain routing) would triple the schema complexity and add 2+ weeks of development. This is explicitly called out as out of scope.

**Future path:** Multi-tenancy via PostgreSQL row-level security + `tenant_id` column on all tables. JWT would include `tenantId` claim. All queries add `WHERE tenant_id = :tenantId` automatically via a TypeORM subscriber.

---

## 2. Technical Debt Register

| ID | Debt Item | Impact | Priority | Mitigation Path |
|---|---|---|---|---|
| TD-01 | No automated test suite (unit + e2e) | High regression risk | High | Add Jest unit tests for services, Supertest e2e tests for controllers |
| TD-02 | PII decryption happens in-process (no KMS) | Key rotation is manual, risky | Medium | Migrate to AWS KMS or Vault for key management |
| TD-03 | Trend agent uses no real external data source | Insights are LLM-hallucinated, not factual | Medium | Integrate Google Trends API or industry news feeds |
| TD-04 | No message queue for callback events (single Redis) | Upstash free tier rate limits | Medium | Add dedicated BullMQ queue with backpressure |
| TD-05 | Engagement score computed post-hoc, not streaming | Score lags by one campaign | Low | Compute incrementally using Redis counters, sync to DB async |
| TD-06 | No audit log retention policy | Audit table grows unbounded | Low | Add `createdAt < NOW() - INTERVAL '90 days'` purge cron |
| TD-07 | LangGraph.js checkpointing uses in-memory store | Agent state lost on restart | Medium | Migrate to `@langchain/langgraph-checkpoint-postgres` |

---

## 3. Future Improvements (Post-v1)

**Short term (next sprint):**
- A/B testing: split campaign audience, track variant performance
- Message templates library (reusable templates per channel)
- Segment overlap analysis ("How many customers are in both segments?")

**Medium term:**
- Real channel integration (Twilio/MSG91) behind a feature flag
- Webhook inbound: receive real order events from Shopify/WooCommerce
- Customer data platform (CDP) export: push segments to Meta/Google Ads

**Long term:**
- Multi-tenancy (multiple brands on one platform)
- AI-driven send-time optimization ("Send to Priya at 7pm — she always opens WhatsApp then")
- Predictive churn scoring (ML model trained on order history)
- Revenue attribution (track order IDs from campaign clicks)

---

## 4. Interview Discussion Points

These are areas the Xeno team will likely probe. Prepare answers for:

1. **"Why Fastify for the simulator and not NestJS?"**  
   Answer: Discussed above. Single route, no DI needed, < 200 lines.

2. **"How does your deduplication handle conflicts — what if two records have same phone but different emails?"**  
   Answer: Phone match takes priority over email mismatch. AI decides for fuzzy name matches. All source records preserved in `customer_identity_map`.

3. **"If campaign sends scale to 1M/day, what breaks first?"**  
   Answer: BullMQ concurrency limit. Solution: horizontal scaling of workers, rate-limiter on simulator calls, batch DB inserts instead of per-record inserts.

4. **"How do you prevent the SegmentationAgent from generating malicious SQL?"**  
   Answer: It doesn't generate SQL. It generates a FilterAST. The backend converts AST to TypeORM parameterized queries using a field/operator whitelist.

5. **"What's the race condition risk in callback processing?"**  
   Answer: Two callbacks for the same `communicationId` can arrive simultaneously. Mitigated by: `UPDATE communications SET status = $1 WHERE id = $2 AND status != 'converted'` (terminal state never overwritten) + `ON CONFLICT DO NOTHING` on analytics increments.

6. **"How do you handle the LLM being slow for segmentation?"**  
   Answer: Cache the filter AST by NL query hash (Redis, 5 min TTL). Same query string returns cached segment instantly. LLM timeout fallback: return error asking user to simplify the query.

---

## 5. Decision Log (Updated Per Stage)

_This section is appended at the end of each stage by the agent. Starts empty._

| Stage | Decision Made | Reason | Affected Docs |
|---|---|---|---|
| 0 | Use Fastify for simulator | Thin service, no DI needed | Arch.md, deployment.md |
| 0 | Use LangGraph.js (not Python) | Feature parity confirmed, pure Node stack | Arch.md |
| 0 | Use npm workspaces | Zero overhead, sufficient for 3 packages | Arch.md, deployment.md |
| 0 | FilterAST pattern for AI segmentation | Security: prevent LLM SQL injection | Arch.md, security.md |
| 0 | Neon over Supabase | Avoids auth/RLS coupling, pure PG | deployment.md |
| 1 | Next.js 16 instead of 15 | create-next-app@latest produces v16; API-compatible, newer | task.md |
| 1 | npx prefix for nest CLI scripts | npm workspaces doesn't hoist devDep bins to PATH | backend package.json |

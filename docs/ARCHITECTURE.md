# Architecture

This document records confirmed decisions and proposed directions. Labels distinguish the two: **[Confirmed]** means agreed and in effect; **[Proposed]** means designed but not yet implemented.

---

## Frontend — [Confirmed]

- **Astro** with TypeScript for the application shell and content pages.
- **Three.js** with custom GLSL shaders for the particle-based landing-page globe.
- **MapLibre GL JS** for geographic exploration and data layers.
- Charting library to be selected when time-series views are implemented.
- Build output is static HTML/JS; no server-side rendering in the frontend.

---

## Backend — [Proposed, Milestone 2A]

### Project layout

```
backend/
└── tradescope/            # Django project root
    ├── settings/
    │   ├── base.py        # Shared settings
    │   ├── local.py       # Development overrides (not committed)
    │   └── production.py  # Production overrides (not committed)
    ├── urls.py
    ├── wsgi.py
    └── asgi.py

    # Django applications
    ├── economies/         # Economy registry, subregions
    ├── trade/             # TradeObservation, ProductClassification, TradePartnerReference
    ├── sources/           # DataSource, DatasetRelease
    └── ingestion/         # IngestionRun, Celery tasks, Comtrade client
```

### Application responsibilities

| App | Models | Responsibilities |
|---|---|---|
| `economies` | `Economy` | Registry of APAC economies; seeded from frontend `apacEconomies.ts` |
| `trade` | `TradeObservation`, `ProductClassification`, `TradePartnerReference` | Core fact table and classification/partner references |
| `sources` | `DataSource`, `DatasetRelease` | Provider registry, licence metadata, dataset-level publication tracking |
| `ingestion` | `IngestionRun` | Celery tasks; Comtrade API client; rate-limit management; error handling |

### Technology choices

| Component | Choice | Rationale |
|---|---|---|
| Web framework | Django + Django REST Framework | Stated in project requirements; mature ORM; strong PostGIS support |
| Database | PostgreSQL with PostGIS extension | Spatial queries for future geography features; robust DECIMAL support |
| Background tasks | Celery with Redis broker | Standard Django background-task stack; supports rate-limited API ingestion |
| Config management | python-decouple | Environment-variable-based config; `.env` file for local dev; never committed |
| API versioning | URL namespace: `/api/v1/` | Simple and explicit; version bump is a new URL prefix |
| Container | Docker Compose for local dev | Services: `app` (Django), `db` (postgres+postgis), `redis`, `celery` |

**Package versions:** Specific pinned versions will be chosen during implementation, based on tested compatibility between Django, DRF, Celery, and the PostGIS extension available in the target PostgreSQL image. No arbitrary versions are locked here at architecture stage.

### API design principles

- RESTful, JSON-only responses.
- Every response that includes trade data must include a `source_attribution` field in the response envelope.
- Pagination on all list endpoints (cursor-based for large observation queries).
- `observation_status` is returned on every trade observation, distinguishing `reported`, `estimate`, `derived`, and `placeholder`.
- `balance` appears only in computed responses, never as a raw stored flow. Computed balance responses carry `observation_status: "derived"`.
- Transport and trade endpoints are under separate URL prefixes (`/api/v1/trade/` and `/api/v1/transport/`) and must not share serialiser logic.

### Background ingestion architecture

```
Celery Beat (scheduler)
    └── triggers IngestionTask(reporter_id, period, flow_codes, cl_code)
            ├── Checks /getDA for data availability
            ├── Creates IngestionRun record (status=running)
            ├── Calls Comtrade authenticated API
            ├── Validates response schema
            ├── Upserts TradeObservation rows
            ├── Updates IngestionRun (status=completed, records_stored=N)
            └── On failure: sets status=failed, writes error_detail
```

Rate-limit enforcement: a Celery rate-limit decorator or Redis token bucket enforces 1 call/second for the free tier, 5/second for Premium. The rate limit value is read from environment config, not hardcoded.

### Environment variables (required)

| Variable | Description | Default |
|---|---|---|
| `DJANGO_SECRET_KEY` | Django `SECRET_KEY` | None (required) |
| `DJANGO_DEBUG` | `True`/`False` | `False` |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated hosts | `localhost` |
| `DATABASE_URL` | PostgreSQL DSN | None (required) |
| `REDIS_URL` | Redis DSN | `redis://localhost:6379/0` |
| `COMTRADE_API_KEY` | UN Comtrade subscription key | None (required for ingestion) |
| `COMTRADE_RATE_LIMIT` | Calls/second | `1` |
| `COMTRADE_CALLS_PER_DAY` | Daily budget | `500` |

None of these may appear in source code or in any file tracked by git.

---

## Data pipeline — [Proposed]

```
1. Discover availability   GET /getDA/C/A/HS → DatasetRelease pre-check
2. Fetch metadata          GET /getMetadata/C/A/HS → store valuation/currency notes
3. Fetch trade data        GET /data/v1/C/A/HS (authenticated) → paginated if needed
4. Validate schema         Check required fields, type coercion, flow_code whitelist
5. Classify partners       Look up / create TradePartnerReference rows
6. Upsert observations     ON CONFLICT DO UPDATE on unique constraint
7. Mark run complete       IngestionRun.status = completed
8. Expose via API          DRF serialiser → /api/v1/trade/observations/
```

---

## Key architectural boundaries

**Trade statistics and transport observations must remain separate.** They answer different questions, come from different sources, and must never imply a causal relationship. This is enforced by:
- Separate database tables (trade vs. future transport).
- Separate API endpoint namespaces.
- Separate serialisers with no shared base class.
- `TransportMovementObservation.cargoInferenceProhibited: true` enforced in the frontend type system.

**Balance is derived, not stored.** The `TradeObservation` table has a CHECK constraint prohibiting `flow_code = 'balance'`. Serialisers that return a balance figure must set `observation_status = 'derived'`.

---

## Quality requirements — [Confirmed direction]

- Reproducible ingestion: `IngestionRun` records every fetch with timestamps and counts.
- Explicit provenance: every `TradeObservation` carries `source_id`, `dataset_release_id`, `retrieved_at`.
- Tests required for: classification mapping, balance derivation, flow-code validation, rate-limit logic, upsert idempotency.
- Rate limiting, retries with exponential back-off, and graceful handling of Comtrade outages.
- No secrets in source code, logs, or API responses.
- Linting (Ruff) and type checking (mypy or pyright) on all Python code.

---

## CI — [Proposed, Milestone 2A]

See `docs/PROJECT_OVERVIEW.md` for the full CI pipeline specification. Summary:

- Frontend: Astro type-check and build.
- Earth dataset: validation script.
- Python: Ruff lint, Django system checks, pytest.
- Secrets: no secrets in environment; `COMTRADE_API_KEY` injected as a GitHub Actions secret and never logged.

---

## Open decisions

| Decision | Options | Status |
|---|---|---|
| Revised dataset handling | Overwrite / append / soft-delete | Undecided — needed before first ingestion |
| Extended flow codes (MIP, XIP, etc.) | Store or skip | Deferred to post-pilot |
| Tariffline scope | Chapter-level only vs. 6-digit subheadings | Deferred to post-pilot |
| PostGIS geometry on Economy | Centroid column in `Economy` vs. separate table | Deferred to MVP |
| `partner2Code` storage | Store or skip | Deferred to tariffline scope decision |

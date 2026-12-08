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
| `economies` | `Economy` | Registry of APAC economies with PostGIS `PointField(srid=4326)` centroid; seeded from frontend `apacEconomies.ts` (detailed boundaries kept separate) |
| `trade` | `TradeObservation`, `ProductClassification`, `TradePartnerReference` | Core fact table (including nullable `partner2_id`) and classification/partner references |
| `sources` | `DataSource`, `DatasetRelease` | Provider registry, licence metadata, immutable append-only dataset release ledger |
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
- **Immutable release selection:** API queries default to the latest `accepted` `DatasetRelease` per logical dataset, while supporting explicit release selection (e.g. `?release_id=<id>`) so historical/revised releases remain queryable.
- **Flow exposure:** Storage preserves original source flow codes (and permits future source codes), while the API initially exposes `M`, `X`, `RX`, and `RM`.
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

Rate-limit enforcement: a Celery rate-limit decorator or Redis token bucket enforces 1 call/second for the free tier, 5/second if ever upgraded. Start on the UN Comtrade free tier (500 calls/day, 1 call/second) and upgrade only when measured usage justifies it. The rate limit value is read from environment config, not hardcoded.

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
1. Discover availability   GET /getDA/C/A/HS → compare checksum/last_released against latest accepted DatasetRelease
2. Create release/run      Insert IngestionRun (running) + new immutable DatasetRelease (pending) if new/revised
3. Fetch metadata          GET /getMetadata/C/A/HS → store valuation/currency notes
4. Fetch trade data        GET /data/v1/C/A/HS (authenticated) → paginated if needed
5. Validate schema         Check required fields, type coercion, prohibit flow_code='balance'
6. Classify partners       Look up / create TradePartnerReference rows (partner_id + nullable partner2_id)
7. Insert observations     Append rows tied to new dataset_release_id (idempotent within release; never overwrite prior releases)
8. Finalise release & run  Promote DatasetRelease to accepted; mark IngestionRun completed
9. Expose via API          DRF serialiser → /api/v1/trade/observations/ (latest accepted release by default; explicit release supported)
```

---

## Key architectural boundaries

**Trade statistics and transport observations must remain separate.** They answer different questions, come from different sources, and must never imply a causal relationship. This is enforced by:
- Separate database tables (trade vs. future transport).
- Separate API endpoint namespaces.
- Separate serialisers with no shared base class.
- `TransportMovementObservation.cargoInferenceProhibited: true` enforced in the frontend type system.

**Balance is derived, not stored.** The `TradeObservation` table has a CHECK constraint prohibiting `flow_code = 'balance'` while preserving original and future source flow codes. Public API endpoints initially expose `M`, `X`, `RX`, and `RM`, and serialisers returning a derived `balance` figure must set `observation_status = 'derived'`.

---

## Quality requirements — [Confirmed direction]

- Reproducible ingestion: `IngestionRun` records every fetch with timestamps and counts, and `DatasetRelease` versions are immutable and append-only.
- Explicit provenance: every `TradeObservation` retains `source_id`, `dataset_release_id`, `product_id`, `cl_code`, `is_original_classification`, `flow_code`, `retrieved_at`, and `ingestion_run_id` (`NOT NULL`).
- Tests required for: classification mapping, balance derivation, flow-code validation, rate-limit logic, upsert idempotency.
- Rate limiting, retries with exponential back-off, and graceful handling of Comtrade outages.
- No secrets in source code, logs, or API responses.
- Linting (Ruff) and type checking (mypy or pyright) on all Python code.

---

## CI — [Proposed, Milestone 2A]

See `docs/CI_AND_SECRETS.md` and `.github/workflows/ci.yml` for the full CI pipeline specification. Summary:

- Frontend (`frontend-check`, `earth-validate`): Astro type-check, static build, and Earth dataset validation using `frontend/.node-version`.
- Backend (`python-lint`, `python-test`, `django-check`): Ruff lint, pytest unit tests, and Django system checks — gated via `needs.backend-presence.outputs.ready == 'true'` until Milestone 2B scaffolds `backend/.python-version`, `backend/requirements/*.txt`, and `backend/manage.py`.
- Secrets: no secrets in CI; `COMTRADE_API_KEY` is never referenced in `.github/workflows/ci.yml`.

---

## Confirmed Milestone 2A decisions & deferred scope

| Decision | Resolution | Status |
|---|---|---|
| Revised dataset handling | Immutable, append-only `DatasetRelease`; release-aware observation uniqueness; API defaults to latest `accepted` release with explicit release selection | Confirmed |
| Flow codes | Preserve original Comtrade flow codes (allow future codes); never store `balance`; initially expose `M`, `X`, `RX`, `RM` | Confirmed |
| `partner2Code` storage | Nullable `partner2_id` FK referencing `TradePartnerReference` on `TradeObservation` | Confirmed |
| PostGIS geometry on `Economy` | Store centroid as PostGIS `PointField(srid=4326)`; detailed boundaries remain separate | Confirmed |
| Pilot HS granularity | Chapter-level (2-digit) HS data for pilot; HS-6 tariffline ingestion deferred | Confirmed |
| Comtrade API tier | Start on free tier; upgrade only when measured usage justifies it | Confirmed |
| Observation provenance | Retain `source_id`, `dataset_release_id`, `product_id`, `cl_code`, `is_original_classification`, `flow_code`, `retrieved_at`, `ingestion_run_id` (`NOT NULL`) | Confirmed |

# CI and Secret Management

**Status:** Proposed — Milestone 2A. Workflow file is at `.github/workflows/ci.yml`.

---

## CI pipeline

The CI pipeline runs on every push to `feat/**` branches and on pull requests targeting `main`. All jobs run in parallel except where explicit dependencies exist.

| Job | Trigger | What it checks |
|---|---|---|
| `frontend-check` | All pushes | `astro check` (TypeScript type correctness) + `astro build` (output builds without error) |
| `earth-validate` | All pushes | `validate-earth-points.mjs` (earth dataset binary integrity) |
| `python-lint` | All pushes | Ruff checks all Python in `backend/` |
| `python-test` | All pushes | pytest against SQLite in-memory database; no network; no API keys |
| `django-check` | All pushes | `python manage.py check` (Django configuration and model checks) |

No CI job calls external APIs. No CI job requires or uses `COMTRADE_API_KEY`.

---

## Secret management

### GitHub Actions secrets

| Secret name | Description | Where used |
|---|---|---|
| `COMTRADE_API_KEY` | UN Comtrade subscription key | Ingestion workflow only (not in CI) |

**Rules:**
- Secrets are set in the repository's GitHub Actions secrets settings.
- Secrets are injected as environment variables at job run time only.
- No secret value is ever echoed, printed, or logged.
- No secret value appears in any file tracked by git.
- CI jobs (`ci.yml`) do not reference `COMTRADE_API_KEY`.

### Local development

Create a `backend/.env` file (never committed — already in `.gitignore`):

```env
DJANGO_SECRET_KEY=generate-a-new-one-locally
DJANGO_DEBUG=True
DATABASE_URL=postgres://tradescope:tradescope@localhost:5432/tradescope
REDIS_URL=redis://localhost:6379/0
COMTRADE_API_KEY=your-key-here
COMTRADE_RATE_LIMIT=1
COMTRADE_CALLS_PER_DAY=500
```

The backend reads all configuration via `python-decouple`, which loads from `.env` in development and from real environment variables in production.

### Production

In production, inject all required variables as environment variables from your platform's secret store (e.g. AWS Secrets Manager, Fly.io secrets, Render environment variables). Do not use a `.env` file on a production host.

### Variables that must never be in source code

- `DJANGO_SECRET_KEY`
- `COMTRADE_API_KEY`
- `DATABASE_URL` (contains password)
- Any future provider keys (AIS, ADS-B, etc.)

---

## Node.js and Python version pinning

The CI workflow reads versions from:
- `frontend/.node-version` — Node.js version for the frontend jobs
- `backend/.python-version` — Python version for the backend jobs

Both files must be created during Milestone 2B when the backend is scaffolded. They pin the exact version used so CI and local environments match.

---

## Requirements file structure (proposed)

```
backend/requirements/
├── base.txt      # Production dependencies (Django, DRF, psycopg2, Celery, etc.)
├── local.txt     # Includes base.txt; adds development tools
├── test.txt      # Includes base.txt; adds pytest, pytest-django, factory-boy
└── ci.txt        # Alias for test.txt (or test.txt itself)
```

No arbitrary package versions are pinned here at architecture stage. Versions will be pinned with justification during Milestone 2B scaffolding.

---

## Testing strategy

| Layer | Framework | Scope |
|---|---|---|
| Unit: data model | pytest + pytest-django | Model validation, CHECK constraints, unique constraint enforcement, balance prohibition |
| Unit: ingestion | pytest + responses | Comtrade API client with mocked HTTP responses; rate-limit logic; upsert idempotency |
| Unit: serialisers | pytest + pytest-django | Balance derivation; `observation_status` field; attribution field presence |
| Unit: classification | pytest | HS revision code parsing; flow code whitelisting |
| Integration | pytest-django + TestDatabase | End-to-end ingestion task against test DB (no live API calls) |

Tests must not make live HTTP calls. Mock Comtrade responses using saved example payloads from the API documentation.

A `conftest.py` fixture provides standard test data: one `Economy`, one `TradePartnerReference` for World (code 0), one `ProductClassification` (HS 2022, chapter 85), and one `DataSource`.

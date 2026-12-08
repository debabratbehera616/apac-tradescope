# Project Overview

## Mission

Make Asia-Pacific trade relationships and logistics context easier to understand through transparent, source-labelled data and interactive visual exploration.

---

## Core user questions

- What does a country export and import?
- Who are its major trade partners?
- Which product groups dominate a bilateral relationship?
- How have trade values and quantities changed over time?
- What is the trade balance?
- What transport information is actually available from reliable sources?

---

## Product areas

1. **Trade Observatory:** country, partner, product, and time-period exploration.
2. **Commodity Explorer:** HS-based product groupings and trade rankings.
3. **Economy Profiles:** macroeconomic indicators and trade context.
4. **Transport Context:** reported transport-mode statistics where available.
5. **Movement Layers:** separately sourced vessel and aircraft position observations, subject to provider access and licensing. Out of scope until a confirmed provider and licence are in place.

---

## Development status

| Milestone | Status | Description |
|---|---|---|
| 1 — Frontend Foundation | ✅ Complete | Astro shell, particle-globe, `/explore` module scaffold, type contracts, 13-economy registry, 8 HS chapters |
| 2A — Data Foundation | 🔄 In progress | UN Comtrade validation, relational data model, Django architecture, documentation |
| 2B — Backend Implementation | 📋 Planned | Django project scaffold, database migrations, ingestion pipeline |
| 3 — Live Data | 📋 Planned | Pilot ingestion: Japan, Australia, Singapore × 2021–2022 × HS chapters |

---

## Data integrity principles

**These principles apply to all code, data, documentation, and UI copy.**

1. **Report periods, not real-time.** Official trade datasets are published periodically and may be revised. Every observation must display its reporting period and retrieval timestamp.

2. **Source attribution is mandatory.** Every trade observation carries its source name, URL, and attribution text. These appear in API responses and in UI data labels.

3. **Balance is derived.** Trade balance is computed from stored export and import rows at query time. It is never stored as a raw source flow. Computed balance values carry `observationStatus: 'derived'`.

4. **Transport and trade are separate.** AIS and ADS-B observations describe reported or received vehicle positions. They do not independently establish cargo identity, cargo quantity, shipment value, or the commercial relationship behind a movement. Separate database tables, API endpoints, and UI layers enforce this.

5. **Distinguish observation types.** Every observation carries a status: `reported` (as the source published it), `estimate` (UN or other agency estimate), `derived` (computed from other stored values), or `placeholder` (UI scaffolding; no real data).

6. **Never publish secrets.** API keys, database credentials, and private datasets must never appear in source code, committed files, frontend environment variables, or logs.

7. **Respect provider terms.** Rate limits, attribution requirements, and redistribution restrictions of every data provider must be respected. Do not publish or redistribute raw data in ways that replicate a provider's commercial offering.

---

## Initial scope

Pilot ingestion: Japan, Australia, Singapore for 2021 and 2022, annual frequency, 8 HS 2022 chapters, world aggregate partner.

This scope was chosen because:
- All three are consistent Comtrade reporters with confirmed data availability.
- They span three different subregions (East Asia, Oceania, Southeast Asia).
- Singapore's significant re-export flows will exercise re-export handling in a subsequent increment.
- The 8 chapters match the existing frontend `hsClassifications.ts` reference data.
- The expected call count (~102) fits within the free-tier API budget (start on free tier; upgrade only when measured usage justifies it).

Expand coverage only after the ingestion pipeline, data quality checks, and API endpoints are validated against this pilot.

---

## CI and secret management

GitHub Actions runs on pushes to `feat/**` and `main`, and on pull requests targeting `main` (see `docs/CI_AND_SECRETS.md` and `.github/workflows/ci.yml`):

| Check | Scope | Status |
|---|---|---|
| `npm run check` | Frontend type correctness (`astro check`) | Active (`frontend/.node-version`) |
| `npm run build` | Frontend static build (`astro build`) | Active (`frontend/.node-version`) |
| `npm run earth:validate` | `frontend/scripts/validate-earth-points.mjs` | Active (`frontend/.node-version`) |
| `ruff check backend/` | Python linting | Gated until Milestone 2B backend scaffold |
| `pytest backend/` | Python unit tests (`sqlite:///:memory:`; integration tests move to PostgreSQL 15+ / PostGIS in 2B) | Gated until Milestone 2B backend scaffold |
| `python manage.py check` | Django system checks (`--fail-level ERROR` on `--deploy`) | Gated until Milestone 2B backend scaffold |

`COMTRADE_API_KEY` is stored as a GitHub Actions repository secret and injected into ingestion jobs only. It is never referenced in `ci.yml`, logged, echoed, or included in build artifacts.

---

## Repository structure

```
apac-tradescope/
├── docs/
│   ├── ARCHITECTURE.md
│   ├── BACKEND_DATA_MODEL.md     ← Milestone 2A
│   ├── CI_AND_SECRETS.md         ← Milestone 2A
│   ├── COMTRADE_FIELD_MAPPING.md ← Milestone 2A
│   ├── DATA_SOURCES.md
│   ├── PROJECT_OVERVIEW.md
│   └── UI_UX_GUIDELINES.md
├── frontend/                     # Astro web application (Milestone 1 complete)
├── backend/                      # Django REST API (Milestone 2B: planned)
├── data/                         # Data contracts, ingestion metadata (no secrets)
├── infrastructure/               # Docker Compose, deployment config
├── tests/                        # Automated tests
├── .github/                      # CI workflows, issue templates
├── README.md
├── CONTRIBUTING.md
├── SECURITY.md
└── LICENSE
```

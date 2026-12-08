# APAC TradeScope

**Asia-Pacific Trade & Logistics Intelligence Observatory**

APAC TradeScope is an open-source project exploring trade relationships, traded commodities, economic indicators, and transport networks across the Asia-Pacific region.

The goal is to make regional trade data easier to explore through an interactive geographic interface that connects official trade statistics with clearly distinguished transport observations.

## Project status

| Milestone | Status |
|---|---|
| 1 — Frontend Foundation | ✅ Complete |
| 2A — Data Foundation & Backend Architecture | 🔄 In progress |
| 2B — Backend Implementation | 📋 Planned |
| 3 — Live Data (Pilot Ingestion) | 📋 Planned |

**Milestone 2A** (current): UN Comtrade API validated, relational data model designed, Django backend architecture specified, CI pipeline defined. No live trade data is ingested yet.

## Product vision

- Explore regional, country-level, and bilateral trade relationships.
- Browse imports and exports by commodity category and product classification.
- Compare trade values, quantities, partners, growth, and trade balances.
- Visualise reported trade by transport mode where source data supports it.
- Provide separate vessel and aircraft observation layers when suitable providers and licences are secured.
- Make sources, reference periods, units, and data limitations visible at all times.

## Important data principles

1. Trade statistics are not inherently real-time. Display the reporting period and publication/retrieval timestamps.
2. Live vehicle positions do not prove what cargo a vehicle carries or its value.
3. Distinguish reported observations, derived metrics, estimates, and illustrative graphics.
4. Trade balance is a derived metric computed from stored imports and exports. It is never stored as a raw source flow.
5. Respect the terms, licences, attribution requirements, and rate limits of every data provider.
6. Never publish API keys, credentials, or private datasets.

## Technology

| Component | Technology | Status |
|---|---|---|
| Frontend shell | Astro + TypeScript | ✅ Implemented |
| Landing globe | Three.js + custom GLSL shaders | ✅ Implemented |
| Geographic explorer | MapLibre GL JS | 📋 Planned (`/explore` route scaffolded) |
| Backend API | Django REST Framework | 📋 Architecture designed |
| Database | PostgreSQL + PostGIS | 📋 Architecture designed |
| Background ingestion | Celery + Redis | 📋 Architecture designed |
| First data source | UN Comtrade | 📋 Validated; ingestion planned |

## Repository structure

```
apac-tradescope/
├── docs/                 # Product, architecture, data, and UX documentation
├── frontend/             # Web application (Milestone 1 complete)
├── backend/              # API and data services (architecture designed; not yet scaffolded)
├── data/                 # Data contracts and ingestion metadata (no secrets)
├── infrastructure/       # Local development and deployment configuration
├── tests/                # Automated tests
├── .github/              # CI workflows, issue and contribution templates
├── README.md
├── CONTRIBUTING.md
├── SECURITY.md
└── LICENSE
```

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — System architecture decisions and boundaries
- [`docs/BACKEND_DATA_MODEL.md`](docs/BACKEND_DATA_MODEL.md) — Relational data model specification and ERD
- [`docs/CI_AND_SECRETS.md`](docs/CI_AND_SECRETS.md) — CI workflow gates, version pinning, and secret-management policy
- [`docs/COMTRADE_FIELD_MAPPING.md`](docs/COMTRADE_FIELD_MAPPING.md) — UN Comtrade API validation, field mapping, pilot scope
- [`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md) — Data source register and assessment
- [`docs/PROJECT_OVERVIEW.md`](docs/PROJECT_OVERVIEW.md) — Mission, principles, and milestone status
- [`docs/UI_UX_GUIDELINES.md`](docs/UI_UX_GUIDELINES.md) — Frontend design guidelines

## Getting involved

Read the documents in `docs/` before proposing substantial implementation changes. The architecture and data model documents from Milestone 2A are the starting point for all backend work.

Contributions, research, data-source assessments, and thoughtful issue reports are welcome as the project matures.

## Licence

The source code is released under the MIT License. See [LICENSE](LICENSE). Third-party datasets, map tiles, fonts, imagery, and APIs remain subject to their own terms. UN Comtrade data requires attribution: "United Nations Comtrade database, https://comtrade.un.org".

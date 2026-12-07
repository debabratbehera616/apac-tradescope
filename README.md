# APAC TradeScope

**Asia-Pacific Trade & Logistics Intelligence Observatory**

APAC TradeScope is an open-source project exploring trade relationships, traded commodities, economic indicators, and transport networks across the Asia-Pacific region.

The goal is to make regional trade data easier to explore through an interactive geographic interface that connects official trade statistics with clearly distinguished transport observations.

## Project status

🚧 **Early planning / foundation stage.** Product requirements, data-source assessment, architecture, and interface design are being defined. This repository does not yet provide live trade or transport data.

## Product vision

- Explore regional, country-level, and bilateral trade relationships.
- Browse imports and exports by commodity category and product classification.
- Compare trade values, quantities, partners, growth, and trade balances.
- Visualise reported trade by transport mode where source data supports it.
- Provide separate vessel and aircraft observation layers when suitable providers and licences are secured.
- Make sources, reference periods, units, and data limitations visible.

## Important data principles

1. Trade statistics are not inherently real-time. Display the reporting period and publication/retrieval timestamps.
2. Live vehicle positions do not prove what cargo a vehicle carries or its value.
3. Distinguish reported observations, derived metrics, estimates, and illustrative graphics.
4. Respect the terms, licences, attribution requirements, and rate limits of every data provider.
5. Never publish API keys, credentials, or private datasets.

## Planned technology

The initial architecture is expected to use Astro, TypeScript, Three.js and custom shaders for the particle-based landing-page globe; MapLibre GL JS for the geographic trade explorer; Django REST Framework; PostgreSQL/PostGIS; and background data processing. These choices will be validated during implementation.

## Repository structure

```text
apac-tradescope/
├── docs/                 # Product, architecture, data and UX documentation
├── frontend/             # Web application (planned)
├── backend/              # API and data services (planned)
├── data/                 # Data contracts and ingestion metadata (no secrets)
├── infrastructure/       # Local development and deployment configuration
├── tests/                # Automated tests
├── .github/              # Issue and contribution templates
├── README.md
├── CONTRIBUTING.md
├── SECURITY.md
└── LICENSE
```

## Getting involved

The project is currently being scoped. Read the documents in `docs/` before proposing substantial implementation changes. Contributions, research, data-source assessments, and thoughtful issue reports will be welcome as the project matures.

## Licence

The source code is released under the MIT License. See [LICENSE](LICENSE). Third-party datasets, map tiles, fonts, imagery, and APIs remain subject to their own terms.

# Architecture (Proposed)

This is an initial direction, not a locked implementation decision.

## Frontend

- Astro and TypeScript for the application shell and content pages.
- Three.js with custom GLSL shaders for the distinctive particle-based landing-page Earth.
- MapLibre GL JS for accurate geographic exploration and data layers.
- A charting library for time series and comparisons.

## Backend

- Python with Django REST Framework for API services.
- PostgreSQL with PostGIS for structured trade and geographic data.
- Background workers and a queue for scheduled ingestion and processing.
- REST endpoints initially; consider WebSockets only where genuinely needed.

## Data pipeline

1. Discover and document source datasets.
2. Fetch data using provider-approved interfaces.
3. Store raw source responses or immutable extracts where permitted.
4. Validate schemas, units, classifications, and country codes.
5. Transform into documented internal data models.
6. Expose queryable, source-attributed data through the API.

## Key separation

The trade-statistics model and live movement-observation model must remain separate. A map may display both, but must not imply that a vessel or aircraft position proves a particular trade flow.

## Quality requirements

- Reproducible ingestion and transformations.
- Explicit timestamps, units, and provenance.
- Tests for calculations and classification mappings.
- Rate limiting, retries, and graceful handling of provider outages.
- No secrets committed to version control.

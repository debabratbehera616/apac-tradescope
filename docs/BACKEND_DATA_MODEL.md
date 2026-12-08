# Backend Data Model

**Status:** Proposed — Milestone 2A architecture design. No tables are created yet.

This document specifies the relational data model for the APAC TradeScope backend. All design decisions reference confirmed source behaviour from UN Comtrade's public API documentation (retrieved December 2026). Assumptions are labelled as such.

---

## Contents

1. [Design principles](#1-design-principles)
2. [Entity-relationship overview](#2-entity-relationship-overview)
3. [Table specifications](#3-table-specifications)
4. [Constraints, indexes, and release queries](#4-constraints-indexes-and-release-queries)
5. [Decimal precision rationale](#5-decimal-precision-rationale)
6. [Reporting period format](#6-reporting-period-format)
7. [Flow codes and derived balance](#7-flow-codes-and-derived-balance)
8. [Confirmed architectural decisions & deferred items](#8-confirmed-architectural-decisions--deferred-items)

---

## 1. Design principles

**Provenance over convenience.** Every observation stored must retain full query and lineage provenance: source (`source_id`), immutable dataset release (`dataset_release_id`), product classification (`product_id`, `cl_code`), original-classification flag (`is_original_classification`), exact source flow code (`flow_code`), retrieval timestamp (`retrieved_at`), and ingestion run (`ingestion_run_id`). No field is dropped to save space if it is part of the original record.

**Immutable, append-only releases.** Dataset releases are immutable and append-only. When a source revises a dataset, ingestion creates a new `DatasetRelease` row and inserts the revised observations against that new release rather than overwriting or deleting historical rows. Historical releases remain queryable; API endpoints return the latest `accepted` release by default and support explicit release selection.

**Source fidelity.** The database preserves what the source reported — including original Comtrade flow codes (allowing future source codes without schema migrations) and nullable secondary partner references (`partner2_id`). Transformations — unit conversions, derived metrics, aggregations — happen at query time or in a separate analytics layer, not by modifying stored values.

**No inferred transport.** Trade statistics describe reported flows of goods between statistical territories. They do not imply vessel routes, aircraft movements, or cargo identity. The data model enforces this separation: trade observations live in a completely separate table set from any future transport-observation tables.

**Balance is derived, never raw.** UN Comtrade has no `balance` flow code. The `balance` variant in the frontend `TradeFlow` enum must only appear in API response serialisers that compute it from stored export and import rows. It must never be written to the `TradeObservation` table.

**Partner ≠ ISO country.** Comtrade uses `partnerCode=0` for the world aggregate, and publishes data for areas that do not map to a single ISO 3166-1 alpha-3 code (e.g. EU-27, Areas NES, Special Categories). The `TradePartnerReference` table holds all of these without forcing an ISO constraint.

---

## 2. Entity-relationship overview

```
Economy (1) ─────────────────────────── (∞) DatasetRelease
Economy (1) ─────────────────────────── (∞) IngestionRun
Economy (1) ─────────────────────────── (∞) TradeObservation [as reporter]

TradePartnerReference (1) ────────────── (∞) TradeObservation [as partner]
TradePartnerReference (1) ────────────── (∞) TradeObservation [as partner2, nullable]

ProductClassification (1) ────────────── (∞) TradeObservation [as product]

DataSource (1) ───────────────────────── (∞) DatasetRelease
DataSource (1) ───────────────────────── (∞) IngestionRun
DataSource (1) ───────────────────────── (∞) TradeObservation

DatasetRelease (1) ───────────────────── (∞) TradeObservation [required]
IngestionRun (1) ─────────────────────── (∞) TradeObservation [required]
```

ASCII ERD (simplified):

```
┌──────────────────────┐        ┌──────────────────────┐
│       Economy        │        │ TradePartnerReference│
│──────────────────────│        │──────────────────────│
│ id (PK)              │        │ id (PK)              │
│ iso3                 │        │ comtrade_partner_code│
│ iso2                 │        │ partner_type         │
│ m49_code             │        │ iso3 (nullable)      │
│ comtrade_rep_code    │        │ name                 │
│ name                 │        │ description          │
│ subregion            │        └──────────┬───────────┘
│ centroid (Point 4326)│                   │ (partner_id, partner2_id)
│ is_active            │                   │
└────────┬─────────────┘                   │
         │                                 │
         │    ┌────────────────────────────▼────────────────────────┐
         │    │                   TradeObservation                  │
         │    │─────────────────────────────────────────────────────│
         └────► reporter_id (FK→Economy, NOT NULL)                  │
              │ partner_id  (FK→TradePartnerReference, NOT NULL)    │
              │ partner2_id (FK→TradePartnerReference, NULLABLE)    │
              │ product_id  (FK→ProductClassification, NOT NULL)    │
              │ source_id   (FK→DataSource, NOT NULL)               │
              │ dataset_release_id (FK→DatasetRelease, NOT NULL)    │
              │ ingestion_run_id   (FK→IngestionRun, NOT NULL)      │
              │ flow_code, period, freq_code, cl_code,              │
              │ is_original_classification, retrieved_at, ...       │
              └─────────────────────────────────────────────────────┘
                            ▲               ▲
         ┌──────────────────┘               └──────────────────┐
┌────────┴───────────┐              ┌──────────────────────────┐
│  ProductClassif.   │              │       DataSource         │
│────────────────────│              │──────────────────────────│
│ id (PK)            │              │ id (PK)                  │
│ system             │              │ name                     │
│ revision_code      │              │ source_url               │
│ revision_label     │              │ provider                 │
│ cmd_code           │              │ license_name             │
│ cmd_description    │              │ license_url              │
│ aggregation_level  │              │ attribution_text         │
│ is_leaf            │              │ is_active                │
└────────────────────┘              │ notes                    │
                                    └────────────┬─────────────┘
                                                 │
                            ┌────────────────────┴──────────────────┐
                 ┌──────────┴──────────┐          ┌─────────────────┴────────┐
                 │   DatasetRelease    │          │      IngestionRun        │
                 │─────────────────────│          │──────────────────────────│
                 │ id (PK)             │          │ id (PK)                  │
                 │ source_id (FK)      │          │ source_id (FK)           │
                 │ reporter_id (FK)    │          │ reporter_id (FK)         │
                 │ period              │          │ period                   │
                 │ type_code           │          │ started_at               │
                 │ freq_code           │          │ completed_at             │
                 │ cl_code             │          │ status                   │
                 │ is_original_class.  │          │ records_fetched          │
                 │ release_version     │          │ records_stored           │
                 │ release_status      │          │ error_detail             │
                 │ total_records       │          └──────────────────────────┘
                 │ first_released      │
                 │ last_released       │
                 │ dataset_checksum    │
                 │ ingested_at         │
                 └─────────────────────┘
```

---

## 3. Table specifications

### 3.1 `Economy`

Canonical registry of APAC economies tracked by this application. Populated from `frontend/src/data/apacEconomies.ts` and cross-referenced with UN M49 / Comtrade reporter tables.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `integer` | PK, auto | Internal surrogate key |
| `iso3` | `char(3)` | UNIQUE NOT NULL | ISO 3166-1 alpha-3 |
| `iso2` | `char(2)` | UNIQUE NOT NULL | ISO 3166-1 alpha-2 |
| `m49_code` | `char(3)` | UNIQUE NOT NULL | UN M49 numeric code, matches Comtrade `reporterCode` |
| `comtrade_reporter_code` | `integer` | UNIQUE NOT NULL | Explicit Comtrade reporter integer; equals M49 for all 13 current economies |
| `name` | `varchar(100)` | NOT NULL | Standard English short name |
| `subregion` | `varchar(50)` | NOT NULL | East Asia / Southeast Asia / South Asia / Oceania |
| `centroid` | `geometry(Point, 4326)` | NULLABLE | PostGIS `PointField(srid=4326)` `[longitude, latitude]` seeded from `apacEconomies.ts` |
| `is_active` | `boolean` | NOT NULL DEFAULT true | Set false to pause ingestion without deleting rows |

**Notes:**
- For the 13 current APAC economies, `comtrade_reporter_code` equals the numeric M49 code. Stored as a separate column because they are conceptually distinct fields and may diverge for future economies.
- `centroid` uses PostGIS `PointField(srid=4326)` for lightweight spatial queries and map centering. Detailed administrative/coastal polygon boundaries remain in a separate future boundary table so `Economy` stays compact.
- `highlightRegionId` remains a frontend-only WebGL shader identifier and is not stored in the backend.

---

### 3.2 `TradePartnerReference`

Partners in Comtrade data are not always ISO countries. This table holds all partner codes encountered, including:
- Sovereign countries (ISO code present)
- `0` — World aggregate (all partners combined)
- `97` — EU-27 (also a reporter in some contexts)
- `899` — Areas not elsewhere specified
- Other special and aggregate codes

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `integer` | PK, auto | |
| `comtrade_partner_code` | `integer` | UNIQUE NOT NULL | The numeric code as used in Comtrade API (`partnerCode`) |
| `partner_type` | `varchar(20)` | NOT NULL | `iso_country`, `aggregate`, `special` |
| `iso3` | `char(3)` | NULLABLE | Populated only when `partner_type = iso_country` |
| `name` | `varchar(200)` | NOT NULL | Display name from Comtrade reference tables |
| `description` | `text` | NULLABLE | For aggregate/special partners, describes what the code covers |

**Partner type values:**

| Value | Meaning |
|---|---|
| `iso_country` | Maps to a single ISO 3166-1 alpha-3 territory |
| `aggregate` | A defined grouping (World=0, EU-27=97, etc.) |
| `special` | Areas NES, unallocated, confidential, or other non-geographic codes |

---

### 3.3 `ProductClassification`

One row per unique combination of classification system, revision, and commodity code. Covers HS chapters, headings, and subheadings at multiple aggregation levels. This table is populated from Comtrade reference tables and is not modified by ingestion runs.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `integer` | PK, auto | |
| `system` | `varchar(10)` | NOT NULL | `HS`, `SITC`, `BEC` |
| `revision_code` | `varchar(5)` | NOT NULL | `H0`–`H6` for HS; `S1`–`S4` for SITC; `B4`/`B5` for BEC |
| `revision_label` | `varchar(20)` | NOT NULL | Human-readable, e.g. `HS 2022` |
| `cmd_code` | `varchar(20)` | NOT NULL | Commodity code from Comtrade (e.g. `TOTAL`, `85`, `850440`) |
| `cmd_description` | `text` | NULLABLE | Commodity description from Comtrade reference tables |
| `aggregation_level` | `integer` | NULLABLE | Digit depth: 2=chapter, 4=heading, 6=subheading, 0=TOTAL |
| `is_leaf` | `boolean` | NULLABLE | True if no further subdivision exists under this code in this revision |

**Unique constraint:** `(system, revision_code, cmd_code)`

**HS revision mapping (confirmed):**

| `revision_code` | `revision_label` | Edition year |
|---|---|---|
| `H0` | HS 1992 | 1992 |
| `H1` | HS 1996 | 1996 |
| `H2` | HS 2002 | 2002 |
| `H3` | HS 2007 | 2007 |
| `H4` | HS 2012 | 2012 |
| `H5` | HS 2017 | 2017 |
| `H6` | HS 2022 | 2022 |

---

### 3.4 `DataSource`

Registry of data providers. Each distinct provider and dataset type gets one row. Capturing full attribution metadata here satisfies licence compliance requirements before any data is ingested.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `integer` | PK, auto | |
| `name` | `varchar(100)` | UNIQUE NOT NULL | Short identifier, e.g. `UN Comtrade` |
| `source_url` | `varchar(500)` | NOT NULL | Official dataset or API documentation URL |
| `provider` | `varchar(100)` | NOT NULL | Organisation name |
| `license_name` | `varchar(100)` | NULLABLE | Official licence name |
| `license_url` | `varchar(500)` | NULLABLE | URL to licence text |
| `attribution_text` | `text` | NULLABLE | Required attribution string per provider terms |
| `is_active` | `boolean` | NOT NULL DEFAULT true | |
| `notes` | `text` | NULLABLE | Known gaps, rate-limit notes, review status |

---

### 3.5 `DatasetRelease`

Immutable, append-only ledger of published dataset versions. Each distinct publication or source revision creates a new `DatasetRelease` row (never mutating or deleting prior releases). Captures record count, checksum, release status, and publication timestamps so historical observations remain reproducible and queryable.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `integer` | PK, auto | |
| `source_id` | `integer` | FK→DataSource NOT NULL | |
| `reporter_id` | `integer` | FK→Economy NOT NULL | |
| `period` | `varchar(10)` | NOT NULL | `YYYY` (annual) or `YYYYMM` (monthly) |
| `type_code` | `char(1)` | NOT NULL | `C` = commodities, `S` = services |
| `freq_code` | `char(1)` | NOT NULL | `A` = annual, `M` = monthly |
| `cl_code` | `varchar(5)` | NOT NULL | Classification edition code, e.g. `H6` |
| `is_original_classification` | `boolean` | NOT NULL | True = as reporter submitted; false = converted by UN |
| `release_version` | `integer` | NOT NULL DEFAULT 1 | Monotonic version per logical dataset; incremented on revision |
| `release_status` | `varchar(20)` | NOT NULL DEFAULT `'pending'` | `pending`, `accepted`, `rejected` |
| `total_records` | `integer` | NULLABLE | From Comtrade `/getDA` |
| `first_released` | `timestamptz` | NULLABLE | When Comtrade first published this dataset |
| `last_released` | `timestamptz` | NULLABLE | When Comtrade last revised this dataset |
| `dataset_checksum` | `bigint` | NULLABLE | Comtrade `datasetChecksum` field; used for revision detection |
| `ingested_at` | `timestamptz` | NOT NULL | When this application created the release record |

**Unique constraint:** `(source_id, reporter_id, period, type_code, freq_code, cl_code, is_original_classification, release_version)`

**CHECK constraint:** `release_status IN ('pending', 'accepted', 'rejected')`

**Append-only revision rule:**
- Before ingestion, compare `/getDA` `last_released` and `dataset_checksum` against the latest `accepted` `DatasetRelease` for that logical dataset.
- If unchanged, skip re-ingestion. If revised, insert a new `DatasetRelease` with `release_version = previous + 1` (`release_status = 'pending'`), load the new observations against the new `dataset_release_id`, and promote `release_status = 'accepted'` only after validation passes. Prior releases remain immutable and queryable.

---

### 3.6 `IngestionRun`

Audit log for every data-fetch operation. Exists independently of `DatasetRelease` because a run may fetch multiple datasets, fail partway, or be retried.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `integer` | PK, auto | |
| `source_id` | `integer` | FK→DataSource NOT NULL | |
| `reporter_id` | `integer` | FK→Economy NOT NULL | |
| `period` | `varchar(10)` | NOT NULL | Period requested |
| `started_at` | `timestamptz` | NOT NULL | |
| `completed_at` | `timestamptz` | NULLABLE | Null if still running or failed before completion |
| `status` | `varchar(20)` | NOT NULL | `pending`, `running`, `completed`, `failed`, `partial` |
| `records_fetched` | `integer` | NOT NULL DEFAULT 0 | Records received from source API |
| `records_stored` | `integer` | NOT NULL DEFAULT 0 | Records written to `TradeObservation` |
| `error_detail` | `text` | NULLABLE | Exception message or HTTP error detail |

---

### 3.7 `TradeObservation`

The primary fact table. Each row represents a single trade statistical observation as reported by or attributed to a source reporter within a specific `DatasetRelease`. This is the central table that all trade API endpoints query.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `biginteger` | PK, auto | BigInt because row counts will be large |
| `reporter_id` | `integer` | FK→Economy NOT NULL | The reporting economy |
| `partner_id` | `integer` | FK→TradePartnerReference NOT NULL | Primary trade partner (may be code `0`=World) |
| `partner2_id` | `integer` | FK→TradePartnerReference NULLABLE | Second partner / consignment (`partner2Code`), nullable when not reported/applicable |
| `product_id` | `integer` | FK→ProductClassification NOT NULL | |
| `source_id` | `integer` | FK→DataSource NOT NULL | |
| `dataset_release_id` | `integer` | FK→DatasetRelease NOT NULL | Required link to immutable published dataset version |
| `ingestion_run_id` | `integer` | FK→IngestionRun NOT NULL | Required link to the ingestion job that wrote this row |
| `flow_code` | `varchar(10)` | NOT NULL | Preserves original source flow code (`M`, `X`, `RX`, `RM`, and future source codes); `balance` prohibited |
| `period` | `varchar(10)` | NOT NULL | `YYYY` or `YYYYMM` |
| `freq_code` | `char(1)` | NOT NULL | `A` or `M` |
| `type_code` | `char(1)` | NOT NULL | `C` or `S` |
| `cl_code` | `varchar(5)` | NOT NULL | Classification edition as stored (e.g. `H6`) |
| `is_original_classification` | `boolean` | NOT NULL | From Comtrade `isOriginalClassification` |
| `primary_value_usd` | `decimal(20,2)` | NULLABLE | `primaryValue` from Comtrade, always USD |
| `cif_value_usd` | `decimal(20,2)` | NULLABLE | `cifvalue` — imports CIF in USD; null for exports |
| `fob_value_usd` | `decimal(20,2)` | NULLABLE | `fobvalue` — exports FOB in USD; null for imports |
| `qty` | `decimal(24,6)` | NULLABLE | Primary quantity |
| `qty_unit_code` | `integer` | NULLABLE | Comtrade unit code; `-1` = not applicable/not reported |
| `qty_unit_abbr` | `varchar(20)` | NULLABLE | Unit abbreviation, e.g. `kg`, `No` |
| `alt_qty` | `decimal(24,6)` | NULLABLE | Alternate quantity where provided |
| `alt_qty_unit_code` | `integer` | NULLABLE | |
| `net_wgt_kg` | `decimal(24,6)` | NULLABLE | Net weight in kilograms |
| `is_qty_estimated` | `boolean` | NOT NULL DEFAULT false | From Comtrade `isQtyEstimated` |
| `valuation_method` | `varchar(10)` | NULLABLE | `CIF`, `FOB`, or other; from dataset metadata |
| `customs_code` | `varchar(5)` | NULLABLE | Comtrade customs procedure code |
| `mot_code` | `integer` | NULLABLE | Mode of transport code (0 = not stated/total) |
| `observation_status` | `varchar(20)` | NOT NULL | `reported`, `estimate`, `derived`, `placeholder` |
| `comtrade_dataset_code` | `bigint` | NULLABLE | Comtrade `datasetCode` for direct provenance tracing |
| `ref_period_id` | `integer` | NULLABLE | Comtrade `refPeriodId` integer (e.g. `20220101`) |
| `retrieved_at` | `timestamptz` | NOT NULL | When this application fetched the record |
| `notes` | `text` | NULLABLE | Any ingestion-time annotations |

**CHECK constraint:** `BTRIM(flow_code) <> '' AND LOWER(BTRIM(flow_code)) <> 'balance'` — `balance` (regardless of case or surrounding whitespace) and blank values are prohibited at the storage layer while allowing valid source flow codes (present and future) to be preserved verbatim.

**Release-aware unique constraint (PostgreSQL 15+ `UNIQUE NULLS NOT DISTINCT`):**
`(dataset_release_id, reporter_id, partner_id, partner2_id, product_id, flow_code, period, freq_code, cl_code, is_original_classification, source_id)`

This uniqueness definition:
1. Prevents duplicate rows within a single `DatasetRelease` (using `NULLS NOT DISTINCT` so `partner2_id IS NULL` rows are still deduplicated within the release).
2. Allows revised datasets to append a new `DatasetRelease` without overwriting or deleting historical observations.
3. Permits storing both original and converted classifications for the same trade flow.

---

## 4. Constraints, indexes, and release queries

### Primary-key strategy

- `Economy`, `TradePartnerReference`, `ProductClassification`, `DataSource`, `DatasetRelease`, `IngestionRun`: integer surrogate PKs (auto-increment). These are reference/control tables with bounded row counts.
- `TradeObservation`: biginteger surrogate PK. Expected row count grows over time as multiple reporters, periods, and historical releases accumulate.

### Recommended indexes on `TradeObservation`

| Index | Columns | Rationale |
|---|---|---|
| `idx_obs_release_reporter_period` | `dataset_release_id, reporter_id, period` | Default release-scoped explorer filtering |
| `idx_obs_reporter_period` | `reporter_id, period` | Economy and year queries across releases |
| `idx_obs_product` | `product_id` | Commodity Explorer queries |
| `idx_obs_reporter_partner` | `reporter_id, partner_id` | Bilateral trade views |
| `idx_obs_partner2` | `partner2_id` | Consignment / second-partner lookups (partial `WHERE partner2_id IS NOT NULL`) |
| `idx_obs_flow_period` | `flow_code, period` | Aggregated flow queries |
| `idx_obs_ingestion_run` | `ingestion_run_id` | Ingestion audit queries |

### Recommended indexes on `DatasetRelease`

| Index | Columns | Rationale |
|---|---|---|
| `idx_release_lookup_accepted` | `source_id, reporter_id, period, type_code, freq_code, cl_code, is_original_classification, release_version DESC` (`WHERE release_status = 'accepted'`) | Fast resolution of the latest accepted release |

### Default API release selection

- **Default queries:** Unless a caller specifies a release, API endpoints resolve the **latest `accepted` `DatasetRelease`** (highest `release_version` with `release_status = 'accepted'`) per logical dataset key `(source_id, reporter_id, period, type_code, freq_code, cl_code, is_original_classification)`.
- **Explicit historical queries:** API endpoints must accept an explicit release selector (e.g. `?release_id=<id>` or `?dataset_release=<id>`) so analysts can inspect historical or superseded releases directly. Every API response includes the resolved `dataset_release_id` and release metadata.

### Foreign-key `ON DELETE` policy

- All FKs are `ON DELETE RESTRICT` by default. Data integrity is maintained via append-only releases: a failed ingestion run leaves its partial rows attached to a `pending`/`rejected` `DatasetRelease` (never promoted to `accepted`), so default API queries never expose incomplete data.

---

## 5. Decimal precision rationale

| Field | Type | Rationale |
|---|---|---|
| Trade values | `DECIMAL(20,2)` | UN Comtrade `primaryValue` is in USD with two decimal places. The largest annual trade totals (China ~$6 trillion) require ~13 digits before the decimal; 20 gives headroom for future aggregates. |
| Quantities | `DECIMAL(24,6)` | Quantities in Comtrade range from fractions of a kilogram to billions of units. Six decimal places preserves precision for small quantities; 24 total digits covers large volumes. |
| Net weight | `DECIMAL(24,6)` | Same reasoning as quantities. |

Do not use `float` or `double precision` for trade values. Floating-point arithmetic on financial data introduces rounding errors that accumulate across aggregations.

---

## 6. Reporting period format

Comtrade uses:
- Annual: `"2023"` (4-character string)
- Monthly: `"202301"` (6-character string)

The `period` column is stored as `varchar(10)` to handle both formats in the same column without type coercion. Query code must interpret the format based on `freq_code`.

The separate `ref_period_id` column stores Comtrade's integer `refPeriodId` (e.g. `20220101`) for exact round-trip provenance matching.

---

## 7. Flow codes and derived balance

### Preserving source flow codes vs. API exposure

1. **Storage layer:** `TradeObservation.flow_code` preserves the exact flow code reported by the source (allowing future Comtrade source codes such as `MIP`, `XIP`, `MOP`, `XOP`, `DX`, `FM` to be ingested without database schema migrations).
2. **Prohibition of `balance`:** The `TradeObservation` CHECK constraint forbids blank values and `balance` (`BTRIM(flow_code) <> '' AND LOWER(BTRIM(flow_code)) <> 'balance'`).
3. **Initial API exposure:** Public API endpoints initially expose only **`M` (import), `X` (export), `RX` (re-export), and `RM` (re-import)**, matching the frontend `TradeFlow` contract. Additional stored source codes remain filtered at the API layer until explicitly supported in the frontend.

### Balance is a derived metric

The frontend `TradeFlow` type includes `'balance'` so the UI can display trade balance figures. The backend enforces that `balance` is never stored as a raw `flow_code`:

1. The `TradeObservation.flow_code` CHECK constraint prohibits `balance` at the storage layer.
2. API serialisers that return a `flow: 'balance'` observation must calculate it as `exports − imports` at query time and set `observation_status = 'derived'`.
3. No ingestion task may write a row with `flow_code = 'balance'` or any equivalent.

Rationale: balance is not a source-reported flow. UN Comtrade has no balance flow code. Storing a computed balance as if it were a reported observation would corrupt provenance.

---

## 8. Confirmed architectural decisions & deferred items

### Confirmed Milestone 2A decisions

| # | Decision | Resolution |
|---|---|---|
| 1 | Revised dataset handling | Immutable, append-only `DatasetRelease` rows (`release_version`, `release_status`); release-aware observation uniqueness; API defaults to latest `accepted` release and supports explicit release selection. |
| 2 | Flow codes | Preserve original Comtrade flow codes in `TradeObservation` (allowing future source codes); prohibit `balance` at storage layer; initially expose `M`, `X`, `RX`, `RM` in API responses. |
| 3 | `partner2Code` storage | Add nullable `partner2_id` FK referencing `TradePartnerReference` on `TradeObservation`. |
| 4 | PostGIS geometry on `Economy` | Store `centroid` as PostGIS `PointField(srid=4326)` on `Economy`; detailed polygon boundaries remain in a separate table. |
| 5 | Pilot HS granularity | Confirm chapter-level (2-digit) HS data for pilot; defer HS-6 tariffline ingestion to post-pilot. |
| 6 | Comtrade API tier | Start on UN Comtrade free tier (500 calls/day, 1 call/sec); upgrade only when measured usage justifies it. |
| 7 | Observation provenance | Every `TradeObservation` retains `source_id`, `dataset_release_id`, `product_id`, `cl_code`, `is_original_classification`, `flow_code`, `retrieved_at`, and `ingestion_run_id` (`NOT NULL`). |

### Deferred items (post-pilot)

| # | Item | Target phase | Notes |
|---|---|---|---|
| 1 | HS-6 tariffline ingestion & `grossWgt` | Post-pilot | Deferred until chapter-level pilot is validated; tariffline adds ~100× row volume and `grossWgt` support. |
| 2 | Detailed economy polygon boundaries | Post-pilot / MapLibre layers | Stored in a separate boundary table referencing `Economy`, keeping `Economy` lightweight. |
| 3 | Exposing extended Comtrade flows (`MIP`, `XIP`, etc.) in UI/API | Post-pilot | Storage already preserves them if ingested; API/frontend exposure deferred until UI taxonomy supports them. |

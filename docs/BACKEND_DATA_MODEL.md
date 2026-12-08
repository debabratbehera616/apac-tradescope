# Backend Data Model

**Status:** Proposed — Milestone 2A architecture design. No tables are created yet.

This document specifies the relational data model for the APAC TradeScope backend. All design decisions reference confirmed source behaviour from UN Comtrade's public API documentation (retrieved December 2026). Assumptions are labelled as such.

---

## Contents

1. [Design principles](#1-design-principles)
2. [Entity-relationship overview](#2-entity-relationship-overview)
3. [Table specifications](#3-table-specifications)
4. [Constraints and indexes](#4-constraints-and-indexes)
5. [Decimal precision rationale](#5-decimal-precision-rationale)
6. [Reporting period format](#6-reporting-period-format)
7. [Balance is a derived metric](#7-balance-is-a-derived-metric)
8. [Open questions](#8-open-questions)

---

## 1. Design principles

**Provenance over convenience.** Every observation stored must carry enough information to reproduce the query that produced it: source, reporter, period, classification, flow, and retrieval timestamp. No field is dropped to save space if it is part of the original record.

**Source fidelity.** The database preserves what the source reported. Transformations — unit conversions, derived metrics, aggregations — happen at query time or in a separate analytics layer, not by modifying stored values.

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

ProductClassification (1) ────────────── (∞) TradeObservation [as product]

DataSource (1) ───────────────────────── (∞) DatasetRelease
DataSource (1) ───────────────────────── (∞) IngestionRun
DataSource (1) ───────────────────────── (∞) TradeObservation

DatasetRelease (1) ───────────────────── (∞) TradeObservation  [optional]
IngestionRun (1) ─────────────────────── (∞) TradeObservation  [optional]
```

ASCII ERD (simplified):

```
┌─────────────────┐        ┌──────────────────────┐
│    Economy      │        │  TradePartnerReference│
│─────────────────│        │──────────────────────│
│ id (PK)         │        │ id (PK)               │
│ iso3            │        │ comtrade_partner_code │
│ iso2            │        │ partner_type          │
│ m49_code        │        │ iso3 (nullable)        │
│ comtrade_rep_code│        │ name                  │
│ name            │        │ description            │
│ subregion       │        └──────────┬────────────┘
│ is_active       │                   │
└────────┬────────┘                   │
         │                            │
         │         ┌──────────────────┘
         │         │
         │    ┌────▼────────────────────────────────────────────────┐
         │    │                   TradeObservation                   │
         │    │───────────────────────────────────────────────────── │
         └────► reporter_id (FK→Economy)                             │
              │ partner_id  (FK→TradePartnerReference)               │
              │ product_id  (FK→ProductClassification)               │
              │ source_id   (FK→DataSource)                          │
              │ dataset_release_id (FK→DatasetRelease, nullable)     │
              │ ingestion_run_id   (FK→IngestionRun, nullable)       │
              │ flow_code, period, freq_code, cl_code, ...           │
              └──────────────────────────────────────────────────────┘
                            ▲               ▲
         ┌──────────────────┘               └──────────────────┐
┌────────┴───────────┐              ┌────────────────────────── ┐
│  ProductClassif.   │              │       DataSource           │
│────────────────────│              │───────────────────────────│
│ id (PK)            │              │ id (PK)                    │
│ system             │              │ name                       │
│ revision_code      │              │ source_url                 │
│ revision_label     │              │ provider                   │
│ cmd_code           │              │ license_name               │
│ cmd_description    │              │ license_url                │
│ aggregation_level  │              │ attribution_text           │
│ is_leaf            │              │ is_active                  │
└────────────────────┘              │ notes                      │
                                    └────────────┬───────────────┘
                                                 │
                            ┌────────────────────┴──────────────┐
                 ┌──────────┴──────────┐          ┌─────────────┴──────────┐
                 │   DatasetRelease    │          │      IngestionRun       │
                 │─────────────────────│          │────────────────────────│
                 │ id (PK)             │          │ id (PK)                 │
                 │ source_id (FK)      │          │ source_id (FK)          │
                 │ reporter_id (FK)    │          │ reporter_id (FK)        │
                 │ period              │          │ period                  │
                 │ type_code           │          │ started_at              │
                 │ freq_code           │          │ completed_at            │
                 │ cl_code             │          │ status                  │
                 │ is_original_class.  │          │ records_fetched         │
                 │ total_records       │          │ records_stored          │
                 │ first_released      │          │ error_detail            │
                 │ last_released       │          └────────────────────────┘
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
| `is_active` | `boolean` | NOT NULL DEFAULT true | Set false to pause ingestion without deleting rows |

**Notes:**
- For the 13 current APAC economies, `comtrade_reporter_code` equals the numeric M49 code. Stored as a separate column because they are conceptually distinct fields and may diverge for future economies.
- The frontend `centroid` and `highlightRegionId` fields are UI concerns and are not stored here. The backend serves data; the frontend manages display.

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

One row per distinct published dataset, identified by Comtrade's `datasetCode`. Captures the state of a dataset at first ingestion: total record count, checksum, and publication timestamps. Used to detect when a dataset has been revised and to decide whether to re-ingest.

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
| `total_records` | `integer` | NULLABLE | From Comtrade `/getDA` |
| `first_released` | `timestamptz` | NULLABLE | When Comtrade first published this dataset |
| `last_released` | `timestamptz` | NULLABLE | When Comtrade last revised this dataset |
| `dataset_checksum` | `bigint` | NULLABLE | Comtrade `datasetChecksum` field; used for revision detection |
| `ingested_at` | `timestamptz` | NOT NULL | When this application fetched and stored the data |

**Unique constraint:** `(source_id, reporter_id, period, type_code, freq_code, cl_code, is_original_classification)`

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

The primary fact table. Each row represents a single trade statistical observation as reported by or attributed to a Comtrade reporter. This is the central table that all API endpoints query.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `biginteger` | PK, auto | BigInt because row counts will be large |
| `reporter_id` | `integer` | FK→Economy NOT NULL | The reporting economy |
| `partner_id` | `integer` | FK→TradePartnerReference NOT NULL | The trade partner (may be code 0=World) |
| `product_id` | `integer` | FK→ProductClassification NOT NULL | |
| `source_id` | `integer` | FK→DataSource NOT NULL | |
| `dataset_release_id` | `integer` | FK→DatasetRelease NULLABLE | Link to the specific published dataset version |
| `ingestion_run_id` | `integer` | FK→IngestionRun NULLABLE | Link to the ingestion job that wrote this row |
| `flow_code` | `varchar(5)` | NOT NULL | `M`, `X`, `RX`, `RM` only — see balance constraint below |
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

**CHECK constraint:** `flow_code IN ('M', 'X', 'RX', 'RM')` — `balance` is prohibited at the storage layer.

**Unique constraint:** `(reporter_id, partner_id, product_id, flow_code, period, freq_code, cl_code, is_original_classification, source_id)`

This uniqueness definition matches one logical observation and prevents duplicate ingestion. It does not prevent storing both original and converted classifications for the same trade flow.

---

## 4. Constraints and indexes

### Primary-key strategy

- `Economy`, `TradePartnerReference`, `ProductClassification`, `DataSource`, `DatasetRelease`, `IngestionRun`: integer surrogate PKs (auto-increment). These are reference tables with bounded row counts.
- `TradeObservation`: biginteger surrogate PK. Expected row count is tens of millions once multiple reporters and periods are ingested.

### Recommended indexes on `TradeObservation`

| Index | Columns | Rationale |
|---|---|---|
| `idx_obs_reporter_period` | `reporter_id, period` | Explorer filtering by economy and year |
| `idx_obs_product` | `product_id` | Commodity Explorer queries |
| `idx_obs_reporter_partner` | `reporter_id, partner_id` | Bilateral trade views |
| `idx_obs_flow_period` | `flow_code, period` | Aggregated flow queries |
| `idx_obs_ingestion_run` | `ingestion_run_id` | Ingestion audit queries |
| `idx_obs_dataset_release` | `dataset_release_id` | Revision tracking |

Consider partial indexes (e.g. `WHERE flow_code IN ('M','X')`) once query patterns are known.

### Foreign-key `ON DELETE` policy

- All FKs are `ON DELETE RESTRICT` by default. Data integrity is maintained manually during ingestion: an ingestion run that fails mid-way leaves partial data visible (marked via `IngestionRun.status = 'partial'`) and can be retried or cleaned up explicitly.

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

## 7. Balance is a derived metric

The frontend `TradeFlow` type includes `'balance'`. This exists so the UI can display trade balance figures. The backend enforces that `balance` is never stored as a raw `flow_code`:

1. The `TradeObservation.flow_code` CHECK constraint prohibits any value outside `{M, X, RX, RM}`.
2. API serialisers that return a `flow: 'balance'` observation must calculate it as `exports − imports` at query time and set `observation_status = 'derived'`.
3. No ingestion task may write a row with `flow_code = 'balance'` or any equivalent.

Rationale: balance is not a source-reported flow. UN Comtrade has no balance flow code. Storing a computed balance as if it were a reported observation would corrupt provenance.

---

## 8. Open questions

| # | Question | Impact |
|---|---|---|
| 1 | Should extended flow codes (`MIP`, `XIP`, etc.) be stored? They are available in Comtrade but not in the current frontend `TradeFlow` enum. | Schema extension needed if yes; frontend contract change required |
| 2 | Will tariffline (6-digit) data be ingested, or only aggregated commodity data at chapter/heading level? | Tariffline data volumes are ~100× larger; storage and index strategy differ significantly |
| 3 | Comtrade `partner2Code` (second partner/consignment) — should this be stored? | Adds another FK to `TradePartnerReference`; needed for some re-export analyses |
| 4 | Should `grossWgt` (gross weight) be stored alongside `netWgt`? Only available in tariffline data. | Adds one column; decision deferred to tariffline scope decision |
| 5 | PostGIS geometry for `Economy` — a centroid point column (`geometry(Point, 4326)`) would enable spatial queries. Store here, or only in a separate `EconomyGeography` table? | Spatial queries will require PostGIS; MVP can defer |
| 6 | How should revised datasets be handled? Options: (a) overwrite rows, (b) append with new `dataset_release_id`, (c) soft-delete and re-insert. | Affects reproducibility guarantees; decision needed before first ingestion run |

# UN Comtrade Field Mapping

**Status:** Research findings — Milestone 2A. No ingestion code has been written.

This document maps UN Comtrade API response fields to the `TradeObservation` data model, documents confirmed source behaviour, distinguishes assumptions, and specifies the initial pilot ingestion scope.

Comtrade API documentation retrieved from: https://comtrade.un.org/en/api-docs  
Subscription details retrieved from: https://comtrade.un.org/en/subscriptions  
Both retrieved December 2026.

---

## Contents

1. [API access tiers](#1-api-access-tiers)
2. [Public API endpoints](#2-public-api-endpoints)
3. [Authenticated (free-tier) API](#3-authenticated-free-tier-api)
4. [Response field mapping](#4-response-field-mapping)
5. [Flow codes](#5-flow-codes)
6. [Classification and revision codes](#6-classification-and-revision-codes)
7. [Partner codes](#7-partner-codes)
8. [Currency and valuation conventions](#8-currency-and-valuation-conventions)
9. [Quantity and units](#9-quantity-and-units)
10. [Data availability for APAC economies](#10-data-availability-for-apac-economies)
11. [Pilot scope recommendation](#11-pilot-scope-recommendation)
12. [Rate-limit budget analysis](#12-rate-limit-budget-analysis)
13. [Attribution and licence](#13-attribution-and-licence)
14. [Known limitations](#14-known-limitations)

---

## 1. API access tiers

**Confirmed from official documentation.**

| Tier | Key required | Calls/day | Rate limit | Records/request | Bulk files | Async |
|---|---|---|---|---|---|---|
| Public (no account) | No | Unlimited | Not stated | 500 (preview only) | No | No |
| Free (registered account) | Yes (`Ocp-Apim-Subscription-Key` header) | 500 | 1/second | 100,000 | No | No |
| Premium Individual | Yes | 5,000 | 5/second | 250,000 | Yes | Yes (2.5M records) |
| Premium Institutional | Yes | Unlimited | 5/second | 250,000 | Yes | Yes (2.5M records) |

**Key management:**
- Obtain a key from https://comtrade.un.org/en/api-portal (requires account registration).
- Send as the `Ocp-Apim-Subscription-Key` request header, or as the `subscription-key` query parameter.
- **Never place the key in source code, frontend environment variables, CI logs, or any committed file.** Store in a secret manager or environment variable accessed only by the backend at runtime.

---

## 2. Public API endpoints

Base URL: `https://comtradeapi.un.org/public/v1`

No subscription key required. These endpoints are safe to call during development and CI validation.

| Endpoint | Description | Key use for this project |
|---|---|---|
| `GET /preview/{typeCode}/{freqCode}/{clCode}` | Trade data preview, max 500 records | Schema validation, field discovery |
| `GET /previewTariffline/{typeCode}/{freqCode}/{clCode}` | Tariffline preview, max 500 records | Tariffline field validation (future) |
| `GET /getComtradeReleases` | Recent data publication events | Monitor for new reporter data |
| `GET /getMetadata/{typeCode}/{freqCode}/{clCode}` | Exchange rates, valuation, publication notes | Confirm CIF/FOB and trade system per reporter |
| `GET /getDA/{typeCode}/{freqCode}/{clCode}` | Data availability by reporter and period | **Must call before ingestion** to confirm a dataset exists |
| `GET /getDATariffline/{typeCode}/{freqCode}/{clCode}` | Tariffline data availability | Future tariffline scope |
| `GET /getWorldShare/{typeCode}/{freqCode}` | World share estimates | Economy profile context |
| `GET /getMBS` | Monthly Bulletin of Statistics T35/T38 | Total trade time series (1946–) |

**Example — confirm annual HS data availability for Australia (reporter 36):**
```
GET https://comtradeapi.un.org/public/v1/getDA/C/A/HS
```
Filter response by `reporterCode = 36`.

**Example — preview Australia's 2023 exports to the world:**
```
GET https://comtradeapi.un.org/public/v1/preview/C/A/HS?reporterCode=36&period=2023&partnerCode=0&cmdCode=TOTAL&flowCode=X
```

---

## 3. Authenticated (free-tier) API

Base URL: `https://comtradeapi.un.org/data/v1` *(confirmed from documentation structure; authenticate with `Ocp-Apim-Subscription-Key`)*

The authenticated data endpoint supports the same path structure as the preview endpoint but returns up to 100,000 records per call and allows multiple periods in a single request.

**Free-tier budget for initial pilot (13 reporters × 2 periods × 2 flows × 8 HS chapters):**

Each combination of reporter + period + flow + chapter = 1 API call.  
13 reporters × 2 periods × 2 flows × 8 chapters = 416 calls.  
Free tier allows 500 calls/day at 1 call/second.  
**A complete chapter-level pilot run fits within one day's free-tier budget with 84 calls to spare.**  
See Section 12 for full budget analysis.

---

## 4. Response field mapping

Fields from the standard trade data response (`/preview/C/A/HS` or authenticated `/data/v1/C/A/HS`).

### Confirmed from official API documentation and example responses

| Comtrade API field | Type | Maps to `TradeObservation` column | Notes |
|---|---|---|---|
| `typeCode` | string | `type_code` | `C` = commodities |
| `freqCode` | string | `freq_code` | `A` = annual, `M` = monthly |
| `refPeriodId` | integer | `ref_period_id` | e.g. `20220101`; exact Comtrade reference |
| `refYear` | integer | Derivable from `period` | Not stored separately |
| `refMonth` | integer | Derivable from `period` | `52` = annual summary (not a real month) |
| `period` | string | `period` | `"2022"` or `"202201"` |
| `reporterCode` | integer | `reporter_id` → Economy lookup | Used to look up `Economy.comtrade_reporter_code` |
| `reporterISO` | string | Not stored | Derivable via Economy FK |
| `reporterDesc` | string | Not stored | May be null in response |
| `flowCode` | string | `flow_code` | Original source code preserved (`M`, `X`, `RX`, `RM`, etc.); `balance` prohibited; API initially exposes `M`, `X`, `RX`, `RM` |
| `flowDesc` | string | Not stored | May be null |
| `partnerCode` | integer | `partner_id` → TradePartnerReference lookup | `0` = World |
| `partnerISO` | string | Not stored | May be null; not reliable for non-ISO partners |
| `partnerDesc` | string | Not stored | May be null |
| `partner2Code` | integer | `partner2_id` → TradePartnerReference lookup (nullable) | Second partner/consignment; `null` when absent or not applicable |
| `classificationCode` | string | `cl_code` | Actual classification of this record (e.g. `H6`) |
| `classificationSearchCode` | string | Not stored | The search parameter used (e.g. `HS`); redundant with `cl_code` |
| `isOriginalClassification` | boolean | `is_original_classification` | True = as reporter submitted |
| `cmdCode` | string | `product_id` → ProductClassification lookup | e.g. `TOTAL`, `85`, `850440` |
| `cmdDesc` | string | Not stored | May be null; use ProductClassification table |
| `aggrLevel` | integer | ProductClassification.aggregation_level | Stored on the classification reference row |
| `isLeaf` | boolean | ProductClassification.is_leaf | Stored on the classification reference row |
| `customsCode` | string | `customs_code` | e.g. `C00` = general; `-1` = not stated |
| `mosCode` | string | Not stored (MVP) | Mode of supply (services only; not relevant for HS goods) |
| `motCode` | integer | `mot_code` | Mode of transport; `0` = not stated |
| `motDesc` | string | Not stored | May be null |
| `qtyUnitCode` | integer | `qty_unit_code` | `-1` = not applicable/not reported |
| `qtyUnitAbbr` | string | `qty_unit_abbr` | May be null |
| `qty` | float | `qty` | Store as `DECIMAL(24,6)` |
| `isQtyEstimated` | boolean | `is_qty_estimated` | |
| `altQtyUnitCode` | integer | `alt_qty_unit_code` | |
| `altQtyUnitAbbr` | string | Not stored (MVP) | |
| `altQty` | float | `alt_qty` | |
| `netWgt` | float | `net_wgt_kg` | Kilograms |
| `grossWgt` | float | Not stored (MVP) | Only in tariffline data |
| `cifvalue` | float | `cif_value_usd` | USD; standard for imports; may be 0 for some reporters |
| `fobvalue` | float | `fob_value_usd` | USD; standard for exports; may be 0 for some reporters |
| `primaryValue` | float | `primary_value_usd` | Always USD; the main trade value field |

**Non-response provenance columns:** Every `TradeObservation` row also stores required (`NOT NULL`) application provenance fields alongside the API payload: `source_id`, `dataset_release_id`, `ingestion_run_id`, and `retrieved_at`.

### Fields not stored

| Field | Reason |
|---|---|
| `reporterISO`, `reporterDesc` | Derivable via `Economy` FK join |
| `partnerISO`, `partnerDesc` | Derivable via `TradePartnerReference` FK join |
| `flowDesc` | Derivable from `flow_code` lookup |
| `classificationSearchCode` | Redundant with `cl_code` |
| `cmdDesc` | Stored in `ProductClassification.cmd_description` |
| `motDesc` | Derivable from `mot_code` lookup |
| `altQtyUnitAbbr` | Low-priority; defer to tariffline scope |
| `grossWgt` | Tariffline only; HS-6 tariffline ingestion deferred |
| `mosCode` | Services only; out of scope for HS merchandise |
| `refYear`, `refMonth` | Derivable from `period` |

---

## 5. Flow codes

**Confirmed from official API documentation.**

| Comtrade `flowCode` | Meaning | Backend `flow_code` | Frontend `TradeFlow` |
|---|---|---|---|
| `M` | Import | `M` | `import` |
| `X` | Export | `X` | `export` |
| `RX` | Re-export | `RX` | `re_export` |
| `RM` | Re-import | `RM` | `re_import` |
| `MIP` | Import in-progress | Preserved if ingested | Not exposed in initial API / frontend enum |
| `XIP` | Export in-progress | Preserved if ingested | Not exposed in initial API / frontend enum |
| `MOP` | Import out-process | Preserved if ingested | Not exposed in initial API / frontend enum |
| `XOP` | Export out-process | Preserved if ingested | Not exposed in initial API / frontend enum |
| `MIF` | Import inward freight | Preserved if ingested | Not exposed in initial API / frontend enum |
| `XIF` | Export inward freight | Preserved if ingested | Not exposed in initial API / frontend enum |
| `DX` | Domestic export | Preserved if ingested | Not exposed in initial API / frontend enum |
| `FM` | Foreign merchandise | Preserved if ingested | Not exposed in initial API / frontend enum |

**`balance` does not exist as a Comtrade flow code.** `balance` is prohibited at the storage layer, and the frontend `TradeFlow.balance` is a derived display value only. See `BACKEND_DATA_MODEL.md` Section 7.

Storage preserves original source flow codes and permits future source codes without schema migrations. The API initially exposes **`M`, `X`, `RX`, and `RM`**. For the initial pilot, ingest `M` and `X` first, then enable `RX` and `RM` (relevant for Singapore and regional re-export hubs) within that initial API exposure set.

---

## 6. Classification and revision codes

**Confirmed from official API documentation and reference tables.**

Comtrade's `clCode` path parameter controls which classification edition is queried:

| `clCode` value | Description |
|---|---|
| `HS` | Queries across all HS revisions; each record returns its actual `classificationCode` (H0–H6) |
| `H0` | HS 1992 specifically |
| `H1` | HS 1996 specifically |
| `H2` | HS 2002 specifically |
| `H3` | HS 2007 specifically |
| `H4` | HS 2012 specifically |
| `H5` | HS 2017 specifically |
| `H6` | HS 2022 specifically |

**`isOriginalClassification`:** When `true`, the data is as the reporter submitted it. When `false`, the UN Statistics Division has converted it to a different HS edition using a concordance table. For reproducibility, store both values and preserve this flag.

**Pilot scope:** Use `clCode=H6` (HS 2022) for the pilot. Most recent reporters use HS 2022 or HS 2017; conversion from H5 to H6 is applied by UN for reporters still on H5. The `classificationCode` field on each returned record identifies the actual edition.

---

## 7. Partner codes

**Confirmed: partner code `0` = World (all partners aggregated).**

Additional confirmed special partner codes from Comtrade reference documentation:

| Code | Description | `partner_type` |
|---|---|---|
| `0` | World (all partners combined) | `aggregate` |
| `97` | European Union (may also be a reporter) | `aggregate` |
| `899` | Areas not elsewhere specified | `special` |
| `471` | EU-28 (historical; before Brexit) | `aggregate` |
| Varies | Confidential partners | `special` |

For the pilot, use `partnerCode=0` (World aggregate) only. This keeps the data volume manageable and avoids the complexity of reconciling bilateral mirror data. Bilateral partner breakdown requires validating partner code reference tables and significantly increases row count.

---

## 8. Currency and valuation conventions

**Confirmed from official API documentation and metadata endpoint examples.**

- `primaryValue` is always in **US dollars (USD)**.
- `cifvalue` and `fobvalue` are also in USD.
- Local currencies are converted using the reporter's official exchange rate. The conversion factor is published in dataset metadata and accessible via `/getMetadata/{typeCode}/{freqCode}/{clCode}`.

**Standard valuation by flow:**

| Flow | Standard valuation | Notes |
|---|---|---|
| Import (`M`) | CIF (Cost, Insurance, Freight) | Standard, but check per-reporter metadata |
| Export (`X`) | FOB (Free on Board) | Standard, but check per-reporter metadata |

**Exceptions (assumption — must verify via `/getMetadata`):** A small number of reporters use non-standard valuation (FOB for imports, or CIF for exports). The `valuation_method` column in `TradeObservation` stores the value from the metadata endpoint.

The `importValuation` and `exportValuation` fields in `/getMetadata` responses confirm the convention per reporter per period (e.g. `"importValuation": "CIF"`, `"exportValuation": "FOB"`).

---

## 9. Quantity and units

**Confirmed from official API documentation.**

- `qtyUnitCode = -1` means quantity is not applicable or was not reported by this reporter for this commodity. Store -1 and treat downstream as null.
- `isQtyEstimated` flags when the quantity was not directly reported and has been estimated by UN Statistics Division.
- `altQtyUnitCode` provides a second quantity measure where the commodity has a standard secondary unit (e.g. pairs for footwear).
- Net weight (`netWgt`) is in kilograms.

For the pilot, capture all quantity fields but do not make quantity mandatory. Many TOTAL and chapter-level records will have `qtyUnitCode = -1`.

---

## 10. Data availability for APAC economies

**Assessment basis:** Comtrade's public data availability tools and historical reporting patterns. Actual confirmation requires calling `/getDA/C/A/HS` once an API key is obtained.

| Economy | M49 / Reporter code | Expected HS annual data | Notes |
|---|---|---|---|
| Japan | 392 | ✅ 1988–present | Consistent, comprehensive reporter |
| Republic of Korea | 410 | ✅ 1988–present | Consistent reporter |
| China | 156 | ✅ 1992–present | Consistent; some commodity confidentiality |
| Singapore | 702 | ✅ 1988–present | Includes significant re-exports; HS2022 available |
| Vietnam | 704 | ⚠️ Improving post-2010 | Earlier years sparse; H5/H6 available for 2015+ |
| Indonesia | 360 | ✅ 1988–present | Generally available; some period gaps |
| Malaysia | 458 | ✅ 1988–present | Generally available |
| Thailand | 764 | ✅ 1988–present | Generally available |
| Philippines | 608 | ⚠️ Gaps in some periods | Verify 2020–2023 specifically |
| Papua New Guinea | 598 | ⚠️ Very sparse | Historically late and incomplete; treat with caution |
| India | 356 | ✅ 1988–present | Consistent; uses HS as reported |
| Australia | 36 | ✅ 1988–present | Consistent; H6 tariffline available monthly |
| New Zealand | 554 | ✅ 1988–present | Generally available; smaller dataset |

**Legend:** ✅ Expected to be available. ⚠️ Gaps or quality concerns — validate via `/getDA` before ingestion.

**Required pre-ingestion check:** Call `GET /getDA/C/A/HS` and filter results by reporter code for each economy. For each reporter, record `first_released`, `last_released`, `total_records`, and `dataset_checksum` before fetching trade data.

---

## 11. Pilot scope recommendation

### Rationale

A pilot scope should be narrow enough to complete within a week of ingestion work and the free-tier API budget, while wide enough to validate the full ingestion pipeline end to end.

### Proposed pilot scope

| Dimension | Pilot scope | Rationale |
|---|---|---|
| **Reporters** | Japan (392), Australia (36), Singapore (702) | Well-documented, consistent reporters; different subregions; Singapore adds re-export complexity |
| **Periods** | 2021, 2022 | Recent, likely available as published final datasets in HS 2022 |
| **Classification** | `clCode=H6` (HS 2022), `isOriginalClassification=true` | Most recent revision; "as reported" data for maximum fidelity |
| **Flow codes** | `M` and `X` | Core import/export; avoids re-export complexity for first pilot |
| **Commodity level** | Confirmed: 2-digit HS chapters only (`cmdCode=84,85,27,87,39,72,30,90`) | Matches the 8 frontend `HS_REFERENCE_CHAPTERS`; HS-6 tariffline ingestion deferred |
| **Partner** | `partnerCode=0` (World aggregate) | Keeps row count bounded; bilateral breakdown is a subsequent increment |
| **Frequency** | Annual (`freqCode=A`) | Smaller datasets; standard availability |

### Expected call count for pilot

```
3 reporters × 2 periods × 2 flows × 8 chapters = 96 API calls
+ 3 reporters × /getDA calls                   =  3 API calls
+ 3 reporters × /getMetadata calls             =  3 API calls
Total                                          = 102 API calls
```

This fits comfortably within the free-tier 500 calls/day limit.

### Expected record count

Annual chapter-level records with partner=0 are very compact. Each combination of (reporter, flow, chapter, period) typically yields 1–2 records. Expected total: 300–500 rows in `TradeObservation` for the pilot. This is a schema and pipeline validation exercise, not a data warehouse load.

### Expansion roadmap (post-pilot)

1. **More reporters:** Add Korea, China, India (all consistent). Add Vietnam, Philippines, Indonesia with `/getDA` gate checks.
2. **More periods:** Extend back to 2015 for the consistent reporters.
3. **More commodities:** Add remaining HS chapters, then 4-digit headings.
4. **Bilateral partners:** Replace `partnerCode=0` with individual bilateral partners.
5. **Re-exports:** Add `RX` flow for Singapore.
6. **Problematic reporters:** Papua New Guinea last — only once gaps and quality limitations are documented.

---

## 12. Rate-limit budget analysis

Free tier: 500 calls/day, 1 call/second, 100,000 records/request.

| Operation | Calls per reporter | 13-reporter full run |
|---|---|---|
| `/getDA` check | 1 | 13 |
| `/getMetadata` check | 1 | 13 |
| Annual data, 8 chapters × 2 flows × 1 period | 16 | 208 |
| **Total (1 period, 8 chapters)** | **18** | **234** |
| **Total (5 periods, 8 chapters)** | **82** | **1,066** |

A 5-year, 8-chapter, 13-reporter ingestion requires ~1,066 calls. At 500/day this takes **3 calendar days** with no calls to spare on day 1 and 2.

**Practical considerations:**
- Build a call counter and sleep mechanism respecting the 1-call/second rate limit.
- Build retry logic with exponential back-off for transient 429 and 503 responses.
- Store the last successful `period + reporter + chapter` position so a failed run can resume without re-fetching completed batches.
- **Tier policy:** Start on the UN Comtrade free tier (500 calls/day, 1 call/sec). Upgrade to a paid tier only when measured usage justifies it.

---

## 13. Attribution and licence

**Confirmed from https://comtrade.un.org/en/license-agreement**

UN Comtrade data is published under the UN's standard data licence. Key requirements (assumption: check the current licence text at the URL above before publishing any data):

- Must attribute the source: "United Nations Comtrade database, https://comtrade.un.org"
- Do not redistribute raw datasets in a way that replicates UN Comtrade's commercial offering.
- The API key is personal to the account holder and must not be shared or committed to version control.

The `DataSource.attribution_text` column stores the required attribution string. Every API endpoint that returns trade data must include the attribution in its response metadata.

---

## 14. Known limitations

| Limitation | Detail |
|---|---|
| **500-record preview cap** | The public API (no key) returns at most 500 records. Schema validation only; not suitable for production ingestion. |
| **Free tier capacity** | At 500 calls/day a full multi-year, 13-reporter, bilateral HS-6 ingestion exceeds daily free-tier limits. Pilot stays on the free tier; upgrade only when measured usage justifies it. |
| **Reporter gaps** | Some economies (PNG, Philippines, Vietnam pre-2015) may not have submitted data for recent periods. The `/getDA` check is mandatory before each ingestion. |
| **Classification conversion** | When `isOriginalClassification=false`, Comtrade has converted the reporter's original classification to the queried edition. Conversion is approximate; not all codes map 1:1 across editions. |
| **Valuation exceptions** | A small number of reporters use non-standard CIF/FOB conventions. Always check `/getMetadata` before treating `cifvalue` and `fobvalue` as definitive. |
| **Quantity reliability** | `qtyUnitCode=-1` is common at aggregated levels (TOTAL, 2-digit chapters). Do not treat missing quantity as a data quality failure. |
| **Mirror data discrepancies** | Country A's reported exports to Country B frequently differ from Country B's reported imports from Country A. Comtrade does not reconcile these; both are stored as reported. |
| **Partner code evolution** | Partner codes for entities that change status (e.g. UK after Brexit from EU-27) may appear differently across years. The `TradePartnerReference` table must handle historical codes. |
| **Free-tier key renewal** | Free-tier API keys "may be renewed from time to time" (official documentation). Premium keys are permanent. Build key-refresh handling into the ingestion service. |

# Data Sources Register

This register documents data sources assessed, their confirmed properties, and their integration status. It is not a claim that every source has been integrated or approved for production use.

Labels: **[Confirmed]** = verified from official documentation. **[Proposed]** = design intent, not yet implemented. **[Deferred]** = out of scope for current milestone.

---

## 1. UN Comtrade — Annual Merchandise Trade Statistics

**Status:** Confirmed validation complete (Milestone 2A). Ingestion not yet implemented.

| Property | Value |
|---|---|
| Provider | United Nations Statistics Division (DESA/UN Statistics Division) |
| Dataset | International merchandise trade statistics by reporter, partner, commodity, period |
| Official documentation | https://comtrade.un.org/en/api-docs |
| Subscription portal | https://comtrade.un.org/en/api-portal |
| Coverage | ~200 reporting countries and areas; data from 1962 to present |
| Licence | UN standard data licence — see https://comtrade.un.org/en/license-agreement |
| Attribution required | "United Nations Comtrade database, https://comtrade.un.org" |
| Last reviewed | December 2026 |

### API access

| Tier | Key | Calls/day | Rate | Records/request |
|---|---|---|---|---|
| Public (no key) | None | Unlimited | — | 500 (preview only) |
| Free | `Ocp-Apim-Subscription-Key` header | 500 | 1/second | 100,000 |
| Premium Individual | Same | 5,000 | 5/second | 250,000 |
| Premium Institutional | Same | Unlimited | 5/second | 250,000 |

The free tier does not include bulk files or the async download API.

### Confirmed endpoints

| Endpoint | Type | Purpose |
|---|---|---|
| `GET /public/v1/getDA/C/A/HS` | Public | Data availability — **must call before each ingestion** |
| `GET /public/v1/getMetadata/C/A/HS` | Public | Exchange rates, valuation conventions, publication notes |
| `GET /public/v1/getComtradeReleases` | Public | Recent publications — monitor for new reporter data |
| `GET /public/v1/preview/C/A/HS` | Public | Schema validation, up to 500 records |
| `GET /data/v1/C/A/HS` | Free/Premium | Full data download, up to 100,000 records (free) |

### Classification revisions

H0 = HS 1992, H1 = HS 1996, H2 = HS 2002, H3 = HS 2007, H4 = HS 2012, H5 = HS 2017, H6 = HS 2022.

Pilot uses `clCode=H6` with `isOriginalClassification=true`.

### Currency and valuation

- All values in USD. Imports standard CIF; exports standard FOB. Exceptions per reporter confirmed via `/getMetadata`.

### Data availability assessment — APAC economies

| Economy | Reporter code | Assessment |
|---|---|---|
| Japan | 392 | ✅ Consistent, 1988–present |
| Republic of Korea | 410 | ✅ Consistent, 1988–present |
| China | 156 | ✅ Consistent, 1992–present |
| Singapore | 702 | ✅ Consistent, 1988–present |
| Indonesia | 360 | ✅ Generally available |
| Malaysia | 458 | ✅ Generally available |
| Thailand | 764 | ✅ Generally available |
| India | 356 | ✅ Consistent, 1988–present |
| Australia | 36 | ✅ Consistent, 1988–present |
| New Zealand | 554 | ✅ Generally available |
| Vietnam | 704 | ⚠️ Improving post-2010; validate 2015+ via `/getDA` |
| Philippines | 608 | ⚠️ Some period gaps; validate before ingestion |
| Papua New Guinea | 598 | ⚠️ Historically sparse and late; treat with caution |

Confirm all assessments via `GET /public/v1/getDA/C/A/HS` before writing ingestion code.

### Pilot scope

Reporters: Japan (392), Australia (36), Singapore (702).  
Periods: 2021, 2022.  
Classification: H6 (HS 2022), `isOriginalClassification=true`.  
Flows: M (import) and X (export).  
Commodities: 8 HS chapters matching `frontend/src/data/hsClassifications.ts` (27, 30, 39, 72, 84, 85, 87, 90); HS-6 tariffline ingestion deferred.  
Partner: 0 (World aggregate).  
Expected call count: ~102 calls. Pilot starts on the free tier; upgrade only when measured usage justifies it.

### Known limitations

- 500-record public API cap (preview only; not for production ingestion).
- Classification conversions (`isOriginalClassification=false`) are approximate across HS editions.
- Some reporters deviate from standard CIF/FOB conventions — always confirm via `/getMetadata`.
- `qtyUnitCode=-1` is common for aggregated commodity codes (chapter level).
- Mirror data discrepancies between reporter and partner are not reconciled by UN.
- Free-tier keys "may be renewed from time to time" (official documentation); Premium keys are permanent.

---

## 2. World Bank — Macroeconomic Indicators

**Status:** [Deferred] — research only, not in current scope.

| Property | Value |
|---|---|
| Provider | World Bank Open Data |
| Potential use | GDP, population, trade-to-GDP ratios for economy profiles |
| Notes | Check indicator definitions, periods, and licensing before integrating |

---

## 3. WTO — Tariff and Trade Policy

**Status:** [Deferred] — research only, not in current scope.

| Property | Value |
|---|---|
| Provider | World Trade Organization |
| Potential use | Tariff schedules, trade policy context |
| Notes | Confirm dataset access and terms before integrating |

---

## 4. AIS Vessel Position Data

**Status:** [Deferred] — explicitly out of scope for Milestone 2A and potentially beyond.

| Property | Value |
|---|---|
| Potential providers | Various commercial AIS aggregators |
| Potential use | Vessel position observations for Transport Context layer |
| Notes | Access, coverage, redistribution, and commercial-use terms vary significantly by provider. Do not integrate until provider, licence, and commercial-use terms are confirmed in writing. |

**Important:** AIS vessel positions do not establish cargo identity, cargo quantity, shipment value, or the commercial relationship behind a movement. Any future transport layer must display this disclaimer prominently.

---

## 5. OpenSky Network — ADS-B Aircraft Positions

**Status:** [Deferred] — explicitly out of scope for Milestone 2A.

| Property | Value |
|---|---|
| Provider | OpenSky Network |
| Potential use | Aircraft position observations |
| Notes | Review API restrictions and permitted use cases before any integration |

---

## Source documentation checklist

For each source before integration:

- [ ] Provider and dataset name confirmed
- [ ] Official documentation URL recorded
- [ ] Licence / terms of use read and noted
- [ ] Attribution requirements documented in `DataSource.attribution_text`
- [ ] API access method and authentication confirmed
- [ ] Rate limits and quotas documented
- [ ] Geographic and temporal coverage assessed
- [ ] Update frequency documented
- [ ] Units, currencies, and classification versions confirmed
- [ ] Known gaps, revisions, and quality limitations noted
- [ ] `/getDA` (or equivalent) called to confirm data exists before ingestion
- [ ] Date last reviewed recorded

---

## Important distinction

Trade statistics and live movement feeds answer different questions. Do not infer cargo contents, shipment value, or a specific bilateral trade transaction from a vehicle's location alone. This principle is enforced in the data model (separate tables), the API (separate endpoints), and the frontend type system (`cargoInferenceProhibited: true`).

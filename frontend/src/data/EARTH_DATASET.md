# Particle Earth Geographic Dataset Provenance

The 3D Particle Earth dataset (`earthPoints.bin` and `earthPointsMeta.json`) is generated offline and reproducibly from Natural Earth 1:50m medium-scale vector geography.

## Source & Version

- **Upstream geography:** Natural Earth `v4.1.0` (`1:50m` cultural country boundaries & physical land boundaries)
- **Packaged distribution:** `world-atlas@2.0.2` (`countries-50m.json` and `land-50m.json`), processed via `topojson-client`
- **Source URLs:**
  - <https://www.naturalearthdata.com/>
  - <https://github.com/topojson/world-atlas>

## Licences & Attribution

- **Natural Earth vector data:** Public Domain (no copyright restrictions; attribution noted as best practice).
- **world-atlas TopoJSON packaging:** ISC License (`Copyright 2013-2019 Michael Bostock`).

## Why 1:50m Resolution Over 1:110m

Initial evaluation of `1:110m` vs `1:50m` showed that `1:110m` omits or overly simplifies narrow Asia-Pacific island arcs and straits (notably smaller islands across the Indonesian archipelago, the Visayas and Mindanao in the Philippines, Kyushu/Ryukyu detail in Japan, Singapore, Timor-Leste, and Pacific Island states such as Fiji and the Solomon Islands). Using `1:50m` preserves clear archipelagic silhouettes while keeping the pre-baked binary asset compact.

## Reproducible Pipeline

Run inside `frontend/`:

```bash
npm.cmd run earth:generate
npm.cmd run earth:validate
```

- `scripts/generate-earth-points.mjs` resamples coastal rings (`land-50m.json`), classifies island/archipelago contours (`kind = 2`) separately from continental shorelines (`kind = 1`) with heightened contour density across Asia-Pacific archipelagos, samples continental interiors (`kind = 0`) using a uniform Fibonacci sphere (`N = 56,000` candidates) with exact polygon inclusion (`countries-50m.json`) to embed ISO 3166-1 numeric M49 identifiers (`countryCode`), and adds sparse oceanic reference graticules (`kind = 3`).
- `scripts/validate-earth-points.mjs` verifies binary header framing, unit-sphere normalization, layer counts, quality-tier `drawRange` stratification, and APAC country coverage thresholds.

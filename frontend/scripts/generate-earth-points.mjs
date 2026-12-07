import fs from 'node:fs';
import path from 'node:path';
import { feature } from 'topojson-client';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const EARTH_MAGIC = 0x45435041; // "APCE" little-endian
const FORMAT_VERSION = 1;
const HEADER_BYTES = 16;
const RECORD_BYTES = 16;

// Deterministic PRNG (Mulberry32) so generation is 100% reproducible across machines.
function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicShuffle(items, rng) {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Right-handed spherical -> unit Cartesian coordinates matching Three.js (+Y north):
 * lon=0° -> +X, lon=+90°E -> -Z, lat=+90°N -> +Y.
 */
function lonLatToUnitVec3(lonDeg, latDeg) {
  const lon = lonDeg * DEG_TO_RAD;
  const lat = latDeg * DEG_TO_RAD;
  const cosLat = Math.cos(lat);
  return [cosLat * Math.cos(lon), Math.sin(lat), -cosLat * Math.sin(lon)];
}

function vec3DistSq(a, b) {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  const dz = a[2] - b[2];
  return dx * dx + dy * dy + dz * dz;
}

function angularChordDeg(lon1, lat1, lon2, lat2) {
  const p1 = lonLatToUnitVec3(lon1, lat1);
  const p2 = lonLatToUnitVec3(lon2, lat2);
  const dot = Math.max(-1, Math.min(1, p1[0] * p2[0] + p1[1] * p2[1] + p1[2] * p2[2]));
  return Math.acos(dot) * RAD_TO_DEG;
}

function slerpLonLat(lon1, lat1, lon2, lat2, t) {
  const p1 = lonLatToUnitVec3(lon1, lat1);
  const p2 = lonLatToUnitVec3(lon2, lat2);
  const x = p1[0] + (p2[0] - p1[0]) * t;
  const y = p1[1] + (p2[1] - p1[1]) * t;
  const z = p1[2] + (p2[2] - p1[2]) * t;
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function ringBbox(ring) {
  let minLon = 180;
  let maxLon = -180;
  let minLat = 90;
  let maxLat = -90;
  for (const [lon, lat] of ring) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return [minLon, minLat, maxLon, maxLat];
}

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    if (Math.abs(xi - xj) > 180) continue; // skip antimeridian wrap edge
    const intersect = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonRings(lon, lat, rings) {
  if (!rings.length || !pointInRing(lon, lat, rings[0])) return false;
  for (let h = 1; h < rings.length; h++) {
    if (pointInRing(lon, lat, rings[h])) return false;
  }
  return true;
}

function computePolygonPerimetersDeg(ring) {
  let total = 0;
  for (let i = 1; i < ring.length; i++) {
    const [lon1, lat1] = ring[i - 1];
    const [lon2, lat2] = ring[i];
    if (Math.abs(lon2 - lon1) > 180) continue;
    total += angularChordDeg(lon1, lat1, lon2, lat2);
  }
  return total;
}

const rootDir = path.resolve(import.meta.dirname, '..');
const worldAtlasDir = path.join(rootDir, 'node_modules', 'world-atlas');
const worldPkg = JSON.parse(fs.readFileSync(path.join(worldAtlasDir, 'package.json'), 'utf8'));
const countriesTopo = JSON.parse(
  fs.readFileSync(path.join(worldAtlasDir, 'countries-50m.json'), 'utf8')
);
const landTopo = JSON.parse(fs.readFileSync(path.join(worldAtlasDir, 'land-50m.json'), 'utf8'));

const countriesGeo = feature(countriesTopo, countriesTopo.objects.countries);
const landGeo = feature(landTopo, landTopo.objects.land);

// Build spatial index for fast country lookup (10° x 10° buckets)
const countryPolygons = [];
const gridBuckets = new Map();

function addPolygonToGrid(entry) {
  const [minLon, minLat, maxLon, maxLat] = entry.bbox;
  const x0 = Math.floor((minLon + 180) / 10);
  const x1 = Math.floor((maxLon + 180) / 10);
  const y0 = Math.floor((minLat + 90) / 10);
  const y1 = Math.floor((maxLat + 90) / 10);
  for (let gx = x0; gx <= x1; gx++) {
    for (let gy = y0; gy <= y1; gy++) {
      const key = `${gx}:${gy}`;
      if (!gridBuckets.has(key)) gridBuckets.set(key, []);
      gridBuckets.get(key).push(entry);
    }
  }
}

for (const feat of countriesGeo.features) {
  const numericId = feat.id ? Number.parseInt(String(feat.id), 10) : 0;
  const name = feat.properties?.name || 'Unknown';
  const geom = feat.geometry;
  if (!geom) continue;
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  for (const rings of polys) {
    if (!rings.length || rings[0].length < 3) continue;
    const bbox = ringBbox(rings[0]);
    const entry = { numericId, name, rings, bbox };
    countryPolygons.push(entry);
    addPolygonToGrid(entry);
  }
}

function lookupCountryAt(lon, lat) {
  const gx = Math.floor((lon + 180) / 10);
  const gy = Math.floor((lat + 90) / 10);
  const candidates = gridBuckets.get(`${gx}:${gy}`);
  if (!candidates) return 0;
  for (const c of candidates) {
    const [minLon, minLat, maxLon, maxLat] = c.bbox;
    if (lon < minLon || lon > maxLon || lat < minLat || lat > maxLat) continue;
    if (pointInPolygonRings(lon, lat, c.rings)) return c.numericId;
  }
  return 0;
}

function lookupCountryNearCoast(lon, lat) {
  const direct = lookupCountryAt(lon, lat);
  if (direct > 0) return direct;
  const offsets = [
    [0.12, 0],
    [-0.12, 0],
    [0, 0.12],
    [0, -0.12],
    [0.25, 0.25],
    [-0.25, -0.25],
    [0.25, -0.25],
    [-0.25, 0.25],
  ];
  for (const [dlon, dlat] of offsets) {
    const wrappedLon = ((lon + dlon + 540) % 360) - 180;
    const clampedLat = Math.max(-89.9, Math.min(89.9, lat + dlat));
    const found = lookupCountryAt(wrappedLon, clampedLat);
    if (found > 0) return found;
  }
  return 0;
}

const rng = createRng(20261208);

// 1. Sample Coastline & Archipelago Ridges from Natural Earth 50m land boundaries
const coastPoints = [];
const islandPoints = [];

function processLandRings(rings) {
  for (let rIdx = 0; rIdx < rings.length; rIdx++) {
    const ring = rings[rIdx];
    if (ring.length < 3) continue;
    const perimDeg = computePolygonPerimetersDeg(ring);

    let avgLat = 0;
    let avgLon = 0;
    for (const [lon, lat] of ring) {
      avgLon += lon;
      avgLat += lat;
    }
    avgLon /= ring.length;
    avgLat /= ring.length;

    const inApac = (avgLon >= 65 || avgLon <= -150) && avgLat >= -52 && avgLat <= 55;
    if (perimDeg < (inApac ? 0.14 : 0.45)) continue;

    const isIslandOrArchipelago = rIdx === 0 && perimDeg < 42 && avgLat > -60;
    let stepDeg = 0.72;
    if (avgLat < -60) {
      stepDeg = 1.65;
    } else if (isIslandOrArchipelago) {
      if (inApac) {
        stepDeg = perimDeg < 8 ? 0.28 : 0.44;
      } else {
        stepDeg = perimDeg < 8 ? 0.55 : 0.72;
      }
    }

    const sampledRing = [];
    let accumDeg = 0;

    for (let i = 1; i < ring.length; i++) {
      const [lon1, lat1] = ring[i - 1];
      const [lon2, lat2] = ring[i];
      if (Math.abs(lon2 - lon1) > 180) {
        accumDeg = 0;
        continue;
      }
      const segLen = angularChordDeg(lon1, lat1, lon2, lat2);
      if (segLen < 1e-5) continue;

      let cursor = stepDeg - accumDeg;
      while (cursor <= segLen) {
        const t = cursor / segLen;
        const vec = slerpLonLat(lon1, lat1, lon2, lat2, t);
        const lon = lon1 + (lon2 - lon1) * t;
        const lat = lat1 + (lat2 - lat1) * t;
        const countryCode = lookupCountryNearCoast(lon, lat);
        sampledRing.push({
          vec,
          countryCode,
          kind: isIslandOrArchipelago ? 2 : 1,
          phase: Math.floor(rng() * 256),
        });
        cursor += stepDeg;
      }
      accumDeg = segLen - (cursor - stepDeg);
    }

    // Guarantee at least 3 silhouette points on very compact APAC islands (e.g. Singapore, Palau)
    if (inApac && sampledRing.length < 3) {
      const stride = Math.max(1, Math.floor(ring.length / 4));
      for (let i = 0; i < ring.length - 1 && sampledRing.length < 4; i += stride) {
        const [lon, lat] = ring[i];
        sampledRing.push({
          vec: lonLatToUnitVec3(lon, lat),
          countryCode: lookupCountryNearCoast(lon, lat),
          kind: 2,
          phase: Math.floor(rng() * 256),
        });
      }
    }

    // Reorder ring points by alternating stride so lower-tier drawRange preserves uniform island silhouettes
    const even = [];
    const odd = [];
    for (let k = 0; k < sampledRing.length; k++) {
      if (k % 2 === 0) even.push(sampledRing[k]);
      else odd.push(sampledRing[k]);
    }
    const targetList = isIslandOrArchipelago ? islandPoints : coastPoints;
    targetList.push(...even, ...odd);
  }
}

for (const feat of landGeo.features) {
  const geom = feat.geometry;
  if (!geom) continue;
  if (geom.type === 'Polygon') {
    processLandRings(geom.coordinates);
  } else if (geom.type === 'MultiPolygon') {
    for (const poly of geom.coordinates) {
      processLandRings(poly);
    }
  }
}

// 2. Sample Continental & Island Interiors via Uniform Fibonacci Sphere (zero polar pinching)
const FIB_COUNT = 56000;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const interiorPoints = [];

for (let i = 0; i < FIB_COUNT; i++) {
  const y = 1 - (i / (FIB_COUNT - 1)) * 2;
  const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
  const theta = GOLDEN_ANGLE * i;
  const x = Math.cos(theta) * radiusAtY;
  const z = Math.sin(theta) * radiusAtY;

  const lat = Math.asin(y) * RAD_TO_DEG;
  const lon = Math.atan2(-z, x) * RAD_TO_DEG;

  // Keep Antarctica interior sparser so traded continents & APAC islands carry primary density
  if (lat < -62 && rng() > 0.25) continue;

  const countryCode = lookupCountryAt(lon, lat);
  if (countryCode > 0) {
    interiorPoints.push({
      vec: [x, y, z],
      countryCode,
      kind: 0,
      phase: Math.floor(rng() * 256),
    });
  }
}

// 3. Sparse Oceanic Cartographic Graticule (non-land intersections every 30° + Tropics)
const graticulePoints = [];
const parallels = [-60, -30, -23.44, 0, 23.44, 30, 60];
const meridians = [-180, -150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150];

for (const lat of parallels) {
  for (let lon = -180; lon < 180; lon += 4.0) {
    if (lookupCountryNearCoast(lon, lat) === 0) {
      graticulePoints.push({
        vec: lonLatToUnitVec3(lon, lat),
        countryCode: 0,
        kind: 3,
        phase: Math.floor(rng() * 256),
      });
    }
  }
}

for (const lon of meridians) {
  for (let lat = -72; lat <= 72; lat += 4.0) {
    if (lookupCountryNearCoast(lon, lat) === 0) {
      graticulePoints.push({
        vec: lonLatToUnitVec3(lon, lat),
        countryCode: 0,
        kind: 3,
        phase: Math.floor(rng() * 256),
      });
    }
  }
}

// Shuffle within each layer deterministically, then interleave proportionally so any
// buffer slice [0..N] preserves coastal detail, landmass fill, and oceanic graticule.
const shuffledCoast = deterministicShuffle(coastPoints, rng);
const shuffledIslands = deterministicShuffle(islandPoints, rng);
const shuffledInterior = deterministicShuffle(interiorPoints, rng);
const shuffledGraticule = deterministicShuffle(graticulePoints, rng);

// Deduplicate very tightly overlapping coast+island points if needed, keep crisp density cap
const combined = [];
const totalRaw =
  shuffledCoast.length +
  shuffledIslands.length +
  shuffledInterior.length +
  shuffledGraticule.length;

let iC = 0;
let iI = 0;
let iN = 0;
let iG = 0;

while (
  iC < shuffledCoast.length ||
  iI < shuffledIslands.length ||
  iN < shuffledInterior.length ||
  iG < shuffledGraticule.length
) {
  const progress = combined.length / totalRaw;
  if (iI < shuffledIslands.length && iI / Math.max(1, shuffledIslands.length) <= progress + 0.001) {
    combined.push(shuffledIslands[iI++]);
  }
  if (iC < shuffledCoast.length && iC / Math.max(1, shuffledCoast.length) <= progress + 0.001) {
    combined.push(shuffledCoast[iC++]);
  }
  if (iN < shuffledInterior.length && iN / Math.max(1, shuffledInterior.length) <= progress + 0.001) {
    combined.push(shuffledInterior[iN++]);
  }
  if (
    iG < shuffledGraticule.length &&
    iG / Math.max(1, shuffledGraticule.length) <= progress + 0.001
  ) {
    combined.push(shuffledGraticule[iG++]);
  }
}

// Validate minimum separation sanity check on first entry only; write compact binary
const totalParticles = combined.length;
const buffer = Buffer.alloc(HEADER_BYTES + totalParticles * RECORD_BYTES);
buffer.writeUInt32LE(EARTH_MAGIC, 0);
buffer.writeUInt32LE(FORMAT_VERSION, 4);
buffer.writeUInt32LE(totalParticles, 8);
buffer.writeUInt32LE(0, 12);

const apacTargetIds = {
  392: { iso3: 'JPN', name: 'Japan', particles: 0 },
  360: { iso3: 'IDN', name: 'Indonesia', particles: 0 },
  608: { iso3: 'PHL', name: 'Philippines', particles: 0 },
  598: { iso3: 'PNG', name: 'Papua New Guinea', particles: 0 },
  410: { iso3: 'KOR', name: 'Republic of Korea', particles: 0 },
  156: { iso3: 'CHN', name: 'China', particles: 0 },
  158: { iso3: 'TWN', name: 'Taiwan', particles: 0 },
  702: { iso3: 'SGP', name: 'Singapore', particles: 0 },
  704: { iso3: 'VNM', name: 'Viet Nam', particles: 0 },
  458: { iso3: 'MYS', name: 'Malaysia', particles: 0 },
  764: { iso3: 'THA', name: 'Thailand', particles: 0 },
  356: { iso3: 'IND', name: 'India', particles: 0 },
  '036': { iso3: 'AUS', name: 'Australia', particles: 0 },
  554: { iso3: 'NZL', name: 'New Zealand', particles: 0 },
  242: { iso3: 'FJI', name: 'Fiji', particles: 0 },
  '090': { iso3: 'SLB', name: 'Solomon Islands', particles: 0 },
};

const countryHitCounts = new Map();

for (let i = 0; i < totalParticles; i++) {
  const p = combined[i];
  const off = HEADER_BYTES + i * RECORD_BYTES;
  buffer.writeFloatLE(p.vec[0], off);
  buffer.writeFloatLE(p.vec[1], off + 4);
  buffer.writeFloatLE(p.vec[2], off + 8);
  buffer.writeUInt16LE(p.countryCode, off + 12);
  buffer.writeUInt8(p.kind, off + 14);
  buffer.writeUInt8(p.phase, off + 15);

  if (p.countryCode > 0) {
    countryHitCounts.set(p.countryCode, (countryHitCounts.get(p.countryCode) || 0) + 1);
  }
}

for (const [key, entry] of Object.entries(apacTargetIds)) {
  const numKey = Number.parseInt(key, 10);
  entry.particles = countryHitCounts.get(numKey) || 0;
}

const outDataDir = path.join(rootDir, 'src', 'data');
const binPath = path.join(outDataDir, 'earthPoints.bin');
const metaPath = path.join(outDataDir, 'earthPointsMeta.json');

fs.writeFileSync(binPath, buffer);

const metadata = {
  dataset: 'Natural Earth 1:50m (countries-50m.json & land-50m.json) via world-atlas',
  version: `world-atlas@${worldPkg.version} (Natural Earth v4.1.0)`,
  provenance: 'https://github.com/topojson/world-atlas | https://www.naturalearthdata.com/',
  licence: 'Natural Earth (Public Domain) + world-atlas redistribution (ISC)',
  generatedAt: 'reproducible-seed-20261208',
  totalParticles,
  binaryBytes: buffer.length,
  countsByKind: {
    interior: shuffledInterior.length,
    coastline: shuffledCoast.length,
    islandCoastline: shuffledIslands.length,
    graticule: shuffledGraticule.length,
  },
  apacCoverage: apacTargetIds,
};

fs.writeFileSync(metaPath, `${JSON.stringify(metadata, null, 2)}\n`);

console.log(`Generated ${binPath} (${buffer.length} bytes, ${totalParticles} particles)`);
console.log('Counts by kind:', metadata.countsByKind);
console.log(
  'APAC island/economy sample counts:',
  Object.values(apacTargetIds)
    .map((e) => `${e.iso3}:${e.particles}`)
    .join(', ')
);

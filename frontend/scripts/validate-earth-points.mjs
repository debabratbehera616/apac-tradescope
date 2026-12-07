import fs from 'node:fs';
import path from 'node:path';

const EARTH_MAGIC = 0x45435041;
const FORMAT_VERSION = 1;
const HEADER_BYTES = 16;
const RECORD_BYTES = 16;

const rootDir = path.resolve(import.meta.dirname, '..');
const binPath = path.join(rootDir, 'src', 'data', 'earthPoints.bin');
const metaPath = path.join(rootDir, 'src', 'data', 'earthPointsMeta.json');

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Validation failed: ${message}`);
  }
}

assert(fs.existsSync(binPath), `Missing binary file at ${binPath}`);
assert(fs.existsSync(metaPath), `Missing metadata file at ${metaPath}`);

const buf = fs.readFileSync(binPath);
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

assert(buf.length >= HEADER_BYTES, 'Binary shorter than header');
const magic = buf.readUInt32LE(0);
const version = buf.readUInt32LE(4);
const count = buf.readUInt32LE(8);

assert(magic === EARTH_MAGIC, `Unexpected magic header: 0x${magic.toString(16)}`);
assert(version === FORMAT_VERSION, `Unexpected format version: ${version}`);
assert(count === meta.totalParticles, `Header count (${count}) != metadata (${meta.totalParticles})`);
assert(
  buf.length === HEADER_BYTES + count * RECORD_BYTES,
  `Byte length mismatch: ${buf.length} != ${HEADER_BYTES + count * RECORD_BYTES}`
);

const kindCounts = [0, 0, 0, 0];
const countryCounts = new Map();

for (let i = 0; i < count; i++) {
  const off = HEADER_BYTES + i * RECORD_BYTES;
  const x = buf.readFloatLE(off);
  const y = buf.readFloatLE(off + 4);
  const z = buf.readFloatLE(off + 8);
  const countryId = buf.readUInt16LE(off + 12);
  const kind = buf.readUInt8(off + 14);

  assert(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), `Non-finite coords at ${i}`);
  const norm = Math.hypot(x, y, z);
  assert(Math.abs(norm - 1) < 1e-4, `Point ${i} not on unit sphere (norm=${norm})`);
  assert(kind >= 0 && kind <= 3, `Invalid particle kind ${kind} at ${i}`);

  kindCounts[kind]++;
  if (countryId > 0) {
    countryCounts.set(countryId, (countryCounts.get(countryId) || 0) + 1);
  }
}

assert(kindCounts[0] === meta.countsByKind.interior, 'Interior count mismatch');
assert(kindCounts[1] === meta.countsByKind.coastline, 'Coastline count mismatch');
assert(kindCounts[2] === meta.countsByKind.islandCoastline, 'Island coastline count mismatch');
assert(kindCounts[3] === meta.countsByKind.graticule, 'Graticule count mismatch');

// Ensure key APAC island & maritime economies have meaningful geographic representation
const requiredApacM49 = [
  { id: 392, name: 'Japan', min: 40 },
  { id: 360, name: 'Indonesia', min: 100 },
  { id: 608, name: 'Philippines', min: 40 },
  { id: 598, name: 'Papua New Guinea', min: 30 },
  { id: 36, name: 'Australia', min: 150 },
  { id: 554, name: 'New Zealand', min: 25 },
  { id: 156, name: 'China', min: 150 },
  { id: 410, name: 'Republic of Korea', min: 15 },
];

for (const req of requiredApacM49) {
  const actual = countryCounts.get(req.id) || 0;
  assert(
    actual >= req.min,
    `Insufficient particle coverage for ${req.name} (M49=${req.id}): got ${actual}, expected >= ${req.min}`
  );
}

// Verify low-tier drawRange prefix retains balanced coastlines + islands + graticule
const prefixCount = Math.min(9000, count);
const prefixKinds = [0, 0, 0, 0];
for (let i = 0; i < prefixCount; i++) {
  const kind = buf.readUInt8(HEADER_BYTES + i * RECORD_BYTES + 14);
  prefixKinds[kind]++;
}
assert(prefixKinds[1] > 1000 && prefixKinds[2] > 1000 && prefixKinds[0] > 1000, 'Prefix drawRange distribution skewed');

console.log(`Validation passed: ${count} particles (${(buf.length / 1024).toFixed(1)} KiB).`);
console.log(`Kinds -> interior=${kindCounts[0]}, coast=${kindCounts[1]}, island=${kindCounts[2]}, graticule=${kindCounts[3]}`);
console.log(
  `Prefix ${prefixCount} slice -> interior=${prefixKinds[0]}, coast=${prefixKinds[1]}, island=${prefixKinds[2]}, graticule=${prefixKinds[3]}`
);

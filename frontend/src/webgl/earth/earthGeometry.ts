import * as THREE from 'three';
import earthPointsUrl from '@/data/earthPoints.bin?url';
import type { QualityPreset, QualityTier } from '@/webgl/earth/types';

const EARTH_MAGIC = 0x45435041;
const FORMAT_VERSION = 1;
const HEADER_BYTES = 16;
const RECORD_BYTES = 16;

export const QUALITY_PRESETS: Record<QualityTier, QualityPreset> = {
  low: {
    tier: 'low',
    maxParticles: 11000,
    maxDpr: 1.5,
    pointSizeScale: 1.15,
  },
  medium: {
    tier: 'medium',
    maxParticles: 18000,
    maxDpr: 1.75,
    pointSizeScale: 1.05,
  },
  high: {
    tier: 'high',
    maxParticles: 24652,
    maxDpr: 2.0,
    pointSizeScale: 1.0,
  },
};

export function selectQualityPreset(): QualityPreset {
  const width = window.innerWidth;
  const cores = navigator.hardwareConcurrency || 4;
  const isTouchSmall = width < 768;

  if (isTouchSmall || cores <= 2) {
    return QUALITY_PRESETS.low;
  }
  if (width < 1180 || cores <= 4) {
    return QUALITY_PRESETS.medium;
  }
  return QUALITY_PRESETS.high;
}

export interface LoadedEarthGeometry {
  geometry: THREE.BufferGeometry;
  totalParticles: number;
}

export async function loadEarthParticleGeometry(signal?: AbortSignal): Promise<LoadedEarthGeometry> {
  const response = await fetch(earthPointsUrl, signal ? { signal } : undefined);
  if (!response.ok) {
    throw new Error(`Failed to fetch Earth point cloud (${response.status})`);
  }

  const arrayBuffer = await response.arrayBuffer();
  if (arrayBuffer.byteLength < HEADER_BYTES) {
    throw new Error('Earth point cloud binary truncated');
  }

  const view = new DataView(arrayBuffer);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  const totalParticles = view.getUint32(8, true);

  if (magic !== EARTH_MAGIC || version !== FORMAT_VERSION) {
    throw new Error(`Unsupported Earth binary header (magic=0x${magic.toString(16)}, v=${version})`);
  }

  const expectedBytes = HEADER_BYTES + totalParticles * RECORD_BYTES;
  if (arrayBuffer.byteLength !== expectedBytes) {
    throw new Error(`Earth binary size mismatch (${arrayBuffer.byteLength} != ${expectedBytes})`);
  }

  const positions = new Float32Array(totalParticles * 3);
  const kinds = new Float32Array(totalParticles);
  const phases = new Float32Array(totalParticles);
  const regionIds = new Float32Array(totalParticles);

  for (let i = 0; i < totalParticles; i++) {
    const off = HEADER_BYTES + i * RECORD_BYTES;
    const i3 = i * 3;
    positions[i3] = view.getFloat32(off, true);
    positions[i3 + 1] = view.getFloat32(off + 4, true);
    positions[i3 + 2] = view.getFloat32(off + 8, true);
    regionIds[i] = view.getUint16(off + 12, true);
    kinds[i] = view.getUint8(off + 14);
    phases[i] = view.getUint8(off + 15) / 255;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aRegionId', new THREE.BufferAttribute(regionIds, 1));
  geometry.computeBoundingSphere();

  return { geometry, totalParticles };
}

export type QualityTier = 'low' | 'medium' | 'high';

export type PointerFieldMode = 'repel' | 'attract';

export interface QualityPreset {
  tier: QualityTier;
  maxParticles: number;
  maxDpr: number;
  pointSizeScale: number;
}

export interface EarthRuntimeStats {
  tier: QualityTier;
  activeParticles: number;
  totalParticles: number;
  dpr: number;
  fps: number;
  avgFrameMs: number;
  reducedMotion: boolean;
  fieldMode: PointerFieldMode;
}

export interface EarthDatasetMetadata {
  dataset: string;
  version: string;
  provenance: string;
  licence: string;
  generatedAt: string;
  totalParticles: number;
  countsByKind: {
    interior: number;
    coastline: number;
    islandCoastline: number;
    graticule: number;
  };
  apacCoverage: Record<string, { name: string; iso3: string; particles: number }>;
}

export interface EarthScrollState {
  progress: number;
  cameraZOffset: number;
  yawOffsetRad: number;
  pitchOffsetRad: number;
  dispersion: number;
}

export type EarthStatusCallback = (stats: EarthRuntimeStats) => void;
export type EarthFallbackCallback = (reason: string) => void;
export type EarthRecoveryCallback = () => void;

export type ObservationStatus = 'reported' | 'derived' | 'estimate' | 'placeholder';

export type TradeFlow = 'export' | 'import' | 're_export' | 're_import' | 'balance';

export type ProductClassificationSystem = 'HS' | 'SITC' | 'BEC';

export type ApacSubregion =
  | 'East Asia'
  | 'Southeast Asia'
  | 'South Asia'
  | 'Oceania'
  | 'Pacific Americas';

export interface CountryIdentifier {
  /** ISO 3166-1 alpha-3 code used for region highlighting and API queries */
  iso3: string;
  /** ISO 3166-1 alpha-2 code */
  iso2: string;
  /** Optional UN M49 numeric area code once validated against official reference tables */
  m49Code?: string;
  /** Standard English short economy name */
  name: string;
  subregion: ApacSubregion;
  /** Approximate geographic reference point [longitude, latitude] for globe camera focus */
  centroid: readonly [longitude: number, latitude: number];
  /** Stable identifier linking UI filters to future Particle Earth country masks */
  highlightRegionId: string;
}

export interface ProductClassification {
  system: ProductClassificationSystem;
  /** Classification edition/revision, e.g. "HS 2022" */
  revision: string;
  code: string;
  label: string;
}

/**
 * Primary statistical observation contract for merchandise and macroeconomic trade data.
 * Kept strictly separated from transport telemetry (see `src/types/transport.ts`).
 */
export interface TradeObservation {
  id: string;
  reporter: CountryIdentifier;
  partner: CountryIdentifier | null;
  productClassification: ProductClassification;
  flow: TradeFlow;
  value: number | null;
  currency: string;
  quantity: number | null;
  unit: string;
  sourceName: string;
  sourceUrl: string;
  reportingPeriod: string;
  retrievedAt: string;
  observationStatus: ObservationStatus;
  notes?: string;
}

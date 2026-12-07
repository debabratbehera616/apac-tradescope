/**
 * Transport movement and mode-observation contracts.
 * Strictly separated from bilateral trade-value contracts (`src/types/trade.ts`):
 * vehicle position observations do not establish cargo contents, shipment value,
 * or commercial trade relationships.
 */

export type TransportObservationSource =
  | 'ais_vessel'
  | 'adsb_aircraft'
  | 'reported_mode_share';

export type MovementObservationStatus = 'reported' | 'placeholder';

export interface GeographicCoordinates {
  latitude: number;
  longitude: number;
  headingDegrees?: number;
  speedKnots?: number;
  altitudeMeters?: number;
}

export interface TransportMovementObservation {
  observationId: string;
  sourceType: TransportObservationSource;
  providerName: string;
  providerUrl: string;
  observedAt: string;
  retrievedAt: string;
  position: GeographicCoordinates;
  nearestEconomyIso3?: string;
  observationStatus: MovementObservationStatus;
  /** Explicit compile-time guardrail forbidding inferred trade value on raw telemetry */
  cargoInferenceProhibited: true;
  disclaimer: string;
}

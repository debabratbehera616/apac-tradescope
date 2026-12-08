import { APAC_ECONOMIES } from '@/data/apacEconomies';
import { HS_REFERENCE_CHAPTERS } from '@/data/hsClassifications';
import type { CountryIdentifier, TradeObservation } from '@/types/trade';

function byIso3(iso3: string): CountryIdentifier {
  const found = APAC_ECONOMIES.find((item) => item.iso3 === iso3);
  if (!found) {
    throw new Error(`Unknown APAC economy code: ${iso3}`);
  }
  return found;
}

function byHsCode(code: string) {
  const found = HS_REFERENCE_CHAPTERS.find((item) => item.code === code);
  if (!found) {
    throw new Error(`Unknown HS reference chapter: ${code}`);
  }
  return found;
}

/**
 * Schema-valid placeholder trade records.
 * Values and quantities remain explicitly `null` until backend UN Comtrade / World Bank
 * ingestion is wired in a subsequent phase.
 */
export const PLACEHOLDER_TRADE_OBSERVATIONS: readonly TradeObservation[] = [
  {
    id: 'placeholder-jpn-sgp-hs85',
    reporter: byIso3('JPN'),
    partner: byIso3('SGP'),
    productClassification: byHsCode('85'),
    flow: 'export',
    value: null,
    currency: 'USD',
    quantity: null,
    unit: 'Net weight (kg)',
    sourceName: 'UN Comtrade (Candidate)',
    sourceUrl: 'https://comtradeplus.un.org/',
    reportingPeriod: 'Pending ingestion',
    retrievedAt: 'Not retrieved',
    observationStatus: 'placeholder',
    notes: 'Bilateral merchandise slot awaiting verified API retrieval.',
  },
  {
    id: 'placeholder-kor-vnm-hs85',
    reporter: byIso3('KOR'),
    partner: byIso3('VNM'),
    productClassification: byHsCode('85'),
    flow: 'export',
    value: null,
    currency: 'USD',
    quantity: null,
    unit: 'Net weight (kg)',
    sourceName: 'UN Comtrade (Candidate)',
    sourceUrl: 'https://comtradeplus.un.org/',
    reportingPeriod: 'Pending ingestion',
    retrievedAt: 'Not retrieved',
    observationStatus: 'placeholder',
    notes: 'Electronics and semiconductor component classification slot.',
  },
  {
    id: 'placeholder-aus-jpn-hs27',
    reporter: byIso3('AUS'),
    partner: byIso3('JPN'),
    productClassification: byHsCode('27'),
    flow: 'export',
    value: null,
    currency: 'USD',
    quantity: null,
    unit: 'Net weight (kg)',
    sourceName: 'UN Comtrade (Candidate)',
    sourceUrl: 'https://comtradeplus.un.org/',
    reportingPeriod: 'Pending ingestion',
    retrievedAt: 'Not retrieved',
    observationStatus: 'placeholder',
    notes: 'Energy and mineral fuel merchandise corridor slot.',
  },
  {
    id: 'placeholder-idn-chn-hs72',
    reporter: byIso3('IDN'),
    partner: byIso3('CHN'),
    productClassification: byHsCode('72'),
    flow: 'export',
    value: null,
    currency: 'USD',
    quantity: null,
    unit: 'Net weight (kg)',
    sourceName: 'UN Comtrade (Candidate)',
    sourceUrl: 'https://comtradeplus.un.org/',
    reportingPeriod: 'Pending ingestion',
    retrievedAt: 'Not retrieved',
    observationStatus: 'placeholder',
    notes: 'Primary metals bilateral flow slot.',
  },
  {
    id: 'placeholder-phl-sgp-hs84',
    reporter: byIso3('PHL'),
    partner: byIso3('SGP'),
    productClassification: byHsCode('84'),
    flow: 'import',
    value: null,
    currency: 'USD',
    quantity: null,
    unit: 'Net weight (kg)',
    sourceName: 'UN Comtrade (Candidate)',
    sourceUrl: 'https://comtradeplus.un.org/',
    reportingPeriod: 'Pending ingestion',
    retrievedAt: 'Not retrieved',
    observationStatus: 'placeholder',
    notes: 'Industrial and computing machinery import slot.',
  },
  {
    id: 'placeholder-ind-mys-hs30',
    reporter: byIso3('IND'),
    partner: byIso3('MYS'),
    productClassification: byHsCode('30'),
    flow: 'export',
    value: null,
    currency: 'USD',
    quantity: null,
    unit: 'Net weight (kg)',
    sourceName: 'UN Comtrade (Candidate)',
    sourceUrl: 'https://comtradeplus.un.org/',
    reportingPeriod: 'Pending ingestion',
    retrievedAt: 'Not retrieved',
    observationStatus: 'placeholder',
    notes: 'Pharmaceuticals export corridor slot.',
  },
  {
    id: 'placeholder-tha-aus-hs87',
    reporter: byIso3('THA'),
    partner: byIso3('AUS'),
    productClassification: byHsCode('87'),
    flow: 'export',
    value: null,
    currency: 'USD',
    quantity: null,
    unit: 'Units / Net weight (kg)',
    sourceName: 'UN Comtrade (Candidate)',
    sourceUrl: 'https://comtradeplus.un.org/',
    reportingPeriod: 'Pending ingestion',
    retrievedAt: 'Not retrieved',
    observationStatus: 'placeholder',
    notes: 'Automotive assembly trade corridor slot.',
  },
  {
    id: 'placeholder-png-nzl-hs27',
    reporter: byIso3('PNG'),
    partner: byIso3('NZL'),
    productClassification: byHsCode('27'),
    flow: 'export',
    value: null,
    currency: 'USD',
    quantity: null,
    unit: 'Net weight (kg)',
    sourceName: 'UN Comtrade (Candidate)',
    sourceUrl: 'https://comtradeplus.un.org/',
    reportingPeriod: 'Pending ingestion',
    retrievedAt: 'Not retrieved',
    observationStatus: 'placeholder',
    notes: 'Oceania resource trade placeholder slot.',
  },
] as const;

export interface RegionalPulseSlot {
  id: string;
  indicator: string;
  questionAnswered: string;
  candidateSource: string;
  referencePeriod: string;
  unitOrCurrency: string;
  observationStatus: 'placeholder';
  statusDetail: string;
}

export const REGIONAL_TRADE_PULSE_SLOTS: readonly RegionalPulseSlot[] = [
  {
    id: 'pulse-merchandise-bilateral',
    indicator: 'Bilateral merchandise trade flows',
    questionAnswered: 'Total reported exports and imports between scoped APAC partner pairs.',
    candidateSource: 'UN Comtrade',
    referencePeriod: 'Annual / Monthly (pending)',
    unitOrCurrency: 'USD / Net weight (kg)',
    observationStatus: 'placeholder',
    statusDetail: 'Awaiting ingestion pipeline',
  },
  {
    id: 'pulse-commodity-concentration',
    indicator: 'HS chapter concentration',
    questionAnswered: 'Which HS 2-digit and 4-digit product groups account for corridor trade.',
    candidateSource: 'UN Comtrade (HS 2022)',
    referencePeriod: 'Annual (pending)',
    unitOrCurrency: 'USD share (%)',
    observationStatus: 'placeholder',
    statusDetail: 'Taxonomy mapped; values pending',
  },
  {
    id: 'pulse-macro-context',
    indicator: 'Macroeconomic trade openness & balance',
    questionAnswered: 'Trade balance relative to GDP and macroeconomic context per economy.',
    candidateSource: 'World Bank / WTO',
    referencePeriod: 'Annual (pending)',
    unitOrCurrency: 'Current USD / % of GDP',
    observationStatus: 'placeholder',
    statusDetail: 'Indicator review in progress',
  },
  {
    id: 'pulse-transport-mode',
    indicator: 'Reported transport-mode share',
    questionAnswered: 'Sea, air, and land mode shares where national reporters publish mode breakdowns.',
    candidateSource: 'National customs / UN Comtrade',
    referencePeriod: 'Periodic (pending)',
    unitOrCurrency: 'Value & weight by mode',
    observationStatus: 'placeholder',
    statusDetail: 'Separated from AIS / ADS-B',
  },
] as const;

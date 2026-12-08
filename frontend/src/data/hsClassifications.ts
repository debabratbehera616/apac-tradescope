import type { ProductClassification } from '@/types/trade';

/**
 * Reference WCO Harmonized System (HS) 2-digit chapter headings used for
 * search taxonomy previews prior to live UN Comtrade ingestion.
 */
export const HS_REFERENCE_CHAPTERS: readonly ProductClassification[] = [
  {
    system: 'HS',
    revision: 'HS 2022',
    code: '85',
    label: 'Electrical machinery, electronics and telecommunications equipment',
  },
  {
    system: 'HS',
    revision: 'HS 2022',
    code: '84',
    label: 'Industrial machinery, mechanical appliances and computing hardware',
  },
  {
    system: 'HS',
    revision: 'HS 2022',
    code: '27',
    label: 'Mineral fuels, mineral oils and refined petroleum products',
  },
  {
    system: 'HS',
    revision: 'HS 2022',
    code: '87',
    label: 'Road vehicles, parts and accessories',
  },
  {
    system: 'HS',
    revision: 'HS 2022',
    code: '39',
    label: 'Plastics and articles thereof',
  },
  {
    system: 'HS',
    revision: 'HS 2022',
    code: '72',
    label: 'Iron and steel',
  },
  {
    system: 'HS',
    revision: 'HS 2022',
    code: '30',
    label: 'Pharmaceutical products',
  },
  {
    system: 'HS',
    revision: 'HS 2022',
    code: '90',
    label: 'Optical, measuring, checking and precision instruments',
  },
] as const;

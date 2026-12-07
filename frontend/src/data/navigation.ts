export interface NavItem {
  label: string;
  href: string;
  external?: boolean;
  plannedStage?: string;
}

export const REPOSITORY_URL =
  import.meta.env.PUBLIC_REPO_URL || 'https://github.com/debabratbehera616/apac-tradescope';

export const PRIMARY_NAV_ITEMS: readonly NavItem[] = [
  { label: 'Explore', href: '/explore', plannedStage: 'Observatory' },
  { label: 'Commodities', href: '/commodities', plannedStage: 'Milestone 1C' },
  { label: 'Economies', href: '/economies', plannedStage: 'Milestone 1C' },
  { label: 'Transport', href: '/transport', plannedStage: 'Milestone 1C' },
  { label: 'About', href: '/about', plannedStage: 'Milestone 1C' },
  { label: 'GitHub', href: REPOSITORY_URL, external: true },
] as const;

/**
 * Page sections as the chrome sees them: which runways belong to which rail item, which are
 * on the light theme, and where the header and rail hide. Values follow the original
 * (docs/spec/m2-scroll.md).
 */
import type { RunwayName } from './registry';

export type SectionName =
  'kv' | 'works' | 'mission' | 'calc' | 'vision' | 'service_in' | 'service' | 'cognexa' | 'footer';

export type RailKey = 'kv' | 'works' | 'mission' | 'calc' | 'vision' | 'service';

interface RunwayRole {
  section: SectionName;
  rail: RailKey | null;
  light: boolean;
}

export const RUNWAY_ROLES: Record<RunwayName, RunwayRole> = {
  kv: { section: 'kv', rail: 'kv', light: false },
  'works-intro': { section: 'kv', rail: 'kv', light: false },
  works: { section: 'works', rail: 'works', light: false },
  'works-outro': { section: 'works', rail: 'works', light: false },
  'mission-in': { section: 'mission', rail: 'mission', light: true },
  mission: { section: 'mission', rail: 'mission', light: true },
  calc: { section: 'calc', rail: 'calc', light: true },
  vision: { section: 'vision', rail: 'vision', light: false },
  'vision-out': { section: 'vision', rail: 'vision', light: false },
  'service-in': { section: 'service_in', rail: 'service', light: false },
  service: { section: 'service', rail: 'service', light: false },
  cognexa: { section: 'cognexa', rail: null, light: false },
};

export const RAIL_ORDER: readonly RailKey[] = [
  'kv',
  'works',
  'mission',
  'calc',
  'vision',
  'service',
];

/** Runways each rail item spans, in order. */
export function railRunways(key: RailKey): RunwayName[] {
  return (Object.keys(RUNWAY_ROLES) as RunwayName[]).filter((r) => RUNWAY_ROLES[r].rail === key);
}

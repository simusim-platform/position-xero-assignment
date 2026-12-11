/**
 * The seven gallery projects, in the order of the `.works-item` articles in index.html
 * (the panels, the wall art and the HTML all index into this list). The canvas art is
 * painted from `title`, `sub` and `pal`; spec m7 §3. The HTML copy lives in index.html so
 * it is served without scripts, as on the original.
 */
export interface WorkRecord {
  /** Upper-case name painted on the generated art. */
  title: string;
  /** Mono line under the name on the generated art. */
  sub: string;
  /** Gradient stops for the generated art: light, mid, dark. */
  pal: readonly [string, string, string];
  /**
   * Screenshot URL. The screenshots are client assets we don't ship, so every project uses
   * the generated art; set this to show a 16:9 image instead.
   */
  img?: string;
  /**
   * Paler art for a light palette: fainter stripes, all of them white (the Cognexa reel's
   * placeholder in the service scene, spec m10 §7.5).
   */
  bright?: boolean;
}

const CYAN = ['#2EE6FF', '#0E5C77', '#05070A'] as const;
const HEAT = ['#FF6A1F', '#7A2E0C', '#05070A'] as const;

// The original's screenshot paths, for when the assets arrive: /img/works/cognexa.jpg,
// kv-01.jpg?v=20261030, otaku-kulture.jpg, cajee-botes.jpg, vital-socks.jpg,
// austek-engineering.jpg, peak-leads.jpg.
export const WORKS: readonly WorkRecord[] = [
  { title: 'COGNEXA', sub: 'AI SYSTEMS + AUTOMATION', pal: CYAN },
  { title: 'TINY HOMES SA', sub: 'CONFIGURATOR + PAID SEARCH', pal: HEAT },
  { title: 'OTAKU KULTURE', sub: 'ANIME + CAR CULTURE MERCH', pal: CYAN },
  { title: 'CAJEE BOTES', sub: 'BOOKINGS + LOCAL SEARCH', pal: CYAN },
  { title: 'VITAL SOCKS', sub: 'CUSTOM SHOPIFY + SEO', pal: CYAN },
  { title: 'AUSTEK ENGINEERING', sub: 'INDUSTRIAL SITE + LOCAL SEO', pal: HEAT },
  { title: 'PEAK LEADS', sub: '3D SITE + SEO', pal: CYAN },
];

export const WORKS_COUNT = WORKS.length;

/**
 * Art for the three service panels (spec m10 §7.5), painted with seeds 100–102 and repainted
 * over time so it moves. The original shows client screenshots here
 * (/img/works/service-web.jpg?v=20261030, service-search.jpg, cognexa-reel.jpg); we don't
 * ship them, so `img` is left unset and the generated art shows instead.
 */
export const SERVICE_ART: readonly WorkRecord[] = [
  { title: 'WEB', sub: 'SITES + LANDING PAGES', pal: HEAT },
  { title: 'SEARCH', sub: 'AI + TRADITIONAL', pal: CYAN },
  // The Cognexa reel. The original shows /img/works/cognexa-reel.jpg (a client asset, 1600×900);
  // set `img` to it once supplied and the panel shows the photo instead (spec m11 §5.3).
  { title: '', sub: '', pal: ['#EAF2F5', '#BFE9F5', '#8FD8EE'], bright: true },
];

/** Seed of the first service panel's art; the others follow. */
export const SERVICE_SEED = 100;

/** Site-root URL for an asset path: one leading slash, no doubled slashes. */
export function rootUrl(path: string): string {
  return `/${path}`.replace(/\/{2,}/g, '/');
}

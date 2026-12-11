/**
 * Test and probe hooks (`window.__px`, `__outro`, `__trail`) exist only in dev builds, or when
 * the page is opened with `?debug` (tests) or `?capture` (fidelity captures). Production
 * visitors get none of them.
 */
export function debugHooksEnabled(search: string = window.location.search): boolean {
  if (import.meta.env.DEV) return true;
  const params = new URLSearchParams(search);
  return params.has('debug') || params.has('capture');
}
